import { afterEach, beforeEach, describe, expect, test } from "runtime:test";

import { clientRoute, configureI18n, localizePath, matchRoute, registerRoutes, router, routes, setRouteState } from "../runtime/router.js";
import { defineSSG, ssgComponent } from "./ssg-runtime.js";
import { lazyComponent } from "./builtins.js";
import { collectRoutePaths, registerStaticPaths, renderRoute, renderToString } from "./render.js";

// An SSG page render fn (what the SSG backend emits): returns an HTML string.
function page(html) {
  return { default: (props) => (typeof html === "function" ? html(props) : html) };
}

// The route table is a module singleton shared with the client router, so a sibling
// suite that registers routes/layouts and doesn't clean up would otherwise leak into
// the *first* test here (e.g. a leftover root layout wrapping this page's HTML, breaking
// an exact-equality assertion). Reset before each test too — not just after — so this
// suite is isolated regardless of which file the runner ran before it.
const resetRoutes = () => {
  routes.pages = {};
  routes.layouts = {};
  routes.loading = {};
  routes.errors = {};
  routes.notFound = null;
};
beforeEach(resetRoutes);
afterEach(resetRoutes);

describe("lazy components on the server", () => {
  test("render their placeholder: nothing displayed, children kept for hydration", () => {
    const Chart = lazyComponent(() => import("./never-loaded-on-the-server.js"), "afw-lazy-chart-test");
    expect(Chart.tag).toBe("afw-lazy-chart-test");
    const html = ssgComponent(Chart.tag, {}, "<b>kid</b>");
    expect(html).toBe('<afw-lazy-chart-test><template shadowrootmode="open"><style>:host{display:contents}</style></template><!--c[afw-lazy-chart-test--><b>kid</b><!--c]afw-lazy-chart-test--></afw-lazy-chart-test>');
  });
});

describe("route groups and optional segments on the server", () => {
  test("a grouped page renders at its URL inside its group's layout", async () => {
    registerRoutes({
      "/app/(marketing)/layout.jsx": { default: ({ children }) => `<header>marketing</header>${children}` },
      "/app/(marketing)/pricing/page.jsx": page("<p>pricing</p>"),
      "/app/(app)/layout.jsx": { default: ({ children }) => `<aside>app</aside>${children}` },
      "/app/(app)/dashboard/page.jsx": page("<p>dashboard</p>"),
    });
    expect((await renderRoute("/pricing")).html).toBe("<header>marketing</header><p>pricing</p>");
    expect((await renderRoute("/dashboard")).html).toBe("<aside>app</aside><p>dashboard</p>");
    expect((await collectRoutePaths()).paths.map((p) => p.path).sort()).toEqual(["/dashboard", "/pricing"]);
  });

  test("two groups holding the same page path are rejected", () => {
    expect(() => registerRoutes({ "/app/(a)/about/page.jsx": page(""), "/app/(b)/about/page.jsx": page("") })).toThrow("Two pages answer /about");
  });

  test("getStaticPaths may leave optional params out; their segments drop from the path", async () => {
    const docs = { default: ({ params }) => `<p>${params.lang ?? "default"}</p>`, getStaticPaths: () => [{}, { lang: "fr" }] };
    const shop = { default: () => "<p>shop</p>", getStaticPaths: () => [{ params: { filters: [] } }, { filters: ["red", "large"] }] };
    registerRoutes({ "/app/(site)/[[lang]]/docs/page.jsx": docs, "/app/shop/[[...filters]]/page.jsx": shop });
    const paths = (await collectRoutePaths()).paths.map((p) => p.path).sort();
    expect(paths).toEqual(["/docs", "/fr/docs", "/shop", "/shop/red/large"]);
    expect((await renderRoute("/docs")).html).toBe("<p>default</p>");
    expect((await renderRoute("/fr/docs")).html).toBe("<p>fr</p>");
  });
});

