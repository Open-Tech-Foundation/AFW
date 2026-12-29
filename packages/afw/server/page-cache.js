// The page cache behind `revalidate` in a folder's `_config.js` (docs/DATA.md). The
// generated `@afw/server` creates one per app and asks it for the pages of such folders:
//
//   • a page younger than `revalidate` seconds is sent as it is (`x-afw-cache: hit`);
//   • an older one is sent too, and rendered again behind it (`stale`);
//   • one that is not there is rendered, once for everybody waiting for it (`miss`).
//
// It sits inside the middleware, so a guard runs on every request. The page itself is the
// same for all visitors, so its loaders get a request without headers and no `locals`:
// reading one throws. The loader data of in-app navigation (`__data.json`) is taken from the
// same HTML, so both always show one version.
//
// In memory, per process: a restart empties it, and `revalidatePath()` reaches this one only.

import { localeSplitter } from "./locale.js";
import { DATA_FILE } from "../runtime/route-data.js";
import { isFilePath, normalizePath, resolvedPath } from "../runtime/route-match.js";

// Characters of HTML to keep, about one byte each for most pages.
const MAX_SIZE = 64 * 1024 * 1024;
// After a failed refresh, wait this long before the next try, in ms.
const RETRY_AFTER = 10_000;

const caches = new Set();

/**
 * Drop the cached page at `path`, so the next visitor gets a new one. Call it after changing
 * the data the page shows. It covers every query string and locale of the path, and the
 * loader data of in-app navigation. Does nothing for a page that is not cached.
 */
