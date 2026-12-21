import { describe, expect, test } from "runtime:test";
import { computed, effect, signal } from "../core/signals.js";

import {
  configureI18n,
  localizePath,
  matchRoute,
  mountApp,
  navigate,
  registerRoutes,
  refreshHotRoute,
  resolveLocale,
  router,
  routes,
  setLocale,
} from "./router.js";

// A page factory returning a labelled node. `__lifecycle` is exercised via mount.
function page(label) {
  return () => {
    const d = document.createElement("div");
    d.textContent = label;
    return d;
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

test("navigation disposes page and layout effects, derived values and mount-created effects", async () => {
  routes.pages = {};
  routes.layouts = {};
  routes.notFound = null;
  const source = signal(1);
  const runs = { page: 0, layout: 0, mount: 0 };
  let derived;
  const app = document.createElement("div");
  document.body.appendChild(app);
  window.history.replaceState({}, "", "/owned");
  await mountApp({ target: app, pages: {
    "/app/owned/page.jsx": { default: () => {
      const node = page("owned")();
      derived = computed(() => source.value * 2);
      effect(() => { derived.value; runs.page++; });
      node.__lifecycle = { mounts: [() => { effect(() => { source.value; runs.mount++; }); }], cleanups: [] };
      return node;
    } },
    "/app/owned/layout.jsx": { default: ({ children }) => {
      effect(() => { source.value; runs.layout++; });
      const node = document.createElement("main");
      node.appendChild(children);
      return node;
    } },
    "/app/page.jsx": { default: page("home") },
  } });
  source.value = 2;
  expect(runs).toEqual({ page: 2, layout: 2, mount: 2 });
  await navigate("/");
  source.value = 3;
  expect(runs).toEqual({ page: 2, layout: 2, mount: 2 });
  expect(derived.value).toBe(4);
  app.remove();
});

test("a failed layout build cleans partial views and the replaced page", async () => {
  routes.pages = {};
  routes.layouts = {};
  routes.notFound = null;
  const source = signal(0);
  const runs = { old: 0, page: 0, layout: 0 };
  const app = document.createElement("div");
  document.body.appendChild(app);
  window.history.replaceState({}, "", "/");
  const originalError = console.error;
  console.error = () => {};
  try {
    await mountApp({ target: app, pages: {
      "/app/page.jsx": { default: () => { effect(() => { source.value; runs.old++; }); return page("home")(); } },
      "/app/broken/page.jsx": { default: () => { effect(() => { source.value; runs.page++; }); return page("partial")(); } },
      "/app/broken/layout.jsx": { default: () => { effect(() => { source.value; runs.layout++; }); throw Error("layout failed"); } },
    } });
    await navigate("/broken");
    expect(app.textContent).toContain("layout failed");
    source.value = 1;
    expect(runs).toEqual({ old: 1, page: 1, layout: 1 });
  } finally {
    console.error = originalError;
    app.remove();
  }
});

for (const fail of [false, true]) {
  test(`a superseded lazy navigation disposes its ${fail ? "failed" : "unmounted"} view`, async () => {
    routes.pages = {};
    routes.layouts = {};
    routes.notFound = null;
    const source = signal(0);
    let runs = 0, cleanups = 0, release, started;
    const gate = new Promise(resolve => { release = resolve; });
    const loading = new Promise(resolve => { started = resolve; });
    const app = document.createElement("div");
    document.body.appendChild(app);
    window.history.replaceState({}, "", "/");
    await mountApp({ target: app, pages: {
      "/app/page.jsx": { default: page("home") },
      "/app/fast/page.jsx": { default: page("fast") },
      "/app/slow/page.jsx": async () => {
        started();
        await gate;
        return { default: () => {
          effect(() => { source.value; runs++; return () => { cleanups++; }; });
          if (fail) throw Error("superseded build failed");
          const node = page("slow")();
          return node;
        } };
      },
    } });
    const slow = navigate("/slow");
    await loading;
    await navigate("/fast");
    release();
    await slow;
    source.value = 1;
    expect(app.textContent).toBe("fast");
    expect(runs).toBe(1);
    expect(cleanups).toBe(1);
    app.remove();
  });
}

test("Markdown 404 rejection preserves the entire existing route table", () => {
  const originalPages = routes.pages;
  const originalLayouts = routes.layouts;
  const originalNotFound = routes.notFound;
  try {
    const home = { default: page("home") };
    const fallback = { default: page("missing") };
    routes.pages = { "/": home };
    routes.layouts = {};
    routes.notFound = fallback;
    for (const extension of ["mdx", "md"]) {
      for (const invalidFirst of [true, false]) {
        const invalid = [`/proj/app/404.${extension}`, { default: page("invalid") }];
        const valid = ["/proj/app/new/page.jsx", { default: page("new") }];
        const modules = Object.fromEntries(invalidFirst ? [invalid, valid] : [valid, invalid]);
        expect(() => registerRoutes(modules)).toThrow(
          `Unsupported Markdown 404 route: /proj/app/404.${extension}. Use 404.jsx or 404.tsx instead.`,
        );
        expect(routes.pages).toEqual({ "/": home });
        expect(routes.layouts).toEqual({});
        expect(routes.notFound).toBe(fallback);
      }
    }
  } finally {
    routes.pages = originalPages;
    routes.layouts = originalLayouts;
    routes.notFound = originalNotFound;
  }
});

describe("router", () => {
  test("registers routes, matches dynamic params, swaps on navigation", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);

    const pages = {
      "/proj/app/page.jsx": { default: page("home") },
      // lazy loader form (code-split route)
      "/proj/app/about/page.jsx": () =>
        Promise.resolve({ default: page("about") }),
      "/proj/app/post/[id]/page.jsx": { default: page("post") },
      "/proj/app/shop/[...slug]/page.jsx": { default: page("shop") },
      "/proj/app/404.jsx": { default: page("missing") },
    };

    window.history.replaceState({}, "", "/");
    mountApp({ pages, target: app });
    await tick();

    expect(app.textContent).toContain("home");
    expect(router.pathname).toBe("/");

    await navigate("/about");
    expect(app.textContent).toContain("about");
    expect(router.pathname).toBe("/about");

    await navigate("/post/42");
    expect(app.textContent).toContain("post");
    expect(router.params.id).toBe("42");

    await navigate("/shop/clothing/shirts");
    expect(app.textContent).toContain("shop");
    expect(router.params.slug).toEqual(["clothing", "shirts"]);

    await navigate("/does-not-exist");
    expect(app.textContent).toContain("missing"); // 404 page

    await navigate("/about?q=1");
    expect(router.query.q).toBe("1");
  });

  test("a page answers its own URL ahead of a sibling optional catch-all", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);
    const pages = {
      "/proj/app/qa/routing/[[...filters]]/page.jsx": { default: page("filters") },
      "/proj/app/qa/routing/page.jsx": { default: page("routing") },
    };
    window.history.replaceState({}, "", "/qa/routing");
    mountApp({ pages, target: app });
    await tick();
    expect(app.textContent).toBe("routing");

    await navigate("/qa/routing/red/large");
    expect(app.textContent).toBe("filters");
    expect(router.params.filters).toEqual(["red", "large"]);

    await navigate("/qa/routing");
    expect(app.textContent).toBe("routing");
    app.remove();
  });

  test("route guard receives pathname, fullPath, params, and query", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);

    const pages = {
      "/proj/app/page.jsx": { default: page("home") },
      "/proj/app/post/[id]/page.jsx": { default: page("post") },
    };

    const seen = [];
    const guard = (to, { next }) => {
      seen.push(to);
      next();
    };

    window.history.replaceState({}, "", "/");
    mountApp({ pages, target: app, guard });
    await tick();

    await navigate("/post/42?q=1#frag");
    const to = seen.at(-1);
    expect(to.pathname).toBe("/post/42");
    expect(to.path).toBe("/post/42"); // back-compat alias
    expect(to.fullPath).toBe("/post/42?q=1#frag");
    expect(to.params.id).toBe("42");
    expect(to.query.q).toBe("1");
  });

  test("composes layouts and passes params/children", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);

    // A page that reads its params, and a root layout that wraps children.
    const postPage = (props) => {
      const d = document.createElement("article");
      d.textContent = `post ${props.params.id}`;
      return d;
    };
    const rootLayout = (props) => {
      const shell = document.createElement("div");
      shell.className = "layout";
      const main = document.createElement("main");
      if (props.children) main.appendChild(props.children);
      shell.appendChild(main);
      return shell;
    };

    const pages = {
      "/proj2/app/layout.jsx": { default: rootLayout },
      "/proj2/app/post/[id]/page.jsx": { default: postPage },
    };

    window.history.replaceState({}, "", "/post/7");
    mountApp({ pages, target: app });
    await tick();

    // Layout wraps the page; params reached the page.
    expect(app.querySelector(".layout main article")?.textContent).toBe("post 7");
  });

  // A lazy loader that rejects the way a browser reports a failed dynamic import of a
  // content-hashed route chunk ("Failed to fetch dynamically imported module: <url>").
  const chunkError = () =>
    Promise.reject(
      new TypeError(
        "Failed to fetch dynamically imported module: https://x/assets/layout-DmM9YRKj.js",
      ),
    );

  const CHUNK_RELOAD_FLAG = "afw:chunk-reloaded";
  const clearReloadFlag = () => window.sessionStorage.removeItem(CHUNK_RELOAD_FLAG);

  test("failed route chunk (redeploy) → one full reload for fresh assets", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);
    const pages = {
      "/proj3/app/page.jsx": { default: page("home") },
      "/proj3/app/stale/page.jsx": chunkError,
    };

    let reloads = 0;
    const origReload = window.location.reload;
    window.location.reload = () => {
      reloads++;
    };
    clearReloadFlag();

    try {
      window.history.replaceState({}, "", "/");
      mountApp({ pages, target: app });
      await tick();

      await navigate("/stale");
      expect(reloads).toBe(1);
      expect(app.innerHTML).not.toContain("Failed to load");
    } finally {
      window.location.reload = origReload;
      clearReloadFlag();
    }
  });

  test("failed route chunk under other engines' wordings → one full reload", async () => {
    // Chrome/Firefox/Safari wordings are matched by pattern; these are not (the
    // first is the exact message a stale tab showed for a content-hashed chunk).
    // Recovery still fires because the rejection came through the route loader,
    // which `resolveModule` tags — not because the message was recognised.
    const messages = [
      "Loading imported module './ProjectCard-c4f18f0d.js' failed.",
      "module specifier './page-abc123.js' could not be loaded",
    ];
    let reloads = 0;
    const origReload = window.location.reload;
    window.location.reload = () => {
      reloads++;
    };
    try {
      for (const [i, message] of messages.entries()) {
        clearReloadFlag();
        const app = document.createElement("div");
        document.body.appendChild(app);
        const pages = {
          "/proj6/app/page.jsx": { default: page("home") },
          [`/proj6/app/stale${i}/page.jsx`]: () => Promise.reject(new TypeError(message)),
        };
        window.history.replaceState({}, "", "/");
        mountApp({ pages, target: app });
        await tick();

        await navigate(`/stale${i}`);
        expect(reloads).toBe(i + 1);
        expect(app.innerHTML).not.toContain("Failed to load");
        app.remove();
      }
    } finally {
      window.location.reload = origReload;
      clearReloadFlag();
    }
  });

  test("persistent failure after the reload → one reload, then the error (no loop)", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);
    const pages = {
      "/proj5/app/page.jsx": { default: page("home") },
      "/proj5/app/broken/page.jsx": chunkError,
    };

    let reloads = 0;
    const origReload = window.location.reload;
    window.location.reload = () => {
      reloads++;
    };
    clearReloadFlag();

    try {
      window.history.replaceState({}, "", "/");
      mountApp({ pages, target: app });
      await tick();

      // First failure: reload once (guard flag now set, survives the mocked reload).
      await navigate("/broken");
      expect(reloads).toBe(1);

      // The post-reload attempt still fails: the guard blocks a second reload and the
      // error surfaces instead of looping.
      await navigate("/broken");
      expect(reloads).toBe(1);
      expect(app.innerHTML).toContain("Failed to load");
    } finally {
      window.location.reload = origReload;
      clearReloadFlag();
    }
  });

  test("page + layout chunks download concurrently, not one after another", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);

    // Each lazy entry records when its "download" starts and finishes. Serial loading
    // would show start(n) only after finish(n-1); concurrent loading interleaves them.
    const events = [];
    const chunk = (name, factory) => () => {
      events.push(`start:${name}`);
      return new Promise((resolve) =>
        setTimeout(() => {
          events.push(`end:${name}`);
          resolve({ default: factory });
        }, 10),
      );
    };
    const wrap = (cls) => (props) => {
      const d = document.createElement("div");
      d.className = cls;
      d.appendChild(props.children);
      return d;
    };

    // Layouts are scoped under /docs (never the root) — `routes.layouts` is module
    // state shared across tests, and a root layout here would wrap every other test's
    // home page.
    const pages = {
      "/proj6/app/docs/layout.jsx": chunk("outer-layout", wrap("outer")),
      "/proj6/app/docs/intro/layout.jsx": chunk("inner-layout", wrap("inner")),
      "/proj6/app/docs/intro/page.jsx": chunk("page", page("intro")),
    };

    window.history.replaceState({}, "", "/docs/intro");
    mountApp({ pages, target: app });
    await new Promise((r) => setTimeout(r, 50));

    // All three started before any finished — one round trip, not three stacked.
    expect(events).toHaveLength(6);
    expect(events.slice(0, 3).every((e) => e.startsWith("start:"))).toBe(true);
    // …and the layout chain still composes outermost-first around the page.
    expect(app.querySelector(".outer .inner")?.textContent).toBe("intro");
  });

  test("a chunk failure still surfaces even when a sibling chunk fails too", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);
    const pages = {
      "/proj7/app/page.jsx": { default: page("home") },
      // Both the page and its layout 404 — the redeploy case, where every stale chunk
      // fails. The second rejection must not escape as an unhandled rejection.
      "/proj7/app/stale/layout.jsx": chunkError,
      "/proj7/app/stale/page.jsx": chunkError,
    };

    const unhandled = [];
    const onUnhandled = (e) => {
      unhandled.push(e);
      e.preventDefault?.();
    };
    window.addEventListener("unhandledrejection", onUnhandled);
    let reloads = 0;
    const origReload = window.location.reload;
    window.location.reload = () => {
      reloads++;
    };
    clearReloadFlag();

    try {
      window.history.replaceState({}, "", "/");
      mountApp({ pages, target: app });
      await tick();

      await navigate("/stale");
      await tick();
      expect(reloads).toBe(1); // recognized as a chunk-load error, recovery still runs
      expect(unhandled).toHaveLength(0);
    } finally {
      window.removeEventListener("unhandledrejection", onUnhandled);
      window.location.reload = origReload;
      clearReloadFlag();
    }
  });
});

