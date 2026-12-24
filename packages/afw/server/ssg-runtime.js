//! SSG runtime helpers — the string-building primitives the SSG codegen emits
//! (ARCHITECTURE.md §6). No DOM: these run in plain Bun/Node at build time and
//! return HTML strings. Component output is composed via a tag→renderer registry,
//! mirroring how CSR composes by Custom Element tag.

import { cssValue } from "../core/css.js";
import { reportError } from "../core/errors.js";
import { isSpreadAttr, escapeAttr, escapeHtml, isTrustedHtml, lazyTrustedHtml, stringifyProps, trustedHtml } from "../core/html.js";
export { escapeAttr, escapeHtml } from "../core/html.js";

import { getRenderContext } from "../core/render-context.js";

const VOID = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr",
]);

const registry = {};

/**
 * Register a component's SSG renderer under its Custom Element tag. Returns the
 * renderer so a caller can attach the optional `hostClass` / `hostAttrs` hooks.
 */
export function defineSSG(tag, render) {
  registry[tag] = render;
  return render;
}

/** Whether a component compiled for the server is registered under `tag`. */
export function hasServerRenderer(tag) {
  return Object.hasOwn(registry, tag);
}

// A component that throws serves an empty host, which the client then renders. The error is
// reported, or collected for a test to fail on.
let _renderFailures = null;

/** A component's renderer threw: report it, and render nothing. */
export function ssgRenderFailed(component, error) {
  if (_renderFailures) _renderFailures.push({ component, error });
  else reportError(error, { phase: "server-render", component, route: getRenderContext()?.route?.pathname });
  return "";
}

/** Run `render`, returning its HTML and the components that threw meanwhile. */
export function collectRenderFailures(render) {
  const outer = _renderFailures;
  const failures = (_renderFailures = []);
  try {
    return { html: render(), failures };
  } finally {
    _renderFailures = outer;
  }
}

// ── hydration props collector (compiler-driven data hydration) ────────────────
// The lossy path is passing rich props through string attributes. Instead, each
// server-rendered island gets a `data-h` id and its JSON-safe props are recorded into a
// single payload the shell embeds as `<script type="application/json">`. At upgrade the
// client component initializes its prop *signals* from those real JS values (objects,
// arrays, numbers) — not from `getAttribute` — so islands resume with correct data, with
// no flash and no dependence on a parent walk re-applying props. `renderRoute` brackets a
// render with `beginHydrationCollect()` / `endHydrationCollect()`.
let _collect = null;

function hydrationCollector() {
  const context = getRenderContext();
  return context ? context.hydration : _collect;
}

function setHydrationCollector(value) {
  const context = getRenderContext();
  if (context) context.hydration = value;
  else _collect = value;
}

/** Start collecting per-island hydration props for one render. */
export function beginHydrationCollect() {
  setHydrationCollector([]);
}

/**
 * Finish collecting and return the payload as a JSON string ("" when nothing needs
 * hydration). `<` is escaped so a prop value can never break out of the surrounding
 * `<script>` (a `</script>` / `<!--` injection).
 */
