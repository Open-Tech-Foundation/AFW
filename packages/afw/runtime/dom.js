// Zero-VDOM DOM operations. CSR codegen emits calls into these helpers; they
// also back runtime-driven updates (reactive text/attributes). No virtual DOM,
// no diffing — just direct, fine-grained DOM writes wired to signals.

import { cssValue } from "../core/css.js";
import { DEV, warnOnce } from "../core/dev.js";
import { isSpreadAttr, isTrustedHtml } from "../core/html.js";
import { effect, scope, signal, __effectAt, __effectPlace, __tracking, untracked } from "../core/signals.js";
import { claimRegionEnd, claimRegionStart, HydrationMismatch, hydrationProps, isHydrating, runBuild } from "./hydrate.js";
import { transitionHooks as tx } from "./transition-hooks.js";

/** Distinguishes items that carry identity (objects) from interchangeable primitives. */
const hasIdentity = (v) => v !== null && (typeof v === "object" || typeof v === "function");

/** Counts lists so each keyless one warns at most once (see {@link warnKeylessDrift}). */
let listId = 0;

/**
 * Dev-only guard for the index-key fallback (SPEC §5.4.4: "if `key` is missing,
 * `_mapped` falls back to the array index").
 *
 * Index keying matches items by position, so it is only safe while positions are
 * stable. Splice an item out of the middle and every later item shifts up a slot:
 * the reconciler re-points each surviving node at its *neighbour's* data and
 * removes the node at the tail — so the DOM node destroyed is the last one, not
 * the spliced one. Bindings re-render, which hides this for text-only rows, but a
 * row's node identity is its state: focus, scroll offset, uncontrolled input
 * values, media playback, and any custom element's internals all follow the node
 * and so land on the wrong item.
 *
 * Rather than warn on every keyless list (noise: `["a","b"].map(...)` is fine
 * index-keyed forever), warn only once identity has *demonstrably* drifted — an
 * item object that was at one index is now at another. That is exactly the
 * reconcile where the fallback is about to do the wrong thing.
 */
function warnKeylessDrift(id, prevItems, items) {
  const prevIndexOf = new Map();
  for (let i = 0; i < prevItems.length; i++) {
    if (hasIdentity(prevItems[i])) prevIndexOf.set(prevItems[i], i);
  }
  for (let i = 0; i < items.length; i++) {
    const at = prevIndexOf.get(items[i]);
    if (at === undefined || at === i) continue;
    warnOnce(
      `keyless-list:${id}`,
      `A list rendered without \`key\` reordered: an item moved from index ${at} to ${i}.\n` +
        `Without a key, items are matched by position, so the DOM nodes stay put and only their ` +
        `data is re-pointed — per-node state (focus, scroll, inputs, component internals) now ` +
        `belongs to the wrong item, and the node removed is the last one rather than the one you ` +
        `removed.\nFix: give the item a stable key, e.g. \`items.map((item) => <li key={item.id}>…</li>)\`.`,
    );
    return;
  }
}

// Attribute names that must be assigned as JS properties (not setAttribute) for
// correct behavior. Mirrors the set the old runtime relied on (core/constants).
const AS_PROPERTY = new Set([
  "value",
  "checked",
  "selected",
  "disabled",
  "readOnly",
  "className",
  "htmlFor",
  "indeterminate",
]);

// Enumerated attributes: their value is a keyword string ("true"/"false"), not a
// boolean-attribute presence toggle. `draggable={true}` must become
// draggable="true" — draggable="" reads back as the default (false). ARIA states
// behave the same (aria-*="true"/"false").
const ENUMERATED = new Set(["draggable", "spellcheck", "contenteditable"]);

// Boolean properties every element has, whose attribute is a string. A list, not a look at
// `typeof el[name]`: reading a component's prop inside an effect would subscribe to it.
const BOOLEAN_PROPS = new Set(["autofocus", "draggable", "hidden", "inert", "spellcheck", "translate"]);

/**
 * Apply a `style` object to an element. Numbers get "px" appended unless the
 * property is unitless; CSS custom properties (`--foo`) go through setProperty;
 * nullish values clear the property. A string value is treated as raw cssText.
 */
export function applyStyle(el, value) {
  if (typeof value === "string") {
    el.style.cssText = value;
    return;
  }
  for (const key in value) {
    const v = value[key];
    if (key.startsWith("--")) {
      el.style.setProperty(key, v == null ? "" : String(v));
    } else if (v == null) {
      el.style[key] = "";
    } else {
      el.style[key] = cssValue(key, v);
    }
  }
}

/** Render a reactive value to its text form: null/undefined/false → "". */
export function toText(value) {
  return value == null || value === false ? "" : String(value);
}

/**
 * Compile a static subtree once, then stamp copies of it.
 *
 * CSR codegen hoists one `const t = template("<p …>…</p>")` per distinct static
 * subtree in a module and calls `t()` where it would otherwise have emitted a
 * `createElement` + `setAttribute` + `appendChild` for every node. Parsing happens
 * on the first call and `cloneNode(true)` — a single engine-side copy — on every
 * call, including the first.
 *
 * The parse is deferred rather than done at module scope so importing a compiled
 * module never touches `document`: the hydrate bundle is a browser artifact, but
 * module evaluation order is not something a runtime helper should depend on.
 *
 * The compiler only emits this for markup it has proven the HTML parser rebuilds
 * exactly as `createElement` would (`codegen::static_tree::template_html`) — a
 * template is *not* a general-purpose `innerHTML`, and passing it author markup
 * would reintroduce every reparenting rule that analysis exists to avoid.
 */
export function template(html) {
  let node;
  return () => {
    if (node === undefined) {
      const el = document.createElement("template");
      el.innerHTML = html;
      node = el.content.firstChild;
    }
    return node.cloneNode(true);
  };
}

/** Sentinel for "nothing written yet" — distinct from any real attribute value. */
const UNSET = Symbol("unset");

/** A value safe to compare by identity for write elision (no internal mutation). */
const isPrimitive = (v) =>
  v === null || (typeof v !== "object" && typeof v !== "function");

/**
 * clsx-style class normalization. Falsy entries are skipped; strings/numbers are
 * kept; arrays recurse; objects contribute the keys whose values are truthy. Lets
 * JSX write `class={["btn", active && "on", { lg: size === "lg" }]}`.
 */
export function clsx(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    const parts = [];
    for (const v of value) {
      const s = clsx(v);
      if (s) parts.push(s);
    }
    return parts.join(" ");
  }
  if (typeof value === "object") {
    const parts = [];
    for (const k in value) if (value[k]) parts.push(k);
    return parts.join(" ");
  }
  return "";
}

