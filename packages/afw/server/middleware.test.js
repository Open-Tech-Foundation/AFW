import { describe, expect, test } from "runtime:test";

import { configureI18n } from "../runtime/router.js";
import { createMiddleware, middlewareScopeFromPath } from "./middleware.js";

const req = (url, init) => new Request(`http://localhost${url}`, init);
// A terminal that echoes what it received — the pathname it routed on and the
// locals middleware stamped — so tests can assert on the pipeline's hand-off.
const echo = (r, context) => Response.json({ path: new URL(r.url).pathname, locals: context.locals });
const mw = (fn) => ({ default: fn });

describe("middlewareScopeFromPath", () => {
  test("derives the folder route a _middleware governs", () => {
    expect(middlewareScopeFromPath("/proj/app/api/_middleware.js")).toBe("/api");
    expect(middlewareScopeFromPath("/proj/app/_middleware.js")).toBe("/");
    expect(middlewareScopeFromPath("/proj/app/approvals/_middleware.js", "/proj/app")).toBe("/approvals");
  });
});

describe("createMiddleware — scope selection", () => {
  test("a root _middleware governs every request, page or API", async () => {
    const seen = [];
    const runner = createMiddleware({
      "/app/_middleware.js": mw((r, _c, next) => (seen.push(new URL(r.url).pathname), next())),
    });
    await runner.run(req("/"), echo);
    await runner.run(req("/admin/settings"), echo);
    await runner.run(req("/api/users/1"), echo);
    expect(seen).toEqual(["/", "/admin/settings", "/api/users/1"]);
  });

  test("a scoped _middleware only runs inside its folder", async () => {
    let hits = 0;
    const runner = createMiddleware({
      "/app/admin/_middleware.js": mw((_r, _c, next) => (hits++, next())),
    });
    await runner.run(req("/admin"), echo);
    await runner.run(req("/admin/users"), echo);
    await runner.run(req("/administrator"), echo); // sibling, not nested
    await runner.run(req("/about"), echo);
    expect(hits).toBe(2);
  });

  test("a _middleware in a dynamic folder governs the concrete paths under it", async () => {
    const seen = [];
    const runner = createMiddleware({
      "/app/users/[id]/_middleware.js": mw((r, _c, next) => (seen.push(new URL(r.url).pathname), next())),
      "/app/docs/[...slug]/_middleware.js": mw((r, _c, next) => (seen.push(`docs ${new URL(r.url).pathname}`), next())),
    });
    await runner.run(req("/users/7"), echo);
    await runner.run(req("/users/7/edit"), echo);
    await runner.run(req("/users/7/__data.json"), echo); // its loader data too
    await runner.run(req("/users"), echo); // the parent folder is outside the scope
    await runner.run(req("/docs/a/b"), echo);
    await runner.run(req("/docs"), echo);
    expect(seen).toEqual(["/users/7", "/users/7/edit", "/users/7/__data.json", "docs /docs/a/b"]);
  });

  test("a dynamic-folder guard can block the request", async () => {
    const runner = createMiddleware({
      "/app/users/[id]/_middleware.js": mw(() => new Response("denied", { status: 403 })),
    });
    expect((await runner.run(req("/users/7"), echo)).status).toBe(403);
    expect((await runner.run(req("/users"), echo)).status).toBe(200);
  });

  test("outer folders wrap nested dynamic ones, a dynamic folder wraps a static sibling", async () => {
    const order = [];
    const tag = (name) => mw(async (_r, _c, next) => (order.push(name), next()));
    const runner = createMiddleware({
      "/app/users/[id]/settings/_middleware.js": tag("settings"),
      "/app/users/[id]/_middleware.js": tag("[id]"),
      "/app/users/admin/_middleware.js": tag("admin"),
      "/app/users/_middleware.js": tag("users"),
    });
    await runner.run(req("/users/admin/settings"), echo);
    expect(order).toEqual(["users", "[id]", "admin", "settings"]);
  });

  test("chains compose outermost-first and unwind innermost-first", async () => {
    const order = [];
    const runner = createMiddleware({
      "/app/api/users/_middleware.js": mw(async (_r, _c, next) => {
        order.push("inner:before");
        const res = await next();
        order.push("inner:after");
        return res;
      }),
      "/app/_middleware.js": mw(async (_r, _c, next) => {
        order.push("outer:before");
        const res = await next();
        order.push("outer:after");
        return res;
      }),
    });
    await runner.run(req("/api/users/1"), echo);
    expect(order).toEqual(["outer:before", "inner:before", "inner:after", "outer:after"]);
  });

  test("size and scopes report the discovered middleware (outermost first)", () => {
    const runner = createMiddleware({
      "/app/api/_middleware.js": mw((_r, _c, n) => n()),
      "/app/_middleware.js": mw((_r, _c, n) => n()),
    });
    expect(runner.size).toBe(2);
    expect(runner.scopes).toEqual(["/", "/api"]);
    expect(createMiddleware({}).size).toBe(0);
  });

  test("a module without a middleware function is inert", async () => {
    const runner = createMiddleware({ "/app/_middleware.js": { notAMiddleware: 1 } });
    expect(runner.size).toBe(0);
    const res = await runner.run(req("/x"), echo);
    expect((await res.json()).path).toBe("/x");
  });
});

