/** Escape text content for HTML. */
export function escapeHtml(s) {
  return String(s).replace(/[&<>]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"));
}

/** Escape an attribute value. */
export function escapeAttr(s) {
  return String(s).replace(/[&"]/g, (c) => (c === "&" ? "&amp;" : "&quot;"));
}

const ATTR_NAME = /^[A-Za-z_:][-\w:.]*$/;

/**
 * May a spread (`<div {...data}>`) write the key `name` as an attribute? The keys can come
 * from data, so a name that would end the attribute (`x><script>`) is refused, and so is
 * a handler in a string (`{ "onclick": "…" }`), which the browser would run as code. The
 * server and the browser share the rule, so both render the same attributes.
 */
export const isSpreadAttr = (name, value) =>
  ATTR_NAME.test(name) && (typeof value === "function" || !/^on/i.test(name));

/**
 * Markup the compiler rendered: a JSX value on the server, where there is no DOM node to
 * hand over. A hole inserts it as HTML, so it must not be forgeable from data: an API
 * answer or a database row can hold `{ "__html": "<img onerror=…>" }`, but never a symbol.
 */
const HTML = Symbol.for("afw.html");

/** Mark `html`, a string the compiler rendered, as markup. */
export const trustedHtml = (html) => ({ [HTML]: true, __html: html });

/** {@link trustedHtml} rendered when it is first read, then kept. */
export function lazyTrustedHtml(render) {
  let html;
  return { [HTML]: true, get __html() { return (html ??= render()); } };
}

/** Is `value` markup from {@link trustedHtml}, not data that looks like it? */
export const isTrustedHtml = (value) => value !== null && typeof value === "object" && value[HTML] === true;

// Props cross to the browser as JSON, which has no symbols. Markup is written under a
// reserved key, and a data key that starts with it gets a "$" more, taken off on reading.
const WIRE = "__afwHtml";

const renameKeys = (object, rename) => Object.fromEntries(Object.entries(object).map(([k, v]) => [rename(k), v]));

/** `JSON.stringify` for hydration props: markup stays markup, data stays data. */
export function stringifyProps(value) {
  return JSON.stringify(value, (_key, v) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return v;
    if (isTrustedHtml(v)) return { [WIRE]: String(v.__html) };
    if (!Object.keys(v).some((k) => k.startsWith(WIRE))) return v;
    return renameKeys(v, (k) => (k.startsWith(WIRE) ? `${k}$` : k));
  });
}

/** Read what {@link stringifyProps} wrote. */
export function parseProps(json) {
  if (!json.includes(WIRE)) return JSON.parse(json);
  return JSON.parse(json, (_key, v) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return v;
    if (Object.hasOwn(v, WIRE)) return trustedHtml(v[WIRE]);
    if (!Object.keys(v).some((k) => k.startsWith(WIRE))) return v;
    return renameKeys(v, (k) => (k.startsWith(WIRE) ? k.slice(0, -1) : k));
  });
}