/** The value each `<select value={…}>` should show, by element: see {@link setSelectValue}. */
const selects = new WeakMap();

/** Select the options matching the wanted value; with none, what the browser picks itself. */
function applySelectValue(el, value) {
  const options = [...el.options];
  if (el.multiple) {
    const wanted = new Set((Array.isArray(value) ? value : value == null ? [] : [value]).map(String));
    for (const option of options) option.selected = wanted.has(option.value);
    return;
  }
  let index = value == null ? -1 : options.findIndex((option) => option.value === String(value));
  if (index < 0 && el.size <= 1) {
    index = options.findIndex((option) => !option.disabled && !option.closest("optgroup")?.disabled);
  }
  if (el.selectedIndex !== index) el.selectedIndex = index;
}

/**
 * Set a `<select>`'s value. A select can only show an option it has, and its options come
 * and go (a list, a slot, a request), so the value is kept and applied again when they
 * change. A choice the user made since is theirs: it stays until the value is next set.
 * `null`/`undefined` from the start leaves the select to its options' `selected`.
 */
function setSelectValue(el, value) {
  let state = selects.get(el);
  if (!state) {
    if (value == null) return;
    state = { value, chosen: false };
    selects.set(el, state);
    const onChoice = () => {
      state.chosen = el.multiple || state.value == null || el.value !== String(state.value);
    };
    // Capture: runs before the app's handler, whose new value then clears the flag.
    el.addEventListener("input", onChoice, true);
    el.addEventListener("change", onChoice, true);
    new MutationObserver(() => {
      if (!state.chosen) applySelectValue(el, state.value);
    }).observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["value", "disabled"] });
  }
  state.value = value;
  state.chosen = false;
  applySelectValue(el, value);
}

/**
 * Apply a single static prop/attribute. Handles `style` objects, `on*` event
 * handlers, property-backed attributes, and boolean/nullish removal; everything
 * else falls back to `setAttribute`.
 */
export function setAttr(el, name, value) {
  if (name === "style" && value && (typeof value === "object" || typeof value === "string")) {
    applyStyle(el, value);
    return;
  }
  if (name === "class" && value && typeof value === "object") {
    const c = clsx(value); // array/object form → a normalized class string
    if (c) el.setAttribute("class", c);
    else el.removeAttribute("class");
    return;
  }
  if (name.startsWith("on") && typeof value === "function") {
    name = name.toLowerCase();
    el[name] = isDomHandler(el, name) ? eventHandler(value) : value;
    return;
  }
  if (AS_PROPERTY.has(name)) {
    if (name === "value") {
      if (el.localName === "select") return setSelectValue(el, value);
      // An absent value is an empty field: assigning `undefined` would show that word.
      if (value === undefined && (el.localName === "input" || el.localName === "textarea")) value = "";
    }
    el[name] = value;
    return;
  }
  if (ENUMERATED.has(name) || name.startsWith("aria-")) {
    if (value == null) el.removeAttribute(name);
    else el.setAttribute(name, value === true ? "true" : value === false ? "false" : String(value));
    return;
  }
  if (value == null || value === false) {
    el.removeAttribute(name);
    return;
  }
  if (value === true) {
    el.setAttribute(name, "");
    return;
  }
  el.setAttribute(name, String(value));
}

/**
 * Apply a named prop to a *child component* element. Set it as a property when the
 * element exposes one (custom-element prop setters, `value`, `checked`, …) so rich
 * values (objects, signals) reach the component's setter; otherwise fall back to an
 * attribute so plain ones (`class`, `data-*`, `aria-*`) still land correctly. This
 * mirrors how JSX libraries target custom elements. If the element is not yet
 * upgraded `name in el` is false, so the value lands as an attribute and the
 * component picks it up from `getAttribute` when it upgrades.
 */
export function setProp(el, name, value) {
  // A component prop must land as a *property* (carrying the rich value), never a
  // stringified attribute. A server-parsed custom element that a parent's adopt walk
  // reaches while it is still inert — its own `customElements.define`-driven upgrade
  // hasn't run yet (synchronous upgrades fire in document order, so a parent upgrades
  // and runs this before its later-in-DOM children) — has no accessors, so `name in el`
  // is false. Falling back to `setAttr` would stringify an object to "[object Object]"
  // and, via `attributeChangedCallback`, clobber the child's payload-hydrated signal —
  // flipping conditional branches and desyncing the adopt walk. Force the pending upgrade
  // first so the property setter exists; it's a no-op for already-upgraded or non-custom
  // elements. (A client CSR build creates already-upgraded instances, so this never fires
  // there.)
  // A lazy component's placeholder keeps every prop for the component it loads.
  if (el.__afwLazy) return el.__afwLazy.set(name, value);
  if (
    !(name in el) &&
    el.tagName &&
    el.tagName.includes("-") &&
    typeof customElements !== "undefined" &&
    customElements.get(el.tagName.toLowerCase())
  ) {
    customElements.upgrade(el);
  }
  // A mounted component's `...rest` takes what it does not declare: written on the host, an
  // `id` or a `role` would be on the page twice, and the element `rest` is spread on would
  // keep the old value.
  if (el.__afwRest?.set(name, value)) return;
  // No value is no attribute: `el.title = undefined` would show that word.
  if (value == null && el.tagName?.includes("-") && name in HTMLElement.prototype && !name.startsWith("on") && !Object.hasOwn(el._props ?? {}, name)) {
    return setAttr(el, name, value);
  }
  // A string for one of those, unless the component declares it: `spellcheck="false"` would assign a
  // truthy string, and `hidden=""` (an attribute in `...rest`) a falsy one.
  if (typeof value === "string" && BOOLEAN_PROPS.has(name) && !Object.hasOwn(el._props ?? {}, name)) {
    el.setAttribute(name, value);
  } else if (name === "style" && !Object.hasOwn(el._props ?? {}, name)) {
    setAttr(el, name, value); // `el.style = { … }` is dropped: only a string assigns
  } else if (name in el) el[name] = isDomHandler(el, name) ? eventHandler(value) : value;
  else if (AS_PROPERTY.has(name) && el.tagName?.includes("-") && (value === null || typeof value !== "object")) {
    // A component that does not declare `value`/`checked`/`disabled`/… forwards it with
    // `...rest`, which takes the host's *attributes*: as an expando property it would
    // never reach the element the component renders (`<Trigger disabled>` that is not).
    if (value == null || value === false) el.removeAttribute(name);
    else el.setAttribute(name, value === true ? "" : String(value));
  } else setAttr(el, name, value);
}

