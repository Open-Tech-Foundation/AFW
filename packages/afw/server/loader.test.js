import { describe, expect, test } from "runtime:test";

import {
  createLoaderRegistry,
  isNotFound,
  loaderRouteFromPath,
  notFound,
  serializeRouteData,
} from "./loader.js";
import { configureI18n } from "../runtime/router.js";

const mod = (fn) => ({ default: fn });

describe("loaderRouteFromPath", () => {
  test("folder = URL; root loader maps to /", () => {
    expect(loaderRouteFromPath("/proj/app/todos/loader.js", "/proj/app")).toBe("/todos");
    expect(loaderRouteFromPath("/proj/app/items/[id]/loader.ts", "/proj/app")).toBe("/items/[id]");
    expect(loaderRouteFromPath("/proj/app/loader.js", "/proj/app")).toBe("/");
  });

  test("without appDir, falls back to the last complete /app segment", () => {
    expect(loaderRouteFromPath("/x/app/docs/loader.js")).toBe("/docs");
    // a folder merely starting with "app" is not clipped
    expect(loaderRouteFromPath("/x/app/appointments/loader.js")).toBe("/appointments");
  });
});

describe("registry matching", () => {
  const registry = createLoaderRegistry(
    {
      "/proj/app/todos/loader.js": mod(() => ({ kind: "todos" })),
      "/proj/app/items/[id]/loader.js": mod(({ params }) => ({ id: params.id })),
      "/proj/app/docs/[...slug]/loader.js": mod(({ params }) => ({ slug: params.slug })),
    },
    { appDir: "/proj/app" },
  );

  test("static route", () => {
    const m = registry.match("/todos");
    expect(m.route).toBe("/todos");
    expect(m.params).toEqual({});
  });

  test("tolerates a trailing slash", () => {
    expect(registry.match("/todos/")?.route).toBe("/todos");
  });

  test("[param] resolves percent-decoded", () => {
    const m = registry.match("/items/John%20Doe");
    expect(m.route).toBe("/items/[id]");
    expect(m.params.id).toBe("John Doe");
  });

  test("[...rest] splits into decoded segments", () => {
    const m = registry.match("/docs/a/b%20c");
    expect(m.params.slug).toEqual(["a", "b c"]);
  });

  test("no loader → null", () => {
    expect(registry.match("/nope")).toBe(null);
  });

  test("routes lists the registered patterns", () => {
    expect([...registry.routes].sort()).toEqual(["/docs/[...slug]", "/items/[id]", "/todos"]);
  });

  test("a module without a loader function is inert", () => {
    const r = createLoaderRegistry({ "/proj/app/x/loader.js": { notALoader: 1 } }, { appDir: "/proj/app" });
    expect(r.match("/x")).toBe(null);
  });

  test("named `loader` export is accepted (Phase B convention)", async () => {
    const r = createLoaderRegistry(
      { "/proj/app/x/loader.js": { loader: () => "named" } },
      { appDir: "/proj/app" },
    );
    expect(await r.load(r.match("/x"))).toBe("named");
  });
});

describe("query", () => {
  test("a repeated name keeps its last value; the request has them all", async () => {
    const registry = createLoaderRegistry(
      {
        "/proj/app/search/loader.js": mod(({ query, request }) => ({
          query,
          all: new URL(request.url).searchParams.getAll("tag"),
        })),
      },
      { appDir: "/proj/app" },
    );
    const res = await registry.handle(new Request("http://localhost/search/__data.json?tag=a&tag=b"));
    expect(await res.json()).toEqual({ query: { tag: "b" }, all: ["a", "b"] });
  });
});

describe("registry precedence", () => {
  test("static beats [param] beats catch-all, whatever the param names", () => {
    const registry = createLoaderRegistry(
      {
        "/proj/app/items/[...everything]/loader.js": mod(() => "rest"),
        "/proj/app/items/[id]/loader.js": mod(() => "id"),
        "/proj/app/items/new/loader.js": mod(() => "new"),
      },
      { appDir: "/proj/app" },
    );
    expect(registry.match("/items/new").route).toBe("/items/new");
    expect(registry.match("/items/7").route).toBe("/items/[id]");
    expect(registry.match("/items/a/b").route).toBe("/items/[...everything]");
    expect(registry.routes).toEqual(["/items/new", "/items/[id]", "/items/[...everything]"]);
  });
});

