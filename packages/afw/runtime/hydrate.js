// Hydration primitives (Phase 2 — see docs/HYDRATION.md). The client *adopts* the
// server-rendered DOM instead of rebuilding it: it claims existing nodes and wires
// reactivity (bindText/bindAttr/events from dom.js) onto them. There is no separate
// "hydrate" binding logic — those helpers already operate on existing nodes; the only
// new work is *node acquisition*, which is what this module provides.
//
// Acquisition is a **cursor walk** (the decided approach, like Solid): the Hydrate
// codegen emits claim calls in the exact order the SSG backend emitted nodes, so a
// cursor over a parent's childNodes lines up 1:1 with the template. The server output
// carries no inter-element whitespace (ssg.rs concatenates with no padding), so the
// re-parsed DOM has text nodes only where the template does — the walk stays aligned.
//
// Markers (only where structure is variable): a dynamic text hole is delimited by
// `<!--$-->value<!--/-->` so it is findable even when the value is empty or adjacent
// to static text (which the HTML parser would otherwise merge into one text node).
// Static structure carries no markers and is claimed by position.

import { DEV } from "../core/dev.js";
import { reportError } from "../core/errors.js";
import { isTrustedHtml, parseProps } from "../core/html.js";
import { untracked } from "../core/signals.js";

/** Comment markers bounding a dynamic text hole in server HTML. */
export const HOLE_START = "$";
export const HOLE_END = "/";

/** Comment markers bounding a variable structural region — a list or a conditional —
 * in server HTML (docs/HYDRATION.md §3.1): `<!--[-->` opens, `<!--]-->` closes. A list
 * holds one item root node per item; a conditional holds the currently rendered branch
 * (or nothing). The closing marker becomes the reconcile/swap anchor on hydration. */
export const REGION_START = "[";
export const REGION_END = "]";

/** Markers bounding a *component's* light-DOM `{children}` slot (docs/HYDRATION.md §3.1,
 * 2.1d) — distinct bytes from the list/conditional region markers so a component's own
 * internal regions never collide with its slot. The slot's content is the *parent's* JSX
 * (server-rendered here), so the parent finds this slot by its `<!--c[-->` marker within the
 * host and adopts the children (its reactivity), while the component steps over the slot.
 *
 * Each marker is **labeled with the owning host's tag** — `<!--c[afw-card-8e61e2ff-->` — because
 * slot regions nest: a component that forwards `{children}` into another component
 * (`Card` → `<Link>{children}</Link>`) emits its markers *inside* that component's, and a
 * forwarding parent adds a third pair at the same position. Unlabeled, a component's walk
 * stopped at the first close it met (a nested one) and the parent's slot lookup had to guess
 * by tree order — both wrong in the forwarding shape. The label makes each side's pair exact. */
export const SLOT_START = "c[";
export const SLOT_END = "c]";

/** The tag a slot marker is labeled with, or `null` if `node` isn't that kind of marker.
 * `prefix` is {@link SLOT_START} or {@link SLOT_END}. */
function slotLabel(node, prefix) {
  if (!node || node.nodeType !== COMMENT) return null;
  const d = node.data;
  return d.startsWith(prefix) ? d.slice(prefix.length) : null;
}

const ELEMENT = 1;
const TEXT = 3;
const COMMENT = 8;

/** Thrown when the server DOM doesn't match the template at a claim site. The
 * component boundary catches this and recovers by rebuilding via CSR (never silent;
 * see docs/HYDRATION.md §3.5). */
export class HydrationMismatch extends Error {
  constructor(message) {
    super(message);
    this.name = "HydrationMismatch";
  }
}

/**
 * Content the server left out because it starts hidden: a component's children
 * (`{open && <div>{children}</div>}`) or a layout's page. There is nothing to adopt, and
 * whoever wrote that content holds the only code that builds it, so the component or route
 * is rebuilt. Expected, so it is not reported as an error.
 */
export class HiddenContent extends HydrationMismatch {
  expected = true;
}

