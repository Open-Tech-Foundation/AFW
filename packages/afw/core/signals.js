//! Fine-grained reactivity — our own signals core.
//
// This replaces the previous `@preact/signals-core` dependency to remove a
// third-party supply-chain risk (SPEC §1.1). The public surface is the
// industry-standard `signal` / `computed` / `effect` with a `.value` accessor;
// more APIs (peek/untracked/subscribe) are added only when a consumer needs them.
//
// Model: producers (signals, computeds) hold a set of subscribers; consumers
// (effects, computeds) track the producers they read. Reads register a
// dependency on the active consumer; writes mark dependent computeds stale and
// queue dependent effects, which run once per change/batch (glitch-free: an
// effect that depends on a signal both directly and via a computed runs once).
//
// Every producer counts its changes in `version`, and a consumer remembers the version it
// read. Being marked stale or queued only means "something upstream was written": before
// running, a consumer compares versions and stays put when nothing it read has changed.

import { reportError } from "./errors.js";

/** The consumer (effect or computed) currently executing, if any. */
let activeConsumer = null;
/** Disposer collector of the innermost `scope()` currently building, if any. */
let activeScope = null;
/** Depth of nested `batch()` calls; effects flush when this returns to 0. */
let batchDepth = 0;
/** Re-entrancy guard for the flush loop. */
let flushing = false;
/** Effects queued to run on the next flush. A Set so each runs at most once. */
const pendingEffects = new Set();
/**
 * How often one effect may run in a single flush. Beyond it the effect is feeding itself
 * (`effect(() => { n.value = n.value + 1 })`), which would freeze the page for good.
 */
const MAX_RUNS = 1000;
const LOOP =
  `An effect ran ${MAX_RUNS} times for one change and was stopped: it writes a value it also reads, directly or ` +
  "through another effect. Use a derived value instead, or read the value with untracked().";
/** Creation counter: an effect's place in the flush order. */
let effectOrder = 0;

// ── One-time reads ──────────────────────────────────────────────────────────────
// A view's body runs once. A value it reads there (`const { users } = router.data`),
// rather than in a binding, effect or derived value, never updates. The router keeps a
// page or layout across a navigation only when its view holds no such copy of what the
// navigation changes, so it creates those signals `watched` (a bit mask of its own: the
// query, the data, the path…) and listens for body reads of them. What an effect derives
// from a watched signal (a component's prop, a list row's item) is watched as well: a copy
// of that is just as stale.

/** Is a view, component or region body running, outside any effect or derived value? */
let inBody = false;
/** Whose body: a component's host element, or what the router passed for a view. */
let owner = null;
let bodyReadListener = null;
/**
 * Is a component's setup running, outside any effect or derived value of its own? A browser
 * runs it while the parent inserts the element, inside the parent's effect. What it reads is
 * the component's business: subscribed, that effect would run again and rebuild it.
 */
let inSetup = false;

/** Call `listener(mask, owner)` when a body reads a value that comes from a watched signal. */
export function __onBodyRead(listener) {
  bodyReadListener = listener;
}

/** Mark the start of `next`'s body; returns the previous state for {@link __leaveBody}. */
export function __enterBody(next = null, setup = inSetup) {
  const prev = { inBody, owner, inSetup };
  inBody = true;
  inSetup = setup;
  owner = next;
  return prev;
}
export function __leaveBody(prev) {
  inBody = prev.inBody;
  owner = prev.owner;
  inSetup = prev.inSetup;
}

/** The masks of the watched signals `node` comes from. `read` notes a body's read, see `watch`. */
function watchedMask(node, read = false, seen) {
  let mask = node.watched || 0;
  // One reader is remembered; `null` stands for several (or an unknown one).
  if (read) node.reader = node.reader === undefined || node.reader === owner ? owner : null;
  if (!node.sources || node.sources.size === 0 || seen?.has(node)) return mask;
  seen ??= new Set();
  seen.add(node);
  for (const source of node.sources.keys()) mask |= watchedMask(source, read, seen);
  return mask;
}

/** What the running effect read of the watched signals: what it creates or writes gets it. */
const effectMask = () =>
  bodyReadListener !== null && activeConsumer?.kind === "effect" ? watchedMask(activeConsumer) : 0;

/**
 * An effect that read a watched signal writes `node`. A body may have read it before: a
 * hydrated component reads its props from the server's payload, ahead of the parent's binding.
 */
function watch(node, mask) {
  if ((mask & ~node.watched) === 0) return;
  node.watched |= mask;
  if (node.reader !== undefined) bodyReadListener(mask, node.reader);
}

/** Has the running effect read anything reactive so far, so that it can run again? */
export const __tracking = () => activeConsumer !== null && activeConsumer.sources.size > 0;