describe("createMiddleware — data endpoint and i18n scoping", () => {
  test("a page's __data.json request is governed by the page's scope", async () => {
    const gate = createMiddleware({
      "/app/admin/_middleware.js": mw((r, _c, next) =>
        r.headers.get("cookie") ? next() : Response.json({ error: "Unauthorized" }, { status: 401 }),
      ),
    });
    expect((await gate.run(req("/admin/__data.json"), echo)).status).toBe(401);
    expect((await gate.run(req("/admin/stats/__data.json"), echo)).status).toBe(401);
    const ok = await gate.run(req("/admin/__data.json", { headers: { cookie: "s=1" } }), echo);
    expect(ok.status).toBe(200);
    // the root data request maps to the "/" page (root scope only)
    expect((await gate.run(req("/__data.json"), echo)).status).toBe(200);
  });

  test("a non-default locale prefix is stripped before scope matching", async () => {
    let hits = 0;
    const runner = createMiddleware(
      { "/app/admin/_middleware.js": mw((_r, _c, next) => (hits++, next())) },
      { i18n: { locales: ["en", "fr"], defaultLocale: "en" } },
    );
    await runner.run(req("/fr/admin"), echo);
    await runner.run(req("/fr/admin/users"), echo);
    await runner.run(req("/admin"), echo);
    await runner.run(req("/fr"), echo); // "/" — outside /admin
    expect(hits).toBe(3);
  });
});

describe("createMiddleware — responses, locals, rewrites, errors", () => {
  test("returning a Response short-circuits (the terminal never runs)", async () => {
    let terminalRan = false;
    const runner = createMiddleware({
      "/app/_middleware.js": mw(() => Response.json({ error: "nope" }, { status: 403 })),
    });
    const res = await runner.run(req("/x"), () => ((terminalRan = true), echo(req("/x"), { locals: {} })));
    expect(res.status).toBe(403);
    expect(terminalRan).toBe(false);
  });

  test("a thrown Response is honored (guard convention, same as API handlers)", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw(() => {
        throw Response.redirect("http://localhost/login", 302);
      }),
    });
    const res = await runner.run(req("/private"), echo);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("http://localhost/login");
  });

  test("locals stamped by middleware reach the terminal's context", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw((_r, context, next) => {
        context.locals.user = "ada";
        return next();
      }),
    });
    const res = await runner.run(req("/todos"), echo);
    expect((await res.json()).locals).toEqual({ user: "ada" });
  });

  test("next(rewrittenRequest) re-routes the terminal", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw((r, _c, next) => {
        const url = new URL(r.url);
        if (url.pathname === "/old") return next(new Request(new URL("/new", url), r));
        return next();
      }),
    });
    expect((await (await runner.run(req("/old"), echo)).json()).path).toBe("/new");
    expect((await (await runner.run(req("/other"), echo)).json()).path).toBe("/other");
  });

  test("middleware can wrap next() and modify the outgoing response", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw(async (_r, _c, next) => {
        const res = await next();
        const wrapped = new Response(res.body, res);
        wrapped.headers.set("x-frame-options", "DENY");
        return wrapped;
      }),
    });
    const res = await runner.run(req("/page"), echo);
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect((await res.json()).path).toBe("/page");
  });

  test("a middleware throw is a 500 JSON envelope", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw(() => {
        throw new Error("boom");
      }),
    });
    const res = await runner.run(req("/x"), echo);
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Internal Server Error");
  });

  test("a middleware that reads a body over the server's limit is a 413", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw(() => {
        throw Object.assign(new Error("body too large"), { code: "ERR_BODY_TOO_LARGE" });
      }),
    });
    expect((await runner.run(req("/x"), echo)).status).toBe(413);
  });

  test("returning nothing (forgotten `return next()`) is a 500, not a hang", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw((_r, _c, next) => {
        next(); // fired but not returned
      }),
    });
    const res = await runner.run(req("/x"), echo);
    expect(res.status).toBe(500);
  });

  test("env/ctx extras are exposed on the context", async () => {
    const runner = createMiddleware({
      "/app/_middleware.js": mw((_r, context, next) => {
        context.locals.env = context.env;
        return next();
      }),
    });
    const res = await runner.run(req("/x"), echo, { env: { KV: "binding" } });
    expect((await res.json()).locals.env).toEqual({ KV: "binding" });
  });
});