export function endHydrationCollect() {
  const data = hydrationCollector();
  setHydrationCollector(null);
  if (!data || data.length === 0) return "";
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Record an island's JSON-safe props, returning its hydration id — or `null` when not
 * collecting, or when nothing serializes. A JSON round-trip drops functions (event
 * callbacks are client-only — applied by the parent walk, invisible so no flash),
 * `undefined`, and anything cyclic/DOM/signal-shaped, so only plain data crosses.
 */
function collectHydrationProps(props) {
  const collector = hydrationCollector();
  if (!collector) return null;
  const safe = jsonSafeProps(props);
  if (!safe) return null;
  const id = collector.length;
  collector.push(safe);
  return id;
}

/** Is `value` a function, or data with one inside? Call it on what has serialized: it has no
 * cycles. What brings its own JSON form (a Date) crosses in that form. */
function holdsFunction(value) {
  if (typeof value === "function") return true;
  if (value === null || typeof value !== "object" || isTrustedHtml(value) || typeof value.toJSON === "function") return false;
  return Object.values(value).some(holdsFunction);
}

/** A component's props with everything the payload can't carry dropped, or `null` when
 * nothing is left to send. A JSON round-trip drops functions, `undefined`, and anything
 * cyclic/DOM/signal-shaped. */
function jsonSafeProps(props) {
  if (props == null || typeof props !== "object") return null;
  let safe;
  try {
    safe = JSON.parse(stringifyProps(props)); // wire form: `parseProps` reads it back
  } catch {
    return null; // cyclic / non-serializable → client falls back to attributes/defaults
  }
  // Function props (callbacks, render props) are named instead: the client component
  // waits for its parent to set them before it adopts (`awaitHydrationProps`). So is a prop
  // with a function inside (`columns={[{ cell: (row) => … }]}`): the copy sent would lack it.
  const fns = Object.keys(props).filter((key) => holdsFunction(props[key]));
  if (fns.length) {
    safe = { ...(safe && typeof safe === "object" ? safe : {}) };
    for (const name of fns) delete safe[name];
    safe.__afwFn = fns;
  }
  if (!safe || typeof safe !== "object" || Object.keys(safe).length === 0) return null;
  return safe;
}

/**
 * An island's props as an inline `data-hp` attribute — the fallback for one rendered
 * *outside* a route render.
 *
 * A JSX value held in module-level data (`export const tabs = [{ content: <CodeBlock/> }]`,
 * the MDX idiom) is rendered when the module is imported, before any `beginHydrationCollect`
 * bracket, so there is no payload to record its props in and no `data-h` id to key them by.
 * The markup is then spliced into whatever page reads it (see `ssgText`) and re-parsed on
 * the client, where the island would upgrade with no props at all and blank its own
 * content. Carrying the props on the host keeps that markup self-contained: it hydrates
 * correctly wherever it ends up, at the cost of a few bytes on those hosts only.
 */
function inlineHydrationProps(props) {
  const safe = jsonSafeProps(props);
  if (!safe) return "";
  return JSON.stringify(safe).replace(/[&"<]/g, (c) => (c === "&" ? "&amp;" : c === '"' ? "&quot;" : "&lt;"));
}

/** clsx-style class normalization (mirrors runtime/dom.js). */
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

/** Serialize a style value (string passthrough, or object → `prop:val;`). */
export function styleString(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  let s = "";
  for (const k in value) {
    const v = value[k];
    if (v == null) continue;
    const prop = k.startsWith("--") ? k : k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
    s += `${prop}:${k.startsWith("--") ? v : cssValue(k, v)};`;
  }
  return s;
}

/** Render one attribute: ` name="value"`, ` name` (true), or "" (null/false). */
export function attr(name, value) {
  // Absent is absent before any normalizing: `class={undefined}` must not serve `class=""`,
  // which the client (setAttr) never writes. An array/object class that resolves to nothing
  // is absent too, as on the client.
  if (value == null || value === false) return "";
  if (name === "class") {
    const raw = value;
    value = clsx(value);
    if (value === "" && typeof raw === "object") return "";
  } else if (name === "style") value = styleString(value);
  if (value === true) return ` ${name}`;
  return ` ${name}="${escapeAttr(String(value))}"`;
}

/**
 * The dynamic attributes of an element that carries a spread (`<div {...rest} class="x">`).
 * `entries` lists, in source order, `[name, value]` pairs for named attributes and plain
 * objects for spreads. A later entry overrides an earlier one with the same name, which is
 * the order the client's `spread`/`setAttribute` calls apply them in. A served tag can't
 * repeat an attribute (the parser keeps the first one), so the merge has to happen here.
 * Event handlers and functions have no HTML form and are left to the client. A spread's keys
 * may come from data: see `isSpreadAttr` for the ones it skips.
 */
export function ssgAttrs(entries) {
  return writeAttrs(mergeAttrs(entries));
}

function mergeAttrs(entries) {
  const merged = new Map();
  for (const entry of entries) {
    if (Array.isArray(entry)) merged.set(entry[0], entry[1]);
    else if (entry && typeof entry === "object") {
      for (const k in entry) if (isSpreadAttr(k, entry[k])) merged.set(k, entry[k]);
    }
  }
  return merged;
}

function writeAttrs(merged) {
  let s = "";
  for (const [name, value] of merged) {
    if (name === "ref" || name === "children" || typeof value === "function") continue;
    s += attr(name, value);
  }
  return s;
}

/**
 * A `<select>` or `<textarea>` that has, or may have (a spread), a `value`. HTML has no such
 * attribute for either: the value is the selected option, or the text inside. `children`
 * renders the content; `entries` are as in {@link ssgAttrs}.
 */
export function ssgControl(tag, entries, children) {
  const attrs = mergeAttrs(entries);
  const value = attrs.get("value");
  attrs.delete("value");
  const multiple = attrs.get("multiple");
  let inner = children();
  if (value != null && tag === "select") {
    inner = selectOption(inner, value, multiple != null && multiple !== false);
  } else if (value != null) {
    inner = escapeHtml(value);
    // The parser drops a newline right after the tag, so write one for it to drop.
    if (inner.startsWith("\n")) inner = `\n${inner}`;
  }
  return `<${tag}${writeAttrs(attrs)}>${inner}</${tag}>`;
}

// A tag, with quoted attribute values taken whole (they may hold `<` and `>`).
const TAG = /<(\/?)([a-z][^\s>/]*)((?:"[^"]*"|[^">])*)>/gi;
const ATTR = /\s+([^\s=]+)(?:="([^"]*)")?/g;

