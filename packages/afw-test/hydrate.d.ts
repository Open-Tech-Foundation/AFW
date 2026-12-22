import type { RenderResult } from "./index.js";

/** A page's or layout's module: `import * as page from "./page.jsx"`. */
export type ViewModule<P extends object = any> = { default: (props: P) => unknown };

/** A component, or a page's module. */
export type HydrateTarget<P extends object = any> =
  | (CustomElementConstructor & { tag: string })
  | ((props: P) => Node)
  | ViewModule<P>;

export type HydrateResult<P extends object = any> = RenderResult<P> & {
  /** The HTML the server sent, before the browser adopted it. */
  serverHTML: string;
};

/**
 * Render on the server, then adopt that HTML in the browser, as a first page load does.
 * Throws when the server render fails, or when the browser could not adopt the HTML.
 * Compile the tests with the AFW plugin option `target: "test"`.
 */
export function hydrate<P extends object>(
  target: HydrateTarget<P>,
  props?: P,
  options?: { /** Layout modules around a page, outermost first. */ layouts?: ViewModule[] },
): HydrateResult<P>;