/** Register `producer` as a dependency of the consumer currently running. */
function track(producer) {
  if (inBody && bodyReadListener !== null) {
    const mask = watchedMask(producer, true);
    if (mask) bodyReadListener(mask, owner);
  }
  if (activeConsumer && !inSetup) {
    // The first read counts: an effect that reads, writes and reads again is out of date.
    if (!activeConsumer.sources.has(producer)) activeConsumer.sources.set(producer, producer.version);
    producer.subscribers.add(activeConsumer);
  }
}

/** Detach a consumer from all producers it previously read. */
function clearSources(consumer) {
  for (const source of consumer.sources.keys()) {
    source.subscribers.delete(consumer);
  }
  consumer.sources.clear();
}

/**
 * Has anything `consumer` read changed since? Sources are checked in the order they were
 * read, bringing derived ones up to date, and the first change settles it: a later source
 * may only make sense while an earlier one holds (`user && user.name`).
 */
function hasChanged(consumer) {
  for (const [source, version] of consumer.sources) {
    if (source.kind === "computed") refresh(source);
    if (source.version !== version) return true;
  }
  return false;
}

/**
 * Bring a computed up to date. A compute function that throws is a result like any other:
 * the error is kept and thrown to every reader until a dependency changes, so readers stay
 * subscribed and recover. An unchanged primitive result is not a change. An object always
 * is, since it may have been altered in place.
 */
function refresh(node) {
  if (!node.stale || node.disposed) return;
  if (node.version > 0 && !hasChanged(node)) {
    node.stale = false;
    return;
  }
  const prev = activeConsumer;
  const prevBody = inBody;
  const prevSetup = inSetup;
  clearSources(node);
  activeConsumer = node;
  inSetup = false; // what it reads is its own, also when a component's setup asks for it
  inBody = false;
  let value;
  let failed = false;
  let error;
  try {
    value = node.fn();
  } catch (e) {
    failed = true;
    error = e;
  } finally {
    activeConsumer = prev;
    inBody = prevBody;
    inSetup = prevSetup;
  }
  node.stale = false;
  const same = node.version > 0 && !failed && !node.failed && Object.is(value, node.value)
    && (value === null || (typeof value !== "object" && typeof value !== "function"));
  node.failed = failed;
  node.error = error;
  if (!failed) node.value = value;
  if (!same) node.version++;
}

/** Mark dependents stale: computeds recursively, effects into the run queue. */
function propagate(producer) {
  for (const sub of producer.subscribers) {
    if (sub.kind === "computed") {
      if (!sub.stale) {
        sub.stale = true;
        propagate(sub);
      }
    } else {
      pendingEffects.add(sub);
    }
  }
}

/**
 * Run all queued effects, including any they queue in turn. Each round runs in creation
 * order, so an enclosing region's condition runs before the bindings built inside it:
 * when `{user && <b>{user.name}</b>}` loses its `user`, the branch is disposed first and
 * `user.name` is never read. Subscription order cannot promise that, because an effect
 * that re-runs moves behind the ones it encloses.
 */
function flush() {
  if (flushing) return;
  flushing = true;
  // Runs per effect, counted from the second round on: most flushes have only one.
  let runs = null;
  try {
    for (let round = 0; pendingEffects.size > 0; round++) {
      if (round === 1) runs = new Map();
      const batch = [...pendingEffects];
      pendingEffects.clear();
      if (batch.length > 1) batch.sort((a, b) => a.order - b.order);
      for (const effectNode of batch) {
        if (effectNode.disposed) continue;
        if (runs) {
          const count = (runs.get(effectNode) ?? 0) + 1;
          runs.set(effectNode, count);
          if (count > MAX_RUNS) {
            // Left out of the rest of this flush; the next change runs it again.
            if (count === MAX_RUNS + 1) reportError(new Error(LOOP), { phase: "effect" });
            continue;
          }
        }
        // A throwing reactive update is reported but must not break the scheduler
        // (other queued effects still run). Build-time (initial) runs propagate so
        // the surrounding component/page catch can handle them.
        try {
          if (hasChanged(effectNode)) effectNode.run();
        } catch (e) {
          reportError(e, { phase: "effect" });
        }
      }
    }
  } finally {
    flushing = false;
  }
}

/**
 * A writable reactive value. Reading `.value` inside an effect/computed
 * subscribes to it; writing a changed `.value` notifies dependents.
 */
export function signal(initial, { watched = 0 } = {}) {
  const node = { kind: "signal", value: initial, version: 1, subscribers: new Set(), watched: watched | effectMask() };
  return {
    get value() {
      track(node);
      return node.value;
    },
    set value(next) {
      watch(node, effectMask());
      if (Object.is(next, node.value)) return;
      node.value = next;
      node.version++;
      propagate(node);
      if (batchDepth === 0) flush();
    },
    /** Read the current value without subscribing the active consumer. */
    peek() {
      return node.value;
    },
  };
}

/**
 * Run `fn` without subscribing the active consumer to any signals it reads.
 * Use inside an effect/computed to read reactive state without depending on it
 * (e.g. validation that reads many fields but should not re-run on each).
 */
