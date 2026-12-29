// CORS for a `_middleware` file: which other origins may read this folder's responses from a
// browser.
//
//   // app/api/_middleware.js
//   import { cors } from "@opentf/afw/server";
//   export default cors({ origin: ["https://app.example.com"], credentials: true });
//
// It answers preflights itself, before the route, and adds the headers to every other
// response, a guard's `401` included. A preflight has no cookies, so `cors()` belongs in the
// guard's folder or above it. An origin that is not allowed gets no headers: the browser then
// keeps the response from the page. CORS never opens server functions (same origin only) or
// cross-site form posts (`crossSite`): those have checks of their own.

import { editHeaders } from "./response-headers.js";

const list = (value) => [value ?? []].flat().join(", ");

/** The `origin` option as `(origin, request) => boolean`, or `"*"`. Throws for one that could never match. */
function originTest(option) {
  if (option === "*" || typeof option === "function") return option;
  const allowed = [option ?? []].flat();
  if (!allowed.length) throw new TypeError('cors: `origin` is required: an origin such as "https://app.example.com", a list, a function, or "*"');
  for (const origin of allowed) {
    const exact = typeof origin === "string" && URL.canParse(origin) ? new URL(origin).origin : null;
    if (exact === origin && exact !== "null") continue;
    const hint = exact && exact !== "null" ? `write ${JSON.stringify(exact)}` : 'expected one like "https://app.example.com"';
    throw new TypeError(`cors: invalid origin ${JSON.stringify(origin)}: ${hint}`);
  }
  return (origin) => allowed.includes(origin);
}

/** Add `Origin` to `Vary`, so a cache keeps one answer per origin. */
function varyByOrigin(headers) {
  const vary = headers.get("vary") ?? "";
  if (!/(?:^|,)\s*(?:\*|origin)\s*(?:,|$)/i.test(vary)) headers.append("vary", "Origin");
}

/**
 * A middleware that lets other origins call the folder from a browser. See `cors.d.ts` for
 * the options. Bad options throw here, when the server starts.
 */
export function cors({
  origin, credentials = false, methods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
  allowHeaders = ["content-type"], exposeHeaders, maxAge,
} = {}) {
  const test = originTest(origin);
  if (test === "*" && credentials) throw new TypeError('cors: `credentials` needs the exact origins you trust, not "*"');
  if (maxAge != null && !(Number.isInteger(maxAge) && maxAge >= 0)) throw new TypeError(`cors: invalid maxAge: ${maxAge}`);
  const allow = { methods: list(methods), headers: list(allowHeaders) };
  const expose = list(exposeHeaders);

  return async function corsMiddleware(request, context, next) {
    const from = request.headers.get("origin");
    const allowed = test === "*" || (from !== null && (await test(from, request)) === true);
    const stamp = (headers) => {
      if (test !== "*") varyByOrigin(headers);
      if (!allowed) return;
      headers.set("access-control-allow-origin", test === "*" ? "*" : from);
      if (credentials) headers.set("access-control-allow-credentials", "true");
    };

    if (request.method.toUpperCase() === "OPTIONS" && from !== null && request.headers.has("access-control-request-method")) {
      const headers = new Headers();
      stamp(headers);
      if (allowed) {
        if (allow.methods) headers.set("access-control-allow-methods", allow.methods);
        if (allow.headers) headers.set("access-control-allow-headers", allow.headers);
        if (maxAge != null) headers.set("access-control-max-age", String(maxAge));
      }
      return new Response(null, { status: 204, headers });
    }

    let res;
    try {
      res = await next();
    } catch (thrown) {
      if (!(thrown instanceof Response)) throw thrown;
      res = thrown; // a guard further in may throw its response
    }
    if (res === undefined) return res; // a forgotten `return next()`: reported by the server
    // An API handler may return a plain value, sent as JSON.
    return editHeaders(res instanceof Response ? res : Response.json(res), (headers) => {
      stamp(headers);
      if (allowed && expose) headers.set("access-control-expose-headers", expose);
    });
  };
}