describe("i18n locale routing (prefix_except_default)", () => {
  test("resolveLocale strips non-default prefix; default stays bare", () => {
    configureI18n({ locales: ["en", "fr", "ja"], defaultLocale: "en" });

    // default locale: no prefix, path passes through
    expect(resolveLocale("/about")).toEqual({ locale: "en", path: "/about" });
    expect(resolveLocale("/")).toEqual({ locale: "en", path: "/" });

    // non-default locale: stripped, recorded
    expect(resolveLocale("/fr/about")).toEqual({ locale: "fr", path: "/about" });
    expect(resolveLocale("/ja")).toEqual({ locale: "ja", path: "/" });

    // a route whose first segment isn't a locale is left alone
    expect(resolveLocale("/enterprise")).toEqual({ locale: "en", path: "/enterprise" });

    configureI18n(null); // reset for other tests
  });

  test("localizePath prefixes non-default, keeps default bare, replaces existing", () => {
    configureI18n({ locales: ["en", "fr"], defaultLocale: "en" });

    expect(localizePath("/about", "fr")).toBe("/fr/about");
    expect(localizePath("/about", "en")).toBe("/about"); // default bare
    expect(localizePath("/", "fr")).toBe("/fr");
    expect(localizePath("/fr/about", "en")).toBe("/about"); // existing prefix replaced
    expect(localizePath("/en/about", "fr")).toBe("/fr/about");

    configureI18n(null);
  });

  test("matchRoute resolves a prefixed URL to the locale-agnostic route", () => {
    configureI18n({ locales: ["en", "fr"], defaultLocale: "en" });
    // matchRoute reads the live `routes` table; the previous suite registered "/about".
    const m = matchRoute("/fr/about");
    expect(m?.route).toBe("/about");
    configureI18n(null);
  });

  test("navigation updates router.locale and serves one route table for all locales", async () => {
    const app = document.createElement("div");
    document.body.appendChild(app);

    const pages = {
      "/i18n/app/page.jsx": { default: page("home") },
      "/i18n/app/about/page.jsx": { default: page("about") },
    };

    window.history.replaceState({}, "", "/");
    mountApp({ pages, target: app, i18n: { locales: ["en", "fr"], defaultLocale: "en" } });
    await tick();

    expect(router.locale).toBe("en");
    expect(app.textContent).toContain("home");

    await navigate("/fr/about");
    expect(router.locale).toBe("fr");
    expect(app.textContent).toContain("about"); // same route module, French URL
    expect(router.pathname).toBe("/fr/about");

    await navigate("/about");
    expect(router.locale).toBe("en");
    expect(app.textContent).toContain("about");

    configureI18n(null);
  });

  test("setLocale sets the active locale without navigating", () => {
    configureI18n({ locales: ["en", "fr"], defaultLocale: "en" });
    setLocale("fr");
    expect(router.locale).toBe("fr");
    setLocale("en");
    expect(router.locale).toBe("en");
    configureI18n(null);
  });
});


