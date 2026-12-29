# Request Middleware

> **Status:** implemented. Middleware governs the whole request pipeline — pages,
> API endpoints, route-loader data, and 404s alike — when composed into an
> app-owned request server or deploy adapter. The user-facing contract originates in
> [`SPEC.md`](../SPEC.md) §11.5; the API-route side is documented in
> [`API.md`](./API.md).

---

## 1. Model

A **`_middleware.{js,ts}` file** applies to its folder and everything nested under
it — the same folder-scoping as pages and `route.*` endpoints, so there is no
separate matcher config:

| File | Governs |
|------|---------|
| `app/_middleware.js` | every request |
| `app/admin/_middleware.js` | `/admin` and everything under it |
| `app/api/_middleware.js` | `/api/*` (the classic API guard) |
| `app/users/[id]/_middleware.js` | `/users/7`, `/users/7/edit`, … (not `/users`) |

Middleware are **plain server modules** (never shipped to the client). The default
export (or named `middleware` export) has the signature `(request, context, next)`:

```js
// app/_middleware.js
import { getCookie, redirect } from "@opentf/afw/server";

export default async function (request, context, next) {
  const session = verify(getCookie(request, "session"));
  if (!session && new URL(request.url).pathname.startsWith("/dashboard")) {
    return redirect("/login");
  }
  context.locals.user = session?.user;     // read by API handlers and loaders
  const res = await next();                // run the rest of the pipeline
  const wrapped = new Response(res.body, res);
  wrapped.headers.set("x-frame-options", "DENY"); // decorate any response
  return wrapped;
}
```

- **Return a `Response`** (or throw one) to short-circuit — auth guards, redirects.
- **`return next()`** to continue to the rest of the chain and, ultimately, the
  route (API dispatch → loader data → SSR / the app shell).
- **`return next(new Request(url, request))`** to *rewrite*: downstream routing
  uses the replacement request (A/B tests, legacy paths, locale tricks).
- **Wrap `next()`'s result** to modify the outgoing response of *any* route —
  security headers, timing, logging.
- Returning nothing (a forgotten `return next()`) is a 500, not a hang.
- An uncaught error is a 500 JSON envelope (`{ "error": "Internal Server Error" }`).

Multiple middleware compose **outermost-first**: `app/_middleware.js` wraps
`app/admin/_middleware.js`, which wraps the route.

A scope matches the request's path and the path a file server would resolve it to, so
`/%61dmin/`, `//admin` and `/x/..%2fadmin` are governed by `app/admin/_middleware.js` too.
In a root middleware that compares `context.url.pathname` itself, the generated handler
still never maps such a path to a file (`isFilePath`).

## 2. Context

Middleware runs **before routing** (like Next.js middleware), so the context has
no `params`/`query` — no route has matched yet:

| Field | What |
|-------|------|
| `context.url` | the parsed original request `URL` |
| `context.locals` | mutable per-request bag, shared with API handlers (`context.locals`) and route loaders (`locals`) |
| `context.env` / `context.ctx` | the platform `fetch` extras (Workers bindings / `waitUntil`); `undefined` on Bun/Node |

`locals` is the hand-off channel: stamp the authenticated user or a validated
body once, read it in every `route.*` handler and `loader.*` downstream.

## 3. Cookies

`@opentf/afw/server` ships standards-based cookie helpers, so nothing hand-rolls
`Cookie` / `Set-Cookie` header handling:

```js
import { getCookie, getCookies, setCookie, deleteCookie } from "@opentf/afw/server";

// read — works on a Request, a Headers, or the raw header string
const theme = getCookie(request, "theme");        // string | undefined
const all = getCookies(request);                  // { name: value }

// write — appends Set-Cookie to a Response (or Headers); appends, never
// overwrites, so session + CSRF cookies coexist on one response
const res = Response.json({ ok: true });
setCookie(res, "session", token, { httpOnly: true, secure: true, maxAge: 3600 });
deleteCookie(res, "legacy");                      // Max-Age=0 + epoch Expires
// A redirect with cookies: `const res = redirect("/home"); setCookie(res, …)`
```

Values percent-encode on write and decode on read, so any string round-trips.
`path` defaults to `"/"` (the spec's request-path default is a footgun; pass
`path: null` to opt out), and `sameSite: "None"` without `secure: true` throws at
write time — browsers would silently drop the cookie otherwise. `serializeCookie`
is exported too for building a `Set-Cookie` string by hand. To set cookies on a
response coming *out* of `next()`, wrap it first (`new Response(res.body, res)`)
— a fetched response's headers are immutable.

## 4. Scope matching — the parts that keep you safe

Two normalizations happen before a pathname is matched against folder scopes:

- **`<path>/__data.json` is governed by its page's scope.** SPA navigation fetches
  loader data from `<path>/__data.json`; a guard on `/admin` also gates
  `/admin/__data.json`, so the data a protected page renders can't be fetched
  around the guard.
- **Other spellings are matched too:** `/%61dmin`, `//admin` and `/admin;x` (matrix params, which some
  proxies drop) are governed by `/admin`. A path with `%00` is a `400`.
- **A non-default locale prefix is stripped** (mirroring the loader registry):
  `/fr/admin` is governed by `app/admin/_middleware.js` too. The locales are the `i18n`
  option's, by default those the router has (`configureI18n`).

**Static-asset policy belongs to the server.** A server can serve public files
before middleware, or use a guarded fallback with `createFetchHandler`. Protect
private downloads through a guarded handler; a dotted pathname alone does not
establish that a request is for a public asset.

## 5. Where it runs

The generated `@afw/server` module composes it: `createHandler()` runs middleware around
API routes, server functions, loader data, built files and pages. A build driver of its
own gets the same module, without page rendering, from `emitApiBundle`
(`@opentf/afw-cli/ssg` → `dist/server/api.js`):

```js
import { createHandler } from "./dist/server/api.js";
export default {
  fetch: createHandler({ fallback: (request, env) => env.ASSETS.fetch(request) }),
};
```

**Composing by hand.** The module also exports the parts. `apiRoutes`, `serverFunctions`
and `loaders` do not run the pipeline's middleware: call them inside `middleware.run`, or
through `createFetchHandler(handler, { middleware })`. One called outside it serves its data
without the folder's guard. `apiHandler` composes middleware itself; do not wrap it again.

`esdev start` can run and restart that server target. A static build or
`esdev preview` has no request server, so server middleware cannot run there.

## 6. Middleware vs. the client route guard

`app/routeGuard.{js,ts}` runs in the **browser** on SPA navigation — it's UX
(spinners, optimistic redirects), not security: it never sees a first load, curl,
or a crawler. `_middleware.*` runs on the **server** for every request and is
where auth belongs. They compose: the server guard is authoritative; the client
guard keeps the SPA feel.

## 7. TypeScript

```ts
// app/_middleware.ts
import type { Middleware } from "@opentf/afw/server";

const guard: Middleware = (request, context, next) => {
  context.locals.user = "ada";
  return next();
};
export default guard;
```

`Middleware`, `MiddlewareContext`, `NextFn`, and `MiddlewareRunner` are exported
from `@opentf/afw/server`, as are the cookie types (`CookieOptions`,
`CookieSource`, `CookieTarget`).