describe("route precedence on the server", () => {
  test("a page answers its own URL ahead of a sibling optional catch-all", async () => {
    registerRoutes({
      "/app/qa/routing/[[...filters]]/page.jsx": page(({ params }) => `<p>filters ${params.filters.join(",")}</p>`),
      "/app/qa/routing/page.jsx": page("<p>routing</p>"),
    });
    expect((await renderRoute("/qa/routing")).html).toBe("<p>routing</p>");
    expect((await renderRoute("/qa/routing/red/large")).html).toBe("<p>filters red,large</p>");
  });
});

describe("error.jsx on the server", () => {
  test("a failure renders the nearest error.jsx inside the layouts, status 500, with the client marker", async () => {
    registerRoutes({
      "/app/layout.jsx": { default: ({ children }) => `<main>${children}</main>` },
      "/app/error.jsx": { default: ({ error }) => `<p>error ${error.status}: ${error.message}</p>` },
      "/app/todos/page.jsx": page("<p>todos</p>"),
    });
    const result = await renderRoute("/todos", null, "", { error: Object.assign(new Error("db password is hunter2"), { status: 503 }) });
    expect(result.status).toBe(503);
    // esdev test runs in development, which shows the real message; production shows a generic one.
    expect(result.html).toBe("<main><p>error 503: db password is hunter2</p></main>");
    expect(JSON.parse(result.dataJson).__afwRouteError).toEqual({ status: 503, message: "db password is hunter2" });
  });

  test("a failed layout loader renders the error.jsx above that layout, inside the layouts above", async () => {
    registerRoutes({
      "/app/layout.jsx": { default: ({ children }) => `<main>${children}</main>` },
      "/app/error.jsx": { default: ({ error }) => `<p>root error: ${error.message}</p>` },
      "/app/dash/layout.jsx": { default: ({ children }) => `<aside>dash</aside>${children}` },
      "/app/dash/error.jsx": { default: () => "<p>dash error</p>" },
      "/app/dash/page.jsx": page("<p>dash page</p>"),
    });
    const failure = Object.assign(new Error("user service down"), { afwLayoutRoute: "/dash" });
    const result = await renderRoute("/dash", null, "", { error: failure });
    expect(result.status).toBe(500);
    expect(result.html).toBe("<main><p>root error: user service down</p></main>"); // no dash layout, not dash/error.jsx
    expect(JSON.parse(result.dataJson).__afwRouteError.layout).toBe("/dash");
  });

  test("a failed root layout loader has no error.jsx above it, so the failure stands", async () => {
    registerRoutes({
      "/app/layout.jsx": { default: ({ children }) => `<main>${children}</main>` },
      "/app/error.jsx": { default: () => "<p>error</p>" },
      "/app/page.jsx": page("<p>home</p>"),
    });
    await expect(renderRoute("/", null, "", { error: Object.assign(new Error("boom"), { afwLayoutRoute: "/" }) })).rejects.toThrow("boom");
  });

  test("without an error.jsx, the failure is rethrown", async () => {
    registerRoutes({ "/app/todos/page.jsx": page("<p>todos</p>") });
    await expect(renderRoute("/todos", null, "", { error: new Error("boom") })).rejects.toThrow("boom");
  });

  test("loading.jsx and error.jsx are never rendered as pages", async () => {
    registerRoutes({
      "/app/loading.jsx": page("<p>loading</p>"),
      "/app/error.jsx": page("<p>error</p>"),
      "/app/page.jsx": page("<p>home</p>"),
    });
    expect((await collectRoutePaths()).paths.map((p) => p.path)).toEqual(["/"]);
    expect((await renderRoute("/")).html).toBe("<p>home</p>");
  });
});