// ── the hydration flag ────────────────────────────────────────────────────────
// True during the initial hydration pass. A component's connectedCallback reads it
// to decide whether to *adopt* its server children or *build* a fresh subtree — the
// custom-element-as-island coordination (docs/HYDRATION.md §3.4).
//
// Why a flag and not the per-instance `this.firstChild` test: a server-rendered host
// and a client-`createElement`'d host that was handed call-site children both have a
// `firstChild`, so the structural test alone can't tell "adopt the server DOM" from
// "build and slot these children" (it mis-adopts on plain SPA navigation). The flag is
// the unambiguous signal — it is only ever set during the one-shot first-paint pass.
//
// Why it initializes from the DOM sentinel, not `false`: a custom element upgrades — and
// its `connectedCallback` runs the build-vs-adopt switch — the instant its class is
// `customElements.define`d. Compiled components register on first use (the adopt walk's
// `claimElement(cur, X.tag)`), but framework built-ins register when their module loads
// (`<Link>` from `@opentf/afw`, the `afw-internal-*` elements), so they are defined and
// upgraded during the entry bundle's evaluation, **before** `mountApp` runs
// `beginHydration()`. If the flag were
// still `false` then, every server-rendered `<afw-link>` would take the *build* arm —
// re-wrapping the server subtree it should have adopted (a silent `<a><a>` double-build)
// — long before the router ever starts hydrating. So the flag is seeded synchronously
// at module load from the server sentinel (`[data-afw-hydrate]`, stamped only when the
// page shipped adoptable server markup): the deferred entry module evaluates after the
// HTML is parsed, so the sentinel is present, and this module is a transitive dependency
// of every component (via the runtime), so it evaluates before any component's `define`.
// `mountApp` still brackets the pass with `beginHydration`/`endHydration`, and clears the
// flag when it decides *not* to hydrate (no sentinel / empty root), so a CSR mount and
// every subsequent SPA navigation build fresh.
let _hydrating =
  typeof document !== "undefined" &&
  renderedForPath(document.querySelector("[data-afw-hydrate]"), globalThis.location?.pathname);

/**
 * Whether `el` carries the hydrate sentinel for markup rendered at `pathname`. A
 * prerender stamps the route it rendered (`data-afw-hydrate="/docs/x"`); a bare
 * sentinel (SSR, which renders the requested URL) always matches. A host that
 * answers one URL with another page's HTML — an SPA fallback over static output —
 * gets a mismatch, so the client builds the requested route instead of adopting.
 */
export function renderedForPath(el, pathname) {
  if (!el?.hasAttribute?.("data-afw-hydrate")) return false;
  const rendered = el.getAttribute("data-afw-hydrate");
  return !rendered || canonicalPath(rendered) === canonicalPath(pathname ?? "/");
}

function canonicalPath(path) {
  let decoded = path;
  try {
    decoded = decodeURI(path);
  } catch {
    // Malformed escapes compare literally.
  }
  return decoded.replace(/(.)\/+$/, "$1") || "/";
}

// Whether the page is in its first-paint pass, also while `runBuild` clears the flag above.
let _inPass = _hydrating;

/** Is the client mid-hydration right now? */
export function isHydrating() {
  return _hydrating;
}

/**
 * Run `fn` with the hydration flag *cleared*, restoring the prior value (nesting-safe).
 *
 * The build/adopt decision hangs on one module-global flag, but the invariant it must
 * encode is narrower: `isHydrating()` may be true only while the DOM being processed is
 * the server's. The moment a component builds fresh DOM — because its view isn't
 * adoptable (`RebuildIfServerChildren`), or its adopt hit a mismatch and it's recovering,
 * or it's a nested build — that fresh subtree is *not* server-rendered. Its child custom
 * elements upgrade synchronously during `appendChild` inside this build, and if they still
 * saw `isHydrating()` true they'd try to *adopt* content their parent just `createElement`'d
 * → a guaranteed `HydrationMismatch` cascade (a non-adoptable layout would tear the whole
 * page's islands into rebuild-storms). Bracketing every build path with this makes the
 * children build too, matching the DOM they're actually handed. Synchronous only — builds
 * never await — so a plain global save/restore is correct even when builds nest.
 */
export function runBuild(fn) {
  const prev = _hydrating;
  _hydrating = false;
  try {
    return fn();
  } finally {
    _hydrating = prev;
  }
}

/**
 * Register a compiled component (the first read of its `.tag`). The browser upgrades every
 * host of it already in the page, right here. While the page hydrates those are the server's,
 * so they must see the flag even when a fresh build is what first uses the component
 * ({@link runBuild} clears it): otherwise each builds a second copy after its served markup.
 */
export function defineComponent(tag, component) {
  if (typeof customElements === "undefined" || customElements.get(tag)) return;
  const prev = _hydrating;
  _hydrating = _inPass;
  try {
    customElements.define(tag, component);
  } finally {
    _hydrating = prev;
  }
}

/** Run `fn` with the hydration flag set, restoring the prior value (nesting-safe).
 * Synchronous only — for the async first-paint pass use {@link beginHydration} /
 * {@link endHydration}, which span the route module's `import()`. */
export function runHydration(fn) {
  const prev = _hydrating;
  _hydrating = true;
  try {
    return fn();
  } finally {
    _hydrating = prev;
  }
}