describe("i18n locale prefix", () => {
  const registry = createLoaderRegistry(
    { "/proj/app/todos/loader.js": mod(({ locale }) => ({ locale })) },
    { appDir: "/proj/app", i18n: { locales: ["en", "fr"], defaultLocale: "en" } },
  );

  test("a non-default prefix is stripped and recorded", async () => {
    const m = registry.match("/fr/todos");
    expect(m.route).toBe("/todos");
    expect(m.locale).toBe("fr");
    expect(await registry.load(m)).toEqual({ locale: "fr" });
  });

  test("the bare path carries the default locale", () => {
    expect(registry.match("/todos").locale).toBe("en");
  });
});

describe("load context", () => {
  test("params, query, request, locale, locals all reach the loader", async () => {
    let seen;
    const registry = createLoaderRegistry(
      { "/proj/app/items/[id]/loader.js": mod((ctx) => (seen = ctx) && ctx.params.id) },
      { appDir: "/proj/app" },
    );
    const request = new Request("http://x/items/7/__data.json");
    const result = await registry.load(registry.match("/items/7"), { request, query: { q: "1" } });
    expect(result).toBe("7");
    expect(seen.params).toEqual({ id: "7" });
    expect(seen.query).toEqual({ q: "1" });
    expect([...seen.searchParams]).toEqual([]);
    await registry.handle(new Request("http://x/items/7/__data.json?tag=a&tag=b"));
    expect([seen.query, seen.searchParams.getAll("tag")]).toEqual([{ tag: "b" }, ["a", "b"]]);
    await registry.load(registry.match("/items/7"), { query: { q: "1" } });
    expect(seen.searchParams.get("q")).toBe("1");
    await registry.load(registry.match("/items/7"), { request, query: { q: "1" } });
    expect(seen.request).toBe(request);
    expect(seen.locale).toBe(null);
    expect(seen.locals).toEqual({});
  });

  test("middleware locals reach the loader (load and the data endpoint)", async () => {
    let seen;
    const registry = createLoaderRegistry(
      { "/proj/app/todos/loader.js": mod((ctx) => (seen = ctx) && { user: ctx.locals.user }) },
      { appDir: "/proj/app" },
    );
    const locals = { user: "ada" }; // stamped upstream by pipeline middleware
    await registry.load(registry.match("/todos"), { locals });
    expect(seen.locals).toBe(locals);

    const res = await registry.handle(new Request("http://x/todos/__data.json"), { locals });
    expect(await res.json()).toEqual({ user: "ada" });
  });

  test("request is undefined when the caller has none (SSG prerender)", async () => {
    let seen;
    const registry = createLoaderRegistry(
      { "/proj/app/todos/loader.js": mod((ctx) => (seen = ctx) && null) },
      { appDir: "/proj/app" },
    );
    await registry.load(registry.match("/todos"));
    expect(seen.request).toBe(undefined);
    expect(seen.query).toEqual({});
  });

  test("loadSerialized returns the data and its escaped JSON", async () => {
    const registry = createLoaderRegistry(
      { "/proj/app/todos/loader.js": mod(() => ({ html: "</script>" })) },
      { appDir: "/proj/app" },
    );
    const { data, json } = await registry.loadSerialized(registry.match("/todos"));
    expect(data).toEqual({ html: "</script>" });
    expect(json).not.toContain("</script>");
    expect(JSON.parse(json)).toEqual({ html: "</script>" });
  });
});