test("SPA navigation replaces route metadata while preserving shell resources and canonical origin", async () => {
  routes.pages = {}; routes.layouts = {}; routes.notFound = null;
  const originalHead = document.head.innerHTML;
  const app = document.createElement("div");
  document.body.appendChild(app);
  document.head.innerHTML = '<title>Shell</title><meta data-afw-head name="description" content="Root shell"><meta name="viewport" content="width=device-width"><style id="shell-style">body{}</style><script id="shell-script" type="module"></script><link rel="canonical" href="https://site.example/">';
  window.history.replaceState({}, "", "/one");
  try {
    await mountApp({ target: app, pages: {
      "/app/one/page.jsx": { default: page("One"), metadata: { title: "One", description: "First", canonical: "https://other.example/one", jsonLd: { "@type": "Article" } } },
      "/app/two/page.jsx": { default: page("Two"), metadata: { title: "Two" } },
      "/app/empty/page.jsx": { default: page("Empty") },
    } });
    expect(document.title).toBe("One");
    expect(document.head.querySelector('meta[name="description"]').getAttribute("content")).toBe("First");
    await navigate("/two");
    expect(document.title).toBe("Two");
    expect(document.head.querySelector('meta[name="description"]')).toBe(null);
    expect(document.head.querySelector('script[type="application/ld+json"]')).toBe(null);
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute("href")).toBe("https://site.example/two");
    expect(document.head.querySelectorAll("title").length).toBe(1);
    expect(document.head.querySelector("#shell-style") !== null).toBe(true);
    expect(document.head.querySelector("#shell-script") !== null).toBe(true);
    expect(document.head.querySelector('meta[name="viewport"]') !== null).toBe(true);
    await navigate("/empty");
    expect(document.title).toBe("Shell");
    await navigate("/one");
    expect(document.title).toBe("One");
    expect(document.head.querySelectorAll('meta[name="description"]').length).toBe(1);
  } finally { app.remove(); document.head.innerHTML = originalHead; }
});

