// Prerender a static site at the end of `esdev build`: the plugin's `finish` step, run once
// every target is built and before anything moves into place. A failure leaves the previous
// build deployed. The Vite plugin does the same after its client and server builds.
//
// It needs no step or file in the project. The site is the browser target that wrote
// `index.html`; that document, with its bundle and stylesheet in place, is every page's shell.

import { realPath } from "runtime:fs";
import { join, toFileURL } from "runtime:path";

import { discoverApiRoutes, discoverLoaders, discoverPages, emitLoaderBundle, loadConfig, loadDocsPlugins, resolveCompiler, routeConflictReport, runLastUpdated, stampHydrateSentinel } from "./shared.js";
import { finishSiteOutput, hasPrerenderReport } from "./output.js";
import { runPrerender } from "./prerender.js";
import { step } from "./reporter.js";
import { exists, readText, resolveFrom, rmrf } from "./runtime.js";

/** The browser target whose output is a site (it wrote `index.html`), or null. */
async function siteTarget(targets) {
  for (const target of Object.values(targets)) {
    if (target.platform === "browser" && await exists(join(target.outDir, "index.html"))) return target;
  }
  return null;
}

/** The loader registry for a build-time render, or null when the app has no loaders. */
async function buildLoaders({ root, appDir, afwEntry, exclude, i18n }) {
  if ((await discoverLoaders(appDir, exclude)).length === 0) return null;
  const outDir = join(root, ".afw-ssg", "loaders");
  try {
    await emitLoaderBundle({ root, appDir, afwEntry, exclude, i18n, outDir });
    return (await import(toFileURL(join(outDir, "loaders.js")).href)).loaders;
  } finally {
    await rmrf(outDir);
  }
}

/**
 * Prerender the app described by `shape` (policy.js) into its browser target, when the app
 * is a static site and this build has no server to render it.
 *
 * @param {Record<string, { platform: string, outDir: string }>} targets  `finish`'s targets.
 * @param {{ root: string, shape: object, exclude?: Set<string>, i18n?: object | null, warn?: (message: string) => void }} options
 *   `root` — the project directory (afw.config, `public/`). `i18n` — the plugin's locales,
 *   else those of afw.config.
 * @returns {Promise<{ count: number, skipped: string[] } | null>} null when there was nothing to do.
 */
export async function prerenderSite(targets, { root, shape, exclude = new Set(), i18n: locales = null, warn = console.warn }) {
  // A server target renders the pages, and so does a prerender step the project still runs.
  if (Object.values(targets).some((target) => target.platform !== "browser")) return null;
  if (Object.keys(shape.revalidates ?? {}).length) {
    warn("`revalidate` in a _config.js needs a server to render the pages again, and this build has no server target: no page was prerendered");
  }
  if (shape.app !== "static") return null;
  const site = await siteTarget(targets);
  if (!site || await hasPrerenderReport(site.outDir)) return null;
  const appDir = shape.root;
  const server = await discoverApiRoutes(appDir, exclude);
  if (server.routes.length || server.middleware.length || shape.hasServerModules) {
    // Built with `--target`, or a server target is missing: a prerendered index.html would
    // replace the shell that server renders its pages into.
    warn("static pages were not prerendered: the app has API routes, middleware or server functions, and this build has no server target");
    return null;
  }
  const conflicts = await routeConflictReport(appDir, exclude);
  if (conflicts) throw new Error(conflicts);

  const config = await loadConfig(root);
  const baseUrl = String(config?.site?.url ?? "").replace(/\/+$/, "");
  if (!baseUrl && (config?.docs || config?.blog)) {
    throw new Error('site.url is required for a production build of a docs or blog site. Add it to afw.config.js:\n\n  site: { url: "https://example.com" }');
  }
  const i18n = locales ?? config?.i18n ?? null;
  // The canonical path, as the bundler resolves it: a symlinked one would load a second router.
  const afwEntry = await realPath(await resolveFrom("@opentf/afw", root));
  const { afwc } = await resolveCompiler();
  const loaders = await buildLoaders({ root, appDir, afwEntry, exclude, i18n });

  const progress = step("Pre-rendering pages");
  let compiled = 0;
  const result = await runPrerender({
    root,
    appDir,
    pages: await discoverPages(appDir, exclude),
    policies: { clientFiles: shape.clientFiles, staticPaths: shape.staticPaths },
    afwEntry,
    afwc,
    shellHtml: stampHydrateSentinel(await readText(join(site.outDir, "index.html"))),
    outDir: site.outDir,
    baseUrl,
    docsPlugins: await loadDocsPlugins(root, appDir, config, exclude),
    lastUpdated: await runLastUpdated(root, appDir, config, exclude),
    i18n,
    loaders,
    onCompile: (id) => progress.update(`compiling ${id.split("/").pop()}  (${++compiled})`),
    onRender: (done, total) => progress.update(`rendering ${done}/${total}`),
  });
  if (!result.count || result.failed.length) {
    throw new Error(`prerender failed: ${result.count} page(s) rendered, ${result.failed.length} failed${result.failed.length ? ` (${result.failed.join(", ")})` : ""}`);
  }
  progress.done(`Pre-rendered ${result.count} page(s)${result.skipped.length ? ` · ${result.skipped.length} dynamic route(s) skipped` : ""}`);

  await finishSiteOutput({ root, appDir, siteDir: site.outDir, config, baseUrl, excluded: exclude, siteDescription: result.siteDescription, afwc });
  return { count: result.count, skipped: result.skipped };
}
