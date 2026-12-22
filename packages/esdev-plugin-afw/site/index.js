// `@opentf/esdev-plugin-afw/site` — static generation for esdev, as a library.
//
// `esdev build` prerenders a static site through the plugin itself (site.js); this is the
// surface under it, for a build driver or prerender step of your own. `@opentf/afw-cli/ssg`
// re-exports it.

export { exists, findUp, readText, resolveFrom } from "./runtime.js";
export {
  assertNoRouteConflicts,
  closeCompilers,
  discoverLoaders,
  discoverPages,
  emitApiBundle,
  emitLoaderBundle,
  loadConfig,
  loadDocsPlugins,
  resolveCompiler,
  runBlogFeed,
  runDocsSearchIndex,
  runLastUpdated,
  runLlmsFiles,
  stampHydrateSentinel,
} from "./shared.js";
export { runPrerender } from "./prerender.js";
export { fmtMs, step } from "./reporter.js";
export { siteOutputPlugin, writePrerenderReport } from "./output.js";
