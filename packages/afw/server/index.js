// Server entry for SSG: the string-building helpers the compiler emits, the
// render/route API, and the built-in component SSG renderers (registered on
// import). Imported as "@opentf/afw/server".

export * from "./ssg-runtime.js";
export * from "../core/signals.js";
export * from "../core/reactive.js";
export * from "../core/errors.js";
export * from "../core/route.js";
export * from "../core/context.js";
export * from "../runtime/lifecycle.js";
export { resource } from "../runtime/resource.js";
export { clearQueryCache, invalidate } from "../runtime/invalidate.js";
export { optimistic, setQueryData } from "../runtime/mutate.js";
export { ServerFunctionError, serverFunction } from "../runtime/server-function.js";
export { copyText, copyWithFeedback } from "../runtime/clipboard.js";
export { Link, ContextProvider, Portal, ErrorBoundary, Pending, RawHtml, CodeFence, lazyComponent } from "./builtins.js";
export * from "./head.js";
export * from "./render.js";
// Share registration and request-scoped route state without loading Custom Elements.
// Server builds resolve a page's `@opentf/afw` imports here, so the client APIs a
// page may call or reference must exist too: `setLocale`/`setRouteState` write the
// request's route state, `navigate` is a no-op without a mounted app.
export {
  registerRoutes, router, matchRoute, configureI18n, i18nLocales,
  resolveLocale, localizePath, shouldInterceptNav,
  setLocale, setRouteState, setRouteToc, navigate, prefetch, clientRoute, isClientRoute,
} from "../runtime/router.js";
export { href } from "../runtime/href.js";
export { defineSearch } from "../runtime/search.js";
export { isHydrating } from "../runtime/hydrate.js";
export { emit } from "../runtime/events.js";
export * from "./api.js";
export { createMiddleware } from "./middleware.js";
export { isFilePath } from "../runtime/route-match.js";
export * from "./cookies.js";
export { cors } from "./cors.js";
export { createPageCache, revalidatePath } from "./page-cache.js";
export { redirect } from "./redirect.js";
export { notFoundResponse } from "./not-found.js";
export * from "./loader.js";
export { ValidationError, action, createServerFunctions, query, serverFunctionKind } from "./server-functions.js";
import "./builtins.js";