// Route modules are code-split (`() => import(...)`), so a route's custom elements are
// defined — and its server-rendered hosts upgrade synchronously — *during* the router's
// `await import()`, before the page `hydrate` factory runs. The flag therefore has to be
// set across that whole async region, which a synchronous `runHydration` can't do; the
// router brackets first paint with these instead. First-paint hydration is a single,
// sequential boot step (no concurrent navigation), so a plain module-global set is safe.

/** Begin the first-paint hydration pass; pair with {@link endHydration}. Set *before*
 * the route module is imported so every server host upgrading at `customElements.define`
 * observes it and adopts (docs/HYDRATION.md §3.4). */
export function beginHydration() {
  _hydrating = _inPass = true;
}

/** End the first-paint hydration pass — subsequent client navigations build fresh.
 * Also flushes any {@link afterHydration} callbacks queued during the pass. */
export function endHydration() {
  _hydrating = _inPass = false;
  if (_postHydration) {
    const queued = _postHydration;
    _postHydration = null;
    for (const fn of queued) fn();
  }
}

// Work that must wait until first-paint hydration has *finished*. The motivating case is
// `<Portal>`: it relocates its light-DOM children to a target (usually <body>) on connect,
// but during hydration the portal upgrades — and would move — *before* the owning component
// adopts those children in place. Moving first tears the slot out from under the parent's
// `hydrateSlot` walk, so the portaled content never gets its reactivity wired (dead bindings
// until a later CSR rebuild). Deferring the move until `endHydration` lets the parent adopt
// the server nodes where they sit, then relocate the now-live nodes. See runtime/portal.js.
let _postHydration = null;

/** Run `fn` after first-paint hydration completes (at {@link endHydration}); run it
 * synchronously when not hydrating (a CSR build / SPA navigation). */
export function afterHydration(fn) {
  if (_hydrating) (_postHydration ??= []).push(fn);
  else fn();
}

// ── the serialized props payload (compiler-driven data hydration) ─────────────
// SSG/SSR embeds each island's rich props in a `<script type="application/json"
// id="__afw_h">`, keyed by the host's `data-h` id (see server/ssg-runtime.js). A
// hydrating component reads its props from here — real JS values (objects, arrays,
// numbers), not lossy string attributes — so it resumes with correct data, with no flash
// and no dependence on a parent walk re-applying props. Read once and cached.
let _payload; // undefined = not yet read; null = none present; else the parsed array
let _payloadProblem = null; // why there is no usable payload: "missing" | "unreadable"
let _lossReported = false;

function hydrationPayload() {
  if (_payload === undefined) {
    const el = typeof document !== "undefined" ? document.getElementById("__afw_h") : null;
    _payloadProblem = el ? null : "missing";
    try {
      _payload = el ? parseProps(el.textContent || "[]") : null;
    } catch {
      _payload = null;
      _payloadProblem = "unreadable";
    }
  }
  return _payload;
}

/** The error reported when a server-rendered island's props are not in the payload. */
export class HydrationPayloadError extends Error {
  constructor(message, { element, id, reason }) {
    super(message);
    this.name = "HydrationPayloadError";
    this.element = element;
    this.id = id;
    this.reason = reason;
  }
}

// The server gives a `data-h` id only to an island whose props it recorded, so a host
// with an id but no entry means the payload was lost on the way (a broken deploy, a proxy
// or HTML rewrite that stripped the script, a truncated response). The island still
// renders, with its default props, so the page can look healthy while showing wrong data:
// report it, once per page, rather than let it pass silently.
function reportLostProps(el, id, reason) {
  if (_lossReported) return;
  _lossReported = true;
  const tag = el.localName || "element";
  const why = {
    missing: 'the page has no <script id="__afw_h"> payload',
    unreadable: 'the page\'s <script id="__afw_h"> payload is not valid JSON',
    entry: `the payload has no entry ${id}`,
  }[reason];
  reportError(
    new HydrationPayloadError(
      `<${tag} data-h="${id}"> was server-rendered with props, but ${why}: it rendered with its default props instead. Check that the deployed HTML still carries the hydration payload.`,
      { element: el, id: +id, reason },
    ),
    { phase: "hydration" },
  );
}

/**
 * The rich hydration props recorded for host `el` (keyed by its `data-h` id), or `null`
 * when there is no payload for it — a client-`createElement`'d element on SPA navigation,
 * or a plain CSR build. A hydrate-target component constructor reads this to initialize
 * its prop signals, falling back to attributes/defaults when it returns `null`.
 */
export function hydrationProps(el) {
  const sent = readHydrationProps(el);
  // A component's constructor asks before it has any props: from here on its setters cross
  // off what the payload only names (`awaitHydrationProps`), also those set before it connects.
  if (sent?.__afwFn && !el._props && el.__afwAwait === undefined) el.__afwAwait = namedProps(sent);
  return sent;
}

