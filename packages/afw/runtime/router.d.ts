import type { CurrentParams, NavigateTarget } from "./href.js";

/** Whether the client router should intercept link clicks (SPA) vs. let the browser
 *  do a full navigation (MPA). Read by `<Link>`. */
export function shouldInterceptNav(): boolean;
/** Register the app's locales (called by `mountApp({ i18n })`). */
export function configureI18n(cfg: any): void;
/** The configured locales + default, or null when i18n isn't enabled. */
export function i18nLocales(): any;
/**
 * Split a leading non-default locale segment off `pathname`, returning the active
 * `locale` and the locale-agnostic `path` to match against the route table. When
 * i18n is off, or the first segment isn't a configured non-default locale, the
 * path passes through unchanged with the default (or null) locale.
 */
export function resolveLocale(pathname: any): {
    locale: any;
    path: any;
};
/**
 * Prefix `path` with `locale` (bare for the default locale). Any locale already on
 * `path` is replaced. Used by `<Link>` and programmatic navigation to keep links
 * in the active locale. Pass-through when i18n is off.
 */
export function localizePath(path: any, locale?: any): any;
/**
 * Set the active locale directly, without navigating. The reactive `router.locale`
 * updates and any `t()`/formatter bindings re-render fine-grained. Intended for
 * previews, tests, and programmatic control — in a routed app the locale is derived
 * from the URL prefix (docs/I18N.md §2), so navigation is the normal path.
 */
export function setLocale(locale: any): void;
/**
 * Register routes from a `{ path: entry }` map. Each `entry` is either a module
 * namespace (eager) or a `() => import(...)` loader (lazy, code-split) — both
 * resolve to a default-export factory at navigation time. `layout.jsx` files
 * register as layouts (wrapping nested pages), `404.jsx` as the fallback.
 */
export function registerRoutes(modules: any): void;
/**
 * Register which route *patterns* (`"/todos"`, `"/items/[id]"`) have a server
 * loader (docs/DATA.md) — the toolchain discovers `loader.{js,ts}` files and
 * passes the list via `mountApp({ loaders })`. `navigate` only fetches
 * `<path>/__data.json` for routes in this set; `matchRoute` returns the same
 * pattern string, so membership is a plain Set lookup.
 */
export function registerLoaderRoutes(paths: any): void;
/** Set the reactive `router.data` directly (server render and tests). */
export function setRouteData(data: any): void;
/** Layout entries that wrap `route`, outermost (root) first. */
export function layoutChain(route: any): any[];
/** The folders of the layouts wrapping `route`, outermost first (aligned with `layoutChain`). */
export function layoutFolders(route: string | null): string[];
/** Does the layout at `folder` wrap `route`? */
export function layoutWraps(folder: string, route: string | null): boolean;
/** The `error.jsx` for an error: the page's nearest, or for a broken layout the nearest above it. */
export function routeErrorSite(route: string | null, brokenLayout?: string | null): { entry: unknown };
/** The nearest `loading.jsx` / `error.jsx` entry for `route`: its folder, then each parent. */
export function nearestRouteFile(table: Record<string, unknown>, route: string | null): unknown;
/** How long a navigation waits before showing `loading.jsx` (milliseconds). */
export const LOADING_DELAY: number;
/** Props an `error.jsx` receives. */
export interface RouteErrorProps {
  /** What failed. After a server render, `status` is set and the message is generic in production. */
  error: Error & { status?: number };
  /** Load the page again: rerun its loader and rebuild it. */
  retry: () => void;
  params: Record<string, string | string[]>;
  query: Record<string, string>;
}
/** Props a `loading.jsx` receives. */
export interface RouteLoadingProps {
  params: Record<string, string | string[]>;
  query: Record<string, string>;
}
/** Resolve a route entry (module namespace or lazy loader) to its factory. */
export function resolveFactory(entry: any): Promise<any>;
/**
 * Build the DOM node for a matched route: the page factory wrapped by its layout
 * chain (most-specific inward, root outermost). Returns the outermost `node` plus
 * the ordered `nodes` list (page → … → root) so callers can run lifecycle on each.
 * Each factory owns a reactive scope, disposed with its node on navigation.
 */