export function untracked(fn) {
  const prev = activeConsumer;
  const prevBody = inBody;
  activeConsumer = null;
  inBody = false; // a one-time read on purpose: the router keeps the view anyway
  try {
    return fn();
  } finally {
    activeConsumer = prev;
    inBody = prevBody;
  }
}

/**
 * A derived, read-only reactive value. Lazy and cached: the compute function
 * runs only when `.value` is read while stale, and recomputes only after a
 * dependency changes. If it throws, reading `.value` throws the same error until then.
 */
export function computed(fn) {
  const node = {
    kind: "computed",
    fn,
    value: undefined,
    version: 0, // nothing computed yet
    stale: true,
    failed: false,
    error: undefined,
    disposed: false,
    sources: new Map(), // producer → the version read
    subscribers: new Set(),
  };
  const value = {
    get value() {
      if (node.disposed) return node.value;
      refresh(node);
      track(node);
      if (node.failed) throw node.error;
      return node.value;
    },
    /** Detach an owned derived value when its view is replaced or removed. */
    dispose() {
      if (node.disposed) return;
      node.disposed = true;
      clearSources(node);
      node.subscribers.clear();
      node.failed = false; // from here on it only holds its last value
      node.error = undefined;
      node.fn = null;
    },
  };
  if (activeScope) activeScope.push(value.dispose);
  return value;
}

/**
 * Collect ownership of effects and derived values created while `fn` runs. Returns
 * `{ result, dispose }`: `dispose()` stops every owned consumer (including
 * ones created in nested calls, unless an inner `scope()` claimed them first).
 *
 * This is how dynamic regions own their bindings: a keyed-list item, a
 * conditional branch, or a mounted page builds its DOM inside a scope, and
 * evicting/swapping/unmounting disposes the scope — otherwise the bindings'
 * effects would stay subscribed to their signals forever (a leak that also
 * makes every later write pay for dead subscribers).
 */
export function scope(fn) {
  const disposers = [];
  const prev = activeScope;
  const prevBody = inBody;
  activeScope = disposers;
  inBody = true;
  let result;
  try {
    result = fn();
  } finally {
    activeScope = prev;
    inBody = prevBody;
  }
  return {
    result,
    dispose() {
      const owned = disposers.splice(0);
      let failed = false, failure;
      for (const dispose of owned) {
        try { dispose(); }
        catch (error) { if (!failed) { failed = true; failure = error; } }
      }
      if (failed) throw failure;
    },
  };
}

/**
 * Run `fn` immediately, tracking the signals it reads, and re-run it whenever
 * any of them change. `fn` may return a cleanup function, which runs before the
 * next re-run and on dispose. Returns a disposer that stops the effect.
 */
export function effect(fn) {
  return __effectAt(effectOrder++, fn);
}

/**
 * Take a place in the flush order for an effect made later with {@link __effectAt}: a
 * region that adopts served nodes binds them first, yet has to run ahead of them.
 */
export const __effectPlace = () => effectOrder++;

/** {@link effect}, at a place taken before. */
export function __effectAt(order, fn) {
  const node = {
    kind: "effect",
    order,
    fn,
    cleanup: undefined,
    sources: new Map(), // producer → the version read
    disposed: false,
    owner,
    run() {
      if (node.disposed) return;
      runCleanup(node);
      clearSources(node);
      const prev = activeConsumer;
      const prevScope = activeScope;
      // Effects created during a run belong to whoever the run's body says they
      // do (an explicit inner scope()), never to whatever scope happens to be
      // ambient — a flush-time re-run must not donate its children to an
      // unrelated scope that was open when the write occurred.
      const prevBody = inBody;
      const prevOwner = owner;
      const prevSetup = inSetup;
      activeConsumer = node;
      inSetup = false;
      activeScope = null;
      inBody = false;
      owner = node.owner; // a region built in a later run still belongs to the same view
      try {
        const result = node.fn();
        if (typeof result === "function") node.cleanup = result;
      } finally {
        activeConsumer = prev;
        activeScope = prevScope;
        inBody = prevBody;
        inSetup = prevSetup;
        owner = prevOwner;
      }
    },
  };
  const dispose = function dispose() {
    if (node.disposed) return;
    node.disposed = true;
    try { runCleanup(node); } finally { clearSources(node); }
  };
  try {
    node.run();
  } catch (error) {
    // The caller gets the error, not a disposer: nothing else could ever stop this effect.
    dispose();
    throw error;
  }
  if (activeScope) activeScope.push(dispose);
  return dispose;
}

function runCleanup(node) {
  if (node.cleanup) {
    const fn = node.cleanup;
    node.cleanup = undefined;
    fn();
  }
}

/**
 * Group multiple writes so dependent effects run once after the outermost batch
 * completes, instead of after each write.
 */
export function batch(fn) {
  batchDepth++;
  try {
    return fn();
  } finally {
    batchDepth--;
    if (batchDepth === 0) flush();
  }
}