describe("handle — the __data.json endpoint", () => {
  const registry = createLoaderRegistry(
    {
      "/proj/app/todos/loader.js": mod(({ query }) => ({ items: ["alpha"], q: query.q ?? null })),
      "/proj/app/items/[id]/loader.js": mod(({ params }) => {
        if (params.id === "missing") notFound();
        return { id: params.id };
      }),
      "/proj/app/boom/loader.js": mod(() => {
        throw new Error("BOOM");
      }),
    },
    { appDir: "/proj/app" },
  );

  test("a loader's thrown redirect is answered as a header the router follows; other Responses pass through", async () => {
    const thrown = createLoaderRegistry({
      "/proj/app/old/loader.js": { default: () => { throw new Response(null, { status: 302, headers: [["location", "/new"], ["set-cookie", "a=1"], ["set-cookie", "b=2"]] }); } },
      "/proj/app/secret/loader.js": { default: () => { throw new Response("no", { status: 403 }); } },
    }, { appDir: "/proj/app" });
    const moved = await thrown.handle(new Request("http://x/old/__data.json"));
    expect(moved.status).toBe(200);
    expect(moved.headers.get("x-afw-redirect")).toBe("/new");
    expect(moved.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    const refused = await thrown.handle(new Request("http://x/secret/__data.json"));
    expect(refused.status).toBe(403);
  });

  test("a non-data path is not ours (null → caller falls through)", async () => {
    expect(await registry.handle(new Request("http://x/todos"))).toBe(null);
  });

  test("GET returns the raw loader JSON with json/no-store headers", async () => {
    const res = await registry.handle(new Request("http://x/todos/__data.json"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ items: ["alpha"], q: null });
  });

  test("the query string reaches the loader", async () => {
    const res = await registry.handle(new Request("http://x/todos/__data.json?q=abc"));
    expect((await res.json()).q).toBe("abc");
  });

  test("HEAD carries status/headers with no body", async () => {
    const res = await registry.handle(new Request("http://x/todos/__data.json", { method: "HEAD" }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });

  test("dynamic params resolve on the endpoint too", async () => {
    const res = await registry.handle(new Request("http://x/items/7/__data.json"));
    expect(await res.json()).toEqual({ id: "7" });
  });

  test("a data URL with no loader is a 404 (reserved — never falls through)", async () => {
    const res = await registry.handle(new Request("http://x/nope/__data.json"));
    expect(res.status).toBe(404);
  });

  test("notFound() from the loader is a 404", async () => {
    const res = await registry.handle(new Request("http://x/items/missing/__data.json"));
    expect(res.status).toBe(404);
  });

  test("a throwing loader is a 500 JSON error", async () => {
    const res = await registry.handle(new Request("http://x/boom/__data.json"));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Internal Server Error");
  });

  test("non-GET/HEAD methods are 405 with Allow", async () => {
    const res = await registry.handle(new Request("http://x/todos/__data.json", { method: "POST" }));
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("GET, HEAD");
  });

  test("root data URL maps to the root loader", async () => {
    const r = createLoaderRegistry({ "/proj/app/loader.js": mod(() => "root") }, { appDir: "/proj/app" });
    const res = await r.handle(new Request("http://x/__data.json"));
    expect(await res.json()).toBe("root");
  });
});

describe("serialization + notFound", () => {
  test("serializeRouteData escapes < so the payload can't close a script", () => {
    expect(serializeRouteData({ s: "</script><b>" })).toBe('{"s":"\\u003c/script>\\u003cb>"}');
  });

  test("undefined serializes to the empty string (no payload)", () => {
    expect(serializeRouteData(undefined)).toBe("");
  });

  test("isNotFound is a property check, not instanceof (cross-bundle safe)", () => {
    let caught;
    try {
      notFound("gone");
    } catch (e) {
      caught = e;
    }
    expect(isNotFound(caught)).toBe(true);
    expect(caught.message).toBe("gone");
    // an error re-created across a bundle boundary still qualifies
    expect(isNotFound({ afwNotFound: true })).toBe(true);
    expect(isNotFound(new Error("x"))).toBe(false);
    expect(isNotFound(null)).toBe(false);
  });
});

describe("layout loaders", () => {
  const files = (extra = {}) => ({
    "/proj/app/layout.loader.js": mod(() => ({ site: "acme" })),
    "/proj/app/dash/layout.loader.js": mod(({ params, locals }) => ({ user: locals.user ?? "ada", team: params.team })),
    "/proj/app/dash/[team]/loader.js": mod(({ params }) => ({ page: `team ${params.team}`, site: "page wins" })),
    ...extra,
  });
  const pageRoutes = ["/", "/dash", "/dash/[team]", "/dash/settings", "/about"];
  const registry = createLoaderRegistry(files(), { appDir: "/proj/app", pageRoutes });

  test("layout.loader files key by their layout's folder", () => {
    expect(loaderRouteFromPath("/proj/app/dash/layout.loader.ts", "/proj/app")).toBe("/dash");
    expect(loaderRouteFromPath("/proj/app/layout.loader.js", "/proj/app")).toBe("/");
  });

  test("every page beneath a layout loader matches, with or without its own loader", () => {
    expect(registry.routes).toEqual(expect.arrayContaining(["/", "/about", "/dash", "/dash/[team]", "/dash/settings"]));
    expect(registry.match("/dash/settings").layouts.map((l) => l.route)).toEqual(["/", "/dash"]);
    expect(registry.match("/dash/settings").fn).toBe(null);
    expect(registry.match("/about").layouts.map((l) => l.route)).toEqual(["/"]);
  });

  test("results merge outermost first, the page's on top, with the whole context", async () => {
    expect(await registry.load(registry.match("/dash/red"), { locals: { user: "grace" } })).toEqual({
      site: "page wins", user: "grace", team: "red", page: "team red",
    });
    expect(await registry.load(registry.match("/dash/settings"))).toEqual({ site: "acme", user: "ada", team: undefined });
  });

  test("loaders run in parallel", async () => {
    const started = [];
    const slow = (name) => mod(async () => { started.push(name); await new Promise((r) => setTimeout(r, 30)); return { [name]: true }; });
    const r = createLoaderRegistry({
      "/proj/app/layout.loader.js": slow("root"),
      "/proj/app/a/layout.loader.js": slow("a"),
      "/proj/app/a/loader.js": slow("page"),
    }, { appDir: "/proj/app", pageRoutes: ["/a"] });
    const pending = r.load(r.match("/a"));
    await Promise.resolve();
    expect(started.sort()).toEqual(["a", "page", "root"]);
    expect(await pending).toEqual({ root: true, a: true, page: true });
  });

  test("a chain whose loaders do not all return objects is an error", async () => {
    const r = createLoaderRegistry(files({ "/proj/app/about/loader.js": mod(() => ["x"]) }), { appDir: "/proj/app", pageRoutes });
    await expect(r.load(r.match("/about"))).rejects.toThrow("must return objects");
  });

  test("a single loader's result passes through unchanged", async () => {
    const r = createLoaderRegistry({ "/proj/app/list/loader.js": mod(() => [1, 2]) }, { appDir: "/proj/app" });
    expect(await r.load(r.match("/list"))).toEqual([1, 2]);
  });

  test("a failing layout loader is tagged with its folder, also in the data endpoint's 500", async () => {
    const r = createLoaderRegistry(files({ "/proj/app/dash/layout.loader.js": mod(() => { throw new Error("db down"); }) }), { appDir: "/proj/app", pageRoutes });
    const error = await r.load(r.match("/dash/settings")).catch((e) => e);
    expect(error.afwLayoutRoute).toBe("/dash");
    const res = await r.handle(new Request("http://x/dash/settings/__data.json"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal Server Error", layout: "/dash" });
  });

  test("the data endpoint serves the merged data for a page without its own loader", async () => {
    const res = await registry.handle(new Request("http://x/dash/settings/__data.json"));
    expect(await res.json()).toEqual({ site: "acme", user: "ada" });
  });
});

describe("_params files", () => {
  const id = { default: { "~standard": { validate: ({ id }) => (/^\d+$/.test(id) ? { value: { id: Number(id) } } : { issues: [{ message: "no" }] }) } } };

  test("the loaders get checked params, and do not run for refused ones", async () => {
    const seen = [];
    const registry = createLoaderRegistry(
      { "/proj/app/p/[id]/loader.js": { default: ({ params }) => (seen.push(params), params) } },
      { appDir: "/proj/app", params: { "/p/[id]": id } },
    );
    const ok = await registry.handle(new Request("http://x/p/7/__data.json"));
    expect(await ok.json()).toEqual({ id: 7 });
    expect((await registry.handle(new Request("http://x/p/abc/__data.json"))).status).toBe(404);
    const refused = await registry.load(registry.match("/p/abc")).then(() => null, (e) => e);
    expect(isNotFound(refused)).toBe(true);
    expect(refused.message).toContain("/p/[id]");
    expect(seen).toEqual([{ id: 7 }]);
  });
});

test("without an i18n option, the registry uses the router's locales", () => {
  const registry = createLoaderRegistry({ "/proj/app/todos/loader.js": mod(() => 1) }, { appDir: "/proj/app" });
  expect(registry.match("/fr/todos")).toBe(null);
  expect(registry.match("/todos").locale).toBe(null);
  configureI18n({ locales: ["en", "fr"], defaultLocale: "en" });
  try {
    expect(registry.match("/fr/todos").locale).toBe("fr");
    expect(registry.match("/todos").locale).toBe("en");
  } finally {
    configureI18n(null);
  }
});

test("page and layout loaders get the platform's env and ctx", async () => {
  const env = { DB: "d1" }, ctx = { waitUntil() {} };
  const registry = createLoaderRegistry({
    "/proj/app/dash/layout.loader.js": mod((c) => ({ layoutDb: c.env?.DB, layoutCtx: c.ctx === ctx })),
    "/proj/app/dash/loader.js": mod((c) => ({ db: c.env?.DB, ctx: c.ctx === ctx })),
  }, { appDir: "/proj/app" });
  const request = new Request("http://x/dash/__data.json");
  expect(await (await registry.handle(request, { env, ctx })).json()).toEqual({ layoutDb: "d1", layoutCtx: true, db: "d1", ctx: true });
  // No platform arguments (Node, prerendering): undefined, not an error.
  expect(await (await registry.handle(request)).json()).toEqual({ layoutCtx: false, ctx: false });
});
