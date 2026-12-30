import { expect, test } from "runtime:test";

import * as client from "../index.js";
import * as server from "../server/index.js";

// Server builds resolve a page's `@opentf/afw` imports to `@opentf/afw/server`. A client
// export missing there fails the build of every server-rendered page that imports it, so a
// new one goes in server/index.js too, or here when pages never import it.
const BROWSER_ONLY = new Set([
  "applyStyle", "toText", "template", "setAttr", "setProp", "setHandler", "eventHandler", "restProps", "restOr",
  "bindSpread", "bindText", "bindAttr", "hydratableNode", "adoptedChildren", "isHydratable",
  "moveNode", "toNodes", "bindChild", "hydrateChild", "claimedNodes", "bindList", "hydrateList",
  "buildScopedView", "mount", "runMount", "runCleanup", "viewNodes", "slotView", "slotThunk",
  "bracketAdopted", "HOLE_START", "HOLE_END", "REGION_START", "REGION_END", "SLOT_START",
  "SLOT_END", "HydrationMismatch", "HiddenContent", "renderedForPath", "runBuild",
  "runHydration", "beginHydration", "endHydration", "afterHydration", "HydrationPayloadError",
  "hydrationProps", "awaitHydrationProps", "defineComponent", "hydrationPropSet", "__resetHydrationPayload",
  "cursor", "skipNode", "claimElement", "hydrateParagraph", "claimText", "claimRawText",
  "hydrateHole", "claimRegionStart", "claimRegionEnd", "skipSlot", "slotChildren",
  "hydrateSlot", "routes", "LOADING_DELAY", "registerLoaderRoutes", "setRouteData",
  "layoutChain", "nearestRouteFile", "layoutFolders", "routeErrorSite", "resolveFactory",
  "buildRouteNode", "hydrateRouteNode", "clientSplit", "resolveModule", "findRoute",
  "refreshRouteData", "startNavigation", "targetSearch", "setSearch", "hasApp",
  "refreshHotRoute", "mountApp", "DATA_FILE", "dataUrlFor", "REDIRECT_HEADER", "RouteRedirect",
  "RouteNotFound", "fetchRouteData", "routeErrorPayload", "NOT_FOUND_PAYLOAD",
  "isNotFoundPayload", "routeErrorFrom", "readInlineRouteData", "__resetInlineRouteData",
  "__setResourceServer", "ContextProviderElement", "handleError", "ErrorBoundaryElement",
  "PendingElement", "PortalElement", "RawHtmlElement", "CodeBlockElement", "enterPending",
  "exitPending", "setTransition",
]);

test("every client export a page can import exists on the server entry", () => {
  const missing = Object.keys(client).filter((name) => !(name in server) && !BROWSER_ONLY.has(name));
  expect(missing).toEqual([]);
});

test("the browser-only list names only exports the server lacks", () => {
  expect([...BROWSER_ONLY].filter((name) => !(name in client) || name in server)).toEqual([]);
});
