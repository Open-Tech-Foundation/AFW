// `@opentf/vite-plugin-afw` — AFW for Vite: the Node half of AFW's two official
// workflows (the other is esdev + ES-Runtime, `@opentf/esdev-plugin-afw`). Both wire
// the same core, `@opentf/afw-build`, into their toolchain's plugin API.
//
//   // vite.config.js
//   import afw from "@opentf/vite-plugin-afw";
//   export default { plugins: [afw()] };
//
//   // app/_config.js — how pages render (each folder may have its own)
//   import { defineRoute } from "@opentf/afw";
//   export default defineRoute({ render: "server" });
//
//   // entry.js
//   import { mountApp } from "@opentf/afw";
//   import { guard, pages, loaderRoutes } from "@afw/routes";
//   mountApp({ pages, guard, loaders: loaderRoutes, target: document.getElementById("app") });
//
// Server code — API routes, middleware, loaders — runs on Node, in the dev server
// and in the built `dist/server/index.js`, so it can use any npm package, native
// addons included.

import { readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  CONFIG_FILE, FRAMEWORK_IMPORT, ROUTES_ID, SERVER_ID, SERVER_MODULE_FILE, SOURCE_FILTER, discoverServerModules, serverExports,
  SERVER_ONLY_IMPORT,
  serverFunctionStub,
  serverOnlyImportError,
  appRender, chooseTarget, clientRouteFiles, compileModule, discoverPages, discoverRouteConfigs, discoverServerFiles, formatRouteTable,
  hasServerFiles, readRouteConfigs, resolveAppRoot, resolveCompiler, resolveRoutePolicies, routeManifest, routeRenders, routeRevalidates,
  createLinkCheck, prerender, routesModule, serverModule, stampHydrateSentinel, startCompilerServer, staticPathConfigs, usesServerEntry,
  validateOptions, writeRouteTypes,
} from "@opentf/afw-build";
import { defaultClientConditions, defaultServerConditions } from "vite";

import { BadRequestError, notFoundResponse, sendWebResponse, toWebRequest } from "@opentf/afw/server/adapters/node";
import { afwcPath } from "@opentf/afw-compiler/node";

import { nodeHost } from "./host.js";

const VIRTUAL_PREFIX = `\0${ROUTES_ID}:`;
const SERVER_PREFIX = `\0${SERVER_ID}:`;
// The built server's entry: starts the Node server around `@afw/server`.
const NODE_SERVER_ID = "@afw/node-server";
const ROUTE_FILE = /(?:^|\/)(?:(?:page|layout|404|loading|error)\.(?:mdx|md|jsx|tsx)|loader\.(?:js|ts)|routeGuard\.(?:js|ts)|_(?:config|params)\.(?:js|ts))$/;
// Files only the server runs (a `.server` module's browser stub is HMR'd as usual).
const SERVER_ONLY_FILE = /(?:^|\/)(?:route\.(?:jsx?|tsx?)|_middleware\.(?:jsx?|tsx?)|(?:layout\.)?loader\.(?:js|ts)|[^/]+\.server\.(?:[cm]?js|[cm]?ts))$/;
const LOADER_FILE = /(?:^|\/)(?:layout\.)?loader\.(?:js|ts)$/;
const SERVER_FILE = /(?:^|\/)(?:route\.(?:jsx?|tsx?)|_middleware\.(?:jsx?|tsx?)|_params\.(?:js|ts)|loader\.(?:js|ts)|page\.(?:mdx|md|jsx|tsx)|[^/]+\.server\.(?:[cm]?js|[cm]?ts))$/;
// The dev server's fallback: nothing on the app's server answered, so Vite serves it.
const PASS_HEADER = "x-afw-vite-pass";
const pass = () => new Response(null, { status: 404, headers: { [PASS_HEADER]: "1" } });
// AFW's own packages ship ES modules and JSX sources the compiler must see, so the
// dependency optimizer leaves them alone.
// A file inside one of AFW's packages in an installed app.
export const AFW_PACKAGE_PATH = /[\\/]node_modules[\\/]@opentf[\\/]/;
const OWN_PACKAGES = ["@opentf/afw", "@opentf/afw-docs", "@opentf/afw-form", "@opentf/afw-i18n", "@opentf/afw-test", "@opentf/afw-ui"];

