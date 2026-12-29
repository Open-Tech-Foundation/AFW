// Request middleware for the AFW servers (SPEC §11.5, docs/MIDDLEWARE.md). A
// `_middleware.{js,ts}` file applies to its folder and everything nested under it —
// pages, API endpoints, route-loader data requests, and 404s alike, not just
// `/api/*`. `createMiddleware` turns a discovered `{ absFilePath: namespace }` map
// into a runner the server wraps around its whole request pipeline:
//
//   const res = await middleware.run(request, terminal);   // terminal: (req, context) => Response
//
// Middleware runs *before* routing (like Next.js's middleware), so it can gate a
// page, stamp `context.locals` for API handlers and loaders, add headers to any
// response (it wraps `next()`), or rewrite the request by calling
// `next(new Request(url, request))` — the terminal routes on the rewritten request.
//
// Scope matching is security-aware in three ways the raw pathname isn't:
//   • a `<path>/__data.json` loader-data request is governed by the *page's* scope
//     (a guard on `/admin` must also gate `/admin/__data.json`, or SPA navigation
//     would leak the protected loader payload);
//   • a non-default locale prefix is stripped (`/fr/admin` is governed by `/admin`
//     middleware), mirroring the loader registry (loader.js `match`);
//   • the path is also matched as a file server would resolve it, so `/%61dmin/` and
//     `//admin` are governed by `/admin` middleware too, whatever serves the files. So
//     is `/admin;x`, which a proxy or server that knows matrix params reads as `/admin`.
// A path with a NUL is refused (400): no browser sends one, and servers disagree on it.

import { bodyTooLarge, isBodyTooLarge } from "./body-limit.js";
import { localeSplitter } from "./locale.js";
import { DATA_FILE } from "../runtime/route-data.js";
import { compareRoutes, normalizePath as normalize, resolvedPath, scopeMatcher, stripAppDir } from "../runtime/route-match.js";

/** The folder route a `_middleware.{js,ts}` file governs: `app/api/_middleware.js`
 *  → `/api` (applies to `/api` and everything nested under it); `app/_middleware.js`
 *  → `/` (every request). */
export function middlewareScopeFromPath(filePath, appDir) {
  const r = stripAppDir(filePath, appDir).replace(/\/_middleware\.(jsx?|tsx?)$/, "");
  return r === "" ? "/" : r;
}

/**
 * Sort comparator for middleware scopes: outermost (fewest segments) first, so
 * `app/_middleware` wraps `app/api/_middleware`; at equal depth a dynamic folder
 * wraps a static one. Ties fall back to a lexical order, independent of discovery.
 */
export function outermostFirst(a, b) {
  const depth = (s) => s.split("/").filter(Boolean).length;
  return depth(a.scope) - depth(b.scope) || compareRoutes(b.scope, a.scope);
}

/**
 * Build the middleware runner from a discovered `{ absFilePath: namespace }` map.
 *
 * @param {Record<string, object>} middlewareModules  the middleware is each
 *        module's default (or named `middleware`) export.
 * @param {{ appDir?: string, i18n?: { locales?: string[], defaultLocale?: string },
 *           groupScopes?: Record<string, { scopes?: string[], paths?: string[] }> }} [options]
 *        `appDir` pins exact scope derivation; `i18n` lets scope matching strip a
 *        leading non-default locale prefix (mirroring the loader registry), by default
 *        the router's locales (`configureI18n`);
 *        `groupScopes` gives each middleware folder inside a route group what it covers.
 * @returns {{ size: number, scopes: string[],
 *             run: (request: Request,
 *                   terminal: (req: Request, context: object) => Response | Promise<Response>,
 *                   extras?: { env?: unknown, ctx?: unknown }) => Promise<Response> }}
 */
export function createMiddleware(middlewareModules = {}, { appDir, i18n, groupScopes = {} } = {}) {
  const entries = [];
  for (const file in middlewareModules) {
    const mod = middlewareModules[file];
    const fn = mod.default ?? mod.middleware;
    if (typeof fn === "function") {
      const scope = middlewareScopeFromPath(file, appDir);
      // A folder inside a route group covers what the group holds (`groupScopes`, from
      // the build), not a URL prefix: see `scopeMatcher`.
      entries.push({ scope, matcher: scopeMatcher(scope, groupScopes[scope]), fn });
    }
  }
  entries.sort(outermostFirst);

  const splitLocale = localeSplitter(i18n);

  // The pathname scopes match against: `__data.json` stripped to its page path,
  // locale prefix stripped (see the header comment for why both matter).
  function scopePath(pathname) {
    let path = normalize(pathname);
    if (path === `/${DATA_FILE}`) path = "/";
    else if (path.endsWith(`/${DATA_FILE}`)) path = path.slice(0, -(DATA_FILE.length + 1)) || "/";
    return splitLocale(path).path;
  }

  /**
   * Run the applicable middleware chain around `terminal`. The shared `context`
   * (`{ url, locals, env, ctx }`) is handed to every middleware and to the
   * terminal — `locals` is the channel middleware uses to pass data (auth user,
   * validated body) down to API handlers and route loaders. There are no `params`:
   * middleware runs before routing, so no route has matched yet.
   *
   * Each middleware is `(request, context, next)`; `next()` continues with the
   * current request, `next(rewrittenRequest)` re-routes downstream. A returned or
   * thrown `Response` short-circuits; any other throw is a 500. Returning nothing
   * (a forgotten `return next()`) is an error, not a hang.
   */
  async function run(request, terminal, { env, ctx } = {}) {
    const url = new URL(request.url);
    if (/%00/.test(url.pathname)) return new Response("Bad Request", { status: 400 });
    const context = { url, locals: {}, env, ctx };
    const paths = [scopePath(url.pathname)];
    for (const resolved of [resolvedPath(url.pathname), resolvedPath(url.pathname, { matrix: false })]) {
      if (resolved !== null) paths.push(scopePath(resolved));
    }
    const chain = entries.filter((e) => paths.some((path) => e.matcher.test(path)));
    let next = (req) => terminal(req, context);
    for (let i = chain.length - 1; i >= 0; i--) {
      const { fn } = chain[i];
      const downstream = next;
      next = (req) => fn(req, context, (nextReq) => downstream(nextReq instanceof Request ? nextReq : req));
    }
    try {
      const res = await next(request);
      if (res instanceof Response) return res;
      throw new Error(
        `middleware for ${request.method} ${url.pathname} returned no Response (did you forget to return next()?)`,
      );
    } catch (e) {
      if (e instanceof Response) return e; // middleware may throw a Response
      if (isBodyTooLarge(e)) return bodyTooLarge();
      console.error(`✗ middleware ${request.method} ${url.pathname}:`, e?.stack ?? e);
      return Response.json({ error: "Internal Server Error" }, { status: 500 });
    }
  }

  return { size: entries.length, scopes: entries.map((e) => e.scope), run };
}
