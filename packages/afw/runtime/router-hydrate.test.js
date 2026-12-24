// The router's first-paint boot switch (Phase 2.0 — see docs/HYDRATION.md §3.4): when
// the server stamped `data-afw-hydrate` on the root and the route module exposes a
// `hydrate` adopt factory, the router *adopts* the server DOM instead of rebuilding it;
// otherwise it falls back to a plain CSR build.

import { afterEach, describe, expect, test } from "runtime:test";

import { onError } from "../core/errors.js";
import { effect, signal } from "../core/signals.js";
import { bindText } from "./dom.js";
import {
  beginHydration,
  claimElement,
  claimRegionEnd,
  claimRegionStart,
  claimText,
  cursor,
  isHydrating,
  skipNode,
} from "./hydrate.js";
import { clientRoute, mountApp, navigate, registerRoutes, routes } from "./router.js";
import { __resetInlineRouteData, NOT_FOUND_PAYLOAD } from "./route-data.js";

afterEach(() => {
  routes.pages = {};
  routes.layouts = {};
  routes.notFound = null;
  document.body.innerHTML = "";
  window.history.replaceState({}, "", "/");
});

const SERVER_HTML = '<div class="box"><button>Count <!--$-->3<!--/--></button></div>';

// A stand-in for what the compiler emits for the hydrate target: a `default` build
// factory (client navigation) + a `hydrateAt` adopt factory (first paint, over a cursor —
// so nested routes adopt at their layout's slot) + a `hydrate` wrapper. Uses the real claim
// primitives. `calls` records which path the router took.
function makeModule(calls) {
  return {
    default() {
      calls.build = true;
      calls.hydratingDuringBuild = isHydrating(); // must be false on a client-nav build
      const d = document.createElement("div");
      d.textContent = "BUILT";
      return d;
    },
    hydrateAt(c0) {
      calls.hydrate = true;
      calls.hydratingDuringHydrate = isHydrating(); // flag must be live during adoption
      const n = signal(3);
      const div = claimElement(c0, "div"); // c0 is the cursor the router threads in
      const c2 = cursor(div);
      const btn = claimElement(c2, "button");
      btn.onclick = () => n.value++;
      const c4 = cursor(btn);
      skipNode(c4); // "Count "
      const t = claimText(c4);
      bindText(t, () => n.value);
      return div;
    },
    hydrate(__root) {
      return this.hydrateAt(cursor(__root));
    },
  };
}

function serverRoot(withSentinel) {
  const root = document.createElement("div");
  root.id = "app";
  if (withSentinel) root.setAttribute("data-afw-hydrate", "");
  root.innerHTML = SERVER_HTML; // the server-rendered markup, as the browser parsed it
  document.body.appendChild(root);
  window.history.replaceState({}, "", "/");
  return root;
}

for (const failLayout of [false, true]) {
  test(`hydrated page/layout effects are disposed ${failLayout ? "on fallback and navigation" : "on navigation"}`, async () => {
    routes.pages = {};
    routes.layouts = {};
    routes.notFound = null;
    const source = signal(0);
    const runs = { adoptedPage: 0, adoptedLayout: 0, builtPage: 0, builtLayout: 0 };
    const observe = key => effect(() => { source.value; runs[key]++; });
    const app = document.createElement("div");
    app.setAttribute("data-afw-hydrate", "");
    app.innerHTML = "<main><section>server</section></main>";
    document.body.appendChild(app);
    window.history.replaceState({}, "", "/owned");
    const originalError = console.error;
    if (failLayout) console.error = () => {};
    try {
      await mountApp({ target: app, pages: {
        "/app/page.jsx": { default: () => document.createElement("div") },
        "/app/owned/page.jsx": {
          default: () => { observe("builtPage"); return document.createElement("section"); },
          hydrateAt(c) { observe("adoptedPage"); return claimElement(c, "section"); },
        },
        "/app/owned/layout.jsx": {
          default: ({ children }) => {
            observe("builtLayout");
            const node = document.createElement("main"); node.appendChild(children); return node;
          },
          hydrateAt(c, { children }) {
            observe("adoptedLayout");
            const node = claimElement(c, "main"); children(cursor(node));
            if (failLayout) throw Error("partial adoption failed");
            return node;
          },
        },
      } });
      source.value = 1;
      expect(runs.adoptedPage).toBe(failLayout ? 1 : 2);
      expect(runs.adoptedLayout).toBe(failLayout ? 1 : 2);
      expect(runs.builtPage).toBe(failLayout ? 2 : 0);
      expect(runs.builtLayout).toBe(failLayout ? 2 : 0);
      const before = { ...runs };
      await navigate("/");
      source.value = 2;
      expect(runs).toEqual(before);
    } finally {
      console.error = originalError;
    }
  });
}