/**
 * A handler for an `on<event>` property, which cancels the event when its function returns
 * `false`. `onclick={() => (open = false)}` does by accident, so the result is dropped:
 * `event.preventDefault()` is the way to cancel.
 */
export function eventHandler(fn) {
  if (typeof fn !== "function") return fn;
  return function (event) {
    fn.call(this, event);
  };
}

/** Whether `name` is the browser's own `on<event>` property here, not a component's callback prop. */
function isDomHandler(el, name) {
  return name.startsWith("on") && name in HTMLElement.prototype && !Object.hasOwn(el._props ?? {}, name);
}

/**
 * Bind an `on*` prop on a child component (`<Field onfocusout={…}/>`). A callback prop
 * the component declares, or a standard handler (`onclick`), is a property: assign it.
 * Anything else (`onfocusout`, a custom event) has no handler property — assigning one
 * would be an expando the browser never calls — so listen for the event on the host,
 * where it arrives by bubbling from the component's content.
 */
export function setHandler(el, name, fn) {
  if (el.__afwLazy) return el.__afwLazy.set(name, fn);
  // A server-parsed host not upgraded yet has no accessors; upgrade it first (see setProp).
  if (!(name in el) && el.tagName?.includes("-") && typeof customElements !== "undefined" && customElements.get(el.tagName.toLowerCase())) {
    customElements.upgrade(el);
  }
  if (name in el) el[name] = isDomHandler(el, name) ? eventHandler(fn) : fn;
  else if (typeof fn === "function") el.addEventListener(name.slice(2).toLowerCase(), fn);
}

/** The attributes a prop makes on an element, as strings: `true` is "", an absent value none. */
function attrsOf(name, value) {
  const scratch = document.createElement("div");
  if (name === "className") name = "class";
  if (AS_PROPERTY.has(name)) {
    if (value != null && value !== false) scratch.setAttribute(name, value === true ? "" : String(value));
  } else setAttr(scratch, name, value);
  return scratch.attributes;
}

/**
 * A component's `...rest`: what its caller passed beyond `exclude` (the named props and the
 * framework's own attributes), as attribute strings. It is an object to read and to spread,
 * and it stays current: `setProp` hands later values here instead of to the host, and each
 * key is a signal of its own, so only what reads it runs again.
 *
 * The attributes *move*: each is removed from the host as it is taken, so a forwarded
 * `role`, `id` or `aria-*` is not on two elements. The host keeps its styling `hook`
 * (`null` when `class` is a named prop). Called on every mount: the values stay with the
 * host, for one that is taken out and put back.
 */
export function restProps(host, exclude, hook) {
  const first = !host.__afwRest;
  const { values, write, view } = (host.__afwRest ??= createRest(host, exclude));
  for (const { name, value } of Array.from(host.attributes)) {
    if (exclude.includes(name)) continue;
    if (name !== "class") {
      host.removeAttribute(name);
      write(name, value);
      continue;
    }
    const own = value.split(/\s+/).filter((c) => c && c !== hook).join(" ");
    if (own) write(name, own);
    host.setAttribute("class", hook);
  }
  // The server keeps these props in the payload, not on the host. One on the host was set
  // by the parent since, and wins.
  const sent = first && (host.hasAttribute("data-h") || host.hasAttribute("data-hp")) && hydrationProps(host);
  for (const name in sent || {}) {
    if (name === "__afwFn" || name === "children" || name === "ref" || exclude.includes(name) || !isSpreadAttr(name, sent[name])) continue;
    for (const attr of attrsOf(name, sent[name])) if (!(attr.name in values) && !exclude.includes(attr.name)) write(attr.name, attr.value);
  }
  return view;
}

/** Reads a rest's plain values, subscribed to them all at once: a spread needs every one. */
const ALL = Symbol("afw.rest.all");

function createRest(host, exclude) {
  const values = {};
  let signals = null; // key → its signal, once something reads that key
  const version = signal(0); // bumped by every change
  const track = (key) => {
    let read = (signals ??= new Map()).get(key);
    if (!read) signals.set(key, (read = signal(values[key])));
    read.value;
  };
  let changes = 0;
  const write = (key, value) => {
    const had = Object.hasOwn(values, key);
    if (value === undefined ? !had : values[key] === value) return;
    if (value === undefined) delete values[key];
    else values[key] = value;
    const read = signals?.get(key);
    if (read) read.value = value;
    version.value = ++changes;
  };
  const view = new Proxy(values, {
    get(target, key) {
      if (key === ALL) {
        version.value;
        return target;
      }
      if (typeof key === "string") track(key);
      return target[key];
    },
    has(target, key) {
      if (typeof key === "string") track(key);
      return key in target;
    },
    ownKeys(target) {
      version.value;
      return Reflect.ownKeys(target);
    },
    set(_target, key, value) {
      write(key, value);
      return true;
    },
    deleteProperty(_target, key) {
      write(key, undefined);
      return true;
    },
  });
  /** Take a prop set on the host; `false` when it is not an attribute for `rest`. */
  const set = (name, value) => {
    if (typeof value === "function" || exclude.includes(name) || Object.hasOwn(host._props ?? {}, name)) return false;
    if (name === "textContent" || MARKUP_PROPS.has(name) || !isSpreadAttr(name, value)) return false;
    const key = name === "className" ? "class" : name.toLowerCase();
    if (exclude.includes(key)) return false;
    write(key, attrsOf(name, value).getNamedItem(key)?.value);
    return true;
  };
  return { values, write, view, set };
}

/**
 * The value of an attribute written *before* `{...rest}` on the same element: the rest's
 * while it has one, else the component's own (`fn`).
 */
export function restOr(el, rest, name, fn) {
  const key = name.toLowerCase();
  return key in rest ? flag(el, name, rest[key]) : fn();
}

/** A flag forwarded as an attribute's "" is on, as in server HTML; as a property it would be off. */
const flag = (el, name, value) => (value === "" && AS_PROPERTY.has(name) && typeof el[name] === "boolean" ? true : value);

/** Properties every element has that parse a string as HTML, or replace its prototype. */
const MARKUP_PROPS = new Set(["innerHTML", "outerHTML", "__proto__"]);