function readHydrationProps(el) {
  if (!el || typeof el.getAttribute !== "function") return null;
  const data = hydrationPayload();
  const id = el.getAttribute("data-h");
  if (id != null) {
    const entry = data?.[+id];
    if (entry != null) return entry;
    reportLostProps(el, id, data ? "entry" : _payloadProblem ?? "missing");
  }
  // An island whose markup was rendered before the route render carries its own props
  // instead of an id into the payload (`inlineHydrationProps`).
  const inline = el.getAttribute("data-hp");
  if (inline == null) return null;
  try {
    return parseProps(inline);
  } catch {
    return null;
  }
}

/**
 * The props a parent passes to a server-rendered component that are, or hold, a function
 * (`onSave={…}`, `columns={[{ cell: (row) => … }]}`) cannot travel in the payload, which
 * names them instead (`__afwFn`). The component upgrades and would adopt as soon as its
 * module loads, before the parent's hydrate pass sets them, so its adopt walk would bind
 * `undefined` handlers and call missing functions. When any is still unset, this defers the
 * adoption: the parent's assignment of the last one resumes it, still inside the pass.
 * Returns whether the caller (the component's `connectedCallback`) must stop for now. The
 * component's property setters report each assignment through {@link hydrationPropSet}.
 */
export function awaitHydrationProps(host) {
  if (host.__afwAwait?.held) return true;
  if (!_hydrating) {
    host.__afwAwait = null;
    return false;
  }
  return awaitProvider(host) || awaitNamedProps(host);
}

/**
 * The props to wait for: those the payload names, then its other objects too, whatever
 * their order. The parent's are equal to the ones sent but not the same, so one set after
 * adopting would render again what it is used in. Tracked as assignments, not by value: an
 * unset prop can have a default (`columns = []`).
 */
function namedProps(sent) {
  const isData = (value) => value !== null && typeof value === "object" && !isTrustedHtml(value);
  return new Set([...sent.__afwFn, ...Object.keys(sent).filter((name) => name !== "__afwFn" && name !== "children" && isData(sent[name]))]);
}

function awaitNamedProps(host) {
  const sent = hydrationProps(host);
  // Constructed before it had attributes (the parser, once the component is defined): what
  // was set since is not known, so go by the value.
  const unseen = host.__afwAwait === undefined;
  const missing = unseen && sent?.__afwFn ? namedProps(sent) : host.__afwAwait;
  host.__afwAwait = null;
  // Only declared props: their setters report the assignment (an undeclared one never would).
  const declared = host._props ?? {};
  if (!missing || !sent.__afwFn.some((name) => name in declared)) return false;
  for (const name of missing) if (!(name in declared) || (unseen && host[name] != null)) missing.delete(name);
  if (missing.size === 0) return false;
  missing.held = true;
  host.__afwAwait = missing;
  // A parent that never sets one: build from scratch once the pass is over.
  afterHydration(() => {
    if (!host.__afwAwait) return;
    host.__afwAwait = null;
    if (!host.isConnected) return;
    host.replaceChildren();
    untracked(() => host.connectedCallback());
  });
  return true;
}

/**
 * Registering a component upgrades every one of its hosts in the page at once, including
 * those inside a `<ContextProvider>` the walk has not reached. `$context` would read
 * `undefined` there, so the host waits for the nearest provider's value and adopts then,
 * still inside the pass. Checking the nearest is enough: whatever sets it has itself waited
 * for the providers further out.
 */
function awaitProvider(host) {
  const provider = host.closest?.("[data-afw-ctx]");
  if (!provider?._waiting) return false;
  // Rendered without a value: there is nothing to wait for. (The payload lists what it has.)
  const sent = provider.hasAttribute("data-h") || provider.hasAttribute("data-hp") ? hydrationProps(provider) : null;
  if (sent && !("value" in sent) && !sent.__afwFn?.includes("value")) return false;
  const resume = () => {
    provider._waiting?.delete(resume);
    // Untracked: the value is set from the parent's prop effect.
    if (host.isConnected) untracked(() => host.connectedCallback());
  };
  provider._waiting.add(resume);
  // The value never came: build from scratch once the pass is over.
  afterHydration(() => {
    if (!provider._waiting?.has(resume)) return;
    if (host.isConnected) host.replaceChildren();
    resume();
  });
  return true;
}

/** A parent set `name` on `host` (its property setter): resume a deferred adoption once all are in. */
export function hydrationPropSet(host, name) {
  const waiting = host.__afwAwait;
  if (!waiting) return;
  waiting.delete(name);
  if (waiting.size || !waiting.held) return;
  host.__afwAwait = null;
  // Untracked: the parent calls this from its prop effect, which must not subscribe to
  // what the child's adopt walk reads.
  if (host.isConnected) untracked(() => host.connectedCallback());
}