/**
 * Put `selected` on the options in `html` (markup this file rendered) that match `value`.
 * The value decides alone, as in the browser, so any other `selected` is taken off.
 */
function selectOption(html, value, multiple) {
  const values = (Array.isArray(value) && multiple ? value : [value]).map(String);
  const asAttr = new Set(values.map(escapeAttr));
  const asText = new Set(values.map((v) => escapeHtml(v).trim().replace(/\s+/g, " ")));
  let done = false;
  return html.replace(TAG, (whole, close, name, attrs, at) => {
    if (close || name.toLowerCase() !== "option") return whole;
    let bare = "";
    let own;
    for (const [text, key, quoted = ""] of attrs.matchAll(ATTR)) {
      if (key === "value") own = quoted;
      if (key !== "selected") bare += text;
    }
    let match;
    if (own !== undefined) match = asAttr.has(own);
    else {
      // Without a `value`, an option's value is its text.
      const start = at + whole.length;
      const end = html.indexOf("</option", start);
      const text = html.slice(start, end < 0 ? undefined : end).replace(/<!--.*?-->|<[^>]*>/gs, "");
      match = asText.has(text.trim().replace(/\s+/g, " "));
    }
    if (!match || (done && !multiple)) return `<${name}${bare}>`;
    done = true;
    return `<${name}${bare} selected>`;
  });
}

// Tags that close an open `<p>` (the HTML parser's "close a p element" list). Mirrors
// `CLOSES_P` in the compiler's static_tree.rs.
const CLOSES_P = /<(address|article|aside|blockquote|center|details|dialog|dir|div|dl|dd|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hgroup|hr|li|listing|main|menu|nav|ol|p|plaintext|pre|search|section|summary|table|ul|xmp)[\s/>]/i;
const warnedParagraphs = new Set();

/** The first tag in a paragraph's inner HTML that would close the `<p>`, or null. */
export function paragraphBlockTag(html) {
  const m = CLOSES_P.exec(html);
  return m ? m[1].toLowerCase() : null;
}

/**
 * The inner HTML of a `<p>` holding components (`names`, e.g. "<Badge>"), returned
 * unchanged. If a component's markup put a block element in it, the browser will close
 * the paragraph early and hydration rebuilds it (`hydrateParagraph`), so say so once per
 * page and paragraph, with the fix.
 */
