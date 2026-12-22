import { createAfwPlugin, lazyCompiler } from "./plugin.js";
import { createAfwRoutes } from "./routes.js";
import { SERVER_LOAD_FILTER, SERVER_RESOLVE_IDS, createAfwServer } from "./server.js";
import { createAppShape, devRenders } from "./policy.js";
import { esdevHost } from "./host.js";
import { SOURCE_FILTER, createLinkCheck, resolveAppRoot } from "@opentf/afw-build";

// The default package entry is the plugin a starter lists in esdev.json.
// Named compiler/routes factories remain available for custom build drivers.
export function createAfwAppPlugin({ appDir = "app", exclude = [], routes = true, failOnError = true, typedRoutes = false, brokenLinks = "warn", ignoreLinks = [], ...options } = {}) {
  if (typeof routes !== "boolean") throw new Error("AFW plugin routes must be a boolean");
  if (typeof typedRoutes !== "boolean") throw new Error("AFW plugin typedRoutes must be a boolean");
  const links = createLinkCheck(esdevHost, { brokenLinks, ignoreLinks, exclude });
  const getCompiler = lazyCompiler();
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
  const server = createAfwServer({ appDir, exclude, getCompiler, shapeOf: shapeOfRoot });
  return {
    ...compiler,
    transform: {
      ...compiler.transform,
      async handler(code, id, ctx) {
        const file = id.split("?")[0];
        if (links.enabled && ctx?.command === "build" && SOURCE_FILTER.test(file)) {
          await links.record(await getCompiler(), await resolveAppRoot(esdevHost, appDir, file), file, code);
        }
        return compiler.transform.handler(code, id, ctx);
      },
    },
    // `esdev build`, once every target is built: links no page answers.
    finish: {
      async handler(_targets, ctx) {
        const report = await links.report();
        if (!report) return;
        if (links.fails) ctx.error(report);
        ctx.warn(report);
      },
    },
    // A new build reads the route policies again.
    start: {
      handler() {
        shapes.reset();
      },
    },
    resolve: {
      filter: { id: /^(?:@afw\/routes|@afw\/server|@opentf\/afw-build\/document|@opentf\/afw(?:\/runtime)?)$/ },
      handler(source, importer, ctx) {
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
