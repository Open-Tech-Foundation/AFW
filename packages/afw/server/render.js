//! Server render for SSG (ARCHITECTURE.md §6) — composes a route's HTML by
//! calling the SSG render functions the compiler emits (page/layout factories
//! that return strings, components registered in the SSG registry). No DOM: this
//! runs in plain Bun/Node at build time.
//
// The route table (registerRoutes/matchRoute/layoutChain) is shared with the
// client router; here we resolve a route's page + layout chain to string
// renderers and concatenate them, passing `children` as an HTML string.

import { DEV } from "../core/dev.js";
import { fillRoute } from "../runtime/href.js";
import { urlOf } from "../runtime/route-match.js";
import { routeErrorPayload } from "../runtime/route-data.js";
import { isClientRoute } from "../runtime/route-match.js";
import {
  clientSplit,
  layoutChain,
  layoutFolders,
  layoutWraps,
  findRoute,
  matchRoute,
  routeErrorSite,
  resolveModule,
  routes,
  setRouteState,
  setRouteToc,
} from "../runtime/router.js";
import { paramFolders } from "../runtime/route-params.js";
import { resolveMetadata } from "./head.js";
import { notFound, refusedParams } from "./loader.js";
import { beginHydrationCollect, endHydrationCollect } from "./ssg-runtime.js";
import { withRenderContext } from "./render-context.js";

/**
 * Render `pathname` to `{ html, metadata, status, hydration }`: the markup for inside
 * `#app`, the resolved SEO metadata (for the `<head>`), an HTTP `status` (200 when the
 * path matched a real route, 404 when it fell back to the registered 404 page — the SSR
 * server uses it; SSG ignores it), and `hydration` — the JSON island-props payload the
 * toolchain embeds so the client resumes from rich data (`""` when nothing needs it).
 * `params` (from `getStaticPaths`) override the matched route's params for dynamic
 * routes. `options.data` is the route's loader result (run by the caller — serve /
 * prerender own the loader bundle) and is exposed to the page as `router.data`.
 * Returns `null` if there's no match and no 404 page.
 */
export async function renderRoute(pathname, params = null, search = "", { data, error } = {}) {
  return withRenderContext({ route: {}, hydration: null }, () =>
    renderInContext(pathname, params, search, data, error));
}

/**
 * The error a page's `error.jsx` receives after a server-side failure. Production
 * shows a generic message, so a loader's internals (a query, a hostname) never reach
 * the page; development shows the real one.
 */
function publicError(error) {
  const status = Number.isInteger(error?.status) && error.status >= 400 ? error.status : 500;
  const message = DEV && error?.message ? String(error.message) : "Something went wrong";
  const out = Object.assign(new Error(message), { status });
  if (error?.afwLayoutRoute) out.afwLayoutRoute = error.afwLayoutRoute;
  return out;
}

async function renderInContext(pathname, params, search, data, failure) {
  const real = matchRoute(pathname);
  if (params) {
    // A page listed ahead of time gets the params a request for its URL would: checked by
    // its `_params` file. One that file refuses must not be built as a 404 page.
    const route = findRoute(pathname)?.route;
    if (route && paramFolders(route, routes.params).length) {
      if (!real) notFound(refusedParams(route));
      params = null;
    }
  }
  let match =
    real || (routes.notFound ? { entry: routes.notFound, params: {}, route: null } : null);
  if (!match) return null;
  if (params) match.params = params;
  // A failed loader renders an `error.jsx` with status 500: the page's nearest one, or —
  // when a layout's loader failed — the one above that layout, inside the layouts above
  // it. No error file: the caller's error stands.
  let error = null;
  let broken = null;
  if (failure !== undefined) {
    broken = failure?.afwLayoutRoute ?? null;
    const entry = routeErrorSite(match.route, broken).entry;
    if (!entry) throw failure;
    error = publicError(failure);
    match = { ...match, entry };
  }

  // Let a page reading `router.params`/`pathname`/`query`/`data` resolve to this route.
  setRouteState({ pathname, search, params: match.params, data });

  const query = Object.fromEntries(new URLSearchParams(search));
  const props = error
    ? { params: match.params, query, error, retry: () => {} }
    : { params: match.params, query };

  // Import modules before collecting: module-level JSX must keep its inline
  // props rather than capture hydration ids belonging to just the first request.
  const chain = broken
    ? layoutFolders(match.route).filter((f) => f !== broken && layoutWraps(f, broken)).map((f) => routes.layouts[f])
    : layoutChain(match.route);
  // A client route renders the layouts above its first client entry; that region stays
  // empty for the browser to build (`hydrateClientRoute`). Client entries have no module.
  const split = error ? -1 : clientSplit(match.entry, chain);
  const serverChain = split >= 0 ? chain.slice(0, split) : chain;
  const [pageModule, ...layoutModules] = await Promise.all(
    [split >= 0 ? null : match.entry, ...serverChain].map(async entry => {
      if (!entry) return null;
      const module = await resolveModule(entry);
      // A loader can return a bare factory. Keep it distinguishable from a
      // loader when these resolved entries are passed to metadata resolution.
      return typeof module === "function" ? { default: module } : module;
    }),
  );
  const page = pageModule?.default ?? pageModule;
  const layouts = layoutModules.map(module => module?.default ?? module);
  // Before any factory runs, so a layout's `<Toc>` serves the page's outline.
  setRouteToc(pageModule);

  // Each context owns its hydration ids, including when another render is nested.
  let html, hydration;
  beginHydrationCollect();
  try {
    html = split >= 0 ? "" : page(props);
    // Wrap with layouts, most-specific inward to root outermost.
    for (let i = layouts.length - 1; i >= 0; i--) {
      html = layouts[i]({ ...props, children: html });
    }
  } finally {
    hydration = endHydrationCollect();
  }

  const metadata = await resolveMetadata({
    route: match.route,
    entry: pageModule ?? {},
    layouts: layoutModules,
    params: match.params,
    query,
  });
  // `route` is the matched *pattern* ("/docs/[slug]", null for the 404 fallback) — the
  // toolchain keys its per-route chunk manifest by it to emit `<link rel="modulepreload">`.
  if (error) {
    // The client reads this marker from the inline data and shows the same error view.
    const dataJson = routeErrorPayload(error);
    return { html, metadata, status: error.status, hydration, route: match.route, dataJson, error };
  }
  return { html, metadata, status: real ? 200 : 404, hydration, route: match.route, ...(split >= 0 ? { client: true } : {}) };
}