/**
 * Keep every key of the object `fn` returns on `el` (`<div {...obj}/>`, SPEC §5.5).
 * `asProps` sets element properties (for components) instead of attributes (for host
 * elements). When the object changes, only the keys that changed are applied: another
 * prop's change must not reset text typed into a field. Returns the effect disposer.
 *
 * The result is the source order's, as in the server's HTML: `own` names the attributes
 * the element's own bindings hold (those written after the spread, which win), a later
 * spread's keys win too, and a key that goes gives way to an earlier spread's value or to
 * `base`, the constants written before.
 *
 * The keys may come from data, so the ones that would turn it into markup or code are
 * skipped: see `isSpreadAttr` for a host element, `MARKUP_PROPS` for a component.
 */
export function bindSpread(el, fn, asProps, own = [], base = {}) {
  const spreads = (el.__afwSpreads ??= []);
  const at = spreads.length;
  let last = new Map();
  spreads.push(last);
  const apply = (key, value) => {
    if (asProps) spreadProp(el, key, value);
    else setAttr(el, key, flag(el, key, value));
  };
  return effect(() => {
    const given = fn();
    const obj = given?.[ALL] ?? given;
    const next = new Map();
    for (const key in obj) {
      const value = obj[key];
      if (asProps ? MARKUP_PROPS.has(key) && !Object.hasOwn(el._props ?? {}, key) : !isSpreadAttr(key, value)) {
        if (DEV) {
          warnOnce(`spread:${key}`, `A spread onto <${el.localName}> skipped the key ${JSON.stringify(key)}: it is not a safe attribute name, or it holds code or markup in a string.`);
        }
        continue;
      }
      if (!own.includes(key.toLowerCase())) next.set(key, value);
    }
    const before = last;
    spreads[at] = last = next;
    const covered = (key) => spreads.length > at + 1 && spreads.some((keys, i) => i > at && keys.has(key));
    for (const [key, value] of next) {
      if (before.has(key) && Object.is(before.get(key), value) && (isPrimitive(value) || typeof value === "function")) continue;
      if (!covered(key)) apply(key, value);
    }
    for (const key of before.keys()) {
      if (next.has(key) || covered(key)) continue;
      const earlier = spreads.slice(0, at).findLast((keys) => keys.has(key));
      const value = Object.hasOwn(base, key) ? base[key] : earlier?.get(key);
      if (value === undefined && !asProps) dropAttr(el, key);
      else apply(key, value);
    }
  });
}

/** Undo what `setAttr` did for a key that is gone. */
function dropAttr(el, name) {
  if (name.startsWith("on")) el[name.toLowerCase()] = null;
  else if (AS_PROPERTY.has(name) && typeof el[name] === "boolean") el[name] = false;
  else if (name === "value" && /^(input|textarea|select)$/.test(el.localName)) setAttr(el, name, undefined);
  else el.removeAttribute(name === "className" ? "class" : name === "htmlFor" ? "for" : name);
}

/**
 * One spread key on a component, as if it were written out (`setProp`). A key the component
 * does not declare must land as an attribute: its `...rest` is made of those, so as a
 * stray property a `class` or `name` never reached the element it renders, and hid the
 * `class` written after the spread. Rich data stays a property, never "[object Object]", and
 * so does a key that is not a safe attribute.
 */
function spreadProp(el, name, value) {
  const rich = typeof value === "function" || (value !== null && typeof value === "object" && name !== "class" && name !== "style");
  if (el.__afwLazy || name in el || (!rich && isSpreadAttr(name, value))) setProp(el, name, value);
  else el[name] = value;
}

/**
 * Wire a text node to a reactive expression. Primitive values update the text in
 * place; a DOM node (or array of them) — e.g. JSX stored as a value, `{iconMap[k]}`
 * — is inserted before the text node, which stays as a stable anchor. Returns the
 * effect disposer so the caller (component lifecycle) can stop updates.
 */
export function bindText(node, fn) {
  let inserted = [];
  let lastText; // undefined sentinel — toText() never returns undefined
  let lastNodeValue; // the node/array/marker currently rendered, for the re-run check
  // Hydration: server content left in a node-valued hole (see `claimText`). `adoptable`
  // marks `inserted` as untouched server nodes a hydratable value may still adopt.
  let serverNodes = node.__afwServerNodes ?? null;
  if (serverNodes) delete node.__afwServerNodes;
  let adoptable = false;
  const removeInserted = () => {
    for (const n of inserted) if (n.parentNode) n.parentNode.removeChild(n);
    inserted = [];
  };
  return effect(() => {
    const value = fn();

    if (serverNodes) {
      const server = serverNodes;
      serverNodes = null;
      inserted = server;
      adoptable = true;
      // The server's `{ __html }` stand-in describes exactly these nodes: keep them.
      if (isTrustedHtml(value)) {
        lastText = undefined;
        lastNodeValue = value;
        return;
      }
    }
    // A hydratable JSX value adopts the server nodes still in place instead of
    // rebuilding them — on the first run, or when the parent supplies it after the
    // child already kept the server's stand-in.
    if (adoptable && isHydratable(value) && isHydrating()) {
      adoptable = false;
      try {
        const adopted = value.adopt({ node: inserted[0] ?? null }, inserted);
        inserted = adopted == null ? [] : Array.isArray(adopted) ? adopted : [adopted];
        markDynamic(inserted);
        lastText = undefined;
        lastNodeValue = value;
        return;
      } catch (error) {
        if (!(error instanceof HydrationMismatch)) throw error;
        // Fall through: rebuild below, which removes the server nodes first.
      }
    }
    adoptable = false;

    // A server `{__html}` marker (see `isTrustedHtml`) renders as the nodes it describes —
    // and it is immutable, so re-running with the same marker keeps what is already there
    // instead of re-parsing it (which would tear down and re-upgrade any island inside).
    if (isTrustedHtml(value) && value === lastNodeValue) return;

    // Primitive text: the common case. Skip the write when the rendered string
    // is unchanged (a shared dependency can re-run this effect with the same
    // result), so unchanged text nodes don't churn.
    if (!(value instanceof Node) && !Array.isArray(value) && !isTrustedHtml(value) && !isHydratable(value)) {
      const text = toText(value);
      // Development: an adopted text hole whose server text differs from the client's
      // first value. The client's value wins (it is the live state), but say so — the
      // server and client rendered from different data.
      if (DEV && node.__afwServerText !== undefined) {
        const served = node.__afwServerText;
        delete node.__afwServerText;
        if (served !== text) {
          warnOnce(
            "hydration-text",
            `hydration: the server rendered ${JSON.stringify(served.slice(0, 60))} where the client renders ${JSON.stringify(text.slice(0, 60))}; the client's text is shown. The server and the client rendered from different data (a value read only in the browser, a clock, or stale loader data). Further text mismatches on this page are not reported.`,
          );
        }
      }
      if (text === lastText) return;
      lastText = text;
      lastNodeValue = undefined;
      removeInserted();
      node.data = text;
      return;
    }

    // Node / array / marker value (e.g. JSX stored as a value): insert before the stable
    // text anchor. Reset the text memo so a later primitive value re-applies.
    lastText = undefined;
    lastNodeValue = value;
    removeInserted();
    node.data = "";
    const parent = node.parentNode;
    if (parent) insertValue(parent, value);
    markDynamic(inserted);
  });

  function insertValue(parent, value) {
    if (Array.isArray(value)) {
      for (const item of value) insertValue(parent, item);
      return;
    }
    const place = () => {
      for (const n of toNodes(value)) {
        parent.insertBefore(n, node);
        inserted.push(n);
      }
    };
    // Built here, not served: during hydration its components must build too, or they
    // would try to adopt the children they were just given.
    if (isHydratable(value)) runBuild(place);
    else place();
  }
}