describe("router boot — hydrate vs build", () => {
  test("adopts the server DOM via the module's hydrate factory when the sentinel is present", async () => {
    const calls = {};
    registerRoutes({ "/proj/app/page.jsx": makeModule(calls) });
    const root = serverRoot(true);
    const serverDiv = root.firstChild;
    const serverButton = serverDiv.firstChild;
    const serverText = serverButton.childNodes[2]; // "Count ", <!--$-->, "3", <!--/-->

    await mountApp({ target: root });

    expect(calls.hydrate).toBe(true);
    expect(calls.hydratingDuringHydrate).toBe(true); // flag live while adopting
    expect(isHydrating()).toBe(false); // …and cleared once first paint resolves
    expect(calls.build).toBeUndefined(); // never rebuilt
    expect(root.firstChild).toBe(serverDiv); // adopted in place — same node
    expect(serverDiv.firstChild).toBe(serverButton);
    expect(root.querySelectorAll("button").length).toBe(1); // no duplicate
    expect(serverText.data).toBe("3"); // no flash/reset

    serverButton.click();
    expect(serverText.data).toBe("4"); // reactivity is live on the adopted node
    expect(serverButton.childNodes[2]).toBe(serverText); // identity unchanged
  });

  test("a 404 page the server sent for a loader's notFound() adopts as the 404 page, not the route", async () => {
    // /notes/[slug] has a layout and a loader; the loader called notFound(), so the
    // server sent the 404 page (inside the root layout) with the not-found marker.
    const calls404 = {};
    const routeCalls = [];
    const recorder = (name) => ({
      default() { routeCalls.push(`${name} build`); return document.createElement("i"); },
      hydrateAt() { routeCalls.push(`${name} adopt`); return null; },
    });
    registerRoutes({
      "/proj/app/notes/layout.jsx": recorder("layout"),
      "/proj/app/notes/[slug]/page.jsx": recorder("page"),
      "/proj/app/404.jsx": makeModule(calls404),
    });
    const root = serverRoot(true);
    const serverDiv = root.firstChild;
    window.history.replaceState({}, "", "/notes/missing");
    const payload = document.createElement("script");
    payload.type = "application/json";
    payload.id = "__afw_data";
    payload.textContent = NOT_FOUND_PAYLOAD;
    document.body.appendChild(payload);
    __resetInlineRouteData();
    try {
      await mountApp({ target: root, loaders: ["/notes/[slug]"] });
      expect(calls404.hydrate).toBe(true);
      expect(calls404.build).toBeUndefined();
      expect(routeCalls).toEqual([]); // the route's layout and page never ran
      expect(root.firstChild).toBe(serverDiv); // the server's 404 markup, adopted in place
    } finally {
      __resetInlineRouteData();
    }
  });

  test("threads one cursor through a layout chain — layout + page both adopt (2.1c)", async () => {
    const calls = { order: [] };
    // A layout `<main class="shell"><nav>N</nav>{children}</main>` whose slot is a region.
    // Its hydrateAt claims its own structure, then hands its cursor to the children thunk.
    const layout = {
      default: ({ children }) => {
        const m = document.createElement("main");
        if (children) m.appendChild(children);
        return m;
      },
      hydrateAt(c0, props) {
        calls.order.push("layout");
        const main = claimElement(c0, "main");
        const c2 = cursor(main);
        claimElement(c2, "nav"); // static <nav>N</nav>
        claimRegionStart(c2);
        props.children(c2); // adopt the nested page inline, advancing c2 past it
        claimRegionEnd(c2);
        return main;
      },
      hydrate(root, props) {
        return this.hydrateAt(cursor(root), props);
      },
    };
    const pageCalls = {};
    registerRoutes({
      "/proj/app/layout.jsx": layout,
      "/proj/app/page.jsx": makeModule(pageCalls),
    });
    // Wrap makeModule's page so its adopt records order too.
    const page = routes.pages["/"];
    const origAt = page.hydrateAt.bind(page);
    page.hydrateAt = (c, props) => (calls.order.push("page"), origAt(c, props));

    const root = document.createElement("div");
    root.id = "app";
    root.setAttribute("data-afw-hydrate", "");
    root.innerHTML =
      '<main class="shell"><nav>N</nav><!--[-->' +
      SERVER_HTML +
      "<!--]--></main>";
    document.body.appendChild(root);
    window.history.replaceState({}, "", "/");

    const serverMain = root.firstChild;
    const serverPageDiv = root.querySelector(".box");
    const serverButton = serverPageDiv.firstChild;
    const serverText = serverButton.childNodes[2];

    await mountApp({ target: root });

    // Both layers adopted in place — nothing rebuilt, same nodes.
    expect(calls.order).toEqual(["layout", "page"]); // outer walk runs, page adopts at the slot
    expect(pageCalls.build).toBeUndefined();
    expect(root.firstChild).toBe(serverMain);
    expect(root.querySelector(".box")).toBe(serverPageDiv);
    expect(root.querySelectorAll("main, button").length).toBe(2); // no duplication
    expect(serverText.data).toBe("3");

    // Reactivity is live on the adopted (nested) page node.
    serverButton.click();
    expect(serverText.data).toBe("4");
  });

  test("falls back to a CSR build when a layout in the chain isn't adoptable", async () => {
    const calls = {};
    // Page is adoptable, but its layout has no hydrateAt → the whole chain rebuilds.
    registerRoutes({
      "/proj/app/layout.jsx": { default: ({ children }) => { const m = document.createElement("main"); if (children) m.appendChild(children); return m; } },
      "/proj/app/page.jsx": makeModule(calls),
    });
    const root = document.createElement("div");
    root.id = "app";
    root.setAttribute("data-afw-hydrate", "");
    root.innerHTML = '<main><!--[-->' + SERVER_HTML + "<!--]--></main>";
    document.body.appendChild(root);
    window.history.replaceState({}, "", "/");

    await mountApp({ target: root });

    expect(calls.hydrate).toBeUndefined(); // never adopted
    expect(calls.build).toBe(true); // rebuilt via CSR instead
  });

  test("falls back to a CSR build when the sentinel is absent", async () => {
    const calls = {};
    registerRoutes({ "/proj/app/page.jsx": makeModule(calls) });
    const root = serverRoot(false);
    const serverDiv = root.firstChild;

    await mountApp({ target: root });

    expect(calls.build).toBe(true);
    expect(calls.hydratingDuringBuild).toBe(false); // a build never runs under the flag
    expect(calls.hydrate).toBeUndefined();
    expect(root.firstChild).not.toBe(serverDiv); // server DOM was replaced
    expect(root.textContent).toContain("BUILT");
  });

  test("builds the requested route when the markup was prerendered for another path", async () => {
    // A host that answers an unknown URL with another page's HTML (an SPA fallback
    // over SSG output) must not leave that page's content on screen.
    const home = {};
    const missing = {};
    registerRoutes({ "/proj/app/page.jsx": makeModule(home), "/proj/app/404.jsx": makeModule(missing) });
    const root = serverRoot(true);
    root.setAttribute("data-afw-hydrate", "/");
    const serverDiv = root.firstChild;
    window.history.replaceState({}, "", "/no-such-page");

    await mountApp({ target: root });

    expect(home.hydrate).toBeUndefined();
    expect(missing.hydrate).toBeUndefined();
    expect(missing.build).toBe(true);
    expect(missing.hydratingDuringBuild).toBe(false);
    expect(root.firstChild).not.toBe(serverDiv);
    expect(root.textContent).toContain("BUILT");
  });

  test("adopts markup stamped with the current path, ignoring trailing slashes and encoding", async () => {
    const calls = {};
    registerRoutes({ "/proj/app/docs/[slug]/page.jsx": makeModule(calls) });
    const root = serverRoot(true);
    root.setAttribute("data-afw-hydrate", "/docs/hello%20world");
    const serverDiv = root.firstChild;
    window.history.replaceState({}, "", "/docs/hello world/");

    await mountApp({ target: root });

    expect(calls.hydrate).toBe(true);
    expect(calls.build).toBeUndefined();
    expect(root.firstChild).toBe(serverDiv);
  });

  test("falls back to a build when the route has no hydrate factory (CSR-only module)", async () => {
    const calls = {};
    // A module with only a build factory (e.g. a page the hydrate target couldn't adopt).
    registerRoutes({
      "/proj/app/page.jsx": {
        default() {
          calls.build = true;
          calls.hydratingDuringBuild = isHydrating();
          const d = document.createElement("div");
          d.textContent = "BUILT";
          return d;
        },
      },
    });
    const root = serverRoot(true); // sentinel present, but no hydrate export
    await mountApp({ target: root });

    expect(calls.build).toBe(true);
    // The flag was set for the import but cleared before the CSR fallback build runs, so a
    // freshly-built component would build (not try to re-adopt an empty host).
    expect(calls.hydratingDuringBuild).toBe(false);
    expect(isHydrating()).toBe(false);
    expect(root.textContent).toContain("BUILT");
  });

  test("a guard redirect on first paint leaves hydration before the target route builds", async () => {
    // The server rendered `/`; a route guard redirects to `/docs` at boot. The target route
    // must build fresh — its server DOM is the *previous* route's — so the first-paint flag
    // has to be cleared before that build. It used to survive: this path returns before the
    // `hydrate && match` block that clears it, so the flag stayed true for the rest of the
    // session and every island the build created took the adopt arm against DOM its own
    // parent had just created (`expected a region start marker, found <div>` on the live
    // js-std site — and the same on every SPA navigation after it).
    const calls = {};
    registerRoutes({
      "/proj/app/page.jsx": makeModule({}),
      "/proj/app/docs/page.jsx": {
        default() {
          calls.build = true;
          calls.hydratingDuringBuild = isHydrating();
          const d = document.createElement("div");
          d.textContent = "DOCS";
          return d;
        },
      },
    });
    const root = serverRoot(true); // sentinel + `/` server markup
    // In a browser the flag is seeded `true` at hydrate.js module load, from the sentinel in
    // the already-parsed HTML (docs/HYDRATION.md §3.4) — that's what makes it leak. The
    // `--dom` realm loads the module against an empty document, so seed it here or the
    // test can't see the bug at all (it passed against the unfixed router until this
    // line existed).
    beginHydration();

    await mountApp({
      target: root,
      guard: (to, { next, redirect }) => (to.pathname === "/" ? redirect("/docs") : next()),
    });
    await new Promise((r) => setTimeout(r, 0)); // the redirect navigation is async

    expect(calls.build).toBe(true); // the target route built…
    expect(calls.hydratingDuringBuild).toBe(false); // …with hydration already left
    expect(isHydrating()).toBe(false); // and the flag doesn't leak into later navigations
    expect(root.textContent).toContain("DOCS");
  });

  test("a guard that fails on first paint takes the server's page away", async () => {
    const reports = [];
    const stop = onError((error, context) => reports.push(context.phase));
    registerRoutes({ "/proj/app/page.jsx": makeModule({}) });
    const root = serverRoot(true);
    beginHydration();
    await mountApp({ target: root, guard: async () => { throw new Error("session API down"); } });
    await new Promise((r) => setTimeout(r, 0));
    stop();
    expect(root.textContent).toBe("Failed to load /\nsession API down");
    expect(isHydrating()).toBe(false);
    expect(reports).toEqual(["guard"]);
    await mountApp({ guard: undefined });
  });
});


