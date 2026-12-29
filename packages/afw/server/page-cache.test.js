import { describe, expect, test } from "runtime:test";

import { createLoaderRegistry } from "./loader.js";
import { createPageCache, revalidatePath } from "./page-cache.js";

const data = (value) => `<script type="application/json" id="__afw_data">${JSON.stringify(value)}</script>`;
const ask = (path, init, origin = "http://a.test") => new Request(`${origin}${path}`, init);
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A cache over `/blog/*` (server) and `/legal/*` (static), 60s each, with a clock and a render log. */
function setup(options = {}) {
  const state = { time: 1000, renders: [], next: null, built: {} };
  const cache = createPageCache({
    seconds: { "/blog/[slug]": 60, "/legal/[slug]": 60, "/": 60 },
    renders: { "/blog/[slug]": "server", "/legal/[slug]": "static", "/": "server" },
    matchRoute: (path) => {
      const at = path.replace(/^\/fr(?=\/|$)/, "") || "/";
      return at === "/" ? { route: "/" } : /^\/(blog|legal)\/[^/]+\/?$/.test(at) ? { route: `/${at.split("/")[1]}/[slug]` } : { route: "/live" };
    },
    now: () => state.time, ...options,
  });
  const source = {
    built: async (path) => state.built[path] ?? null,
    render: async (url, context) => {
      state.renders.push(url.pathname + url.search);
      const n = state.renders.length;
      if (state.next) return state.next(url, context, n);
      return { status: 200, html: `v${n}${data({ n })}` };
    },
  };
  const page = async (path, init, origin) => {
    const res = await cache.page(ask(path, init, origin), {}, source);
    return res && `${res.headers.get("x-afw-cache")} ${res.status} ${(await res.text()).split("<")[0]}`;
  };
  return { state, cache, source, page };
}

describe("page cache", () => {
  test("covers only the routes with a revalidate", () => {
    const { cache } = setup();
    expect(["/blog/a", "/legal/x", "/", "/live"].map(cache.covers)).toEqual([true, true, true, false]);
  });

  test("a page is rendered once, reused, then refreshed behind the visitor", async () => {
    const { state, page } = setup();
    expect(await page("/blog/a")).toBe("miss 200 v1");
    state.time += 59_999;
    expect(await page("/blog/a")).toBe("hit 200 v1");
    state.time += 1;
    expect(await page("/blog/a")).toBe("stale 200 v1");
    await tick();
    expect(await page("/blog/a")).toBe("hit 200 v2");
    expect(state.renders).toEqual(["/blog/a", "/blog/a"]);
  });

  test("visitors who arrive together share one render, and one refresh", async () => {
    const { state, page } = setup();
    expect(await Promise.all([page("/blog/a"), page("/blog/a"), page("/blog/a/")])).toEqual(["miss 200 v1", "miss 200 v1", "miss 200 v1"]);
    state.time += 60_000;
    await Promise.all([page("/blog/a"), page("/blog/a")]);
    await tick();
    expect(state.renders.length).toBe(2);
  });

  test("each query string and origin is a page of its own; a static page ignores the query", async () => {
    const { state, page } = setup();
    for (const path of ["/blog/a?p=1", "/blog/a?p=2", "/blog/a?p=1", "/legal/x?p=1", "/legal/x?p=2"]) await page(path);
    await page("/blog/a?p=1", {}, "http://other.test"); // a forged Host never reaches others
    expect(state.renders).toEqual(["/blog/a?p=1", "/blog/a?p=2", "/legal/x", "/blog/a?p=1"]);
  });

  test("HEAD gets the headers alone", async () => {
    const { page } = setup();
    expect(await page("/blog/a", { method: "HEAD" })).toBe("miss 200 ");
    expect(await page("/blog/a")).toBe("hit 200 v1");
  });

  test("a static page starts from the build's HTML and is refreshed at the first visit", async () => {
    const { state, page } = setup();
    state.built["/legal/x"] = "built";
    expect(await page("/legal/x")).toBe("stale 200 built");
    await tick();
    expect(await page("/legal/x")).toBe("hit 200 v1");
    revalidatePath("/legal/x");
    expect(await page("/legal/x")).toBe("miss 200 v2");
    state.built["/legal/y"] = "built";
    revalidatePath("/legal/y"); // before anyone asked for it: the built page is out of date
    expect(await page("/legal/y")).toBe("miss 200 v3");
  });

  test("the least recently used pages go when the cache is full, and never fall back to the build", async () => {
    const { state, page } = setup({ maxSize: 25 });
    state.built["/legal/x"] = "0123456789";
    state.next = async (url, _c, n) => ({ status: 200, html: `v${n}`.padEnd(10, ".") });
    await page("/legal/x");
    await tick();
    await page("/blog/a");
    await page("/legal/x"); // used again: /blog/a is the oldest now
    await page("/blog/b");
    expect(await page("/legal/x")).toMatch(/^hit/);
    expect(await page("/blog/a")).toMatch(/^miss/);
    await page("/blog/b");
    expect(await page("/legal/x")).toMatch(/^miss 200 v/);
    state.next = async () => ({ status: 200, html: "x".repeat(26) });
    expect(await page("/blog/huge")).toMatch(/^miss/);
    expect(await page("/blog/huge")).toMatch(/^miss/);
  });
});

