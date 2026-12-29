// The production Node server for the Vite workflow: `vite build` emits
// `dist/server/index.js`, which calls `startServer` with the built app. Every request
// runs the app's middleware; API routes and loader data answer first, then built
// files from `dist/client`, then pages: the app shell (spa), prerendered files (ssg)
// or a server render (ssr).
//
//   node dist/server/index.js            # PORT and HOST from the environment
//
// Behind a proxy that ends TLS, set ORIGIN (the public origin) or TRUST_PROXY=1 (read
// `X-Forwarded-*`). MAX_BODY_BYTES changes the request body limit (10 MiB). COMPRESS=0
// leaves compression to the proxy. FOLLOW_SYMLINKS=1 serves files that a link in `dist/client`
// points to outside it. On SIGTERM or SIGINT the server stops accepting
// connections, finishes the requests it has (SHUTDOWN_TIMEOUT ms, 8000) and exits.
//
// For a custom server, import `createHandler` (and, for ssr, `createPageRenderer`)
// from `dist/server/app.js`; the handler is a plain Fetch handler.

import { readFile, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { stampHydrateSentinel } from "@opentf/afw-build/document";
import { isFilePath, notFoundResponse, toNodeListener } from "@opentf/afw/server/adapters/node";

import { fileBody, withHttpCaching } from "./http.js";

export { withHttpCaching };

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8", ".woff": "font/woff", ".woff2": "font/woff2", ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json", ".pdf": "application/pdf", ".csv": "text/csv; charset=utf-8",
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".ogv": "video/ogg",
  ".vtt": "text/vtt; charset=utf-8", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".aac": "audio/aac",
  ".ogg": "audio/ogg", ".oga": "audio/ogg", ".opus": "audio/ogg", ".wav": "audio/wav", ".flac": "audio/flac",
  ".ttf": "font/ttf", ".otf": "font/otf", ".zip": "application/zip",
};

/**
 * The part of a `size`-byte file that a `Range` header asks for: `{ start, end }` (inclusive),
 * `"none"` when it lies outside the file, or null to send the whole file (no range, several,
 * or one that cannot be read, which the standard says to ignore).
 */
function requestedRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) return Number(m[2]) > 0 && size > 0 ? { start: Math.max(0, size - Number(m[2])), end: size - 1 } : "none";
  const start = Number(m[1]);
  if (m[2] && Number(m[2]) < start) return null;
  if (start >= size) return "none";
  return { start, end: m[2] ? Math.min(Number(m[2]), size - 1) : size - 1 };
}