/** Reset the cached payload (tests only — a fresh document between cases). */
export function __resetHydrationPayload() {
  _payload = undefined;
  _payloadProblem = null;
  _lossReported = false;
}

// ── the cursor ────────────────────────────────────────────────────────────────

/** A walker over `parent`'s children, positioned at the next node to claim. */
export function cursor(parent) {
  return { node: parent.firstChild };
}

/** Advance past the next node without claiming it (a static text node between
 * dynamic siblings), returning it. The template only emits a skip for a static
 * `ViewNode::Text`, which the server renders as a real text node; assert that so a
 * cursor misalignment surfaces *here* (with a clear message) instead of downstream at
 * an unrelated claim. Throws {@link HydrationMismatch} on a wrong/absent node. */
export function skipNode(cur) {
  const n = cur.node;
  if (!n || n.nodeType !== TEXT) {
    throw new HydrationMismatch(`expected static text, found ${describe(n)}`);
  }
  cur.node = n.nextSibling;
  return n;
}

/**
 * Claim the next node as an element, optionally asserting its tag, and advance the
 * cursor past it. Returns the element so the caller can claim its children with a
 * fresh `cursor(el)`. A wrong/absent node throws {@link HydrationMismatch}.
 */
export function claimElement(cur, tag) {
  const el = cur.node;
  if (!el || el.nodeType !== ELEMENT || (tag && el.tagName.toLowerCase() !== tag.toLowerCase())) {
    throw new HydrationMismatch(`expected <${tag ?? "element"}>, found ${describe(el)}`);
  }
  cur.node = el.nextSibling;
  return el;
}

/**
 * Adopt a `<p>` holding a component (a *recoverable region*), advancing the cursor past
 * its `<!--p]-->` end marker. The compiler cannot see a component's markup, and a block
 * element in it (`<div>`) makes the HTML parser close the `<p>` early, moving the rest of
 * the paragraph out after it. So:
 *
 * - intact (the component rendered inline markup, the common case): `adopt(el)` wires the
 *   served paragraph and the marker follows it directly. Nothing is rebuilt.
 * - restructured: `adopt` throws {@link HydrationMismatch}, or nodes the parser moved out
 *   sit between the `<p>` and its marker. Everything from the `<p>` up to the marker is
 *   removed and `build()` puts a fresh paragraph in its place. One paragraph is rebuilt,
 *   not the whole view. (The build warned about it: see `ssgParagraph`.)
 *
 * Comments are never moved by the parser, so the marker always ends the region. Without
 * one there is no boundary to recover inside, and the mismatch propagates as before.
 *
 * `slotTag`: the paragraph holds that component's own `{children}` slot (`<p>{children}</p>`,
 * a Text component), so a block element the *caller* slotted in splits it the same way.
 * The slotted nodes are the caller's, wired by the caller's `hydrateSlot`, so a rebuild must
 * keep them, not re-create them: they are gathered from between the component's labeled
 * `<!--c[tag-->`/`<!--c]tag-->` markers (wherever the parser left them) and handed to
 * `build(slot)`, which puts them — markers included — into the fresh paragraph.
 *
 * A rebuilt paragraph keeps the served attributes its build does not set.
 */
export function hydrateParagraph(cur, adopt, build, slotTag) {
  const el = claimElement(cur, "p");
  let intact = true;
  try {
    adopt(el);
  } catch (e) {
    if (!(e instanceof HydrationMismatch)) throw e;
    intact = false;
  }
  let end = el.nextSibling;
  if (intact && isParagraphEnd(end)) {
    cur.node = end.nextSibling;
    return el;
  }
  while (end && !isParagraphEnd(end)) end = end.nextSibling;
  if (!end) throw new HydrationMismatch("expected a <!--p]--> paragraph end marker");
  const slot = slotTag ? paragraphSlot(el, end, slotTag) : null;
  const parent = end.parentNode;
  for (let n = el; n !== end; ) {
    const next = n.nextSibling;
    parent.removeChild(n);
    n = next;
  }
  // A build, not an adoption: the components in the fresh paragraph must build their
  // own markup rather than look for server nodes that were just removed.
  const fresh = runBuild(() => build(slot));
  // Attributes the server wrote that the build does not set carry over, so the rebuilt
  // paragraph keeps its `id`, `aria-*` and `data-*`. Everything the build sets itself wins.
  if (fresh?.nodeType === ELEMENT) {
    for (const { name, value } of el.attributes) if (!fresh.hasAttribute(name)) fresh.setAttribute(name, value);
  }
  parent.insertBefore(fresh, end);
  cur.node = end.nextSibling;
  return fresh;
}