// The project roots whose routes and warnings this process has printed. `vite build` loads the
// config file again for each environment, so one build has several plugins.
const reported = new Set();

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The project's AFW source packages: dependencies that declare `@opentf/afw` (as a peer
 * or a dependency), such as component libraries publishing JSX. Like AFW's own
 * packages, they must go through the compiler: never pre-bundled, never loaded from
 * node_modules as they are by Node or Vitest.
 */
export async function afwSourcePackages(root) {
  let manifest;
  try {
    manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  } catch {
    return [];
  }
  const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies })
    .filter((name) => !name.startsWith("@opentf/"));
  const found = [];
  for (const name of names) {
    // The package's own manifest, from the nearest node_modules up from the project.
    for (let dir = root; ; dir = nodeHost.path.dirname(dir)) {
      try {
        const dep = JSON.parse(await readFile(join(dir, "node_modules", name, "package.json"), "utf8"));
        if (dep.peerDependencies?.["@opentf/afw"] || dep.dependencies?.["@opentf/afw"]) found.push(name);
        break;
      } catch {
        if (nodeHost.path.dirname(dir) === dir) break;
      }
    }
  }
  return found;
}

const cleanId = (id) => id.replace(/[?#].*$/, "");
// Imports the generated server modules make on the plugin's behalf. They are the
// plugin's dependencies, not the app's, so they resolve from here: under a strict
// layout (pnpm) the app cannot see them.
const PLUGIN_IMPORT = /^@opentf\/(?:afw-build|vite-plugin-afw)(?:\/|$)/;
const PLUGIN_FILE = fileURLToPath(import.meta.url);
// Sources whose compiled output is plain JavaScript (`.tsx` compiles to TypeScript).
const JS_SOURCE_FILTER = /\.(mdx|md|jsx)$/;

// The compiler's hot output accepts updates through the runtime (`registerHotRoute`,
// `registerHotModule` call `import.meta.hot.accept()`). Vite decides which modules
// are update boundaries by finding a literal `import.meta.hot.accept(` in the source,
// so instrumented modules state it here too; the runtime still invalidates when an
// edit cannot be applied in place.
const HOT_REGISTRATION = /\bregisterHot(?:Route|Module)\(import\.meta\.hot\b/;
const viteHot = (code) => (HOT_REGISTRATION.test(code) ? `${code}\nif (import.meta.hot) import.meta.hot.accept();\n` : code);
const slash = (p) => p.replaceAll("\\", "/");

/**
 * @param {{ appDir?: string, exclude?: string[],
 *           routes?: boolean, server?: boolean | "auto", target?: "csr" | "ssg" | "hydrate" | "test",
 *           i18n?: { locales: string[], defaultLocale?: string } }} [options]
 *   How pages render is set per folder in `_config.js` (as in the esdev plugin).
 *   `appDir` — the routes folder; a leaf name anchors beside the importing entry.
 *   `exclude` — folders under `appDir` that hold no routes. `routes: false` drops the
 *   `@afw/routes` module. `server` — build `dist/server` (default `"auto"`: when the
 *   app has API routes, middleware or loaders). `target` forces one compiler backend.
 *   `i18n` — locale prefixes the server's middleware, loaders and pages strip.
 *   `typedRoutes` — write `afw-routes.d.ts` beside `appDir`, so links to pages are type-checked.
 *   `brokenLinks` — what a build does with links no page answers: "warn", "error" or "off".
 *   `ignoreLinks` — paths something else answers, like "/legacy/*".
 *   `baseUrl` — the site's absolute URL, for canonical links and `sitemap.xml`.
 */
export default function afw({
  mode, appDir = "app", exclude = [], routes = true, server: serverBuild = "auto", target, i18n = null,
  baseUrl = "", typedRoutes = false, brokenLinks = "warn", ignoreLinks = [],
} = {}) {
  validateOptions({ mode, target });
  if (typeof typedRoutes !== "boolean") throw new Error("AFW typedRoutes option must be a boolean");
  const links = createLinkCheck(nodeHost, { brokenLinks, ignoreLinks, exclude });
  if (![true, false, "auto"].includes(serverBuild)) throw new Error(`AFW server option must be true, false or "auto"`);

  let command = "serve";
  let liveServer = null; // the dev server, for `afw:server-update`
  // Under Vitest (mode "test"), modules compile for the test's DOM environment:
  // client rendering, no refresh code, framework imports left as they are.
  let testing = false;
  // Whether this build has a server to answer server functions (a prerendered site
  // built with \`server: false\` has none).
  let shipsServer = true;
  let projectRoot = nodeHost.cwd();
  let server = null; // the afwc client, started on the first compiled module
  let serverPromise = null;
  let linkServerPromise = null;
  let afwcBinary; // the resolved compiler path, shared with other plugins' build steps

  // The compiler binary. Resolved on demand: under Vite's builder each environment
  // build gets its own plugin instances, so the one running \`buildApp\` may never
  // have compiled a module itself.
  async function compilerBinary() {
    afwcBinary ??= (await resolveCompiler(nodeHost, {
      cliDir: slash(fileURLToPath(new URL(".", import.meta.url))),
      resolvePackagedCompiler: afwcPath,
    })).afwc;
    return afwcBinary;
  }
  const appRoots = new Set(); // resolved app dirs, for route-file watching

  function compiler() {
    serverPromise ??= resolveCompiler(nodeHost, {
      cliDir: slash(fileURLToPath(new URL(".", import.meta.url))),
      resolvePackagedCompiler: afwcPath,
    }).then(({ afwc }) => {
      afwcBinary = afwc;
      return (server = startCompilerServer(afwc, { sourceMap: true, spawn: nodeHost.spawn }));
    });
    return serverPromise;
  }

  // The broken-link scan's own child: on one, every module would wait for its scan before it
  // compiles (`afwc serve` answers in order).
  function linkCompiler() {
    linkServerPromise ??= compiler().then(() => startCompilerServer(afwcBinary, { spawn: nodeHost.spawn }));
    return linkServerPromise;
  }

  async function closeCompiler() {
    const scanner = linkServerPromise ? await linkServerPromise.catch(() => null) : null;
    linkServerPromise = null;
    await scanner?.close();
    const s = server ?? (serverPromise ? await serverPromise.catch(() => null) : null);
    server = null;
    serverPromise = null;
    await s?.close();
  }

  const isServer = (ctx, options) => !testing && (ctx.environment?.config?.consumer === "server" || !!options?.ssr);

  // The app's shape, from each route's resolved render policy (the nearest `_config.js`,
  // then the root one): `app` is `server` when any route renders per request, else
  // `static` when any is built, else `client`. Cached; the dev server drops it when a
  // route or config file comes or goes, or a config changes.
  let shapePromise = null;
  const shape = () => (shapePromise ??= computeShape().catch((e) => { shapePromise = null; throw e; }));
  async function computeShape() {
    const root = await serverRoot();
    if (testing) return { root, app: "client", clientFiles: new Set(), renders: {}, revalidates: {}, staticPaths: [], staticRoutes: new Set(), resolved: null };
    const files = await discoverPages(nodeHost, root, { exclude, drafts: command === "serve" });
    const configs = await readRouteConfigs(nodeHost, await compiler(), await discoverRouteConfigs(nodeHost, root, { exclude }));
    const resolved = resolveRoutePolicies({ root, pages: files, configs });
    const renders = routeRenders(resolved);
    return {
      root, resolved, files,
      app: appRender(resolved),
      clientFiles: clientRouteFiles(resolved, root, files),
      renders,
      revalidates: routeRevalidates(resolved),
      staticPaths: staticPathConfigs(resolved, configs),
      staticRoutes: new Set(Object.keys(renders).filter((route) => renders[route] === "static")),
    };
  }
  // Release server bundles render pages unless every page is client-rendered; so does
  // the dev server, as production does (the client adopts them). A client app's
  // `@afw/server` carries server routes only.
  const serverPages = async () => (await shape()).app !== "client";

  // Static generation: render every route of the built server bundle into the client.
  // Other plugins take part through their `api`: `afwPrerenderData()` supplies the site
  // URL and per-page last-updated times, `afwFinish()` post-processes the output
  // (`@opentf/afw-docs/vite`: search index, feeds, llms.txt).
  async function prerenderSite({ clientOut, serverOut, plugins, routes: only = null }) {
    const helpers = plugins.map((p) => p.api).filter(Boolean);
    const data = await Promise.all(helpers.filter((a) => a.afwPrerenderData).map((a) => a.afwPrerenderData()));
    const siteUrl = baseUrl || data.find((d) => d?.baseUrl)?.baseUrl || "";
    const lastUpdated = Object.assign({}, ...data.map((d) => d?.lastUpdated ?? {}));
    const app = await import(pathToFileURL(join(serverOut, "app.js")).href);
    const shellHtml = stampHydrateSentinel(await readFile(join(clientOut, "index.html"), "utf8"));
    const result = await prerender(nodeHost, {
      render: app.render, shellHtml, outDir: slash(clientOut), publicDir: nodeHost.path.join(projectRoot, "public"),
      baseUrl: siteUrl, lastUpdated, i18n, loaders: app.loaders, routes: only,
    });
    if (result.failed.length) throw new Error(`AFW prerender failed for ${result.failed.join(", ")}`);
    console.log(`AFW prerendered ${result.count} page(s)${result.skipped.length ? `; skipped ${result.skipped.join(", ")} (no paths; rendered on request)` : ""}`);
    // A server app's static routes are part of a site its server answers; the site-wide
    // finishing steps (search index, feeds) belong to a fully static build.
    if (only) return;
    for (const api of helpers) {
      if (api.afwFinish) await api.afwFinish({ outDir: slash(clientOut), siteDescription: result.siteDescription, baseUrl: siteUrl, afwc: await compilerBinary() });
    }
  }
  // The app directory the server half serves. It has no importing entry, so a leaf
  // `appDir` is found from the project root.
  const serverRoot = () => resolveAppRoot(nodeHost, appDir, join(projectRoot, "index.html").replaceAll("\\", "/"));
  // The dev app shell: index.html as Vite serves it (client entry, HMR client), read per
  // request so edits to it apply without a restart.
  const devShell = async (devServer, url) =>
    devServer.transformIndexHtml(url, await readFile(join(projectRoot, "index.html"), "utf8"));

  const updateRouteTypes = async () => {
    if (typedRoutes && !testing) await writeRouteTypes(nodeHost, await serverRoot(), { exclude });
  };

  return {
    name: "afw",
    enforce: "pre",

    async config(userConfig, env) {
      // The compiler lowers JSX; Vite's own transform must not re-read its output as
      // JSX. Compiled `.tsx` still carries its TypeScript types, so Vite's transform
      // keeps running there to strip them. Vite 8 transforms with Oxc, Vite 7 with esbuild.
      const rolldown = !!this?.meta?.rolldownVersion;
      const rootOption = userConfig.root ?? userConfig.test?.root;
      const root = slash(rootOption ? nodeHost.path.resolve(nodeHost.cwd(), rootOption) : nodeHost.cwd());
      const libraries = await afwSourcePackages(root);
      const libraryPaths = libraries.map((name) => new RegExp(`[\\\\/]node_modules[\\\\/]${escapeRegExp(name).replace("/", "[\\\\/]")}[\\\\/]`));
      const config = {
        [rolldown ? "oxc" : "esbuild"]: { exclude: [JS_SOURCE_FILTER] },
        optimizeDeps: { exclude: [...OWN_PACKAGES, ...libraries] },
        // AFW's own server code and AFW source packages are bundled into dist/server;
        // the app's other npm dependencies stay external and load from node_modules.
        ssr: { noExternal: [/^@opentf\/afw/, /^@opentf\/vite-plugin-afw/, ...libraries] },
        // `PUBLIC_*` reaches `import.meta.env` in both toolchains (esdev's own
        // prefix), so one component reads the same name under either. An app that
        // sets `envPrefix` itself keeps its own.
        ...(userConfig.envPrefix === undefined ? { envPrefix: "PUBLIC_" } : {}),
      };
      if (env.mode === "test") {
        // AFW packages ship JSX sources (afw-docs components); Vitest must run them
        // through the compiler rather than load them from node_modules as they are.
        // Vitest matches resolved paths as well as names, so both forms are listed:
        // in an installed app the files sit under node_modules/@opentf/.
        // The `vitest` export condition: `@opentf/afw-test/test` resolves to Vitest's test API
        // here (its default is esdev's). Setting conditions replaces Vite's, so they are kept.
        const vitest = (defaults) => [...(defaults ?? []), "vitest"];
        return {
          ...config,
          resolve: { conditions: vitest(userConfig.resolve?.conditions ?? defaultClientConditions) },
          ssr: { ...config.ssr, resolve: { conditions: vitest(userConfig.ssr?.resolve?.conditions ?? defaultServerConditions) } },
          test: { server: { deps: { inline: [/^@opentf\//, AFW_PACKAGE_PATH, ...libraries, ...libraryPaths] } } },
        };
      }
      if (env.command !== "build") return config;
      projectRoot = slash(userConfig.root ? nodeHost.path.resolve(nodeHost.cwd(), userConfig.root) : nodeHost.cwd());
      command = "build";
      const app = await shape();
      if (!reported.has(projectRoot)) {
        reported.add(projectRoot);
        for (const warning of app.resolved.warnings) console.warn(`⚠ ${warning}`);
        if (app.resolved.routes.length) console.log(`AFW routes\n${formatRouteTable(app.resolved.routes, app.root)}\n`);
      }
      const render = app.app;
      // Whether to ship a Node server: always when a route renders per request; otherwise
      // when asked, or ("auto") when the app has API routes, middleware or loaders.
      const appRoot = await serverRoot();
      const ship = render === "server" || serverBuild === true ||
        (serverBuild === "auto" && (hasServerFiles(await discoverServerFiles(nodeHost, appRoot, { exclude })) ||
          (await discoverServerModules(nodeHost, appRoot, { exclude })).length > 0));
      shipsServer = ship;
      if (!ship && render !== "static") return config;
      const outDir = nodeHost.path.resolve(projectRoot, userConfig.build?.outDir ?? "dist");
      const bundlerOptions = rolldown ? "rolldownOptions" : "rollupOptions";
      // A static site with no server keeps the client at dist/ and renders from a
      // throwaway server bundle; otherwise dist/client + dist/server (`index.js`
      // starts the Node server, `app.js` exports `createHandler`).
      const clientOut = ship ? `${outDir}/client` : outDir;
      const serverOut = ship ? `${outDir}/server` : nodeHost.path.join(projectRoot, "node_modules", ".afw-ssg");
      const input = ship ? { index: NODE_SERVER_ID, app: SERVER_ID } : { app: SERVER_ID };
      return {
        ...config,
        environments: {
          client: { build: { outDir: clientOut } },
          // The client build has the public files; a copy beside the server would only add weight.
          ssr: { build: { outDir: serverOut, emptyOutDir: true, copyPublicDir: false, [bundlerOptions]: { input } } },
        },
        builder: {
          async buildApp(builder) {
            await builder.build(builder.environments.client);
            await builder.build(builder.environments.ssr);
            if (render === "static") await prerenderSite({ clientOut, serverOut, plugins: builder.config.plugins });
            // A server app builds its static routes now and serves them as files.
            else if (app.staticRoutes.size) await prerenderSite({ clientOut, serverOut, plugins: builder.config.plugins, routes: app.staticRoutes });
            if (!ship) await rm(serverOut, { recursive: true, force: true });
          },
        },
      };
    },

    configResolved(config) {
      command = config.command;
      testing = config.mode === "test";
      projectRoot = slash(config.root);
    },

    // The dev server starting, or a build.
    buildStart: updateRouteTypes,

    // The browser build holds every page: once its modules are compiled, check their links.
    async buildEnd(error) {
      if (error) return;
      const report = await links.report({ locales: i18n?.locales });
      if (!report) return;
      if (links.fails) this.error(report);
      this.warn(report);
    },

    // A server-only edit: once the SSR graph has dropped the old module (Vite calls this
    // after invalidating it), tell the page, which refetches its data in place
    // (runtime/hmr.js), and return no modules, so Vite does not reload the page for code
    // the browser never runs. esdev sends `esdev:server-update` for the same edits.
    hotUpdate({ file }) {
      if (!liveServer) return;
      const path = slash(file);
      if (!SERVER_ONLY_FILE.test(path)) return;
      if (this.environment?.name === "ssr") {
        const client = liveServer.environments?.client?.hot ?? liveServer.ws;
        client.send({ type: "custom", event: "afw:server-update", data: { files: [path] } });
        return [];
      }
      // The browser's route table watches loader files for their paths only (a loader
      // that comes or goes rebuilds it): an edit to one changes nothing in the browser.
      if (this.environment?.name === "client" && LOADER_FILE.test(path)) return [];
    },

    configureServer(devServer) {
      liveServer = devServer;
      devServer.httpServer?.once("close", closeCompiler);
      // A new or deleted route file changes the route table, not just one module; a
      // new or deleted server file changes `@afw/server`.
      const invalidate = (prefix, roots) => {
        for (const env of Object.values(devServer.environments ?? { client: devServer })) {
          const graph = env.moduleGraph;
          for (const root of roots) {
            // `@afw/server` carries `?pages` when it registers the app's pages.
            for (const id of [prefix + root, `${prefix + root}?pages`]) {
              const mod = graph?.getModuleById?.(id);
              if (mod) graph.invalidateModule(mod);
            }
          }
        }
      };
      // A route or config file that comes or goes, or an edited config, changes the
      // route policies: rebuild both route tables. If the app's shape changes (an SPA
      // gains a server route, say), every module's compile target changes: restart.
      const policiesChanged = () => {
        void updateRouteTypes();
        const previous = shapePromise;
        shapePromise = null;
        void serverRoot().then((root) => invalidate(SERVER_PREFIX, [root]));
        invalidate(VIRTUAL_PREFIX, appRoots);
        devServer.ws.send({ type: "full-reload" });
        void (async () => {
          const before = previous ? (await previous.catch(() => null))?.app : null;
          const after = await shape().then((app) => app.app, (error) => {
            devServer.config.logger.error(String(error?.message ?? error));
            return null;
          });
          if (before && after && after !== before) await devServer.restart();
        })();
      };
      const refresh = (file) => {
        const path = slash(file);
        if (SERVER_FILE.test(path)) void serverRoot().then((root) => invalidate(SERVER_PREFIX, [root]));
        if (!ROUTE_FILE.test(path)) return;
        if ([...appRoots].some((root) => path.startsWith(`${root}/`))) return policiesChanged();
        // A route file the browser's table has not loaded yet still changes the policies.
        void serverRoot().then((root) => {
          if (path.startsWith(`${root}/`)) policiesChanged();
        });
      };
      devServer.watcher.on("add", refresh);
      devServer.watcher.on("unlink", refresh);
      devServer.watcher.on("change", (file) => {
        const path = slash(file);
        // An edited .server module may add or remove server functions: rebuild the table.
        if (SERVER_MODULE_FILE.test(path)) void serverRoot().then((root) => invalidate(SERVER_PREFIX, [root]));
        if (CONFIG_FILE.test(path.split("/").pop())) {
          void serverRoot().then((root) => {
            if ([root, ...appRoots].some((r) => path.startsWith(`${r}/`))) policiesChanged();
          });
        }
      });

      // Server routes run on Node inside the dev server. Installed after Vite's own
      // middlewares, so modules and assets never reach the app's `_middleware`; what
      // the app's server doesn't answer falls through to Vite (the app shell).
      return () => {
        devServer.middlewares.use(async (req, res, next) => {
          // Vite rewrites page navigations to /index.html before this point.
          const url = req.url;
          req.url = req.originalUrl ?? req.url;
          try {
            const app = await devServer.ssrLoadModule(SERVER_ID);
            // `ssr`: page navigations render on the server into the transformed shell, which
            // the client then adopts. Other requests Vite did not serve are not pages.
            const renderPage = (await serverPages()) && (req.headers.accept ?? "").includes("text/html")
              ? app.createPageRenderer({ shell: await devShell(devServer, req.url), baseUrl })
              : undefined;
            const response = await app.createHandler({ renderPage, fallback: pass })(await toWebRequest(req));
            if (response.headers.get(PASS_HEADER)) {
              req.url = url;
              return next();
            }
            await sendWebResponse(res, response);
          } catch (error) {
            req.url = url;
            if (error instanceof BadRequestError || error?.status === 413) {
              res.writeHead(error.status, { "content-type": "text/plain", connection: "close" });
              return res.end(error.message);
            }
            devServer.ssrFixStacktrace?.(error);
            next(error);
          }
        });
      };
    },

    // `vite preview` of a prerendered site: Vite's preview only finds a page's
    // `index.html` with a trailing slash and answers everything else with the home
    // page. Serve `<path>/index.html` when it was prerendered, else `404.html` with 404.
    configurePreviewServer(previewServer) {
      const outDir = nodeHost.path.resolve(previewServer.config.root, previewServer.config.build.outDir);
      const isFile = (file) => stat(file).then((s) => s.isFile(), () => false);
      previewServer.middlewares.use(async (req, res, next) => {
        try {
          if ((await shape()).app !== "static") return next();
          if (!["GET", "HEAD"].includes(req.method) || !(req.headers.accept ?? "").includes("text/html")) return next();
          const url = new URL(req.url, "http://preview");
          const pathname = decodeURIComponent(url.pathname);
          const page = nodeHost.path.join(outDir, pathname, "index.html");
          if (!page.startsWith(`${outDir}/`) && page !== `${outDir}/index.html`) return next();
          if (await isFile(page)) {
            req.url = `${pathname.replace(/\/+$/, "")}/index.html${url.search}`;
            return next();
          }
          if (await isFile(nodeHost.path.join(outDir, pathname))) return next();
          const notFound = nodeHost.path.join(outDir, "404.html");
          res.statusCode = 404;
          res.setHeader("content-type", "text/html; charset=utf-8");
          const body = (await isFile(notFound)) ? await readFile(notFound) : await notFoundResponse(new Request(url, { headers: { accept: "text/html" } })).text();
          res.end(req.method === "HEAD" ? undefined : body);
        } catch (error) {
          next(error);
        }
      });
    },

    // The route manifest beside the client build: each route's policy and the file behind it.
    async generateBundle() {
      if (command !== "build" || testing || isServer(this)) return;
      const app = await shape();
      this.emitFile({ type: "asset", fileName: "routes.json", source: `${JSON.stringify(routeManifest(app.resolved, app.root), null, 2)}\n` });
    },

    async closeBundle() {
      if (command === "build") await closeCompiler();
    },

    async resolveId(source, importer, options) {
      if (PLUGIN_IMPORT.test(source) && importer?.startsWith("\0")) {
        return this.resolve(source, PLUGIN_FILE, { skipSelf: true });
      }
      if (source === SERVER_ID) return SERVER_PREFIX + (await serverRoot()) + ((await serverPages()) ? "?pages" : "");
      if (source === NODE_SERVER_ID) return `\0${NODE_SERVER_ID}`;
      if (routes && source === ROUTES_ID) {
        const root = await resolveAppRoot(nodeHost, appDir, importer ? slash(cleanId(importer)) : undefined);
        appRoots.add(root);
        return VIRTUAL_PREFIX + root;
      }
      // The app's own files: a package that mentions `node:fs` often works on Vite's stub. Only
      // a build says which imports are static.
      if (
        command === "build" && !testing && options?.kind === "import-statement" && SERVER_ONLY_IMPORT.test(source) &&
        importer && !importer.startsWith("\0") && !importer.includes("/node_modules/") && !isServer(this, options)
      ) {
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (resolved && !resolved.id.startsWith("__vite-browser-external")) return resolved; // a polyfill, or a package of that name
        this.error(serverOnlyImportError([{ source, importers: [slash(cleanId(importer))] }], projectRoot));
      }
      if (FRAMEWORK_IMPORT.test(source) && usesServerEntry({ target, server: isServer(this, options) })) {
        return this.resolve("@opentf/afw/server", importer, { skipSelf: true });
      }
      return null;
    },

    async load(id, options) {
      // A .server module in browser code becomes fetch stubs (docs/SERVER_FUNCTIONS.md);
      // server builds keep the real module.
      const file = cleanId(id);
      if (SERVER_MODULE_FILE.test(file) && !file.startsWith("\0") && !isServer(this, options)) {
        const root = await serverRoot();
        if (!file.startsWith(`${root}/`)) this.error(`${file}: server modules must be inside the app directory (${root})`);
        if (!shipsServer) this.error(`${file}: a server function cannot be called from this build, which has no server (server: false)`);
        const source = await nodeHost.readText(file);
        let exports;
        try {
          exports = await serverExports(await compiler(), file, source);
        } catch (e) {
          const diag = e?.diag ?? {};
          this.error({ message: diag.message ?? e?.message ?? String(e), id: file, loc: diag.line ? { file, line: diag.line, column: Math.max(0, (diag.column ?? 1) - 1) } : undefined, frame: diag.frame });
        }
        return { code: serverFunctionStub(root, file, exports), map: null, moduleType: "js" };
      }
      if (id === `\0${NODE_SERVER_ID}`) {
        return (
          `import * as app from ${JSON.stringify(SERVER_ID)};\n` +
          `import { startServer } from "@opentf/vite-plugin-afw/server";\n` +
          `export const { createHandler } = app;\n` +
          `await startServer({ app, render: ${JSON.stringify((await shape()).app)}, baseUrl: ${JSON.stringify(baseUrl)}, clientDir: new URL("../client/", import.meta.url) });\n`
        );
      }
      if (id.startsWith(SERVER_PREFIX)) {
        const [root, query] = id.slice(SERVER_PREFIX.length).split("?");
        const pages = query === "pages";
        const listExports = async (file) => serverExports(await compiler(), file, await nodeHost.readText(file));
        // Drafts and scheduled pages render in the dev server only.
        const app = await shape();
        const { code, files } = await serverModule(nodeHost, root, {
          exclude, i18n, pages, drafts: command === "serve" || !pages, listExports,
          clientFiles: app.clientFiles, renders: app.renders, revalidates: app.revalidates, dev: command === "serve", staticPaths: app.staticPaths,
        });
        for (const file of files) this.addWatchFile(file);
        return { code, map: null };
      }
      if (!id.startsWith(VIRTUAL_PREFIX)) return null;
      const root = id.slice(VIRTUAL_PREFIX.length);
      // Drafts and scheduled pages are routes in the dev server only.
      const { code, files } = await routesModule(nodeHost, root, { exclude, drafts: command === "serve", clientFiles: (await shape()).clientFiles });
      for (const file of files) this.addWatchFile(file);
      return { code, map: null };
    },

    async transform(code, id, options) {
      const file = cleanId(id);
      if (!SOURCE_FILTER.test(file) || file.startsWith("\0")) return null;
      const serverBuild = isServer(this, options);
      // The dev server renders every non-SPA app's pages, static ones on request.
      const moduleTarget = chooseTarget({
        app: (await shape()).app, target, server: serverBuild, dev: command === "serve" && !serverBuild, test: testing, devRenders: true,
      });
      const client = await compiler();
      if (routes && links.enabled && command === "build" && !serverBuild && !testing) {
        links.record(linkCompiler, await serverRoot(), slash(file), code);
      }
      try {
        const out = await compileModule(client, code, file, {
          target: moduleTarget,
          hot: command === "serve" && !serverBuild && !testing,
          failOnError: true,
        });
        // No side-effect flag: a compiled component registers on the first read of its
        // `.tag`, so Vite's own analysis is right and drops unused components.
        return { code: viteHot(out.code), map: out.map, moduleType: file.endsWith(".tsx") ? "ts" : "js" };
      } catch (e) {
        // Report through Vite, so the dev overlay and build output show the
        // compiler's position and code frame.
        const diag = e?.diag ?? {};
        this.error({
          message: diag.message ?? e?.message ?? String(e),
          id: file,
          loc: diag.line ? { file: diag.file ?? file, line: diag.line, column: Math.max(0, (diag.column ?? 1) - 1) } : undefined,
          frame: diag.frame,
        });
      }
    },
  };
}