describe("server render (SSG, string-based)", () => {
  test("a layout reads the page's toc export through router.toc", async () => {
    const toc = [{ depth: 2, id: "usage", text: "Usage" }];
    registerRoutes({
      "/app/layout.jsx": { default: ({ children }) => `<nav>${router.toc.map((h) => h.id).join(",")}</nav>${children}` },
      "/app/docs/page.mdx": { ...page("<h2 id=\"usage\">Usage</h2>"), toc },
      "/app/plain/page.jsx": page("<p>no toc</p>"),
    });
    expect((await renderRoute("/docs")).html).toBe('<nav>usage</nav><h2 id="usage">Usage</h2>');
    // A page without the export gets an empty outline, never the previous page's.
    expect((await renderRoute("/plain")).html).toBe("<nav></nav><p>no toc</p>");
  });

  test("lazy bare factories keep props and attached metadata without being invoked as loaders again", async () => {
    const factory = Object.assign(({ params }) => `<p>${params.id}</p>`, {
      metadata: { description: "Factory metadata" },
      generateMetadata: ({ params }) => ({ title: `Post ${params.id}` }),
    });
    registerRoutes({ "/app/post/[id]/page.jsx": async () => factory });
    const result = await renderRoute("/post/7");
    expect(result.html).toBe("<p>7</p>");
    expect(result.metadata).toEqual({ description: "Factory metadata", title: "Post 7" });
  });

  test("SSR renders and reads metadata from the same lazily resolved namespaces", async () => {
    let pageLoads = 0, layoutLoads = 0;
    registerRoutes({
      "/app/layout.jsx": async () => {
        layoutLoads++;
        return { default: ({ children }) => `<main>${children}</main>`, metadata: { titleTemplate: "%s — Site" } };
      },
      "/app/post/[id]/page.jsx": async () => {
        pageLoads++;
        const load = pageLoads;
        return {
          default: ({ params }) => `<p>${params.id}:${load}</p>`,
          async generateMetadata({ params, query }) {
            await Promise.resolve();
            return { title: `${params.id}:${query.title}:${load}:${router.data.token}` };
          },
        };
      },
    });
    const result = await renderRoute("/post/9", null, "?title=Hello", { data: { token: "request" } });
    expect(result.html).toBe("<main><p>9:1</p></main>");
    expect(result.metadata).toEqual({ titleTemplate: "%s — Site", title: "9:Hello:1:request" });
    expect(pageLoads).toBe(1);
    expect(layoutLoads).toBe(1);
  });

  test("lazy static paths expand dynamic and catch-all routes and skip missing exports", async () => {
    registerRoutes({
      "/app/page.jsx": async () => { throw Error("static page should not need importing"); },
      "/app/post/[id]/page.jsx": async () => ({
        async getStaticPaths() { return [{ params: { id: "one" } }, { id: "two" }]; },
      }),
      "/app/docs/[...slug]/page.jsx": async () => ({
        default: Object.assign(() => "", { getStaticPaths: () => [{ slug: ["guide", "start"] }] }),
      }),
      "/app/unlisted/[id]/page.jsx": async () => ({}),
    });
    const result = await collectRoutePaths();
    expect(result.paths).toEqual([
      { path: "/", params: {}, route: "/" },
      { path: "/post/one", params: { id: "one" }, route: "/post/[id]" },
      { path: "/post/two", params: { id: "two" }, route: "/post/[id]" },
      { path: "/docs/guide/start", params: { slug: ["guide", "start"] }, route: "/docs/[...slug]" },
    ]);
    expect(result.skipped).toEqual(["/unlisted/[id]"]);
  });

  test("lazy static-path import and generator failures propagate", async () => {
    for (const entry of [
      async () => { throw Error("static paths failed"); },
      async () => ({ getStaticPaths: async () => { throw Error("static paths failed"); } }),
    ]) {
      routes.pages = { "/post/[id]": entry };
      await expect(collectRoutePaths()).rejects.toThrow("static paths failed");
    }
  });

  test("concurrent lazy pages and layouts keep router state and hydration props separate", async () => {
    defineSSG("afw-request", () => "island");
    const island = (where) => ssgComponent("afw-request", { where, id: router.params.id, token: router.data.token }, "");
    registerRoutes({
      "/app/post/[id]/page.jsx": async () => page(() =>
        `<article>${router.pathname}|${router.params.id}|${router.query.q}|${router.data.token}${island("page")}</article>`),
      "/app/layout.jsx": async () => ({
        default: ({ children }) => `<main>${router.params.id}|${router.data.token}${children}${island("layout")}</main>`,
      }),
    });
    const results = await Promise.all(["A", "B"].map((id) =>
      renderRoute(`/post/${id}`, null, `?q=query-${id}`, { data: { token: `token-${id}` } })));
    for (const [index, id] of ["A", "B"].entries()) {
      const result = results[index];
      expect(result.html).toContain(`<main>${id}|token-${id}`);
      expect(result.html).toContain(`/post/${id}|${id}|query-${id}|token-${id}`);
      expect(result.html).toContain('data-h="0"');
      expect(result.html).toContain('data-h="1"');
      expect(JSON.parse(result.hydration)).toEqual([
        { where: "page", id, token: `token-${id}` },
        { where: "layout", id, token: `token-${id}` },
      ]);
    }
  });

  test("async metadata keeps request state across awaits without changing ambient router state", async () => {
    setRouteState({ pathname: "/ambient", search: "?q=ambient", params: { id: "ambient" }, data: "ambient" });
    registerRoutes({
      "/app/post/[id]/page.jsx": {
        default: () => "<p>Post</p>",
        async generateMetadata() {
          const before = router.params.id;
          await new Promise((resolve) => setTimeout(resolve, before === "A" ? 10 : 0));
          return { title: `${before}|${router.params.id}|${router.query.q}|${router.data.token}` };
        },
      },
    });
    const [a, b] = await Promise.all([
      renderRoute("/post/A", null, "?q=one", { data: { token: "token-A" } }),
      renderRoute("/post/B", null, "?q=two", { data: { token: "token-B" } }),
    ]);
    expect(a.metadata.title).toBe("A|A|one|token-A");
    expect(b.metadata.title).toBe("B|B|two|token-B");
    expect(router.pathname).toBe("/ambient");
    expect(router.params).toEqual({ id: "ambient" });
    expect(router.query).toEqual({ q: "ambient" });
    expect(router.data).toBe("ambient");
    setRouteState();
  });

  test("concurrent locales remain separate in router getters and localized links", async () => {
    configureI18n({ locales: ["en", "fr"], defaultLocale: "en" });
    try {
      registerRoutes({
        "/app/post/[id]/page.jsx": {
          default: () => `<p>${router.locale}|${localizePath("/about")}</p>`,
          async generateMetadata() {
            await new Promise((resolve) => setTimeout(resolve, 0));
            return { title: `${router.locale}|${localizePath("/about")}` };
          },
        },
      });
      const [en, fr] = await Promise.all([renderRoute("/post/A"), renderRoute("/fr/post/B")]);
      expect(en.html).toBe("<p>en|/about</p>");
      expect(fr.html).toBe("<p>fr|/fr/about</p>");
      expect(en.metadata.title).toBe("en|/about");
      expect(fr.metadata.title).toBe("fr|/fr/about");
      expect(router.locale).toBe("en");
    } finally {
      configureI18n(null);
    }
  });

  test("failed page and metadata renders do not leak state or hydration into other renders", async () => {
    defineSSG("afw-failure-probe", () => "island");
    const island = () => ssgComponent("afw-failure-probe", { token: router.data.token }, "");
    const ambient = router.pathname;
    registerRoutes({
      "/app/bad-page/page.jsx": page(() => { island(); throw Error("page failed"); }),
      "/app/bad-metadata/page.jsx": {
        default: island,
        async generateMetadata() { await Promise.resolve(); throw Error("metadata failed"); },
      },
      "/app/good/page.jsx": page(island),
    });
    const [badPage, badMetadata, good] = await Promise.allSettled([
      renderRoute("/bad-page", null, "", { data: { token: "bad-page" } }),
      renderRoute("/bad-metadata", null, "", { data: { token: "bad-metadata" } }),
      renderRoute("/good", null, "", { data: { token: "good" } }),
    ]);
    expect(badPage.status).toBe("rejected");
    expect(badPage.reason.message).toBe("page failed");
    expect(badMetadata.status).toBe("rejected");
    expect(badMetadata.reason.message).toBe("metadata failed");
    expect(good.status).toBe("fulfilled");
    expect(JSON.parse(good.value.hydration)).toEqual([{ token: "good" }]);
    expect(good.value.html).toContain('data-h="0"');
    expect(router.pathname).toBe(ambient);
    const outside = ssgComponent("afw-failure-probe", { token: "outside" }, "");
    expect(outside).toContain("data-hp=");
    expect(outside).not.toContain("data-h=");
    expect(JSON.parse((await renderRoute("/good", null, "", { data: { token: "next" } })).hydration))
      .toEqual([{ token: "next" }]);
  });

  test("nested renders restore their parent's route state and keep island payloads separate", async () => {
    defineSSG("afw-nested-probe", () => "island");
    let nested;
    registerRoutes({
      "/app/post/[id]/page.jsx": {
        default: () => ssgComponent("afw-nested-probe", { id: router.params.id, token: router.data.token }, ""),
        async generateMetadata() {
          if (router.params.id === "outer") {
            nested = await renderRoute("/post/inner", null, "", { data: { token: "inner" } });
          }
          return { title: `${router.params.id}|${router.data.token}` };
        },
      },
    });
    const outer = await renderRoute("/post/outer", null, "", { data: { token: "outer" } });
    expect(outer.metadata.title).toBe("outer|outer");
    expect(nested.metadata.title).toBe("inner|inner");
    expect(JSON.parse(outer.hydration)).toEqual([{ id: "outer", token: "outer" }]);
    expect(JSON.parse(nested.hydration)).toEqual([{ id: "inner", token: "inner" }]);
    expect(outer.html).toContain('data-h="0"');
    expect(nested.html).toContain('data-h="0"');
  });

  test("cached module-level JSX keeps inline props independent of route hydration ids", async () => {
    defineSSG("afw-module-probe", () => "island");
    let module;
    registerRoutes({
      "/app/page.jsx": async () => {
        module ??= page(ssgComponent("afw-module-probe", { value: "cached" }, ""));
        return module;
      },
    });
    for (const result of await Promise.all([renderRoute("/"), renderRoute("/")])) {
      expect(result.html).toContain("data-hp=");
      expect(result.html).not.toContain("data-h=");
      expect(result.hydration).toBe("");
    }
  });

  test("renderToString returns a matched route's HTML", async () => {
    registerRoutes({ "/app/about/page.jsx": page("<h1>About us</h1>") });
    expect(await renderToString("/about")).toBe("<h1>About us</h1>");
  });

  test("renderRoute returns the island hydration payload (data-h ids + rich props)", async () => {
    // A page composing a component the way compiled SSG output does — via ssgComponent,
    // which the collector observes during the render.
    defineSSG("afw-badge", (p) => `<span>${p.meta.text}</span>`);
    registerRoutes({
      "/app/page.jsx": {
        default: () => `<div>${ssgComponent("afw-badge", { meta: { text: "hi", n: 7 } }, "")}</div>`,
      },
    });
    const result = await renderRoute("/");
    expect(result.html).toMatch(/<afw-badge[^>]*\bdata-h="0"/); // host keyed for hydration
    expect(result.html).not.toContain("meta="); // rich prop not a host attribute
    expect(JSON.parse(result.hydration)).toEqual([{ meta: { text: "hi", n: 7 } }]);
  });

  test("renderRoute yields an empty payload for a page with no islands", async () => {
    registerRoutes({ "/app/page.jsx": page("<h1>Home</h1>") });
    expect((await renderRoute("/")).hydration).toBe("");
  });

  test("wraps the page HTML in its layout chain", async () => {
    registerRoutes({
      "/app/layout.jsx": { default: ({ children }) => `<main>${children}</main>` },
      "/app/page.jsx": page("<h1>Home</h1>"),
    });
    expect(await renderToString("/")).toBe("<main><h1>Home</h1></main>");
  });

  test("a page can read route params via props", async () => {
    registerRoutes({ "/app/post/[id]/page.jsx": page((p) => `<article>${p.params.id}</article>`) });
    expect(await renderToString("/post/42")).toBe("<article>42</article>");
  });

  test("falls back to the 404 page; null when there is none", async () => {
    expect(await renderToString("/missing")).toBe(null);
    registerRoutes({ "/app/404.jsx": page("<p>Not found</p>") });
    expect(await renderToString("/missing")).toBe("<p>Not found</p>");
  });

  test("renderRoute returns html + resolved metadata, with params for dynamic routes", async () => {
    registerRoutes({
      "/app/post/[id]/page.jsx": {
        default: (p) => `<article>${p.params.id}</article>`,
        generateMetadata: ({ params }) => ({ title: `Post ${params.id}` }),
      },
    });
    const result = await renderRoute("/post/7", { id: "7" });
    expect(result.html).toBe("<article>7</article>");
    expect(result.metadata.title).toBe("Post 7");
  });

  test("renderRoute reports status 200 for a matched route", async () => {
    registerRoutes({ "/app/about/page.jsx": page("<h1>About</h1>") });
    const result = await renderRoute("/about");
    expect(result.status).toBe(200);
    expect(result.html).toBe("<h1>About</h1>");
  });

  test("renderRoute reports status 404 when a path falls back to the 404 page", async () => {
    registerRoutes({ "/app/404.jsx": page("<p>Not found</p>") });
    const result = await renderRoute("/missing");
    // The 404 page still renders (so the server can return a real page) but the
    // status flags the miss so the SSR server sends HTTP 404.
    expect(result.status).toBe(404);
    expect(result.html).toBe("<p>Not found</p>");
  });

  test("renderRoute returns null when there is no match and no 404 page", async () => {
    registerRoutes({ "/app/page.jsx": page("<h1>Home</h1>") });
    expect(await renderRoute("/missing")).toBe(null);
  });

  test("renderRoute exposes options.data to the page as router.data", async () => {
    registerRoutes({
      "/app/todos/page.jsx": page(() => `<ul>${router.data.items.join(",")}</ul>`),
    });
    const result = await renderRoute("/todos", null, "", { data: { items: ["a", "b"] } });
    expect(result.html).toBe("<ul>a,b</ul>");
  });

  test("a render without data resets router.data (no stale carry-over)", async () => {
    registerRoutes({
      "/app/todos/page.jsx": page(() => `<i>${String(router.data)}</i>`),
    });
    await renderRoute("/todos", null, "", { data: { x: 1 } });
    expect(await renderToString("/todos")).toBe("<i>undefined</i>");
  });

  test("collectRoutePaths returns {path, params}; skips param routes without getStaticPaths", async () => {
    registerRoutes({
      "/app/page.jsx": page("<i>h</i>"),
      "/app/about/page.jsx": page("<i>a</i>"),
      "/app/post/[id]/page.jsx": page("<i>p</i>"),
    });
    const { paths, skipped } = await collectRoutePaths();
    expect(paths.map((p) => p.path).sort()).toEqual(["/", "/about"]);
    expect(paths.every((p) => typeof p.params === "object")).toBe(true);
    expect(skipped).toEqual(["/post/[id]"]);
  });

  test("collectRoutePaths expands a param route via getStaticPaths, carrying params", async () => {
    registerRoutes({
      "/app/post/[id]/page.jsx": {
        default: () => "<article/>",
        getStaticPaths: () => [{ params: { id: "1" } }, { params: { id: "2" } }],
      },
    });
    const { paths, skipped } = await collectRoutePaths();
    expect(paths.map((p) => p.path).sort()).toEqual(["/post/1", "/post/2"]);
    expect(paths.find((p) => p.path === "/post/1").params).toEqual({ id: "1" });
    expect(skipped).toEqual([]);
  });
});