/**
 * Wire an element attribute/prop to a reactive expression. Returns the disposer.
 *
 * No-op writes are elided for primitive values: when the expression recomputes
 * to the same primitive it last wrote, the DOM write is skipped. This matters
 * when many elements share one dependency — e.g. a keyed list where every row's
 * `class={selected === row.id ? "danger" : ""}` subscribes to a single
 * `selected` signal. Changing it re-runs every row's effect, but only the two
 * rows whose class actually changes should touch the DOM; the rest would
 * otherwise call `setAttribute` with an unchanged value and trigger needless
 * style invalidation. Object values (style/class objects, spreads) may have
 * mutated internally, so they are always re-applied.
 */
export function bindAttr(el, name, fn) {
  let last = UNSET;
  return effect(() => {
    const value = fn();
    if (isPrimitive(value) && Object.is(value, last)) return;
    last = value;
    setAttr(el, name, value);
  });
}

/*
 * `isTrustedHtml`: the server's stand-in for a JSX value.
 *
 * A JSX value the server can't hand over as a DOM node (a component prop whose value is
 * an element, `<Tabs tabs={[{ content: <CodeBlock/> }]} />`, or JSX embedded in a list's
 * data) is rendered to its HTML and crosses to the client inside the hydration payload as
 * this marker — `ssgText` splices it raw on the server, and the client has to do the same
 * or it would stringify to `[object Object]` in the middle of the page. Data shaped like
 * one (`{ "__html": … }` from an API) is not marked, and renders as text.
 */

/** Parse a trusted server-rendered HTML string into the nodes it describes. */
const HYDRATABLE = Symbol.for("afw.hydratable");

/**
 * A JSX value from the hydrate build: `build()` creates fresh nodes (client render),
 * `adopt(cursor)` claims the server-rendered nodes in place and wires their bindings.
 * A hole that receives one during hydration adopts; any other time it builds.
 */
export function hydratableNode(build, adopt) {
  return Object.freeze({ [HYDRATABLE]: true, build, adopt });
}

/**
 * A component's light-DOM children read as a value (`content: props.children`) during
 * hydration. The server rendered them inside the receiving hole, so `adopt` keeps
 * whatever nodes it is handed there, and `build` returns those same nodes for a later
 * render. Before adoption there is nothing to show.
 */
export function adoptedChildren() {
  let kept = [];
  return hydratableNode(() => kept, (_cursor, nodes) => (kept = nodes));
}

/** Is this a {@link hydratableNode} value? */
export function isHydratable(value) {
  return value != null && typeof value === "object" && value[HYDRATABLE] === true;
}

function htmlToNodes(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  return [...tpl.content.childNodes];
}

/**
 * Put `node` before `ref` in `parent` (at the end when `ref` is null). A node that is
 * already in the document moves with `moveBefore()` where the browser has it, so it keeps
 * its state: focus, a playing video, an iframe's page, running animations. Anything else
 * (a new node, a detached parent, an older browser) is inserted as before.
 */
export function moveNode(parent, node, ref = null) {
  if (typeof parent.moveBefore === "function" && node.isConnected && parent.isConnected) {
    try {
      parent.moveBefore(node, ref);
      return;
    } catch {
      // A move the browser refuses (across documents, an ancestor into itself): insert.
    }
  }
  parent.insertBefore(node, ref);
}

/** Flatten a reactive child value into DOM nodes: nodes pass through, arrays
 * recurse, nullish/booleans render nothing, `{__html}` markers are parsed back into
 * the nodes the server rendered, and primitives become text nodes. */
export function toNodes(value) {
  if (value == null || typeof value === "boolean") return [];
  if (Array.isArray(value)) {
    const out = [];
    for (const v of value) for (const n of toNodes(v)) out.push(n);
    return out;
  }
  if (value instanceof Node) return [value];
  if (isTrustedHtml(value)) return htmlToNodes(value.__html);
  if (isHydratable(value)) return toNodes(value.build());
  return [document.createTextNode(String(value))];
}

/**
 * Wire a dynamic child region (conditional/element-valued holes like
 * `{cond && <p/>}` or `{cond ? <a/> : <b/>}`) to a reactive expression. The
 * region is delimited by `anchor` (a comment); on every change the previous
 * nodes are replaced with the new ones, inserted just before the anchor.
 * Returns the effect disposer.
 *
 * `conds` are the region's conditions (the tests of its `? :` / `&&` chain), which the
 * compiler passes as separate thunks; `fn(values)` then reads their results from
 * `values` instead of re-evaluating them. The branch is rebuilt only when a condition's
 * result changes: `{items.length === 0 ? <Empty/> : <ul>…</ul>}` keeps the same `<ul>`
 * (its rows, typed text, focus and child state) when an item is added. Without `conds`
 * (older codegen) the region rebuilds on every change to what `fn` reads.
 */
export function bindChild(anchor, fn, conds) {
  return childEffect(anchor, fn, [], false, null, fn, conds ? watchConds(conds) : null);
}