describe("createMiddleware — route groups", () => {
  test("a group's middleware runs for the group's pages, data and functions only", async () => {
    const seen = [];
    const runner = createMiddleware(
      { "/app/(app)/_middleware.js": mw((r, _c, next) => (seen.push(new URL(r.url).pathname), next())) },
      { appDir: "/app", groupScopes: { "/(app)": { scopes: ["/(app)/dashboard", "/(app)/users/[id]"], paths: ["/__fn/0123456789abcdef"] } } },
    );
    for (const path of ["/dashboard", "/dashboard/settings", "/users/7", "/dashboard/__data.json", "/__fn/0123456789abcdef", "/", "/pricing", "/__fn/ffffffffffffffff"]) {
      await runner.run(req(path), echo);
    }
    expect(seen).toEqual(["/dashboard", "/dashboard/settings", "/users/7", "/dashboard/__data.json", "/__fn/0123456789abcdef"]);
  });

  test("a group's middleware nests inside the root's", async () => {
    const order = [];
    const runner = createMiddleware({
      "/app/_middleware.js": mw((_r, _c, next) => (order.push("root"), next())),
      "/app/(app)/_middleware.js": mw((_r, _c, next) => (order.push("group"), next())),
    }, { appDir: "/app", groupScopes: { "/(app)": { scopes: ["/(app)/dashboard"] } } });
    await runner.run(req("/dashboard"), echo);
    expect(order).toEqual(["root", "group"]);
  });
});

describe("createMiddleware — a disguised path", () => {
  // A file server decodes the path and collapses slashes, so these name `/admin`'s files.
  const guard = createMiddleware({ "/app/admin/_middleware.js": mw(() => new Response("denied", { status: 401 })) });

  test("is governed by the folder it resolves to", async () => {
    for (const path of ["/%61dmin/", "//admin/", "/x/..%2fadmin/", "/admin%2f", "/%61dmin/__data.json", "//admin//users"]) {
      expect((await guard.run(req(path), echo)).status).toBe(401);
    }
  });

  test("other paths are untouched, malformed encoding included", async () => {
    for (const path of ["/about", "/x/%61dmin", "/administrator", "/%E0%A4%A"]) {
      expect((await guard.run(req(path), echo)).status).toBe(200);
    }
  });

  test("the locale prefix is stripped from the resolved path too", async () => {
    const localized = createMiddleware(
      { "/app/admin/_middleware.js": mw(() => new Response("denied", { status: 401 })) },
      { i18n: { locales: ["en", "fr"], defaultLocale: "en" } },
    );
    expect((await localized.run(req("//fr/%61dmin/"), echo)).status).toBe(401);
  });

  test("a middleware runs once when both forms match", async () => {
    let hits = 0;
    const runner = createMiddleware({ "/app/_middleware.js": mw((_r, _c, next) => (hits++, next())) });
    await runner.run(req("//admin"), echo);
    expect(hits).toBe(1);
  });
});

describe("createMiddleware — the router's locales", () => {
  const denied = mw(() => new Response("denied", { status: 401 }));
  const status = async (runner, path) => (await runner.run(req(path), echo)).status;

  test("without an i18n option, a guard covers the locale URLs the router serves", async () => {
    // Built first: page modules may set the locales after the server module's own code.
    const guard = createMiddleware({ "/app/admin/_middleware.js": denied });
    expect(await status(guard, "/fr/admin")).toBe(200); // no locales: `/fr/admin` is its own folder
    configureI18n({ locales: ["en", "fr"], defaultLocale: "en" });
    try {
      for (const path of ["/admin", "/fr/admin", "/fr/admin/users", "/fr/admin/__data.json", "//fr/%61dmin"]) expect(await status(guard, path)).toBe(401);
      for (const path of ["/fr", "/fr/about", "/de/admin", "/en/admin"]) expect(await status(guard, path)).toBe(200);
    } finally {
      configureI18n(null);
    }
    expect(await status(guard, "/fr/admin")).toBe(200);
  });

  test("the i18n option wins over the router's locales", async () => {
    const guard = createMiddleware({ "/app/admin/_middleware.js": denied }, { i18n: { locales: ["en", "de"] } });
    configureI18n({ locales: ["en", "fr"], defaultLocale: "en" });
    try {
      expect(await status(guard, "/de/admin")).toBe(401);
      expect(await status(guard, "/fr/admin")).toBe(200);
    } finally {
      configureI18n(null);
    }
  });
});

describe("createMiddleware — paths that servers read differently", () => {
  const guard = () => createMiddleware({ "/app/admin/_middleware.js": mw(() => new Response("no", { status: 401 })) });

  test("matrix params do not hide a folder", async () => {
    for (const path of ["/admin;x", "/admin;a=1/users", "/admin%3Bx", "/x/..;/admin", "/;a/admin", "/admin;x/__data.json"]) {
      expect([path, (await guard().run(req(path), echo)).status]).toEqual([path, 401]);
    }
    for (const path of ["/blog;x=/admin", "/administrator;x", "/a;b"]) expect([path, (await guard().run(req(path), echo)).status]).toEqual([path, 200]);
  });

  test("a NUL is refused before any route sees it", async () => {
    for (const path of ["/admin%00", "/ad%00min", "/blog/%00"]) expect([path, (await guard().run(req(path), echo)).status]).toEqual([path, 400]);
    expect((await guard().run(req("/a%2500"), echo)).status).toBe(200);
  });
});