test("generated URL segments encode and decode once, including catch-all segments", async () => {
  resetRoutes();
  registerRoutes({ "/app/post/[...slug]/page.jsx": {
    default: () => "",
    getStaticPaths: () => [{ params: { slug: ["hello world", "தமிழ்", "100%", "what?#"] } }],
  } });
  const { paths } = await collectRoutePaths();
  expect(paths[0].path).toBe("/post/hello%20world/%E0%AE%A4%E0%AE%AE%E0%AE%BF%E0%AE%B4%E0%AF%8D/100%25/what%3F%23");
  expect(matchRoute(paths[0].path).params).toEqual(paths[0].params);
  expect(matchRoute("/post/%broken")).toBe(null);
});

test("static paths reject missing, unsafe and invalid parameter values", async () => {
  for (const params of [{}, { id: "" }, { id: ".." }, { id: "a/b" }, { id: "a\\b" },
    { id: "\u0000" }, { id: "\ud800" }, { id: null }, { id: true }, { id: {} }, { id: Infinity }]) {
    resetRoutes();
    registerRoutes({ "/app/post/[id]/page.jsx": { default: () => "", getStaticPaths: () => [{ params }] } });
    await expect(collectRoutePaths()).rejects.toThrow("getStaticPaths for /post/[id]");
  }
  resetRoutes();
  registerRoutes({ "/app/post/[...id]/page.jsx": { default: () => "", getStaticPaths: () => [{ params: { id: [] } }] } });
  await expect(collectRoutePaths()).rejects.toThrow("must not be empty");
});