/**
 * Hydrate a server-rendered conditional / dynamic-node region (docs/HYDRATION.md §3.1,
 * 2.1b). The cursor `cur` is at the `<!--[-->` marker; between it and `<!--]-->` sits the
 * one branch the server rendered (or nothing). `adoptFn(cur)` evaluates the same branch
 * expression with *adopt* calls — only the taken branch's builder runs, claiming its nodes
 * off the shared cursor — so the adopted nodes become the region's initial content with no
 * rebuild. `buildFn()` is the CSR version (build calls) the effect swaps to when a later
 * reactive change selects a different branch. The closing `<!--]-->` is the swap anchor.
 * Returns the effect disposer.
 *
 * `depsFn()` is the same branch expression with **every branch replaced by `null`**. The
 * region effect has to run something on first paint to subscribe to the deps it should react
 * to — the *condition* — but running the real `buildFn` there constructs a whole subtree only
 * to discard it, and when a branch re-slots the component's `{children}`, `appendChild`
 * **moves** those live server nodes into the throwaway tree, silently emptying the slot (the
 * `<Card>` → `<Link>{children}</Link>` shape lost its children this way). Evaluating the
 * condition with null branches subscribes to exactly the same reads without building anything;
 * reactivity *inside* a branch is wired by that branch's own bindText/bindAttr effects, so it
 * is not a dependency of this region. Older codegen passes no `depsFn` — fall back to `buildFn`.
 */
export function hydrateChild(cur, adoptFn, buildFn, depsFn, conds) {
  claimRegionStart(cur);
  const first = cur.node;
  // With `conds` (see `bindChild`) every closure reads the conditions' results from the
  // values passed in. They are watched from before the adoption, so a change reaches the
  // region ahead of the adopted bindings inside it.
  const watch = conds ? watchConds(conds) : null;
  // Adopt inside a scope so the adopted branch owns its bindings' effects; the
  // region disposes it when a reactive change swaps the branch out.
  const adoptedScope = scope(() => {
    let value = adoptFn(cur, watch?.values);
    // JSX a helper made (`{cond ? <a/> : item(x)}`): it is the whole region's content, so
    // it claims the served nodes up to the region's end.
    if (isHydratable(value)) {
      const served = [];
      let depth = 0;
      let end = cur.node;
      for (; end; end = end.nextSibling) {
        if (end.nodeType === 8 && end.data === "[") depth++;
        else if (end.nodeType === 8 && end.data === "]" && depth-- === 0) break;
        served.push(end);
      }
      value = value.adopt(cur, served);
      cur.node = end;
    }
    // A branch that adopts a region of its own — `{keys ? keys.map(…) : children}`, a list —
    // returns no node, but it claimed every node up to the cursor. Those are the branch's:
    // without them the first swap would leave the served items beside the new ones.
    // They are a range (see `regionNodes`): items the list adds later land inside it.
    if (value == null && cur.node !== first) return claimedNodes(first, cur);
    // A branch that evaluates to text — `{count && <b/>}` with `count` 0, or
    // `{ok ? <b/> : "none"}` — was written by the server as a text node in the region:
    // claim it rather than build a second one beside it.
    const primitive = typeof value === "string" || typeof value === "number" || typeof value === "bigint";
    if (primitive && cur.node?.nodeType === 3) {
      const text = cur.node;
      cur.node = text.nextSibling;
      return [text];
    }
    return toNodes(value);
  });
  const anchor = claimRegionEnd(cur);
  // Seed with the adopted nodes and skip the first effect run's DOM write: the branch is
  // already in place; from the second run on it swaps normally.
  return childEffect(anchor, buildFn, adoptedScope.result, true, adoptedScope, depsFn || buildFn, watch);
}

/** The nodes an adopted branch claimed, from `first` up to the cursor, as a range. */
export function claimedNodes(first, cur) {
  const claimed = [];
  for (let n = first; n && n !== cur.node; n = n.nextSibling) claimed.push(n);
  if (claimed.length) first.__afwRangeEnd = claimed[claimed.length - 1];
  return claimed;
}

/**
 * A branch's nodes, with each fragment opened up: a branch that renders a list
 * (`{cond ? items.map(…) : x}`) hands back a fragment, which empties into the page on
 * insert — so a later swap would find nothing to remove and leave the old items behind.
 * A fragment's content becomes a range: a leading comment the region owns (the list
 * never touches it), marked with the fragment's last node, so the swap removes
 * everything between them, including items the list added after the branch was built.
 */
function regionNodes(nodes) {
  if (!nodes.some((n) => n.nodeType === 11)) return nodes;
  const out = [];
  for (const n of nodes) {
    if (n.nodeType !== 11) out.push(n);
    else if (n.firstChild) {
      const start = document.createComment("");
      start.__afwRangeEnd = n.lastChild;
      n.insertBefore(start, n.firstChild);
      out.push(...n.childNodes);
    }
  }
  return out;
}

/** The nodes a region currently owns: each range is re-read from its start comment
 * up to its end, so nodes inserted inside it since are included. */
function ownedNodes(nodes) {
  if (!nodes.some((n) => n.__afwRangeEnd)) return nodes;
  const out = [];
  const seen = new Set();
  for (const n of nodes) {
    if (seen.has(n)) continue;
    if (!n.__afwRangeEnd) {
      out.push(n);
      continue;
    }
    for (let m = n; m; m = m.nextSibling) {
      out.push(m);
      seen.add(m);
      if (m === n.__afwRangeEnd) break;
    }
  }
  return out;
}

/**
 * Mark nodes a region can replace or put back later: it reads something reactive. The
 * router swaps a page inside a kept layout in place, which is safe only where no region
 * still holds the old page's nodes (see `slotOf` in router.js).
 */
function markDynamic(nodes, dynamic = __tracking()) {
  if (dynamic) for (const n of nodes) n.__afwDynamic = true;
}

/**
 * Hand a region's teardown to the scope being built, if any, as well as to the caller: a
 * region nested in a branch or list item is collected by no one else, and its effects
 * would outlive the branch. An effect that reads nothing never re-runs, so its cleanup
 * runs exactly once, on dispose.
 */
function owned(dispose) {
  return effect(() => dispose);
}

/**
 * Track a region's conditions. `values` holds their results; `start(fn)` runs `fn(values)`
 * now and again whenever a result changes. Each thunk gets the results before it, which
 * guard a nested condition (`!rows ? a : rows.length ? b : c`).
 */
function watchConds(conds) {
  let values = null;
  let onChange = null;
  let dynamic = false;
  const dispose = effect(() => {
    const next = [];
    for (const cond of conds) next.push(cond(next));
    dynamic = __tracking();
    if (values && next.every((v, i) => Object.is(v, values[i]))) return;
    values = next;
    if (onChange) onChange(next);
  });
  return {
    get values() { return values; },
    get dynamic() { return dynamic; },
    start(fn) {
      onChange = fn;
      fn(values);
    },
    dispose,
  };
}

/** The child-region effect shared by {@link bindChild} (empty seed, no skip) and
 * {@link hydrateChild} (seeded with adopted nodes, first DOM write skipped). On each run
 * the previous nodes are replaced with the new ones, inserted before `anchor`; the
 * previous branch's scope is disposed so its bindings' effects don't outlive it.
 *
 * With `watch` (see {@link watchConds}), the branch gets an effect of its own, replaced
 * when a condition's result changes and left alone otherwise. It calls `fn(values)`, so it
 * reacts only to what the branch itself reads (a text branch like `{ok ? name : <b/>}`
 * still updates with `name`). */