/** A built file. With `request`, a `Range` in it (a video player seeking, a resumed download) is honoured. */
async function fileResponse(path, method, headers = {}, request = null) {
  let info;
  try {
    info = await stat(path);
  } catch {
    return null;
  }
  if (!info.isFile()) return null;
  const type = TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
  // `If-Range` asks for the part only if the file is still the same one, by a strong ETag.
  // Ours are weak, so the answer to it is the whole file.
  const range = method === "GET" && !request?.headers.has("if-range") ? requestedRange(request?.headers.get("range"), info.size) : null;
  const { body, etag } = await fileBody(path, info, range === "none" ? null : range);
  const head = {
    "content-type": type,
    "content-length": String(info.size),
    "accept-ranges": "bytes",
    etag,
    // A page may change with the next deploy: ask each time (a `304` when it has not).
    ...(type.startsWith("text/html") ? { "cache-control": "no-cache" } : {}),
    ...headers,
  };
  if (method === "HEAD") {
    await body.cancel();
    return new Response(null, { status: 200, headers: head });
  }
  if (range === "none") {
    await body.cancel();
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${info.size}` } });
  }
  if (range) {
    head["content-range"] = `bytes ${range.start}-${range.end}/${info.size}`;
    head["content-length"] = String(range.end - range.start + 1);
    return new Response(body, { status: 206, headers: head });
  }
  return new Response(body, { status: 200, headers: head });
}

function clientRoot(clientDir) {
  return normalize(typeof clientDir === "string" ? clientDir : fileURLToPath(clientDir));
}

let warned = false;

/**
 * Does `file` stay under `root` once symlinks are followed? A missing file does: reading it
 * is what finds that out. `root` itself may be a link (`current` → the latest release).
 */
async function staysInside(root, file) {
  let real, base;
  try {
    [real, base] = await Promise.all([realpath(file), realpath(root)]);
  } catch {
    return true;
  }
  if (real === base || real.startsWith(base.endsWith(sep) ? base : base + sep)) return true;
  if (!warned) {
    warned = true;
    console.warn(`AFW server: ${file} links outside ${root}, so it is not served. Set FOLLOW_SYMLINKS=1 (followSymlinks: true) to serve linked files.`);
  }
  return false;
}

/**
 * A `files` step: a built file from `clientDir` for `GET`/`HEAD`, or `null` to pass.
 * Hashed `/assets/*` are cached for a year. With `html: false` (server-rendered
 * pages), HTML files are left to the page renderer — the raw shell is never served.
 * A link that leaves `clientDir` is not followed, unless `followSymlinks`.
 */
export function staticFiles(clientDir, { html = true, followSymlinks = false } = {}) {
  const root = clientRoot(clientDir);
  return async (request) => {
    const method = request.method.toUpperCase();
    if (method !== "GET" && method !== "HEAD") return null;
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }
    if (!isFilePath(new URL(request.url).pathname)) return null;
    const file = normalize(join(root, pathname));
    if (file !== root && !file.startsWith(root.endsWith(sep) ? root : root + sep)) return notFoundResponse(request);
    if (!html && extname(file).toLowerCase() === ".html") return null;
    const immutable = pathname.startsWith("/assets/") ? { "cache-control": "public, max-age=31536000, immutable" } : {};
    const read = async (path, ...rest) => (followSymlinks || (await staysInside(root, path)) ? fileResponse(path, method, ...rest) : null);
    return (await read(file, immutable, request)) ?? (html ? await read(join(file, "index.html")) : null);
  };
}

/**
 * A `readStatic` for `createPageRenderer`: the HTML the build prerendered for a static
 * route (`<clientDir>/<path>/index.html`), or null. The renderer serves it inside the
 * middleware chain, so a folder's `_middleware` still guards its static pages.
 */
export function prerenderedPages(clientDir, { followSymlinks = false } = {}) {
  const root = clientRoot(clientDir);
  return async (pathname) => {
    if (!isFilePath(pathname)) return null;
    let path;
    try {
      path = decodeURIComponent(pathname);
    } catch {
      return null;
    }
    const file = normalize(join(root, path, "index.html"));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
    if (!followSymlinks && !(await staysInside(root, file))) return null;
    return readFile(file, "utf8").catch(() => null);
  };
}

const wantsHtml = (request) =>
  ["GET", "HEAD"].includes(request.method.toUpperCase()) && (request.headers.get("accept") ?? "").includes("text/html");

/**
 * The fallback for an SPA: built files, else `index.html` for page navigations
 * (`GET`/`HEAD` asking for HTML), else 404.
 */
export function staticFallback(clientDir, { followSymlinks = false } = {}) {
  const files = staticFiles(clientDir, { followSymlinks });
  const root = clientRoot(clientDir);
  return async (request) => {
    const found = await files(request);
    if (found) return found;
    if (wantsHtml(request)) {
      const shell = await fileResponse(join(root, "index.html"), request.method.toUpperCase(), { "cache-control": "no-cache" });
      if (shell) return shell;
    }
    return notFoundResponse(request);
  };
}

/** A prerendered site's fallback: its `404.html` (status 404) for page navigations, else the built-in page. */
function notFoundPage(clientDir) {
  const root = clientRoot(clientDir);
  return async (request) => {
    if (wantsHtml(request)) {
      const page = await fileResponse(join(root, "404.html"), request.method.toUpperCase());
      if (page) return new Response(page.body, { status: 404, headers: page.headers });
    }
    return notFoundResponse(request);
  };
}

/**
 * On SIGTERM or SIGINT, stop accepting connections, let the requests in progress finish for
 * up to `timeout` ms, then exit. A second signal ends the process at once.
 */
function stopOnSignal(server, timeout) {
  const signals = ["SIGTERM", "SIGINT"];
  const stop = () => {
    for (const signal of signals) process.removeListener(signal, stop);
    // A kept-alive connection turns idle when its last response is sent.
    const idle = setInterval(() => server.closeIdleConnections(), 50);
    const late = setTimeout(() => server.closeAllConnections(), timeout);
    server.close(() => {
      clearInterval(idle);
      clearTimeout(late);
      // The app's own handler for the signal (closing a database, say) decides when to exit.
      if (signals.every((signal) => process.listenerCount(signal) === 0)) process.exit(0);
    });
    server.closeIdleConnections();
  };
  for (const signal of signals) process.on(signal, stop);
  server.once("close", () => {
    for (const signal of signals) process.removeListener(signal, stop);
  });
}

/**
 * Start the app on Node. `app` is the built `@afw/server` module; `clientDir` the
 * built client (`dist/client`). `render` is how the app renders overall: `client` (every
 * page is the app shell), `static` (prerendered files, `404.html`) or `server` (pages
 * rendered per request, static routes served prebuilt). Resolves to the listening
 * `http.Server`. `origin`, `trustProxy` and `maxBodyBytes` are `toNodeListener`'s;
 * `compress` is `withHttpCaching`'s, `followSymlinks` is `staticFiles`'. `shutdownTimeout` is how long a stop signal waits for
 * requests in progress, in ms; `false` leaves the signals to you.
 */
export async function startServer({
  app, createHandler = app?.createHandler, clientDir, render = "client", baseUrl = "",
  port = Number(process.env.PORT ?? 3000), host = process.env.HOST ?? "0.0.0.0",
  origin = process.env.ORIGIN || undefined, trustProxy = /^(1|true)$/i.test(process.env.TRUST_PROXY ?? ""),
  maxBodyBytes = process.env.MAX_BODY_BYTES ? Number(process.env.MAX_BODY_BYTES) : undefined,
  compress = !/^(0|false)$/i.test(process.env.COMPRESS ?? ""),
  followSymlinks = /^(1|true)$/i.test(process.env.FOLLOW_SYMLINKS ?? ""),
  shutdownTimeout = process.env.SHUTDOWN_TIMEOUT ? Number(process.env.SHUTDOWN_TIMEOUT) : 8000,
} = {}) {
  if (Number.isNaN(maxBodyBytes)) throw new TypeError("startServer: maxBodyBytes (MAX_BODY_BYTES) must be a number of bytes");
  if (Number.isNaN(shutdownTimeout)) throw new TypeError("startServer: shutdownTimeout (SHUTDOWN_TIMEOUT) must be a number of milliseconds");
  let handler;
  if (render === "server") {
    if (typeof app?.createPageRenderer !== "function") throw new Error('startServer: render "server" needs an app built with pages');
    const shell = stampHydrateSentinel(await readFile(join(clientRoot(clientDir), "index.html"), "utf8"));
    handler = createHandler({
      files: staticFiles(clientDir, { html: false, followSymlinks }),
      renderPage: app.createPageRenderer({ shell, baseUrl, readStatic: prerenderedPages(clientDir, { followSymlinks }) }),
    });
  } else if (render === "static") {
    handler = createHandler({ files: staticFiles(clientDir, { followSymlinks }), fallback: notFoundPage(clientDir) });
  } else {
    handler = createHandler({ fallback: staticFallback(clientDir, { followSymlinks }) });
  }
  const server = createServer(toNodeListener(withHttpCaching(handler, { compress }), { origin, trustProxy, maxBodyBytes }));
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      if (shutdownTimeout !== false) stopOnSignal(server, shutdownTimeout);
      const address = server.address();
      console.log(`AFW server listening on http://${host === "0.0.0.0" ? "localhost" : host}:${address.port}`);
      resolve(server);
    });
  });
}