test("static paths reject malformed results and unsupported page props", async () => {
  for (const entries of [null, {}, [null], ["hello"], [{ params: null }], [{ params: { id: "1" }, props: { title: "One" } }]]) {
    resetRoutes();
    registerRoutes({ "/app/post/[id]/page.jsx": { default: () => "", getStaticPaths: () => entries } });
    await expect(collectRoutePaths()).rejects.toThrow();
  }
});

test("static paths reject repeated generated URLs", async () => {
  resetRoutes();
  registerRoutes({ "/app/post/[id]/page.jsx": { default: () => "", getStaticPaths: () => [{ id: 1 }, { id: "1" }] } });
  await expect(collectRoutePaths()).rejects.toThrow("Duplicate static path");
});

test("static paths reject collisions with existing static routes", async () => {
  resetRoutes();
  registerRoutes({
    "/app/post/hello/page.jsx": page("Hello"),
    "/app/post/[id]/page.jsx": { default: () => "", getStaticPaths: () => [{ id: "hello" }] },
  });
  await expect(collectRoutePaths()).rejects.toThrow("Duplicate static path");
});

describe("client routes on the server", () => {
  // A layout as the SSG backend emits it: its `{children}` region is bracketed by markers.
  const layout = (tag, metadata) => ({
    default: ({ children }) => `<${tag}><!--[-->${children ?? ""}<!--]--></${tag}>`,
    ...(metadata ? { metadata } : {}),
  });

  test("a client page renders the layouts around an empty region, without its module", async () => {
    registerRoutes({
      "/app/layout.jsx": layout("main", { title: "Site" }),
      "/app/admin/layout.jsx": layout("section", { description: "Admin area" }),
      "/app/admin/page.jsx": clientRoute(),
    });
    const out = await renderRoute("/admin");
    expect(out.html).toBe("<main><!--[--><section><!--[--><!--]--></section><!--]--></main>");
    expect(out.client).toBe(true);
    expect(out.status).toBe(200);
    expect(out.metadata.title).toBe("Site");
    expect(out.metadata.description).toBe("Admin area");
  });

  test("a client layout stops the server render: it and everything inside it render in the browser", async () => {
    registerRoutes({
      "/app/layout.jsx": layout("main"),
      "/app/admin/layout.jsx": clientRoute(),
      "/app/admin/users/page.jsx": clientRoute(),
    });
    expect((await renderRoute("/admin/users")).html).toBe("<main><!--[--><!--]--></main>");
  });

  test("a client route with no server layout renders nothing inside #app", async () => {
    registerRoutes({ "/app/dashboard/page.jsx": clientRoute() });
    const out = await renderRoute("/dashboard");
    expect(out.html).toBe("");
    expect(out.client).toBe(true);
  });

  test("a server page beside a client one is unaffected", async () => {
    registerRoutes({
      "/app/layout.jsx": layout("main"),
      "/app/page.jsx": page("<p>home</p>"),
      "/app/admin/page.jsx": clientRoute(),
    });
    const out = await renderRoute("/");
    expect(out.html).toBe("<main><!--[--><p>home</p><!--]--></main>");
    expect(out.client).toBe(undefined);
  });
});

