import { describe, expect, test } from "runtime:test";

import { discoverServerFiles, hasServerFiles, serverConflicts, serverModule } from "../index.js";
import { memoryHost } from "./memory-host.js";

const app = (files) => memoryHost(Object.fromEntries(Object.entries(files).map(([p, c]) => [`/site/app/${p}`, c])));

describe("discoverServerFiles", () => {
  test("finds routes, middleware and loaders, sorted, skipping excluded folders", async () => {
    const host = app({
      "api/users/[id]/route.ts": "", "api/route.js": "", "_middleware.js": "", "admin/_middleware.ts": "",
      "todos/loader.js": "", "todos/page.jsx": "", "drafts/api/route.js": "", "Button.jsx": "",
    });
    const files = await discoverServerFiles(host, "/site/app", { exclude: ["drafts"] });
    expect(files.routes).toEqual(["/site/app/api/route.js", "/site/app/api/users/[id]/route.ts"]);
    expect(files.middleware).toEqual(["/site/app/_middleware.js", "/site/app/admin/_middleware.ts"]);
    expect(files.loaders).toEqual(["/site/app/todos/loader.js"]);
    expect(hasServerFiles(files)).toBe(true);
    expect(hasServerFiles(await discoverServerFiles(app({ "page.jsx": "" }), "/site/app"))).toBe(false);
  });
});

describe("serverConflicts", () => {
  test("a page and a route in one folder, and loaders without a page", async () => {
    const host = app({
      "about/page.jsx": "", "about/route.js": "", "orphan/loader.js": "", "api/x/route.js": "", "api/x/loader.ts": "",
      "ok/page.md": "", "ok/loader.js": "",
    });
    const problems = serverConflicts(host, "/site/app", await discoverServerFiles(host, "/site/app"));
    expect(problems.length).toBe(3);
    expect(problems[0]).toContain("a page and an API route answer /about");
    expect(problems.some((p) => p.includes("orphan/loader.js has no sibling page.*"))).toBe(true);
    expect(problems.some((p) => p.includes("api/x/loader.ts sits next to a route.* API endpoint"))).toBe(true);
  });
});

describe("route groups on the server", () => {
  test("routes in different groups that answer the same URL are a build error", async () => {
    const host = app({ "(a)/about/page.jsx": "", "(b)/about/page.jsx": "", "(a)/api/x/route.js": "", "(b)/api/x/route.ts": "", "(c)/ok/page.jsx": "" });
    const problems = serverConflicts(host, "/site/app", await discoverServerFiles(host, "/site/app"));
    expect(problems.filter((p) => p.startsWith("two routes answer")).map((p) => p.split(":")[0])).toEqual(["two routes answer /about", "two routes answer /api/x"]);
  });

  test("a grouped middleware gets the group's page and API folders and its function endpoints", async () => {
    const host = app({
      "(app)/_middleware.js": "", "(app)/dashboard/page.jsx": "", "(app)/api/me/route.js": "", "(app)/dashboard/data.server.js": "",
      "(marketing)/pricing/page.jsx": "", "_middleware.js": "",
    });
    const listExports = async (file) => (file.endsWith("data.server.js") ? [{ name: "stats", kind: "query" }] : []);
    const { code } = await serverModule(host, "/site/app", { listExports });
    const options = JSON.parse(code.match(/const options = (\{.*\});/)[1]);
    expect(Object.keys(options.groupScopes)).toEqual(["/(app)"]);
    expect(options.groupScopes["/(app)"].scopes).toEqual(["/(app)/api/me", "/(app)/dashboard"]);
    expect(options.groupScopes["/(app)"].paths).toEqual([expect.stringMatching(/^\/dashboard\/__fn\/[0-9a-f]{16}$/)]);
  });
});

describe("layout loaders on the server", () => {
  test("a layout loader needs a sibling layout", async () => {
    const host = app({ "dash/layout.jsx": "", "dash/layout.loader.js": "", "dash/page.jsx": "", "lonely/layout.loader.ts": "", "lonely/page.jsx": "" });
    const problems = serverConflicts(host, "/site/app", await discoverServerFiles(host, "/site/app"));
    expect(problems).toEqual(["/site/app/lonely/layout.loader.ts has no sibling layout.* to feed."]);
  });

  test("imports layout loaders, passes the page routes and lists every page beneath them", async () => {
    const host = app({ "layout.jsx": "", "page.jsx": "", "dash/layout.jsx": "", "dash/layout.loader.js": "", "dash/page.jsx": "", "dash/x/page.jsx": "" });
    const files = await discoverServerFiles(host, "/site/app");
    expect(hasServerFiles(files)).toBe(true);
    const { code } = await serverModule(host, "/site/app");
    expect(code).toContain('import * as l0 from "/site/app/dash/layout.loader.js";');
    expect(code).toContain('createLoaderRegistry(loaderModules, { ...options, pageRoutes: ["/","/dash","/dash/x"] })');
    expect(code).toContain('export const loaderRoutes = ["/dash","/dash/x"];');
  });
});

