// File-based API routes for the AFW runtime — the API backend (ARCHITECTURE
// §6, SPEC §11). An endpoint is a `route.{js,ts}` file — the API analogue of a
// page's `page.{jsx,tsx}` — so the folder is the URL (`app/api/users/[id]/route.ts`
// → `/api/users/:id`), exactly like pages. Handlers are *plain server modules*
// (not JSX/DOM-compiled): each exports named functions per HTTP method that take a
// standard `Request` and return a standard `Response`, portable across Bun / Node /
// Cloudflare Workers (SPEC §11.1). A folder may hold a `page.*` or a `route.*`, not
// both — the toolchain errors on the conflict (like Next.js's App Router).
//
// This module is runtime-agnostic: `createApiHandler` turns a discovered route
// map into a single `(request) => Response | null` function. `null` means "no
// API route matched" so the caller (dev/serve/adapter) can fall through to SSR
// or a 404. Matching reuses the `[param]` / `[...rest]` convention and regex
// approach of the page router (runtime/router.js `matchRoute`) so behavior is
// identical across pages and API and across every deployment target.

import { bodyTooLarge, isBodyTooLarge } from "./body-limit.js";
import { notFoundResponse } from "./not-found.js";
import { compareRoutes, compileRoute, decodeParams, normalizePath as normalize, scopeMatcher, stripAppDir } from "../runtime/route-match.js";
import { middlewareScopeFromPath, outermostFirst } from "./middleware.js";
import { parseOrigin, withPublicUrl } from "./origin.js";

// Scope derivation lives in middleware.js now that middleware governs the whole
// pipeline, not just API routes; re-exported here for backward compatibility.
export { middlewareScopeFromPath };

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

// What a page can post to another site without that site agreeing first (no CORS preflight).
const SIMPLE_TYPES = new Set(["", "application/x-www-form-urlencoded", "multipart/form-data", "text/plain"]);

/**
 * Could another site have made the browser send this request with the user's cookies? That
 * takes a cookie and a POST of a type a plain form can send; other methods and JSON need the
 * route's permission (CORS) before the browser sends them. Another subdomain of the same site
 * is trusted, and a client that says nothing about where the call comes from is no browser.
 */
function isForged(request, url) {
  if (request.method.toUpperCase() !== "POST" || !request.headers.has("cookie")) return false;
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!SIMPLE_TYPES.has(type)) return false;
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "cross-site";
  const origin = request.headers.get("origin");
  // The host alone: behind a proxy that ends TLS, this server sees `http://`.
  return origin !== null && (!URL.canParse(origin) || new URL(origin).host !== url.host);
}

/**
 * Derive the API route path from a `.../app/<...>/route.{js,ts}` file path — the
 * folder is the URL, mirroring `routeFromPath` in the page router.
 * `app/api/status/route.js` → `/api/status`, `app/api/users/[id]/route.ts` →
 * `/api/users/[id]`, `app/route.js` → `/`. Pass `appDir` (the absolute app
 * directory) when known so the prefix is stripped exactly.
 */
export function apiRouteFromPath(filePath, appDir) {
  const r = stripAppDir(filePath, appDir).replace(/\/route\.(jsx?|tsx?)$/, "");
  return r === "" ? "/" : r;
}

/** The `Allow` header value for a handler module: the methods it exports, plus the
 *  auto-provided HEAD (when GET exists) and OPTIONS. */
function allowedMethods(mod) {
  const set = new Set(METHODS.filter((m) => typeof mod[m] === "function"));
  if (set.has("GET")) set.add("HEAD");
  set.add("OPTIONS");
  return [...set].join(", ");
}