describe("static paths from _config.js", () => {
  afterEach(() => registerStaticPaths({}));

  test("a config's paths list a dynamic route's pages, before the page's getStaticPaths", async () => {
    registerRoutes({
      "/app/posts/[slug]/page.jsx": { default: () => "", getStaticPaths: () => [{ slug: "from-page" }] },
      "/app/docs/[...parts]/page.jsx": { default: () => "", getStaticPaths: () => [{ parts: ["page"] }] },
    });
    registerStaticPaths({ "/posts/[slug]": async () => [{ slug: "hello" }, { slug: "world" }] });
    const { paths, skipped } = await collectRoutePaths();
    expect(paths.map((p) => p.path).sort()).toEqual(["/docs/page", "/posts/hello", "/posts/world"]);
    expect(skipped).toEqual([]);
  });

  test("a dynamic client route is skipped, never loaded", async () => {
    registerRoutes({ "/app/admin/[id]/page.jsx": clientRoute(), "/app/admin/page.jsx": clientRoute() });
    const { paths, skipped } = await collectRoutePaths();
    expect(paths.map((p) => p.path)).toEqual(["/admin"]);
    expect(skipped).toEqual(["/admin/[id]"]);
  });
});

describe("_params files on the server", () => {
  const module = { default: { "~standard": { validate: ({ id }) => (/^\d+$/.test(id) ? { value: { id: Number(id) } } : { issues: [{ message: "no" }] }) } } };
  afterEach(() => { routes.params = {}; });

  test("a page gets checked params; a refused URL is the 404 page", async () => {
    registerRoutes({
      "/app/404.jsx": page("<h1>missing</h1>"),
      "/app/p/[id]/page.jsx": page(({ params }) => `<p>${typeof params.id} ${typeof router.params.id}</p>`),
      "/app/p/[id]/_params.js": module,
    });
    expect((await renderRoute("/p/7")).html).toBe("<p>number number</p>");
    const refused = await renderRoute("/p/abc");
    expect([refused.status, refused.html]).toEqual([404, "<h1>missing</h1>"]);
  });

  test("a prerendered page gets them too, and a refused one fails instead of building a 404 page", async () => {
    registerRoutes({
      "/app/404.jsx": page("<h1>missing</h1>"),
      "/app/p/[id]/page.jsx": page(({ params }) => `<p>${typeof params.id}</p>`),
      "/app/p/[id]/_params.js": module,
    });
    expect((await renderRoute("/p/7", { id: "7" })).html).toBe("<p>number</p>");
    const e = await renderRoute("/p/abc", { id: "abc" }).then(() => null, (e) => e);
    expect(e.message).toContain("_params file of /p/[id] refuses");
  });
});
