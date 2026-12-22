// Built-in custom elements self-register on import. They're used in JSX as *tags*
// (`<Portal>` → `afw-internal-portal`), so their bindings are never referenced and a plain
// re-export would be tree-shaken away (the element never registers). Bare imports
// force the registration side effect to be retained.
import "./context.js";
import "./error-boundary.js";
import "./pending.js";
import "./portal.js";
import "./raw-html.js";
import "./code-block.js";

export * from "./dom.js";
export * from "./events.js";
export * from "./mount.js";
export * from "./hydrate.js";
export * from "./lifecycle.js";
export * from "./router.js";
export { href } from "./href.js";
export { defineSearch } from "./search.js";
export * from "./route-data.js";
export * from "./resource.js";
export { clearQueryCache, invalidate } from "./invalidate.js";
export { optimistic, setQueryData } from "./mutate.js";
export { ServerFunctionError, serverFunction } from "./server-function.js";
export * from "./context.js";
export { componentId } from "./id.js";
export * from "./error-boundary.js";
export * from "./pending.js";
export { enterPending, exitPending } from "./pending-scope.js";
export * from "./portal.js";
export * from "./raw-html.js";
export * from "./code-block.js";
export * from "./clipboard.js";
export { setTransition } from "./transition.js";
export { lazyComponent } from "./lazy.js";
