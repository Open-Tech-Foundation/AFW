// The broken-link check of a release build: every internal link the app's modules write
// out (`href="/about"`, `navigate("/about")`, a Markdown link) must have a page or an API
// route to answer it. The compiler lists the links (`afwc serve`'s `links`); a URL built
// at run time cannot be checked.

import { discoverPages } from "./routes.js";
import { discoverServerFiles, folderUrl } from "./server.js";

export const BROKEN_LINKS = ["warn", "error", "off"];

const PAGE_FILE = /(?:^|\/)page\.(?:mdx|md|jsx|tsx)$/;

/** Throw on a `brokenLinks` / `ignoreLinks` option the check cannot use. */
export function validateLinkOptions({ brokenLinks, ignoreLinks }) {
  if (!BROKEN_LINKS.includes(brokenLinks)) {
    throw new Error(`AFW brokenLinks option must be "warn", "error" or "off", not ${JSON.stringify(brokenLinks)}`);
  }
  if (!Array.isArray(ignoreLinks) || ignoreLinks.some((p) => typeof p !== "string" || !p.startsWith("/"))) {
    throw new Error('AFW ignoreLinks option must be a list of paths, like ["/shop", "/legacy/*"]');
  }
}

/** The internal links of one module: `[{ url, line, column }]`. */
export async function sourceLinks(compiler, file, source) {
  const out = await compiler.compile(file, source, false, "links");
  return JSON.parse(typeof out === "string" ? out : out.code).links;
}

/**
 * A matcher for the URLs a folder route answers, by the router's rules
 * (`@opentf/afw/runtime/route-match.js`; this package does not depend on the framework).
 */
export function routeMatcher(route) {
  const source = folderUrl(route).split("/").filter(Boolean).map((segment) => {
    const optional = segment.match(/^\[\[(\.\.\.)?[^\]]+\]\]$/);
    if (optional) return `(?:/${optional[1] ? ".+" : "[^/]+"})?`;
    return `/${segment.split(/(\[[^\]]+\])/).map((part) =>
      part.startsWith("[...") ? ".+" : part.startsWith("[") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("")}`;
  });
  return new RegExp(`^${source.join("")}/?$`);
}

/** `/legacy/*` covers `/legacy` and everything below it; any other entry is one path. */
const ignores = (pattern, path) =>
  pattern.endsWith("/*") ? path === pattern.slice(0, -2) || path.startsWith(pattern.slice(0, -1)) : path === pattern;

const decoded = (path) => {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
};

/**
 * The links of `modules` (`Map` of file → links) that nothing in the app at `root` answers,
 * as `[{ file, url, line, column }]`. Drafts and scheduled pages are not part of a release,
 * so a link to one is broken. Left alone: files (a last segment with a dot: `/logo.svg`,
 * `/rss.xml`) and `ignoreLinks`. `locales` are prefixes a path may carry. A `root` without
 * pages is not an AFW app, and nothing is reported.
 */
export async function findBrokenLinks(host, root, modules, { exclude = [], ignoreLinks = [], locales = [] } = {}) {
  const pages = (await discoverPages(host, root, { exclude, drafts: false })).filter((file) => PAGE_FILE.test(file));
  if (!pages.length) return [];
  const { routes } = await discoverServerFiles(host, root, { exclude });
  const matchers = [...pages, ...routes].map((file) => routeMatcher(file.slice(root.length).replace(/\/[^/]*$/, "")));

  const answered = new Map();
  const answers = (path) => {
    if (!answered.has(path)) {
      const [, first, rest] = path.match(/^\/([^/]*)(.*)$/);
      const forms = [path, decoded(path), ...(locales.includes(first) ? [rest || "/"] : [])];
      answered.set(path, /\.[^/]*$/.test(path) && !path.endsWith("/")
        || ignoreLinks.some((pattern) => ignores(pattern, path.replace(/(.)\/$/, "$1")))
        || forms.some((form) => matchers.some((matcher) => matcher.test(form))));
    }
    return answered.get(path);
  };
  const broken = [];
  for (const [file, links] of modules) {
    for (const link of links) if (!answers(link.url.replace(/[?#].*$/s, ""))) broken.push({ file, ...link });
  }
  return broken.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.column - b.column));
}

/** The report a build prints; `base` is the folder the file names are relative to. */
export function formatBrokenLinks(broken, base = "") {
  const rows = broken.map(({ file, line, column, url }) =>
    [`${base && file.startsWith(`${base}/`) ? file.slice(base.length + 1) : file}:${line}:${column}`, url]);
  const width = Math.max(...rows.map(([place]) => place.length));
  return `${broken.length} broken link${broken.length === 1 ? "" : "s"} (no page or API route answers):\n` +
    rows.map(([place, url]) => `  ${place.padEnd(width)}  ${url}`).join("\n");
}

/**
 * Collects links while a build compiles its modules, then reports them. `record` is called
 * per compiled module (once per file, however many targets compile it) and does not wait for
 * the scan: give it a compiler of its own, so no module queues behind one. `report` waits,
 * returns the message to print, or `null`, and starts over for the next build.
 */
export function createLinkCheck(host, { brokenLinks = "warn", ignoreLinks = [], exclude = [] } = {}) {
  validateLinkOptions({ brokenLinks, ignoreLinks });
  const apps = new Map(); // app root → Map(file → links)
  return {
    enabled: brokenLinks !== "off",
    fails: brokenLinks === "error",
    /** `getCompiler()` resolves to the `afwc serve` client that lists the links. */
    record(getCompiler, root, file, source) {
      // An installed package's own links are not the app's to fix.
      if (brokenLinks === "off" || /[\\/]node_modules[\\/]/.test(file)) return;
      if (!apps.has(root)) apps.set(root, new Map());
      const modules = apps.get(root);
      if (modules.has(file)) return;
      const scan = Promise.resolve().then(getCompiler).then((compiler) => sourceLinks(compiler, file, source));
      scan.catch(() => {}); // `report` throws it; until then it is not unhandled
      modules.set(file, scan);
    },
    async report({ locales } = {}) {
      const found = [...apps];
      apps.clear();
      const parts = [];
      for (const [root, scans] of found) {
        const modules = new Map(await Promise.all([...scans].map(async ([file, scan]) => [file, await scan])));
        const broken = await findBrokenLinks(host, root, modules, { exclude, ignoreLinks, locales });
        if (broken.length) parts.push(formatBrokenLinks(broken, host.path.dirname(root)));
      }
      return parts.length ? parts.join("\n") : null;
    },
  };
}