const isParagraphEnd = (n) => n?.nodeType === 8 && n.data === "p]";

/**
 * The nodes of `tag`'s slot inside a split paragraph region (`first` up to the `end`
 * marker), in document order and including both markers, or `null` without a start
 * marker. The start sits inside the served `<p>`; what the parser moved out follows as
 * siblings, so the walk climbs out of each container it finishes and takes whole
 * subtrees from there — never a node and its ancestor both.
 */
function paragraphSlot(first, end, tag) {
  let start = null;
  for (let n = first; n && n !== end && !start; n = n.nextSibling) {
    if (slotLabel(n, SLOT_START) === tag) start = n;
    else if (n.nodeType === ELEMENT) {
      const walker = document.createTreeWalker(n, 128 /* NodeFilter.SHOW_COMMENT */);
      for (let c = walker.nextNode(); c; c = walker.nextNode()) {
        if (slotLabel(c, SLOT_START) === tag) {
          start = c;
          break;
        }
      }
    }
  }
  if (!start) return null;
  const nodes = [start];
  const region = end.parentNode;
  let depth = 0;
  let n = start;
  for (;;) {
    while (!n.nextSibling) {
      n = n.parentNode;
      if (!n || n === region) return nodes; // no close: keep what the region held
    }
    n = n.nextSibling;
    if (n === end) return nodes;
    if (slotLabel(n, SLOT_END) === tag) {
      if (depth === 0) {
        nodes.push(n);
        return nodes;
      }
      depth--;
    } else if (slotLabel(n, SLOT_START) === tag) {
      depth++;
    }
    nodes.push(n);
  }
}

/**
 * Claim a dynamic text hole delimited by `<!--$-->…<!--/-->`, returning the text node
 * to bind onto (created empty when the server rendered no value), and advance the
 * cursor past the closing marker. Wire reactivity with `bindText(node, fn)` from
 * dom.js — the binding logic is shared with CSR; only the node is adopted, not built.
 *
 * A text hole may hold a *node*, not text: `{expr}` whose value is a JSX element or an
 * array of them (e.g. a code example stored in a data array and rendered `{ex.body}`).
 * The compiler can't distinguish that statically, so it emits the text path for both; the
 * SSG backend renders such a value's markup inline in the hole. That server content is
 * left in place and recorded on the returned anchor: `bindText` (dom.js) adopts it when
 * the value is the server's `{ __html }` stand-in or a `hydratableNode`, and removes it
 * otherwise, so it never lingers beside a rebuilt copy.
 */
export function claimText(cur) {
  const start = cur.node;
  if (!start || start.nodeType !== COMMENT || start.data !== HOLE_START) {
    throw new HydrationMismatch(`expected a text-hole marker, found ${describe(start)}`);
  }
  let node = start.nextSibling;
  const content = [];
  while (node && !(node.nodeType === COMMENT && node.data === HOLE_END)) {
    content.push(node);
    node = node.nextSibling;
  }
  const end = node; // the `<!--/-->` marker (or null if the markup is malformed)
  cur.node = end ? end.nextSibling : null;
  if (content.length === 1 && content[0].nodeType === TEXT) {
    // Development: what the server wrote, for `bindText` to compare its first value with.
    if (DEV) content[0].__afwServerText = content[0].data;
    return content[0];
  }
  // Empty or node-valued hole (JSX stored as a value): bind onto an empty anchor after
  // the server content. The content stays in place for `bindText` to adopt when the
  // value describes it, and is removed only if the value turns out to be something else.
  const anchor = document.createTextNode("");
  (start.parentNode || document).insertBefore(anchor, end);
  if (content.length) anchor.__afwServerNodes = content;
  return anchor;
}

/**
 * Claim the text node of a **raw text** element (`<textarea>`, `<title>`, `<style>`,
 * `<script>`) — the one place a text hole carries no `<!--$-->…<!--/-->` markers.
 *
 * The tokenizer does not parse markup inside these elements, so a marker comment written
 * in there comes back as literal characters (it would be *visible* in a textarea, and the
 * walk would be hunting for a comment node that is really text). The SSG backend
 * therefore emits the content bare (`ssg::raw_text`), and everything written between the
 * tags — however many static and dynamic pieces — arrives as a single text node. That
 * node is the whole content, so it is claimed from the element rather than off a cursor;
 * the compiler only emits this call for the one-hole shape, which `reparse_hazard` is
 * what guarantees. A server-rendered empty value leaves no text node at all, so one is
 * created to bind onto.
 */
export function claimRawText(el) {
  const node = el.firstChild;
  if (node) {
    if (node.nodeType !== TEXT) {
      throw new HydrationMismatch(`expected raw text in <${el.tagName.toLowerCase()}>, found ${describe(node)}`);
    }
    return node;
  }
  const text = document.createTextNode("");
  el.appendChild(text);
  return text;
}