function childEffect(anchor, fn, current, skipFirst, currentScope = null, firstFn = fn, watch = null) {
  let first = skipFirst;
  // The region's first DOM write; enter transitions skip it unless they opt in.
  // A hydrated region's first write is a later swap, never initial.
  let initial = !skipFirst;
  const write = (produce, firstProduce) => {
    // Build in a scope: the branch's nested bindings (text/attr/list effects)
    // belong to this run and are disposed when the branch is replaced.
    // On a hydration first run this evaluates `firstFn` — the condition with null
    // branches — which subscribes the region without constructing (or stealing) DOM.
    // After it, whatever is made is new, also while the rest of the page still hydrates:
    // its components must build, not look for served content of their own.
    const built = scope(() => (first ? toNodes(firstProduce()) : runBuild(() => toNodes(produce()))));
    if (first) {
      first = false;
      // Hydration first run subscribes the region effect only; anything the discarded
      // run did create must not stay live alongside the adopted branch.
      built.dispose();
      markDynamic(current, watch?.dynamic || __tracking());
      return; // keep the adopted DOM on first paint
    }
    const next = regionNodes(built.result);
    markDynamic(next, watch?.dynamic || __tracking());
    const host = anchor.parentNode;
    // A node with an exit transition stays in place, inert, and removes itself
    // when its animation ends (`tx.leave` returns true).
    const gone = ownedNodes(current).filter((n) => n.parentNode === host && !(tx.leave && tx.leave(n)));
    if (gone.length === 1) gone[0].remove();
    else if (gone.length > 1) {
      // Kept together, out of the document: regions inside them still find their place, and
      // a page a layout hides (`{open && children}`) comes back whole.
      const aside = document.createDocumentFragment();
      for (const n of gone) aside.appendChild(n);
    }
    if (host) runBuild(() => next.forEach((n) => host.insertBefore(n, anchor)));
    if (tx.enter && host) for (const n of next) tx.enter(n, initial);
    initial = false;
    if (currentScope) currentScope.dispose();
    currentScope = built;
    current = next;
  };
  if (!watch) {
    const disposeEffect = effect(() => write(fn, firstFn));
    return owned(() => {
      disposeEffect();
      if (currentScope) currentScope.dispose();
    });
  }
  let disposeBranch = null;
  watch.start((values) => {
    if (disposeBranch) disposeBranch();
    // A branch that throws while it is first built still needs its disposer, or the
    // failed effect would stay subscribed and write into the region later.
    let building = true;
    let failed = false;
    let failure;
    disposeBranch = effect(() => {
      try {
        write(() => fn(values), () => firstFn(values));
      } catch (error) {
        if (!building) throw error;
        failed = true;
        failure = error;
      }
    });
    building = false;
    if (failed) throw failure;
  });
  return owned(() => {
    watch.dispose();
    if (disposeBranch) disposeBranch();
    if (currentScope) currentScope.dispose();
  });
}

/**
 * Render a keyed list (`array.map(...)`, SPEC §5.4.4) into `parent`, reconciling
 * by key on every change to `sourceFn`'s dependencies.
 *
 * - `sourceFn()` returns the current array (plain data).
 * - `renderItem(itemSignal, index)` builds a node for a new item; the item's
 *   value is a signal so per-item bindings update fine-grained on data changes.
 * - `keyFn(item, index)` returns a stable key; falls back to `index` when omitted.
 * - `liveIndex`: `renderItem` reads the index as a signal, which follows a keyed item to
 *   its new place. The compiler asks for it only when an item uses its index.
 *
 * Returns the effect disposer (stops reconciliation; used by component cleanup).
 */
export function bindList(parent, sourceFn, renderItem, keyFn, liveIndex = false) {
  const anchor = document.createComment("");
  parent.appendChild(anchor);
  return reconcileList(anchor, sourceFn, renderItem, keyFn, liveIndex, new Map(), [], __effectPlace());
}

/**
 * Hydrate a server-rendered list region (docs/HYDRATION.md §3.1/2.1). The cursor `cur` is
 * positioned at the `<!--[-->` marker; the region holds one root node per item, then
 * `<!--]-->`. Adopts each item's server node via `adoptItem(cur, itemSignal, index)`
 * (claiming off the shared cursor, which advances to the next item), seeds the reconcile
 * cache with the adopted `{sig, node}` pairs, then wires the *same* keyed-reconcile effect
 * `bindList` uses — so a later data change builds/moves/removes with no first-paint flash.
 * The closing `<!--]-->` becomes the reconcile anchor. Returns the effect disposer.
 */
export function hydrateList(cur, sourceFn, adoptItem, renderItem, keyFn, liveIndex = false) {
  claimRegionStart(cur);
  // Ahead of the adopted rows' own bindings, as in a list built here: on a change the list
  // first drops the rows that go and gives the others their new item and index.
  const place = __effectPlace();
  // Untracked: the list's own effect, below, reads the source again and follows it.
  const data = untracked(sourceFn);
  const items = Array.isArray(data) ? data : [];
  const cache = new Map();
  const prevKeys = [];
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const key = keyFn ? untracked(() => keyFn(item, index)) : index;
    const sig = signal(item);
    // Adopt inside a scope so the item owns its bindings' effects; eviction
    // disposes them (same ownership as CSR-built items in reconcileList).
    const at = liveIndex ? signal(index) : index;
    const s = scope(() => adoptItem(cur, sig, at)); // claims one item subtree off `cur`
    const entry = listEntry(sig, s.result, s.dispose);
    if (liveIndex) entry.at = at;
    cache.set(key, entry);
    prevKeys.push(key);
  }
  const anchor = claimRegionEnd(cur);
  // The seeded effect's first run re-reads the same data: every key hits the cache, so it
  // subscribes for future updates without mutating the already-correct adopted DOM.
  return reconcileList(anchor, sourceFn, renderItem, keyFn, liveIndex, cache, prevKeys, place);
}

/**
 * The keyed-reconcile effect shared by {@link bindList} (empty seed) and
 * {@link hydrateList} (seeded from adopted nodes). `anchor` is the trailing comment new
 * items are inserted before; `cache` (key → `{sig, node}`) and `prevKeys` (keys in DOM
 * order) carry reconciliation state across runs; `place` is the effect's in the flush
 * order. Returns the effect disposer.
 */