export function buildRouteNode(match: any, query?: {}, options?: { error?: unknown; loadingShown?: boolean }): Promise<{
    node: any;
    nodes: any[];
    modules: any[];
    region: any;
}>;
/**
 * Adopt a matched route's server-rendered DOM (docs/HYDRATION.md §3.4, 2.1c) — the hydrate
 * analogue of {@link buildRouteNode}. One cursor threads the whole layout chain: the
 * outermost layout adopts at the container, and each layout hands that cursor to the next at
 * its `{children}` slot (`props.children` is a thunk that claims the nested route's subtree
 * and advances the cursor), down to the page. Returns `{ nodes }` (page → … → root) for
 * lifecycle, or `null` if the page or any layout isn't adoptable (no `hydrateAt` export) — the
 * caller then falls back to a clean CSR build. A thrown `HydrationMismatch` propagates up,
 * disposing each layer's partial wiring on the way (each `hydrateAt` has its own guard).
 */
export function hydrateRouteNode(match: any, query: any, rootEl: any, options?: { error?: unknown }): Promise<{
    nodes: any[];
} | null>;
/** Resolve a route entry (lazy loader or module namespace) to its module. */
export function resolveModule(entry: any): Promise<any>;
/**
 * Set the reactive route state directly (no history/render). Used by server render
 * so a page reading `router.pathname`/`params`/`query` resolves to the route being
 * pre-rendered. The client uses `navigate` instead.
 */
export function setRouteToc(pageModule: any): void;
export function setRouteState({ pathname, search, params, locale, data }?: {
    locale?: string | null;
    data?: unknown;
    pathname?: string | undefined;
    search?: string | undefined;
    params?: {} | undefined;
}): void;
/**
 * Match `pathname` against the registered routes, resolving `[param]` segments. A
 * leading non-default locale segment is stripped first (the route table is
 * locale-agnostic; see `resolveLocale`).
 */
export function matchRoute(pathname: any): {
    entry: any;
    params: any;
    route: string;
} | null;
/**
 * Navigate to `path`. Runs an optional route guard, fetches the route's loader
 * data when it has any (docs/DATA.md — fetch *then* commit, like the guard),
 * swaps the rendered page (tearing down the previous one's lifecycle), and
 * updates window.history.
 */
export function navigate(path: NavigateTarget, replace?: boolean, isPop?: boolean, hydrate?: boolean): Promise<void>;
/** Warm a route: load its page and layout chunks and its loader data, reused by the navigation. */
export function prefetch(path: Extract<NavigateTarget, string>): void;
/** Reload the current page's loader data into `router.data`. */
export function refreshRouteData(): Promise<void>;
export function refreshHotRoute(factory: any): Promise<void>;
/**
 * Bootstrap the application: register routes, wire history, and render the page
 * for the current URL.
 *
 * @param {Object} opts
 * @param {Object} opts.pages  `{ path: module }` route map (from the dev server).
 * @param {Element} [opts.target]  the app root (defaults to `#app`).
 * @param {Function} [opts.guard]  optional `(to, tools) => …` route guard.
 * @param {"spa"|"mpa"} [opts.nav]  navigation mode (default "spa"); "mpa" disables
 *   client-side link interception so every navigation is a full page load.
 * @param {string[]} [opts.loaders]  route patterns that have a server loader
 *   (docs/DATA.md) — navigation fetches `<path>/__data.json` for these.
 */
export function mountApp({ pages, target, guard: g, i18n, nav, loaders, viewTransitions }?: {
    i18n?: { locales: string[]; defaultLocale?: string };
    pages: Object;
    target?: Element | undefined;
    guard?: Function | undefined;
    nav?: "spa" | "mpa" | undefined;
    loaders?: string[] | undefined;
    /**
     * Run client navigations inside `document.startViewTransition()`. Skipped on the
     * first paint, with `prefers-reduced-motion: reduce`, and where unsupported. Default false.
     */
    viewTransitions?: boolean | undefined;
}): Promise<void>;
export namespace routes {
    let pages: {};
    let layouts: {};
    let loading: {};
    let errors: {};
    let notFound: null;
    let loaderRoutes: Set<any>;
}
export namespace router {
    const pathname: any;
    const searchParams: any;
    const query: {
        [k: string]: any;
    };
    const params: CurrentParams;
    const locale: any;
    const data: any;
    /** The current page's headings (MDX `export const toc`), or `[]`. */
    const toc: { depth: number; id: string; text: string }[];
    function push(path: NavigateTarget): Promise<void>;
    function replace(path: NavigateTarget): Promise<void>;
}

/**
 * Mark a route-table entry as rendered in the browser (its folder's `_config.js` says
 * `render: "client"`). Used by the generated route tables; `load` is the client's lazy
 * import, omitted on the server, whose bundle never includes the module.
 */
export function clientRoute<T extends (() => unknown) | undefined>(load?: T): T extends () => unknown ? T : () => never;
/** Whether a route-table entry renders in the browser (see `clientRoute`). */
export function isClientRoute(entry: unknown): boolean;
