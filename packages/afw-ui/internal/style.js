// A component's own inline style next to the one the app gives it, as text or as an object.

const kebab = (name) => (name.startsWith("--") ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));
const UNITLESS = /^(--.*|opacity|order|flex.*|z-index|font-weight|line-height|scale|zoom|orphans|widows|aspect-ratio|column-count|grid-.*)$/;

const css = (style) => {
  if (!style) return "";
  if (typeof style === "string") return style.trim().replace(/;$/, "");
  return Object.entries(style)
    .filter(([, v]) => v !== null && v !== undefined && v !== false && v !== "")
    .map(([name, v]) => [kebab(name), v])
    .map(([name, v]) => `${name}:${typeof v === "number" && v !== 0 && !UNITLESS.test(name) ? `${v}px` : v}`)
    .join(";");
};

/** The styles as one `style` attribute, a later one winning; `undefined` when there are none. */
export const styles = (...all) => all.map(css).filter(Boolean).join(";") || undefined;

/** A length prop: a number is pixels. */
export const length = (v) => (typeof v === "number" ? `${v}px` : v);