describe("page cache — what is not stored", () => {
  test("a 404 or an error page is sent and rendered again next time", async () => {
    const { state, page } = setup();
    for (const status of [404, 500]) {
      state.next = async () => ({ status, html: "no" });
      expect(await page("/blog/a")).toBe(`miss ${status} no`);
      expect(await page("/blog/a")).toBe(`miss ${status} no`);
    }
    state.next = async () => null;
    expect(await page("/blog/a")).toBe(null);
  });

  test("a loader's redirect reaches every visitor waiting for it", async () => {
    const { state, cache, source } = setup();
    state.next = async () => { throw new Response(null, { status: 302, headers: { location: "/x" } }); };
    const all = await Promise.all([1, 2].map(() => cache.page(ask("/blog/a"), {}, source)));
    expect(all.map((r) => [r.status, r.headers.get("location")])).toEqual([[302, "/x"], [302, "/x"]]);
    expect(state.renders.length).toBe(1);
  });

  test("a failed refresh keeps the page and waits before the next try", async () => {
    const { state, page } = setup();
    await page("/blog/a");
    for (const fail of [async () => { throw new Error("db down"); }, async () => ({ status: 500, html: "oops" }), async () => { throw new Response(null, { status: 503 }); }]) {
      state.time += 60_000;
      state.next = fail;
      const before = state.renders.length;
      expect(await page("/blog/a")).toBe("stale 200 v1");
      await tick();
      expect(await page("/blog/a")).toBe("hit 200 v1");
      expect(state.renders.length).toBe(before + 1);
      state.time += 10_000;
      expect(await page("/blog/a")).toBe("stale 200 v1");
      await tick();
    }
    state.next = null;
    state.time += 10_000;
    await page("/blog/a");
    await tick();
    expect(await page("/blog/a")).toMatch(/^hit 200 v\d+$/);
    expect(await page("/blog/a")).not.toBe("hit 200 v1");
  });

  test("a page that is gone at the refresh is dropped", async () => {
    const { state, page } = setup();
    state.built["/legal/x"] = "built";
    state.next = async () => ({ status: 404, html: "gone" });
    expect(await page("/legal/x")).toBe("stale 200 built");
    await tick();
    expect(await page("/legal/x")).toBe("miss 404 gone");
  });

  test("development renders every time and sends no cache header", async () => {
    const { page } = setup({ store: false });
    expect(await page("/blog/a")).toBe("null 200 v1");
    expect(await page("/blog/a")).toBe("null 200 v2");
  });
});

describe("page cache — one visitor's page is never another's", () => {
  test("reading cookies, headers or locals throws and names the route", async () => {
    const reads = [
      ({ request }) => request.headers.get("cookie"),
      ({ request }) => new Headers(request.headers),
      ({ locals }) => locals.user,
      ({ locals }) => ({ ...locals }),
      ({ locals }) => "user" in locals,
      ({ locals }) => { locals.x = 1; },
    ];
    for (const read of reads) {
      const { state, page } = setup();
      state.next = async (_url, context) => ({ status: 200, html: String(read(context)) });
      await expect(page("/blog/a", { headers: { cookie: "s=secret" } })).rejects.toThrow(/\/blog\/\[slug\] reads .*revalidate/);
    }
  });

  test("the loader sees the URL, and nothing of the visitor even if it copies the request", async () => {
    const { state, page } = setup();
    state.next = async (_url, { request }) => ({ status: 200, html: `${request.method} ${request.url} ${[...new Request(request.url, { method: request.method }).headers].length}` });
    expect(await page("/blog/a?p=1", { headers: { cookie: "s=secret" } })).toBe("miss 200 GET http://a.test/blog/a?p=1 0");
  });
});