export function ssgParagraph(html, names) {
  const tag = paragraphBlockTag(html);
  if (tag) {
    const page = getRenderContext()?.route?.pathname ?? "";
    const key = `${page}\0${names}\0${tag}`;
    if (!warnedParagraphs.has(key)) {
      warnedParagraphs.add(key);
      console.warn(
        `⚠ ${names} renders a <${tag}> inside a paragraph${page ? ` on ${page}` : ""}. ` +
          "The browser moves it out of the <p>, so that paragraph is rebuilt on load. " +
          "Put the component on its own line, or render inline markup (<span>) from it.",
      );
    }
  }
  return html;
}

/**
 * A dynamic hole's value → HTML: markup the compiler rendered (`ssgHtml`) raw, else
 * escaped text — an object in the data that merely has an `__html` key included. An
 * array (`{[<a/>, <b/>]}` or `{[1, 2, 3]}`) renders each item concatenated with no
 * separator — mirroring CSR's `toNodes`/`bindText`, where an array value inserts one
 * node per item. Without this an array would stringify to `[object Object]` (JSX) or
 * a comma-joined string, diverging from the hydrated client render.
 */
export function ssgText(v) {
  if (v == null || v === false || v === true) return "";
  if (Array.isArray(v)) return v.map(ssgText).join("");
  if (isTrustedHtml(v)) return v.__html;
  return escapeHtml(String(v));
}

/**
 * A dynamic hole inside a **raw text** element (`<script>`, `<style>`): written verbatim.
 *
 * The tokenizer does not parse markup — or character references — in there, so escaping
 * would be served literally (`a &gt; b` in a stylesheet is the entity, not `>`), and the
 * CSR path, which puts the value in the element's text node, doesn't escape either. The
 * one sequence that must not survive is the element's own closing tag: `</script` inside
 * the value would end the element early and spill the rest into the document. It is
 * written as `<\/script`, which the tokenizer no longer recognizes as an end tag and
 * which JavaScript reads back identically inside the string literal such a sequence
 * almost always sits in. `<textarea>`/`<title>` are *escapable* raw text — they resolve
 * character references — so their holes go through `ssgText` instead.
 */
export function ssgRawText(v) {
  if (v == null || v === false || v === true) return "";
  if (Array.isArray(v)) return v.map(ssgRawText).join("");
  return String(v).replace(/<\/(script|style|textarea|title|xmp|iframe|noembed|noframes)/gi, "<\\/$1");
}

/** A component's slot children as HTML: the call site's thunk, rendered here (in scope). */
export function ssgSlot(children) {
  return typeof children === "function" ? children() : (children ?? "");
}

/** A JSX value on the server: the markup it rendered to (compiler-emitted). */
export const ssgHtml = trustedHtml;

/** `children` read as a value: the slot's markup, rendered where it is first used. */
export const ssgChildren = (children) => lazyTrustedHtml(() => ssgSlot(children));

/** Render an array.map list to concatenated HTML. */
export function ssgList(arr, fn) {
  return (Array.isArray(arr) ? arr : []).map(fn).join("");
}

/**
 * Render a child component `<tag>inner</tag>` via the registry. Props are passed to
 * the renderer (which decides where they land — declared props become properties /
 * forward into the view), so the host tag carries no reflected attributes — exactly
 * as CSR composes a component (props go through `setProp`, declared ones as
 * properties, not host attributes). Avoids duplicating e.g. `class` on both the
 * host and the element the component renders.
 */