/**
 * Build the API request handler from a discovered route + middleware map.
 *
 * @param {Record<string, object>} routeModules  `{ [absFilePath]: moduleNamespace }`
 *        — each module exports method handlers (`GET`, `POST`, …).
 * @param {Record<string, object>} middlewareModules  `{ [absFilePath]: moduleNamespace }`
 *        for `_middleware.{js,ts}` files; the middleware is the default export.
 * @param {{ appDir?: string }} [options]  `appDir` — the absolute app directory the
 *        module keys live under, for exact route derivation (the CLI passes it).
 * @returns {(request: Request, env?: unknown, ctx?: unknown, init?: { locals?: object }) => Promise<Response | null>}
 *        `init.locals` — a pre-existing `locals` bag from pipeline middleware
 *        (middleware.js), shared by reference so its writes reach the handlers.
 */
export function createApiHandler(routeModules = {}, middlewareModules = {}, { appDir, groupScopes = {} } = {}) {
  const routes = [];
  for (const file in routeModules) {
    const route = apiRouteFromPath(file, appDir);
    routes.push({ route, pattern: compileRoute(route), module: routeModules[file] });
  }
  // Most specific first, segment by segment (static, then `[param]`, then
  // `[...rest]`), so the winner never depends on discovery order or param names.
  routes.sort((a, b) => compareRoutes(a.route, b.route));

  const middleware = [];
  for (const file in middlewareModules) {
    const mod = middlewareModules[file];
    const fn = mod.default ?? mod.middleware;
    if (typeof fn === "function") {
      const scope = middlewareScopeFromPath(file, appDir);
      middleware.push({ scope, matcher: scopeMatcher(scope, groupScopes[scope]), fn });
    }
  }
  // Outermost runs first, so `/api/_middleware` wraps `/api/users/_middleware`.
  middleware.sort(outermostFirst);

  return async function handle(request, env, ctx, init) {
    const url = new URL(request.url);
    const pathname = normalize(url.pathname);

    let matched = null;
    let params = {};
    for (const r of routes) {
      const m = pathname.match(r.pattern);
      if (!m) continue;
      matched = r;
      // Params reach handlers percent-decoded (`/users/John%20Doe` → "John Doe");
      // catch-all segments are split first so an encoded `%2F` never adds a segment.
      params = decodeParams(r.route, m.groups);
      break;
    }
    if (!matched) return null; // no API route — fall through to SSR / 404

    if (matched.module.crossSite !== true && isForged(request, url)) {
      if (!matched.warned) {
        matched.warned = true;
        console.warn(`⚠ POST ${pathname} from ${request.headers.get("origin") ?? "another site"} was refused: a form on another site sent the user's cookies. ` +
          "If other sites may post here (a sign-in provider's callback), add `export const crossSite = true` to the route file and check the request yourself.");
      }
      return Response.json({ error: "Cross-site request refused" }, { status: 403 });
    }

    // Shared per-request context. `locals` is the channel middleware uses to pass
    // data (auth user, validated body) down to the handler. `env`/`ctx` are the
    // platform's fetch arguments — on Cloudflare Workers `env` holds the bindings
    // (D1, KV, secrets) and `ctx` the execution context (`waitUntil`); on Bun/Node
    // they're absent and env vars are read from `process.env` instead.
    const context = {
      params,
      query: Object.fromEntries(url.searchParams),
      url,
      locals: init?.locals ?? {},
      env,
      ctx,
    };

    const dispatch = async (req) => {
      const mod = matched.module;
      const method = req.method.toUpperCase();
      const fn = mod[method];
      if (typeof fn === "function") return fn(req, context);
      // Auto HEAD from GET (drop the body); auto OPTIONS; else 405.
      if (method === "HEAD" && typeof mod.GET === "function") {
        const got = await mod.GET(req, context);
        // GET may lean on the plain-value → JSON convenience; HEAD must then carry
        // the same status/headers that GET response would have had.
        const res = got instanceof Response ? got : Response.json(got);
        return new Response(null, { status: res.status, headers: res.headers });
      }
      if (method === "OPTIONS") return new Response(null, { status: 204, headers: { Allow: allowedMethods(mod) } });
      return new Response(null, { status: 405, headers: { Allow: allowedMethods(mod) } });
    };

    // Compose the applicable middleware chain around dispatch (outermost first).
    // The root scope ("/", from an `app/_middleware.*`) governs every route.
    const chain = middleware.filter((mw) => mw.matcher.test(pathname));
    let next = dispatch;
    for (let i = chain.length - 1; i >= 0; i--) {
      const { fn } = chain[i];
      const downstream = next;
      // `next()` continues with the current request; `next(rewrittenRequest)`
      // hands downstream a replacement (same contract as pipeline middleware).
      next = (req) => fn(req, context, (nextReq) => downstream(nextReq instanceof Request ? nextReq : req));
    }

    try {
      const res = await next(request);
      if (res instanceof Response) return res;
      if (res === undefined) {
        throw new Error(`API handler for ${request.method} ${pathname} returned no Response`);
      }
      return Response.json(res); // lenient: a plain value becomes a JSON response
    } catch (e) {
      if (e instanceof Response) return e; // handlers/middleware may throw a Response
      if (isBodyTooLarge(e)) return bodyTooLarge();
      console.error(`✗ API ${request.method} ${pathname}:`, e?.stack ?? e);
      return Response.json({ error: "Internal Server Error" }, { status: 500 });
    }
  };
}