export function revalidatePath(path) {
  if (typeof path !== "string" || !/^\/(?!\/)/.test(path)) throw new TypeError(`revalidatePath: expected a path like "/blog/hello", got ${JSON.stringify(path)}`);
  if (/[?#]/.test(path)) throw new TypeError(`revalidatePath: pass the path alone, it covers every query string: ${JSON.stringify(path)}`);
  if (/\/\[[^/]*\](?=\/|$)/.test(path)) throw new TypeError(`revalidatePath: ${JSON.stringify(path)} is a route pattern; pass a page's own path, like "/blog/hello"`);
  const { pathname } = new URL(path, "http://localhost");
  for (const cache of caches) cache.drop(pathname);
}

/** What a cached page's loaders get for `request`: its URL, and errors for what differs per visitor. */
function sharedView(url, method, route) {
  const refuse = (what) => {
    const error = new Error(
      `${route} reads ${what}, but its _config.js sets \`revalidate\`: the page is cached, and one visitor's would be shown to others. ` +
        "Remove `revalidate` from that folder, or load the personal part in the browser.");
    console.error(`✗ ${error.message}`); // an `error.jsx`, or the loader's own catch, may hide it
    throw error;
  };
  const request = new Request(url, { method });
  Object.defineProperty(request, "headers", { get: () => refuse("the request's headers or cookies") });
  const trap = () => refuse("`locals`");
  return { request, locals: new Proxy({}, { get: trap, set: trap, has: trap, ownKeys: trap, getOwnPropertyDescriptor: trap }) };
}

/** The loader data inside a page's HTML (`injectRouteData`), as JSON text. "null" without any. */
function routeDataOf(html) {
  const open = '<script type="application/json" id="__afw_data">';
  const start = html.lastIndexOf(open);
  if (start < 0) return "null";
  return html.slice(start + open.length, html.indexOf("</script>", start)); // `<` is escaped in the JSON
}

/**
 * @param {{ seconds: Record<string, number>, renders: Record<string, string>,
 *           matchRoute: (pathname: string) => { route: string } | null, i18n?: object | null,
 *           store?: boolean, maxSize?: number, now?: () => number }} options
 *   `seconds`: route → `revalidate`. `store: false` (development) renders every time.
 */
export function createPageCache({ seconds, renders, matchRoute, i18n = null, store = true, maxSize = MAX_SIZE, now = Date.now }) {
  const entries = new Map(); // key → { html, page, staleAt }, least recently used first
  const running = new Map(); // key → { page, result }
  const seeded = new Set(); // built pages taken in once: what the build made is never used again
  const dropped = new Set(); // paths given to `revalidatePath`, whose built page is out of date
  let size = 0;
  const splitLocale = localeSplitter(i18n);
  // One name for every spelling and locale of a path.
  const pageOf = (pathname) => splitLocale(normalizePath(resolvedPath(pathname) ?? pathname)).path;

  const routeOf = (pathname) => {
    const route = matchRoute(pathname)?.route;
    return route != null && Object.hasOwn(seconds, route) ? route : null;
  };

  function remove(key) {
    const entry = entries.get(key);
    if (!entry) return;
    entries.delete(key);
    size -= entry.html.length;
  }

  function put(key, entry) {
    remove(key);
    if (entry.html.length > maxSize) return;
    entries.set(key, entry);
    size += entry.html.length;
    for (const old of entries.keys()) {
      if (size <= maxSize) break;
      remove(old);
    }
  }

  /** Render `key` once for everyone who asks meanwhile: `{ doc }` or `{ response }` (thrown by a loader). */
  function render(target, extras, source) {
    const { key, page, route, url } = target;
    const current = running.get(key);
    if (current) return current.result;
    const run = { page, result: null };
    run.result = (async () => {
      let out;
      try {
        out = { doc: await source.render(url, { ...sharedView(url, "GET", route), ...extras }) };
      } catch (thrown) {
        if (!(thrown instanceof Response)) throw thrown;
        out = { response: thrown };
      }
      // Dropped while it rendered (`revalidatePath`): it may show the old data.
      if (running.get(key) !== run) return out;
      const status = out.response?.status ?? out.doc?.status ?? 404;
      if (out.doc && status === 200) put(key, { html: out.doc.html, page, staleAt: now() + seconds[route] * 1000 });
      else if (status < 500) remove(key); // gone, moved or refused now
      return out;
    })().finally(() => {
      if (running.get(key) === run) running.delete(key);
    });
    running.set(key, run);
    return run.result;
  }

  function refresh(target, entry, extras, source) {
    if (running.has(target.key)) return;
    entry.staleAt = now() + Math.min(RETRY_AFTER, seconds[target.route] * 1000); // if this one fails
    const failed = (reason) => console.error(`✗ refreshing ${target.url.pathname}: the page from before stays.`, reason?.stack ?? reason);
    const done = render(target, extras, source).then((out) => {
      const status = out.response?.status ?? out.doc?.status ?? 404;
      if (status >= 500) failed(`status ${status}`);
    }, failed);
    extras.ctx?.waitUntil?.(done); // Workers: finish it after the response is sent
  }

  /** `{ html, state }`, or what a render that is not stored gave: `{ doc }`, `{ response }`. */
  async function lookup(route, from, extras, source) {
    const pathname = normalizePath(from.pathname);
    const prebuilt = renders[route] === "static";
    // A static page has no query string: its build had none.
    const url = new URL(pathname + (prebuilt ? "" : from.search), from.origin);
    const target = { key: url.href, page: pageOf(pathname), route, url };
    if (!store) return render(target, extras, source);

    let entry = entries.get(target.key);
    if (!entry && prebuilt && source.built && isFilePath(pathname) && !seeded.has(pathname) && !dropped.has(target.page)) {
      const html = await source.built(pathname);
      if (html != null && !seeded.has(pathname) && !dropped.has(target.page)) {
        seeded.add(pathname);
        // Stale from the start: the build may be days old.
        put(target.key, { html, page: target.page, staleAt: 0 });
      }
      entry = entries.get(target.key);
    }
    if (entry) {
      entries.delete(target.key); // used last
      entries.set(target.key, entry);
      const { html } = entry;
      if (entry.staleAt > now()) return { html, state: "hit" };
      refresh(target, entry, extras, source);
      return { html, state: "stale" };
    }
    return render(target, extras, source);
  }

  const cache = {
    /** Does the page at `pathname` have a `revalidate`? */
    covers: (pathname) => routeOf(pathname) !== null,

    /**
     * The response for a page this cache covers, or null when no page renders.
     * `source`: `render(url, context)`, a document or null; `built(pathname)`, the HTML the
     * build made for a static route, or null.
     */
    async page(request, extras, source) {
      const url = new URL(request.url);
      const route = routeOf(url.pathname);
      const found = await lookup(route, url, extras, source);
      if (found.response) return found.response.clone(); // several visitors may wait for it
      if (found.html === undefined && !found.doc) return null;
      return new Response(request.method.toUpperCase() === "HEAD" ? null : (found.html ?? found.doc.html), {
        status: found.doc?.status ?? 200,
        headers: {
          "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-afw-render": renders[route],
          ...(store ? { "x-afw-cache": found.state ?? "miss" } : {}),
        },
      });
    },

    /**
     * The loader data (`<path>/__data.json`) of a page this cache covers, or null for any
     * other request. Without `source` (no page renderer here) the loaders run.
     */
    async data(request, extras, source, loaders) {
      const from = new URL(request.url);
      const method = request.method.toUpperCase();
      const at = normalizePath(from.pathname);
      if ((method !== "GET" && method !== "HEAD") || !at.endsWith(`/${DATA_FILE}`)) return null;
      const url = new URL((at.slice(0, -(DATA_FILE.length + 1)) || "/") + from.search, from.origin);
      const route = routeOf(url.pathname);
      if (route === null || !loaders.match(url.pathname)) return null;
      if (store && source) {
        // A page that is not a plain 200 is answered by its loaders below: a redirect, a 404
        // and an error have forms of their own in route data.
        const found = await lookup(route, url, extras, source).catch(() => ({}));
        const html = found.html ?? (found.doc?.status === 200 ? found.doc.html : undefined);
        if (html !== undefined) {
          return new Response(method === "HEAD" ? null : routeDataOf(html), {
            headers: { "content-type": "application/json", "cache-control": "no-store", "x-afw-cache": found.state ?? "miss" },
          });
        }
      }
      const { request: shared, locals } = sharedView(from, method, route);
      return loaders.handle(shared, { ...extras, locals });
    },

    /** Forget a path (`revalidatePath`), in every locale and with any query string. */
    drop(pathname) {
      const page = pageOf(pathname);
      dropped.add(page);
      for (const [key, entry] of entries) if (entry.page === page) remove(key);
      for (const [key, run] of running) if (run.page === page) running.delete(key);
    },
  };
  if (store) caches.add(cache);
  return cache;
}