describe("serverModule", () => {
  test("imports every server file and composes the handler", async () => {
    const host = app({ "api/hello/route.js": "", "_middleware.js": "", "todos/page.jsx": "", "todos/loader.js": "", "loader.ts": "", "page.jsx": "" });
    const { code, files } = await serverModule(host, "/site/app", { i18n: { locales: ["en", "fr"] } });
    expect(code).toContain('import * as r0 from "/site/app/api/hello/route.js";');
    expect(code).toContain('import * as m0 from "/site/app/_middleware.js";');
    expect(code).toContain('import * as l1 from "/site/app/todos/loader.js";');
    expect(code).toContain('const options = {"appDir":"/site/app","i18n":{"locales":["en","fr"],"defaultLocale":"en"}};');
    expect(code).toContain('export const loaderRoutes = ["/","/todos"];');
    expect(code).toContain("export function createHandler({ files, renderPage, fallback, origin, trustProxy } = {})");
    expect(code).toContain("(files && isPublicFile(request) ? await files(request) : null)");
    expect(code).toContain("loaders.handle(request, { locals, env, ctx })");
    expect(code).toContain("renderPage(request, { locals, env, ctx })");
    expect(files.length).toBe(4);
  });

  test("an app with no server files still yields a working module", async () => {
    const { code, files } = await serverModule(app({ "page.jsx": "" }), "/site/app");
    expect(code).toContain("const routeModules = {\n\n};");
    expect(files).toEqual([]);
  });

  test("with pages, registers every route file and exports the renderer", async () => {
    const host = app({ "page.jsx": "", "layout.jsx": "", "404.jsx": "", "blog/page.md": "---\ndraft: true\n---", "api/route.js": "" });
    const { code, files } = await serverModule(host, "/site/app", { pages: true, drafts: false, i18n: { locales: ["en", "fr"] } });
    expect(code).toContain('import * as p0 from "/site/app/404.jsx";');
    expect(code).toContain('["/app/layout.jsx"]: p1,');
    expect(code).not.toContain("blog/page.md");
    expect(code).toContain("configureI18n(options.i18n);");
    expect(code).toContain("export function createPageRenderer({ shell: html, baseUrl = \"\", readStatic = null })");
    expect(code).toContain("const shell = stampHydrateSentinel(html);");
    expect(code).toContain('import { renderDocument, stampHydrateSentinel } from "@opentf/afw-build/document";');
    expect(files).toContain("/site/app/page.jsx");
    // A browser build compiled for csr gets pages without the adoption marker.
    const dev = await serverModule(host, "/site/app", { pages: true, hydrate: false });
    expect(dev.code).toContain("const shell = html;");
    expect(dev.code).toContain("export function createPageRenderer");
    const plain = await serverModule(host, "/site/app");
    expect(plain.code).toContain("export const createPageRenderer = undefined;");
    expect(plain.code).not.toContain("function createPageRenderer");
    expect(plain.code).not.toContain("registerRoutes");
  });

  test("a layout conflict is an error", async () => {
    await expect(serverModule(app({ "page.jsx": "", "route.js": "" }), "/site/app")).rejects.toThrow("a page and an API route answer /:");
  });
});

describe("serverModule with route policies", () => {
  const files = { "page.jsx": "", "layout.jsx": "", "admin/page.jsx": "", "admin/editor/page.jsx": "", "posts/[slug]/page.jsx": "", "posts/[slug]/_config.js": "" };

  test("client files stay out of the bundle and register as clientRoute()", async () => {
    const { code, files: watched } = await serverModule(app(files), "/site/app", {
      pages: true, clientFiles: new Set(["/site/app/admin/page.jsx", "/site/app/admin/editor/page.jsx"]),
    });
    expect(code).not.toContain('from "/site/app/admin/page.jsx"');
    expect(code).not.toContain('from "/site/app/admin/editor/page.jsx"');
    expect(code).toContain('["/app/admin/page.jsx"]: clientRoute(),');
    expect(code).toContain('["/app/admin/editor/page.jsx"]: clientRoute(),');
    expect(code).toMatch(/\["\/app\/page\.jsx"\]: p\d+,/);
    expect(watched).not.toContain("/site/app/admin/page.jsx");
  });

  test("the renderer labels responses with their policy and serves prebuilt static pages", async () => {
    const { code } = await serverModule(app(files), "/site/app", {
      pages: true, renders: { "/": "server", "/posts/[slug]": "static" }, staticPaths: [["/posts/[slug]", "/site/app/posts/[slug]/_config.js"]],
    });
    expect(code).toContain('import sp0 from "/site/app/posts/[slug]/_config.js";');
    expect(code).toContain('registerStaticPaths({\n  ["/posts/[slug]"]: sp0.paths,\n});');
    expect(code).toContain('const renders = {"/":"server","/posts/[slug]":"static"};');
    expect(code).toContain("export function createPageRenderer({ shell: html, baseUrl = \"\", readStatic = null })");
    expect(code).toContain('if (readStatic && isFilePath(url.pathname) && renders[matchRoute(url.pathname)?.route] === "static") {');
    expect(code).toContain('"x-afw-render": renders[doc.route]');
  });
});