export function ssgComponent(tag, props, children) {
  const render = registry[tag];
  // Slot children arrive as a thunk, so they render where they are placed. A
  // `<ContextProvider>` renders them with its value in scope; a compiled component
  // (`lazyChildren`) renders them at its `{children}` slot (`ssgSlot`), inside any
  // provider it wraps them in; any other renderer gets them as plain HTML.
  if (typeof children === "function") {
    if (tag === "afw-internal-context-provider") children = ssgProvide(props?.context, props?.value, children);
    else if (!render?.lazyChildren) children = children();
  }
  // Children a render leaves out (`{open && <div>{children}</div>}`, closed) are not in the
  // HTML, so the browser cannot adopt them: the mark makes the caller build them instead
  // (`hydrateSlot`).
  let leftOut = false;
  if (render?.placesChildren && typeof children === "function") {
    const slot = children;
    leftOut = true;
    children = () => {
      leftOut = false;
      return slot();
    };
  }
  let inner;
  // The `$id()` frame for this host: its base is allocated on the body's first
  // `componentId` call, and stamped on the host below.
  const frame = { uid: null };
  idFrames.push(frame);
  try {
    inner = render ? render(props || {}, children ?? "") : (children ?? "");
  } catch (error) {
    inner = ssgRenderFailed(tag, error); // fail soft (client renders/handles it)
  } finally {
    idFrames.pop();
  }
  // Stamp the stable styling hook on the host (mirrors CSR's `classList.add`) so
  // tag-hashed components are still styleable by a readable class name, plus the
  // hydration id (`data-h`) keying this island's rich props in the payload (if any).
  const cls = render && render.hostClass;
  const sent = render?.keepsMarkup ? null : props;
  const id = collectHydrationProps(sent);
  let attrs = cls ? ` class="${cls}"` : "";
  // A renderer may need an attribute on the *host* to be present in the served HTML,
  // before any script runs — see `afw-internal-context-provider`, whose subtree is
  // resolved by `closest()` at custom-element upgrade time.
  if (render && render.hostAttrs) attrs += render.hostAttrs(props || {}) || "";
  // The host's `$id()` base, read back by the client's `componentId` when it adopts.
  if (frame.uid != null) attrs += ` data-afw-uid="${frame.uid}"`;
  if (leftOut) attrs += " data-afw-closed";
  if (id != null) {
    attrs += ` data-h="${id}"`;
  } else {
    // Rendered outside a route render (module-level JSX-as-value): carry the props on
    // the host itself so the markup hydrates wherever it is spliced in.
    const inline = inlineHydrationProps(sent);
    if (inline) attrs += ` data-hp="${inline}"`;
  }
  return `<${tag}${attrs}>${inner}</${tag}>`;
}

/*
 * `$id()` on the server (SPEC §3.6). Rendering is synchronous, so the components
 * being rendered are a stack of frames (`ssgComponent`). The n-th `$id()` of a body
 * is `afw-<base>-<n>`, where the base is allocated once per host and stamped on it as
 * `data-afw-uid`. Bases count per request (`s<n>`, on the render context) during a
 * route render, and per process (`m<n>`) otherwise — an SSG build without a render
 * context, or JSX held in module-level data rendered at import and reused across
 * requests, which must never repeat a request's ids. Client bases are `c<n>`.
 */
const idFrames = [];
let processIdSeq = 0;

function nextIdBase() {
  const context = getRenderContext();
  if (context) {
    const n = context.idSeq ?? 0;
    context.idSeq = n + 1;
    return `s${n}`;
  }
  return `m${processIdSeq++}`;
}

/** The `n`-th `$id()` of the component being rendered (compiler-emitted). */
export function componentId(n) {
  const frame = idFrames[idFrames.length - 1];
  if (!frame) return `afw-${nextIdBase()}-${n}`;
  frame.uid ??= nextIdBase();
  return `afw-${frame.uid}-${n}`;
}

/*
 * Context on the server. A page renders synchronously to a string, so the providers
 * enclosing the component being rendered are a stack: `<ContextProvider>` pushes while
 * its children render, and `$context` reads the nearest entry for its context.
 */
const providers = [];

/** Render `children()` with `context` provided as `value`. */
export function ssgProvide(context, value, children) {
  if (!context) return children();
  providers.push([context, value]);
  try {
    return children();
  } finally {
    providers.pop();
  }
}

/** `$context(context)` on the server: the nearest provided value, else the default. */
export function ssgContext(context) {
  for (let i = providers.length - 1; i >= 0; i--) {
    if (providers[i][0] === context) return { value: providers[i][1] };
  }
  return context.fallback;
}

export { VOID };
