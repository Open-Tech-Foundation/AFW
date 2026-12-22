// Build-time "last updated" map generator (a bundler plugin), sibling of the nav and
// blog-posts plugins. It walks every page under `app/`, resolves each one's last-updated
// time (git commit or frontmatter override — see last-updated.js), and resolves the
// virtual module `@opentf/afw-docs/updated` to a `{ [routePath]: ISO }` map. Layouts look
// the current route up in that map to render a "Last updated" line — so every section
// gets it from one switch, no per-section config.
//
// Release builds only: the dates read the whole history of `app/`, which takes seconds on a
// cold disk, and a dev server would repeat it on every page edit. In development the map is
// empty, so the UI omits the line; the edit links stay.
//
// The same map is needed by the SSG step for the `article:modified_time` SEO tag, so
// the scan is exposed as a callable (`loadLastUpdated`) too.

import { childRoute } from "./route-url.js";
import { cwd, join, readEntries, relative, resolve, runOut } from "./host.js";
import { readFrontmatter } from "./frontmatter.js";
import { gitLastUpdatedAll, resolveLastUpdated } from "./last-updated.js";
import { frontmatterUpdated } from "./publish.js";

const VIRTUAL_ID = "@opentf/afw-docs/updated";
// No NUL sentinel: the bundler marks a module virtual explicitly, and a `\0` in
// a hook filter is an invalid regex — which silently matches *everything*.
const RESOLVED_ID = "afw-virtual:afw-last-updated";
const PAGE_RE = /^page\.(mdx|md|[jt]sx)$/;
const MD_RE = /\.(mdx|md)$/;

/**
 * @param {Object} opts
 * @param {string} opts.appDir
 * @param {Set<string>} [opts.exclude] Folder names to skip (mirrors route exclusions).
 * @param {string} [opts.blogDir] The blog folder under `app/`. Its posts take their date
 *   from frontmatter `updated` only, never git (see `collect`).
 */
export function lastUpdatedPlugin({ appDir, exclude = new Set(), blogDir } = {}) {
  return {
    name: "afw-last-updated",
    resolve: {
      filter: { id: VIRTUAL_ID },
      handler: (source) => (source === VIRTUAL_ID ? { id: RESOLVED_ID, virtual: true } : null),
    },
    load: {
      filter: { id: RESOLVED_ID },
      async handler(id, ctx) {
        if (id !== RESOLVED_ID) return null;
        const { code, files } = await lastUpdatedModule({ appDir, exclude, blogDir, dates: ctx?.command !== "start" });
        return { code, dependsOn: files };
      },
    },
  };
}

/**
 * The `@opentf/afw-docs/updated` module source and the page files it covers — the
 * toolchain-neutral half of `lastUpdatedPlugin`, shared with the Vite plugin. Default
 * export: the `{ route: ISO }` last-updated map. Named `editPaths`:
 * `{ route: repo-relative-file }`, for building "Edit this page" links.
 *
 * `dates: false` (a dev server) leaves the dates out: no history is read, and with no date
 * to follow, `files` is empty and an edited page does not rebuild the module.
 *
 * @returns {Promise<{ code: string, files: string[] }>}
 */
export async function lastUpdatedModule({ appDir, exclude = new Set(), blogDir, dates = true } = {}) {
  const watch = [];
  const { updated, editPaths } = await collect(appDir, exclude, watch, blogDir, dates);
  return {
    code: `export default ${JSON.stringify(updated)};\nexport const editPaths = ${JSON.stringify(editPaths)};\n`,
    files: watch,
  };
}

/**
 * The `{ [routePath]: ISO }` last-updated map, callable directly (used by the SSG SEO
 * step). Mirrors what the virtual module exposes.
 */
export async function loadLastUpdated({ appDir, exclude = new Set(), blogDir } = {}) {
  return (await collect(appDir, exclude, [], blogDir)).updated;
}

/** Git repo root containing `dir`, or null (so edit links degrade gracefully). */
const gitRoot = (dir) => runOut("git", ["rev-parse", "--show-toplevel"], dir);

async function collect(appDir, exclude, watch, blogDir, dates = true) {
  // Plugin options are plain config data, so a relative `appDir` ("app") is relative
  // to the project directory plugins run in. Resolve it here: git runs from each
  // page's own folder, where a relative page path would point somewhere else.
  appDir = resolve(cwd(), appDir);
  const updated = {};
  const editPaths = {};
  const root0 = await gitRoot(appDir);
  // Every page's git date from one `git log` over app/, read once a page needs it: a
  // process per page took seconds on a cold disk (79 pages: 3s; one log: a fraction).
  let gitDates = null;
  const gitDate = async (file) => (await (gitDates ??= gitLastUpdatedAll(appDir))).get(file) ?? null;
  // One walk over every page under app/ — covers all sections (and the home page).
  await walk(appDir, "", exclude, async (file, route) => {
    // Repo-relative path (POSIX separators) for the "Edit this page" link.
    if (root0) editPaths[route] = relative(root0, file).split(/[\\/]/).join("/");
    if (!dates) return;
    watch.push(file);
    const fm = MD_RE.test(file) ? await readFrontmatter(file) : {};
    // A blog post's "updated" is an author's statement, so it is read from frontmatter
    // alone. Git would date every post to the last bulk commit that touched them all.
    const post = blogDir && route.startsWith(`/${blogDir}/`);
    const iso = post
      ? (frontmatterUpdated(fm) ? await resolveLastUpdated(file, frontmatterUpdated(fm)) : null)
      : await resolveLastUpdated(file, fm.lastUpdated, gitDate);
    if (iso) updated[route] = iso;
  });
  return { updated, editPaths };
}

/** Recursively find every `page.*` under `root`, mapping it to its route path. */
async function walk(dir, route, exclude, onPage) {
  for (const entry of await readEntries(dir)) {
    if (entry.isDir) {
      if (entry.name.startsWith(".") || entry.name.startsWith("_") || exclude.has(entry.name)) {
        continue;
      }
      await walk(join(dir, entry.name), childRoute(route, entry.name), exclude, onPage);
    } else if (PAGE_RE.test(entry.name)) {
      await onPage(join(dir, entry.name), route || "/");
    }
  }
}