/** `res` with `X-Content-Type-Options: nosniff`, unless it already has the header. */
function noSniff(res) {
  // Status 0 (`Response.error()`) and 101 (a WebSocket) cannot be copied, and have no body to sniff.
  if (!(res instanceof Response) || res.status < 200 || res.headers.has("x-content-type-options")) return res;
  try {
    res.headers.set("x-content-type-options", "nosniff");
    return res;
  } catch {
    const copy = new Response(res.body, res); // read-only headers: a fetched response, `Response.redirect()`
    copy.headers.set("x-content-type-options", "nosniff");
    return copy;
  }
}

/**
 * Wrap an API handler (`(request) => Response | null`) into a total Fetch handler
 * that always returns a `Response` — a `null` (no route matched) becomes the
 * optional `fallback(request, env, ctx)` or a 404. Fetch-native runtimes (Bun,
 * Cloudflare Workers, Deno) can export it directly; the runtime's `fetch`
 * arguments (`env`, `ctx`) are threaded through to handlers and the fallback, so
 * on Workers your handlers reach the bindings via `context.env` and a static-asset
 * fallback reaches `env.ASSETS`:
 *
 *   import { apiRoutes, middleware } from "./dist/server/api.js";
 *   export default {
 *     fetch: createFetchHandler(apiRoutes, {
 *       middleware, // request middleware wraps API dispatch *and* the fallback
 *       fallback: (req, env) => env.ASSETS.fetch(req), // SPA / static assets
 *     }),
 *   };
 *
 * With `middleware` (a `createMiddleware` runner), the chain wraps the whole
 * request — pass the *routes-only* `apiRoutes` handler then, not the composed
 * `apiHandler`, or API middleware would run twice.
 *
 * Behind a TLS-terminating proxy, `origin` (the public origin) or `trustProxy` (read
 * `X-Forwarded-Proto`/`-Host`) gives every step the URL the browser is on (origin.js).
 *
 * Every response gets `X-Content-Type-Options: nosniff`, unless it sets the header itself.
 */
export function createFetchHandler(handler, { fallback, middleware, origin, trustProxy = false } = {}) {
  if (origin) parseOrigin(origin); // a bad setting fails at startup, not per request
  const terminal = async (request, env, ctx, context) => {
    const res = await handler(request, env, ctx, context ? { locals: context.locals } : undefined);
    if (res) return res;
    return fallback ? fallback(request, env, ctx) : notFoundResponse(request);
  };
  const handle = middleware && middleware.size > 0
    ? (request, env, ctx) => middleware.run(request, (req, context) => terminal(req, env, ctx, context), { env, ctx })
    : (request, env, ctx) => terminal(request, env, ctx);
  const direct = !origin && !trustProxy;
  return async (request, env, ctx) =>
    noSniff(await handle(direct ? request : withPublicUrl(request, { origin, trustProxy }), env, ctx));
}