describe("revalidatePath", () => {
  test("drops every query string, locale and spelling of the path, and no other page", async () => {
    const { state, page } = setup({ i18n: { locales: ["en", "fr"], defaultLocale: "en" } });
    const paths = ["/blog/a", "/blog/a?p=1", "/fr/blog/a", "/blog/caf%C3%A9", "/blog/b"];
    for (const path of paths) await page(path);
    revalidatePath("/blog/a/");
    revalidatePath("/blog/café");
    state.renders.length = 0;
    for (const path of paths) await page(path);
    expect(state.renders).toEqual(paths.slice(0, 4));
    revalidatePath("/fr/blog/b"); // from any locale
    expect(await page("/blog/b")).toMatch(/^miss/);
  });

  test("a render that began before it is not stored", async () => {
    const { state, page } = setup();
    let finish;
    state.next = () => new Promise((resolve) => { finish = () => resolve({ status: 200, html: "old" }); });
    const early = page("/blog/a");
    await tick();
    revalidatePath("/blog/a");
    state.next = async () => ({ status: 200, html: "new" });
    expect(await page("/blog/a")).toBe("miss 200 new");
    finish();
    expect(await early).toBe("miss 200 old");
    expect(await page("/blog/a")).toBe("hit 200 new");
  });

  test("what is not a page's path throws", () => {
    for (const path of [undefined, "", "blog", "//evil.test", "http://a.test/", "/blog?p=1", "/blog#x", "/blog/[slug]", "/[...rest]"]) {
      expect(() => revalidatePath(path)).toThrow(/revalidatePath/);
    }
    revalidatePath("/not/cached");
  });
});

describe("loader data of a cached page", () => {
  const registry = () => {
    const calls = [];
    const loaders = createLoaderRegistry({
      "/app/blog/[slug]/loader.js": { default: ({ params, request, locals }) => { calls.push(params.slug); if (params.slug === "private") return locals.user; if (params.slug === "moved") throw new Response(null, { status: 302, headers: { location: "/blog/a" } }); return { live: request.url }; } },
    });
    return { calls, loaders };
  };
  const get = async (res) => (res ? [res.headers.get("x-afw-cache"), res.status, await res.json()] : null);

  test("comes from the page's own HTML, whichever is asked for first", async () => {
    const { state, cache, source, page } = setup();
    const { calls, loaders } = registry();
    expect(await get(await cache.data(ask("/blog/a/__data.json?p=1"), {}, source, loaders))).toEqual(["miss", 200, { n: 1 }]);
    expect(await page("/blog/a?p=1")).toBe("hit 200 v1");
    expect(await get(await cache.data(ask("/blog/a/__data.json?p=1"), {}, source, loaders))).toEqual(["hit", 200, { n: 1 }]);
    expect([state.renders.length, calls]).toEqual([1, []]);
  });

  test("other requests pass: another route, a method, a page without a loader", async () => {
    const { cache, source } = setup();
    const { loaders } = registry();
    for (const request of [ask("/live/__data.json"), ask("/blog/a"), ask("/legal/x/__data.json"), ask("/blog/a/__data.json", { method: "POST" })]) {
      expect(await cache.data(request, {}, source, loaders)).toBe(null);
    }
  });

  test("a redirect keeps its route-data form, and private reads fail there too", async () => {
    const { state, cache, source } = setup();
    const { loaders } = registry();
    state.next = async () => { throw new Response(null, { status: 302, headers: { location: "/blog/a" } }); };
    const moved = await cache.data(ask("/blog/moved/__data.json"), {}, source, loaders);
    expect([moved.status, moved.headers.get("x-afw-redirect")]).toEqual([200, "/blog/a"]);
    for (const from of [source, undefined]) {
      state.next = async (_url, { locals }) => ({ status: 200, html: locals.user });
      expect((await cache.data(ask("/blog/private/__data.json", { headers: { cookie: "s=1" } }), {}, from, loaders)).status).toBe(500);
    }
  });

  test("a page's text that looks like the data script does not replace it", async () => {
    const { state, cache, source } = setup();
    const { loaders } = registry();
    state.next = async () => ({ status: 200, html: `${data({ fake: true })}<p>x</p>${data({ real: true })}</body>` });
    expect((await get(await cache.data(ask("/blog/a/__data.json"), {}, source, loaders)))[2]).toEqual({ real: true });
  });
});