test("superseded async metadata cannot overwrite the current route head", async () => {
  routes.pages = {}; routes.layouts = {}; routes.notFound = null;
  const originalHead = document.head.innerHTML;
  const app = document.createElement("div"); document.body.appendChild(app);
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  window.history.replaceState({}, "", "/");
  try {
    await mountApp({ target: app, pages: {
      "/app/page.jsx": { default: page("Home"), metadata: { title: "Home" } },
      "/app/slow/[id]/page.jsx": { default: page("Slow"), async generateMetadata({ params, query }) {
        entered(); await gate; return { title: `${params.id} ${query.q}` };
      } },
      "/app/fast/page.jsx": { default: page("Fast"), metadata: { title: "Fast" } },
    } });
    const slow = navigate("/slow/one?q=query");
    await started;
    await navigate("/fast");
    release(); await slow;
    expect(document.title).toBe("Fast");
    expect(app.textContent).toBe("Fast");
  } finally { release(); app.remove(); document.head.innerHTML = originalHead; }
});


test("component route refresh updates its head without changing history", async () => {
  routes.pages = {}; routes.layouts = {}; routes.notFound = null;
  const originalHead = document.head.innerHTML;
  const app = document.createElement("div"); document.body.appendChild(app);
  const factory = () => { const node = page("Hot")(); node.__afwHotFactory = factory; return node; };
  const module = { default: factory, metadata: { title: "Before" } };
  window.history.replaceState({}, "", "/hot");
  try {
    await mountApp({ target: app, pages: { "/app/hot/page.jsx": module } });
    expect(document.title).toBe("Before");
    module.metadata = { title: "After", description: "Updated" };
    await refreshHotRoute(factory);
    expect(document.title).toBe("After");
    expect(document.head.querySelector('meta[name="description"]').getAttribute("content")).toBe("Updated");
    expect(window.location.pathname).toBe("/hot");
  } finally { app.remove(); document.head.innerHTML = originalHead; }
});