/** Back-compat / convenience: render just the `#app` markup for `pathname`. */
export async function renderToString(pathname, search = "") {
  const result = await renderRoute(pathname, null, search);
  return result ? result.html : null;
}

/** A static path's URL. Stricter than `href()`: each segment also becomes a file name. */
function staticPath(route, params) {
  const fail = (message) => new Error(`getStaticPaths for ${route}: ${message}`);
  return fillRoute(route, params, {
    fail,
    encode(value, key) {
      if (typeof value !== "string" && !Number.isFinite(value)) {
        throw fail(`parameter "${key}" must be a string or finite number.`);
      }
      const text = String(value);
      if (!text || text === "." || text === ".." || /[\\/\x00-\x1f\x7f]/.test(text)) {
        throw fail(`invalid segment for "${key}". Use an array for catch-all segments.`);
      }
      try { return encodeURIComponent(text); }
      catch { throw fail(`invalid Unicode in "${key}".`); }
    },
  });
}

/**
 * Enumerate the concrete paths to pre-render as `{ path, params, route }`. Static routes
 * are taken as-is (`params: {}`); dynamic routes (`[param]`) are expanded via the
 * page module's optional `getStaticPaths()` (returning `[{ params }]`), carrying the
 * params forward so the renderer/`generateMetadata` see them. `route` is the pattern the
 * concrete path came from, so the caller can look the path up in pattern-keyed build data
 * (the chunk manifest behind `<link rel="modulepreload">`). Dynamic routes without
 * `getStaticPaths` are collected as `skipped`.
 */
/** Each static route's `paths` from its folder's `_config.js`, keyed by route pattern. */
const staticPaths = new Map();

/**
 * Register the `paths` functions of `_config.js` files (route pattern → function); the
 * generated server module calls this. They list a dynamic static route's pages, like a
 * page's `getStaticPaths`, which they take precedence over.
 */
export function registerStaticPaths(map) {
  staticPaths.clear();
  for (const [route, fn] of Object.entries(map ?? {})) if (typeof fn === "function") staticPaths.set(route, fn);
}

export async function collectRoutePaths() {
  const paths = [];
  const skipped = [];
  const seen = new Map();
  function add(path, params, route) {
    const key = new URL(path, "https://afw.invalid").pathname.replace(/\/+$/, "") || "/";
    if (seen.has(key)) throw new Error(`Duplicate static path "${path}" from ${route}; already generated by ${seen.get(key)}.`);
    seen.set(key, route);
    paths.push({ path, params, route });
  }
  for (const route in routes.pages) {
    if (!route.includes("[")) {
      add(urlOf(route), {}, route);
      continue;
    }
    // A dynamic page that renders in the browser has no module here to list its pages.
    if (isClientRoute(routes.pages[route]) && !staticPaths.has(route)) {
      skipped.push(route);
      continue;
    }
    const ns = staticPaths.has(route) ? null : await resolveModule(routes.pages[route]);
    const getStaticPaths = staticPaths.get(route) ??
      (ns && (ns.getStaticPaths || (ns.default && ns.default.getStaticPaths)));
    if (typeof getStaticPaths === "function") {
      const entries = await getStaticPaths();
      if (!Array.isArray(entries)) throw new Error(`getStaticPaths for ${route} must return an array.`);
      for (const entry of entries) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          throw new Error(`getStaticPaths for ${route}: each entry must be a params object or { params }.`);
        }
        if (Object.prototype.hasOwnProperty.call(entry, "props")) {
          throw new Error(`getStaticPaths for ${route}: props are unsupported. Use a route loader and router.data for page data.`);
        }
        const params = Object.prototype.hasOwnProperty.call(entry, "params") ? entry.params : entry;
        add(staticPath(route, params), params, route);
      }
    } else {
      skipped.push(route);
    }
  }
  return { paths, skipped };
}