/**
 * Adopt a **JSX-value hole** — a `{expr}` whose value is a JSX-value local (`const x =
 * <T/>`), server-rendered in place between the text-hole markers `<!--$-->…<!--/-->`
 * (docs/HYDRATION.md §3.1, 2.1e). Unlike {@link claimText} — which treats a node-valued
 * hole as *stray* server content, strips it, and lets `bindText` rebuild it fresh (a flash,
 * plus a rebuild cascade through any island the node contains) — this *adopts* the server
 * subtree in place: `adoptFn(inner)` claims it off a cursor seeded just after the opening
 * marker, advancing to the closing marker. A JSX-value local is a `const` bound to a literal,
 * so the hole never reactively re-renders — there is no build/swap arm, only the one-shot
 * adopt. Advances `cur` past `<!--/-->`. Throws {@link HydrationMismatch} on a wrong/absent
 * marker.
 */
export function hydrateHole(cur, adoptFn) {
  const start = cur.node;
  if (!start || start.nodeType !== COMMENT || start.data !== HOLE_START) {
    throw new HydrationMismatch(`expected a text-hole marker, found ${describe(start)}`);
  }
  const inner = { node: start.nextSibling };
  adoptFn(inner); // claims the JSX-value's subtree, advancing `inner` to the end marker
  const end = inner.node;
  if (!end || end.nodeType !== COMMENT || end.data !== HOLE_END) {
    throw new HydrationMismatch(`expected a text-hole end marker, found ${describe(end)}`);
  }
  cur.node = end.nextSibling;
}

/** Claim the `<!--[-->` marker that opens a server-rendered region (list or conditional),
 * advancing the cursor past it. Throws {@link HydrationMismatch} on a wrong/absent node. */
export function claimRegionStart(cur) {
  const n = cur.node;
  if (!n || n.nodeType !== COMMENT || n.data !== REGION_START) {
    throw new HydrationMismatch(`expected a region start marker, found ${describe(n)}`);
  }
  cur.node = n.nextSibling;
  return n;
}

/** Claim the `<!--]-->` marker that closes a region and return it — it becomes the
 * reconcile/swap anchor (`hydrateList`/`hydrateChild` insert later nodes before it).
 * Advances the cursor past it. Throws {@link HydrationMismatch} on a wrong/absent node. */
export function claimRegionEnd(cur) {
  const n = cur.node;
  if (!n || n.nodeType !== COMMENT || n.data !== REGION_END) {
    throw new HydrationMismatch(`expected a region end marker, found ${describe(n)}`);
  }
  cur.node = n.nextSibling;
  return n;
}

/** Step a component's own adopt walk past its `{children}` slot — claim the
 * `<!--c[-->`…`<!--c]-->` markers and skip the slotted nodes (the parent owns their
 * reactivity, wired separately by {@link hydrateSlot}), leaving them in place. Advances the
 * cursor past the closing marker. Throws {@link HydrationMismatch} on a missing start marker.
 *
 * Returns the slotted nodes. Adoption never captures light-DOM children the way a CSR build
 * does (they are already in place), but a JSX-value local's `build` fallback still closes over
 * the children local — so codegen seeds that binding from this return value, giving a later
 * reactive rebuild the real nodes to re-slot instead of a `ReferenceError`. */
export function skipSlot(cur) {
  const start = cur.node;
  const label = slotLabel(start, SLOT_START);
  if (label === null) {
    throw new HydrationMismatch(`expected a children-slot marker, found ${describe(start)}`);
  }
  // Match the close by label, counting depth: the slotted content may itself contain a
  // region from the *same* component (a recursive or forwarding chain), and it very often
  // contains regions from other components. Stopping at the first `<!--c]…-->` in sibling
  // order — as this did before — left the cursor short of the slot and the next claim
  // failed against the end marker (`expected <span>, found comment <!--c]-->`).
  const slotted = [];
  let depth = 0;
  let n = start.nextSibling;
  while (n) {
    if (slotLabel(n, SLOT_END) === label) {
      if (depth === 0) break;
      depth--;
    } else if (slotLabel(n, SLOT_START) === label) {
      depth++;
    }
    slotted.push(n);
    n = n.nextSibling;
  }
  cur.node = n ? n.nextSibling : null; // step past the `<!--c]…-->` end marker
  return slotted;
}