test("matchRoute prefers static over dynamic routes whatever the registration order", () => {
  routes.pages = {}; routes.layouts = {}; routes.notFound = null;
  // Discovery order puts the dynamic folders first (`[` sorts before lowercase letters).
  registerRoutes({
    "/app/blog/[...rest]/page.jsx": { default: page("rest") },
    "/app/blog/[slug]/page.jsx": { default: page("slug") },
    "/app/blog/new/page.jsx": { default: page("new") },
  });
  expect(matchRoute("/blog/new")?.route).toBe("/blog/new");
  const slug = matchRoute("/blog/hello");
  expect([slug.route, slug.params]).toEqual(["/blog/[slug]", { slug: "hello" }]);
  const rest = matchRoute("/blog/a/b");
  expect([rest.route, rest.params]).toEqual(["/blog/[...rest]", { rest: ["a", "b"] }]);

  // A route added later (HMR, a swapped table) is ranked too.
  routes.pages = { "/blog/[slug]": { default: page("slug") } };
  expect(matchRoute("/blog/new")?.route).toBe("/blog/[slug]");
  registerRoutes({ "/app/blog/new/page.jsx": { default: page("new") } });
  expect(matchRoute("/blog/new")?.route).toBe("/blog/new");
});

test("navigation renders a static page shadowed by a dynamic sibling", async () => {
  routes.pages = {}; routes.layouts = {}; routes.notFound = null;
  const app = document.createElement("div"); document.body.appendChild(app);
  window.history.replaceState({}, "", "/blog/new");
  try {
    await mountApp({ target: app, pages: {
      "/app/blog/[slug]/page.jsx": { default: page("Post") },
      "/app/blog/new/page.jsx": { default: page("New post") },
    } });
    expect(app.textContent).toBe("New post");
    await navigate("/blog/first");
    expect(app.textContent).toBe("Post");
  } finally { app.remove(); }
});

test("router.query keeps the last value of a repeated name; searchParams has them all", async () => {
  routes.pages = {}; routes.layouts = {}; routes.notFound = null;
  const app = document.createElement("div"); document.body.appendChild(app);
  window.history.replaceState({}, "", "/search?tag=a&tag=b");
  try {
    await mountApp({ target: app, pages: { "/app/search/page.jsx": { default: page("Search") } } });
    expect(router.query).toEqual({ tag: "b" });
    expect(router.searchParams.getAll("tag")).toEqual(["a", "b"]);
  } finally { app.remove(); }
});

// A route folder named `app` below the app directory (`app/settings/app/page.jsx`) is
// the route /settings/app. Stripping "everything up to the last /app" made it "/" and
// left its real URL a 404.
test("a route folder named app keeps its place in the URL", () => {
  const settings = () => document.createElement("div");
  const nested = () => document.createElement("div");
  registerRoutes({
    "/app/settings/page.jsx": { default: settings },
    "/app/settings/app/page.jsx": { default: nested },
    "/app/app/page.jsx": { default: nested },
  });
  expect(matchRoute("/settings/app").route).toBe("/settings/app");
  expect(matchRoute("/app").route).toBe("/app");
  expect(matchRoute("/settings").route).toBe("/settings");
});