test("hydration retains server head until navigation and removes managed custom tags", async () => {
  const originalHead = document.head.innerHTML;
  document.head.innerHTML = '<title data-afw-head>Server title</title><meta data-afw-head name="custom-route" content="old"><meta name="viewport" content="width=device-width">';
  let generated = 0;
  const root = serverRoot(true);
  try {
    const module = makeModule({});
    module.generateMetadata = () => { generated++; return { title: "Client title" }; };
    await mountApp({ target: root, pages: {
      "/app/page.jsx": module,
      "/app/next/page.jsx": { default: () => document.createElement("div"), metadata: { title: "Next" } },
    } });
    expect(document.title).toBe("Server title");
    expect(generated).toBe(0);
    await navigate("/next");
    expect(document.title).toBe("Next");
    expect(document.head.querySelector('meta[name="custom-route"]')).toBe(null);
    expect(document.head.querySelector('meta[name="viewport"]') !== null).toBe(true);
  } finally { document.head.innerHTML = originalHead; }
});

describe("client routes on first paint", () => {
  // A server-rendered layout (hydrate target): claims its <main> and threads the cursor
  // into its `{children}` region. `adopted` collects the elements it claimed.
  const serverLayout = (tag, adopted) => ({
    default: ({ children }) => { const el = document.createElement(tag); el.append(children); return el; },
    hydrateAt(c, { children }) {
      const el = claimElement(c, tag);
      adopted.push(el);
      const inner = cursor(el);
      claimRegionStart(inner);
      children(inner);
      claimRegionEnd(inner);
      return el;
    },
  });
  // A client entry's module: builds a <p>, with a custom element whose connect records
  // whether hydration was in progress (it must not be: the part is built, not adopted).
  const seen = [];
  if (!customElements.get("afw-test-client-probe")) {
    customElements.define("afw-test-client-probe", class extends HTMLElement {
      connectedCallback() { seen.push(isHydrating()); }
    });
  }
  const clientPage = (text) => clientRoute(async () => ({
    default: () => {
      const p = document.createElement("p");
      p.textContent = text;
      p.append(document.createElement("afw-test-client-probe"));
      return p;
    },
  }));

  function serverApp(html, path) {
    const app = document.createElement("div");
    app.id = "app";
    app.setAttribute("data-afw-hydrate", "");
    app.innerHTML = html;
    document.body.appendChild(app);
    window.history.replaceState({}, "", path);
    return app;
  }

  test("the server layouts are adopted and the client page is built into their region", async () => {
    seen.length = 0;
    const adopted = [];
    const app = serverApp("<main><!--[--><!--]--></main>", "/admin");
    const main = app.querySelector("main");
    await mountApp({ target: app, pages: {
      "/app/layout.jsx": serverLayout("main", adopted),
      "/app/admin/page.jsx": clientPage("dashboard"),
      "/app/page.jsx": { default: () => document.createElement("h1") },
    } });
    expect(app.querySelector("main")).toBe(main); // adopted, not rebuilt
    expect(adopted).toEqual([main]);
    expect(main.innerHTML).toBe("<!--[--><p>dashboard<afw-test-client-probe></afw-test-client-probe></p><!--]-->");
    expect(seen).toEqual([false]);
  });

  test("a client layout and its page are both built inside the adopted root layout", async () => {
    const adopted = [];
    const app = serverApp("<main><!--[--><!--]--></main>", "/admin/users");
    await mountApp({ target: app, pages: {
      "/app/layout.jsx": serverLayout("main", adopted),
      "/app/admin/layout.jsx": clientRoute(async () => ({
        default: ({ children }) => { const s = document.createElement("section"); s.append(children); return s; },
      })),
      "/app/admin/users/page.jsx": clientPage("users"),
    } });
    expect(adopted.length).toBe(1);
    expect(app.querySelector("main > section > p")?.firstChild.data).toBe("users");
  });

  test("a client route without server layouts is built into the empty #app", async () => {
    const app = serverApp("", "/dashboard");
    await mountApp({ target: app, pages: { "/app/dashboard/page.jsx": clientPage("solo") } });
    expect(app.querySelector("p")?.firstChild.data).toBe("solo");
  });

  test("a client page opened directly gets its own title and description", async () => {
    const page = (metadata) => clientRoute(async () => ({ default: () => document.createElement("p"), metadata }));
    document.title = "Shell";
    const app = serverApp("<main><!--[--><!--]--></main>", "/admin");
    await mountApp({ target: app, pages: { "/app/layout.jsx": serverLayout("main", []), "/app/admin/page.jsx": page({ title: "Dashboard", description: "Numbers" }) } });
    expect(document.title).toBe("Dashboard");
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content")).toBe("Numbers");
    app.remove();
    // Also without a server layout, where all of `#app` is the client's.
    const empty = serverApp("", "/solo");
    await mountApp({ target: empty, pages: { "/app/solo/page.jsx": page({ title: "Solo" }) } });
    expect(document.title).toBe("Solo");
  });

  test("client navigation away from and back to a client route builds it as usual", async () => {
    const adopted = [];
    const app = serverApp("<main><!--[--><!--]--></main>", "/admin");
    await mountApp({ target: app, pages: {
      "/app/layout.jsx": serverLayout("main", adopted),
      "/app/admin/page.jsx": clientPage("dashboard"),
      "/app/page.jsx": { default: () => { const h = document.createElement("h1"); h.textContent = "home"; return h; } },
    } });
    await navigate("/");
    expect(app.querySelector("h1")?.textContent).toBe("home");
    await navigate("/admin");
    expect(app.querySelector("p")?.firstChild.data).toBe("dashboard");
  });
});