/**
 * The nodes sitting in `host`'s own `{children}` slot in the server DOM, or `null` when the
 * host has no slot markers. Non-destructive — the nodes stay where they are.
 *
 * This is the rescue path for a component that *can't* adopt (a view shape the hydrate
 * backend doesn't support yet, or an adopt walk that hit a mismatch and is recovering). Such
 * a component rebuilds via CSR, and its build captures `this.childNodes` as the call-site
 * children — but on a server-rendered host those children are the *rendered view*, not the
 * slotted content. Clearing first and capturing after (what the generated code used to do)
 * therefore didn't just rebuild the component, it **lost the page content inside it**. Pulling
 * the slot region out first gives the rebuild the real children to re-slot: still a flash,
 * but nothing disappears.
 */
export function slotChildren(host) {
  const start = findSlotStart(host);
  if (!start) return null;
  const label = slotLabel(start, SLOT_START);
  const nodes = [];
  let depth = 0;
  for (let n = start.nextSibling; n; n = n.nextSibling) {
    if (slotLabel(n, SLOT_END) === label) {
      if (depth === 0) break;
      depth--;
    } else if (slotLabel(n, SLOT_START) === label) {
      depth++;
    }
    nodes.push(n);
  }
  return nodes;
}

/**
 * Adopt a component's slotted children — the *parent's* JSX, server-rendered inside the
 * component host at its `{children}` slot. The parent owns their reactivity but the
 * component decides where they sit, so the parent locates the slot by its `<!--c[-->` marker
 * within `host` and adopts from the first slotted node via `adoptFn(cursor)`. Independent of
 * when the component upgrades: the markers are static server DOM and adoption only *wires*
 * (never moves) nodes, so it commutes with the component's own `skipSlot`. A missing marker
 * (a rebuilt component, or no children) is a no-op, unless the server marked the host: its
 * children start hidden, and the caller rebuilds ({@link HiddenContent}).
 */
export function hydrateSlot(host, adoptFn) {
  const start = findSlotStart(host);
  if (start) adoptFn({ node: start.nextSibling });
  else if (host.hasAttribute("data-afw-closed")) {
    throw new HiddenContent(`${describe(host)} starts without its children`);
  }
}

/**
 * The `<!--c[…-->` marker that belongs to `host` itself — the one labeled with its tag.
 *
 * Position alone can't identify it. A component renders chrome around its slot, and any
 * component nested in that chrome emits slot markers of its own that come *first* in tree
 * order (`<DocsLayout>` framed: `<Navbar>`'s slotted `<Link>`s precede the prose slot). And a
 * component that forwards `{children}` into another (`<Card>` → `<Link>{children}</Link>`)
 * emits its own marker *inside* that component's host, so "the first marker not nested in
 * another component" finds the wrong one too — that shape adopted the Card's children against
 * Link's region (`expected a children-slot marker, found <span>`) and lost them.
 *
 * Matching the label to `host.tagName` settles both. The only remaining ambiguity is a
 * component nested within itself (a recursive component that also takes children): the host's
 * own marker always precedes any same-tag marker inside its slot content, so first-in-tree-order
 * among label matches is correct — except for a same-tag host in the *chrome* before the slot,
 * which the "no intervening component host" preference still resolves.
 */
function findSlotStart(host) {
  const tag = host.tagName ? host.tagName.toLowerCase() : "";
  let fallback = null;
  const walker = document.createTreeWalker(host, 128 /* NodeFilter.SHOW_COMMENT */);
  let n;
  while ((n = walker.nextNode())) {
    const label = slotLabel(n, SLOT_START);
    // An **unlabeled** marker (`<!--c[-->`, empty label) comes from an older compiler that
    // predates the labeling. Treat it as matching any host and fall through to the positional
    // heuristic below, rather than matching nothing: this runtime can be installed alongside a
    // compiler that is a release behind (`@opentf/afw-cli` pins `@opentf/afw-compiler`), and a
    // strict comparison would make `hydrateSlot` a silent no-op for every component — every
    // slot's reactivity dead on first paint, with nothing logged. Skew should degrade to the
    // old behavior, not to a worse one.
    if (label === null || (label !== "" && label !== tag)) continue;
    if (fallback === null) fallback = n;
    let nested = false;
    for (let p = n.parentNode; p && p !== host; p = p.parentNode) {
      // A same-tag host inside the chrome would emit an identically labeled marker.
      if (p.nodeType === ELEMENT && p.tagName.includes("-")) {
        nested = true;
        break;
      }
    }
    if (!nested) return n;
  }
  return fallback;
}

/** A short human description of a node for mismatch messages. */
function describe(node) {
  if (!node) return "nothing";
  if (node.nodeType === ELEMENT) return `<${node.tagName.toLowerCase()}>`;
  if (node.nodeType === TEXT) return `text "${(node.data || "").slice(0, 20)}"`;
  if (node.nodeType === COMMENT) return `comment <!--${node.data}-->`;
  return `node(${node.nodeType})`;
}