function reconcileList(anchor, sourceFn, renderItem, keyFn, liveIndex, cache, prevKeys, place) {
  // Dev-only state for the keyless-drift guard: the previous run's items, so a
  // reorder can be spotted by identity.
  const id = DEV && !keyFn ? listId++ : -1;
  let prevItems = [];
  // The first run renders the list's initial items; enter transitions skip them
  // unless they opt in. A hydrated list adopts its first items, so none are new.
  let initial = true;
  const disposeEffect = __effectAt(place, () => {
    const data = sourceFn();
    const items = Array.isArray(data) ? data : [];
    if (DEV && !keyFn) {
      warnKeylessDrift(id, prevItems, items);
      prevItems = items;
    }
    const next = new Map();
    const nodes = new Array(items.length);
    const newKeys = new Array(items.length);
    // For each new position, the node's index in the *previous* order, or -1 if
    // it is newly created. Drives the LIS-based minimal move below.
    const prevIndex = new Array(items.length);

    const prevPos = new Map();
    for (let i = 0; i < prevKeys.length; i++) prevPos.set(prevKeys[i], i);

    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      const key = keyFn ? keyFn(item, index) : index;
      let entry = cache.get(key);
      if (entry) {
        cache.delete(key);
        entry.sig.value = item; // fine-grained per-item update (no-op if unchanged)
        if (liveIndex) entry.at.value = index;
        prevIndex[index] = prevPos.has(key) ? prevPos.get(key) : -1;
      } else {
        const sig = signal(item);
        // Build inside a scope: the item owns its bindings' effects, so
        // evicting it detaches them from shared signals (e.g. a selection
        // signal every row's class reads). Without this every discarded row
        // leaves a zombie effect that all later writes keep re-running.
        // An added item is new, never served: its components build, also while the rest
        // of the page still hydrates (`runBuild`, here and where it is placed).
        const at = liveIndex ? signal(index) : index;
        const s = scope(() => runBuild(() => renderItem(sig, at)));
        entry = listEntry(sig, s.result, s.dispose);
        if (liveIndex) entry.at = at;
        prevIndex[index] = -1;
      }
      next.set(key, entry);
      newKeys[index] = key;
      nodes[index] = entryNodes(entry);
    }

    // Remove nodes whose keys disappeared, and dispose their bindings.
    for (const entry of cache.values()) {
      if (entry.dispose) entry.dispose();
      for (const node of entryNodes(entry)) {
        if (node.parentNode && !(tx.leave && tx.leave(node))) node.parentNode.removeChild(node);
      }
    }
    cache = next;
    prevKeys = newKeys;

    // Minimal-move placement. Nodes whose previous indices form the longest
    // increasing subsequence are already in relative order and stay put; only
    // the rest (and newly created nodes) are inserted. A 2-row swap moves 2
    // nodes, not the ~n nodes a naive "fix every wrong nextSibling" pass would
    // cascade into. Walk back to front so each insertion's reference node is
    // already in its final position.
    const keep = longestIncreasingRun(prevIndex);
    const host = anchor.parentNode;
    if (!host) return; // anchor detached (list torn down) — nothing to place
    // Each item is the nodes it rendered: one element, or a fragment's children.
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (keep.has(i)) continue;
      const ref = i + 1 < nodes.length ? nodes[i + 1][0] : anchor;
      const item = nodes[i];
      if (item[item.length - 1].nextSibling === ref && item.every((n, j) => j === 0 || n.previousSibling === item[j - 1])) continue;
      if (prevIndex[i] === -1) runBuild(() => item.forEach((n) => moveNode(host, n, ref)));
      else for (const n of item) moveNode(host, n, ref);
    }
    if (tx.enter) {
      for (let i = 0; i < nodes.length; i++) if (prevIndex[i] === -1) for (const n of nodes[i]) tx.enter(n, initial);
    }
    initial = false;
  });
  return owned(() => {
    disposeEffect();
    for (const entry of cache.values()) {
      if (entry.dispose) entry.dispose();
    }
    cache.clear();
  });
}

/**
 * A list item's reconcile entry. One node stays itself. Several (a fragment item, or an
 * adopted `{ start, end }` region) are bracketed by two marker comments, and the item is
 * whatever lies between them now: a conditional inside the item that swaps its branch
 * keeps the new nodes inside the range, so moving or removing the item takes them along.
 */
function listEntry(sig, result, dispose) {
  if (result != null && result.nodeType === 11) {
    const start = document.createComment("");
    const end = document.createComment("");
    result.insertBefore(start, result.firstChild);
    result.appendChild(end);
    return { sig, start, end, dispose };
  }
  if (result != null && result.start && result.end) return { sig, start: result.start, end: result.end, dispose };
  return { sig, node: result, dispose };
}

/** The nodes `entry` occupies now: its marker range, or its single node. */
function entryNodes(entry) {
  if (!entry.start) return (entry.nodes ??= itemNodes(entry.node));
  const out = [];
  for (let n = entry.start; n; n = n.nextSibling) {
    out.push(n);
    if (n === entry.end) break;
  }
  return out;
}

/**
 * The nodes a list item occupies, taken when it is built (a fragment empties itself into
 * the DOM on insertion, so its children are recorded first). An item that renders nothing
 * holds an empty comment, so it still has a place for its neighbours to be ordered against.
 */
function itemNodes(result) {
  if (result != null && result.nodeType === 11) {
    const children = [...result.childNodes];
    return children.length ? children : [document.createComment("")];
  }
  if (result instanceof Node) return [result];
  const built = toNodes(result);
  return built.length ? built : [document.createComment("")];
}

/**
 * Indices `i` of `seq` whose values form a longest strictly-increasing
 * subsequence (patience sorting, O(n log n)). Entries equal to -1 (new nodes)
 * are excluded — they always need insertion. Returned as a Set for O(1) lookup
 * during placement; these are the nodes that can stay where they are.
 */
function longestIncreasingRun(seq) {
  const piles = []; // piles[k] = index of the smallest tail of a length-(k+1) run
  const prev = new Array(seq.length).fill(-1);
  for (let i = 0; i < seq.length; i++) {
    const v = seq[i];
    if (v < 0) continue; // new node — never part of the stable run
    let lo = 0;
    let hi = piles.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seq[piles[mid]] < v) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = piles[lo - 1];
    piles[lo] = i;
  }
  const keep = new Set();
  let k = piles.length ? piles[piles.length - 1] : -1;
  while (k >= 0) {
    keep.add(k);
    k = prev[k];
  }
  return keep;
}
