// `@opentf/afw-build` — the toolchain-neutral half of AFW's build: the compiler
// client, compile-target rules, compiler resolution and file-convention routing.
// Toolchain integrations (`@opentf/esdev-plugin-afw`, `@opentf/vite-plugin-afw`)
// pass a host object (host.js) and wire these into their own plugin APIs.

export { assertHost } from "./host.js";
export { compileError, closeCompilers, startCompilerServer } from "./compiler-client.js";
export {
  APP_RENDERS, FRAMEWORK_IMPORT, SOURCE_FILTER, TARGETS,
  chooseTarget, compileModule, compilerTarget, errorStub, isRouteModule, usesServerEntry, validateOptions,
} from "./compile.js";
export { ensureCompiler, findUp, resolveCompiler } from "./resolve-compiler.js";
export {
  ROUTES_ID, ROUTE_TYPES_FILE,
  discoverLoaders, discoverPages, findGuard, isUnpublishedPage, isUnpublishedSource, loaderPageRoutes,
  resolveAppRoot, routeKey, routeTypes, routesModule, writeRouteTypes, discoverParams,
} from "./routes.js";
export {
  CONFIG_FILE, RENDERS,
  clientRouteFiles, discoverRouteConfigs, folderRoute, formatRouteTable, readRouteConfigs, resolveRoutePolicies, routeManifest, routeRenders, routeRevalidates, staticPathConfigs, appRender,
} from "./route-policy.js";
export { SERVER_ID, discoverServerFiles, hasServerFiles, serverConflicts, serverModule } from "./server.js";
export {
  DATA_FILE, alternateLinks, escapeXml, i18nSettings, injectBeforeBody, injectHead, injectHydrationData,
  injectMarkup, injectRouteData, localizePath, modulepreloadTags, renderDocument, renderNotFound, splitLocale,
  stampHydrateSentinel, stampRenderedPath, withHtmlLang,
} from "./document.js";
export { SERVER_ONLY_IMPORT, serverOnlyImportError } from "./server-only.js";
export { createLinkCheck, findBrokenLinks, formatBrokenLinks, sourceLinks } from "./links.js";
export { prerender, robotsTxt, sitemapXml } from "./prerender.js";
export {
  SERVER_MODULE_FILE, discoverServerModules, serverExports, serverFunctionEndpoint, serverFunctionStub, serverFunctionTable,
} from "./server-functions.js";
