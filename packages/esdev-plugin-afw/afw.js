import { createAfwPlugin, lazyCompiler } from "./plugin.js";
import { createAfwRoutes } from "./routes.js";
import { SERVER_LOAD_FILTER, SERVER_RESOLVE_IDS, createAfwServer } from "./server.js";
import { createAppShape, devRenders } from "./policy.js";
import { esdevHost } from "./host.js";
import { env } from "runtime:process";
import { SERVER_ONLY_IMPORT, SOURCE_FILTER, createLinkCheck, resolveAppRoot, serverOnlyImportError } from "@opentf/afw-build";

// The default package entry is the plugin a starter lists in esdev.json.
// Named compiler/routes factories remain available for custom build drivers.
export function createAfwAppPlugin({ appDir = "app", exclude = [], routes = true, failOnError = true, typedRoutes = false, brokenLinks = "warn", ignoreLinks = [], prerender = true, i18n = null, ...options } = {}) {
  if (typeof routes !== "boolean") throw new Error("AFW plugin routes must be a boolean");
  if (typeof typedRoutes !== "boolean") throw new Error("AFW plugin typedRoutes must be a boolean");
  if (typeof prerender !== "boolean") throw new Error("AFW plugin prerender must be a boolean");
  if (i18n !== null && !(Array.isArray(i18n?.locales) && i18n.locales.length)) throw new Error("AFW plugin i18n must be { locales: [...], defaultLocale }");
  const links = createLinkCheck(esdevHost, { brokenLinks, ignoreLinks, exclude });
  const getCompiler = lazyCompiler();
  // The link scan has its own: `afwc serve` answers in order, so on one child every module
  // would wait for its scan before it compiles.
  const getLinkCompiler = lazyCompiler({ sourceMap: false });
  if (!routes) return createAfwPlugin({ ...options, failOnError, getCompiler });
  // Each folder's `_config.js` decides how its pages render. One shape per app root and
  // build, shared by every hook below.
  const shapes = createAppShape({ exclude, getCompiler });
  const shapeOfRoot = (root, ctx) => shapes.of(root, ctx?.command);
  const shapeOfModule = async (id, ctx) => {
    const shape = await shapeOfRoot(await resolveAppRoot(esdevHost, appDir, id.split("?")[0]), ctx);
    return { app: shape.app, devRenders: devRenders(shape) };
  };
  const compiler = createAfwPlugin({ ...options, failOnError, getCompiler, shapeOf: shapeOfModule });
  const routing = createAfwRoutes({ appDir, exclude, shapeOf: shapeOfRoot, typedRoutes });
  const stubbed = new Set(); // `.server` modules this build's browser code calls
  const server = createAfwServer({ appDir, exclude, getCompiler, shapeOf: shapeOfRoot, i18n, onStub: (file) => stubbed.add(file) });
  const serverOnly = new Map(); // server-only specifier → the browser modules that import it
  return {
    ...compiler,
    transform: {
      ...compiler.transform,
      async handler(code, id, ctx) {
        const file = id.split("?")[0];
        if (links.enabled && ctx?.command === "build" && SOURCE_FILTER.test(file)) {
          links.record(getLinkCompiler, await resolveAppRoot(esdevHost, appDir, file), file, code);
        }
        return compiler.transform.handler(code, id, ctx);
      },
    },
    // What the browser build still imports from outside itself. Only static imports are
    // listed, so a guarded `import("node:fs")` passes.
    bundle: {
      handler(files, ctx) {
        if (ctx?.platform !== "browser" || ctx.command === "test") return;
        const found = new Map();
        for (const chunk of files) {
          for (const source of chunk.imports ?? []) {
            if (!SERVER_ONLY_IMPORT.test(source)) continue;
            const importers = [...(serverOnly.get(source) ?? [])].filter((file) => chunk.moduleIds.includes(file));
            found.set(source, new Set([...(found.get(source) ?? []), ...importers]));
          }
        }
        if (found.size) ctx.error(serverOnlyImportError([...found].map(([source, importers]) => ({ source, importers: [...importers] })), esdevHost.cwd()));
      },
    },
    // `esdev build`, once every target is built: links no page answers, then a static
    // site's pages. Loaded here, so no other command pays for the prerenderer.
    finish: {
      async handler(targets, ctx) {
        const report = await links.report({ locales: i18n?.locales });
        if (report && links.fails) ctx.error(report);
        if (report) ctx.warn(report);
        // Not an error, as in the Vite plugin: another tool may bundle the server, and
        // `--target` builds a part. Without one, every call fails in the browser.
        if (stubbed.size && Object.values(targets).every((target) => target.platform === "browser")) {
          ctx.warn(`server functions need a server, and this build has no server target: ${[...stubbed].sort().join(", ")}`);
        }
        if (!prerender) return;
        const [shape, ...others] = await shapes.built();
        if (!shape || others.length) return; // several apps in one build: which is the site is not ours to say
        const { prerenderSite } = await import("./site/site.js");
        const excluded = new Set([...exclude, ...(env.EXCLUDE_ROUTES ?? "").split(",").filter(Boolean)]);
        await prerenderSite(targets, { root: esdevHost.cwd(), shape, exclude: excluded, i18n, warn: (message) => ctx.warn(message) });
      },
    },
    // A new build reads the route policies again.
    start: {
      handler() {
        shapes.reset();
        stubbed.clear();
        serverOnly.clear();
      },
    },
    resolve: {
      filter: { id: new RegExp(`^(?:@afw/routes|@afw/server|@opentf/afw-build/document|@opentf/afw(?:/runtime)?)$|${SERVER_ONLY_IMPORT.source}`) },
      handler(source, importer, ctx) {
        if (SERVER_ONLY_IMPORT.test(source)) {
          if (ctx?.platform === "browser" && importer) serverOnly.set(source, (serverOnly.get(source) ?? new Set()).add(importer));
          return null; // recorded only: an alias or a package of that name may answer it
        }
        if (source === "@afw/routes") return routing.resolve.handler(source, importer);
        if (SERVER_RESOLVE_IDS.includes(source)) return server.resolve(source, importer, ctx);
        return compiler.resolve.handler(source, importer, ctx);
      },
    },
    load: {
      // One filter for the route table, the server module and `.server` modules.
      filter: { id: new RegExp(`${routing.load.filter.id.source}|${SERVER_LOAD_FILTER.source}`) },
      handler(id, ctx) {
        return id.startsWith("@afw/routes:") ? routing.load.handler(id, ctx) : server.load(id, ctx);
      },
    },
  };
}

export default createAfwAppPlugin;
