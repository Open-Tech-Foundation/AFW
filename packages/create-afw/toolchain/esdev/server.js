// Production + dev server. `@afw/server` is generated from `app/`: it runs the
// middleware around API routes, server functions, loader data and pages, so a new
// route, loader or middleware needs no edit here. What stays yours is how static
// files are served.
import { serve } from "runtime:http";
import { file } from "runtime:fs";
import { env } from "runtime:process";
import * as app from "@afw/server";

// The browser build, beside this bundle: `dist/client/` in production, `.dev/dist/client/`
// under `esdev start`. Its own folder, so this server's code is never served.
const outDir = new URL("./client/", import.meta.url);

// Built assets. `createHandler` asks only for plain paths: one that leaves the folder or
// hides a name from the middleware (`/..%2f`, `//admin`) never gets here. Pages are not files: `/` and `*.html` go to the page step. Only a
// regular file is one: `/assets/` names a directory, which goes on to the fallback's
// 404 like any other path that is not a file.
async function files(request) {
  const { pathname } = new URL(request.url);
  if (pathname === "/" || pathname.endsWith(".html")) return null;
  const asset = file(new URL(`.${pathname}`, outDir));
  const isFile = await asset.stat().then((stat) => stat.isFile, () => false);
  if (!isFile) return null;
  // The runtime's type for the extension: module scripts are refused without a
  // JavaScript one.
  const type = asset.type || "application/octet-stream";
  return new Response(asset.stream(), { headers: { "content-type": type } });
}

// A static route's page as the build prerendered it (`<path>/index.html`), or null.
async function readStatic(pathname) {
  const page = file(new URL(`.${pathname.replace(/\/?$/, "/")}index.html`, outDir));
  return (await page.exists()) ? page.text() : null;
}

const shell = await file(new URL("./index.html", outDir)).text();
const html = (body) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });

// Pages: rendered per route policy when the app renders any page on the server or at
// build time (`app/_config.js`); otherwise every page is the shell, rendered in the
// browser, which shows its own 404 for an unknown path.
const renderPage = app.createPageRenderer
  ? app.createPageRenderer({ shell, readStatic })
  : async (request) => (["GET", "HEAD"].includes(request.method.toUpperCase()) ? html(request.method.toUpperCase() === "HEAD" ? null : shell) : null);

const server = serve(
  {
    port: Number(env.PORT ?? "3000"),
    // The largest request body accepted, 10 MiB unless MAX_BODY_BYTES says otherwise; a
    // larger one is answered 413. Server functions have their own, smaller limit.
    maxRequestBodySize: Number(env.MAX_BODY_BYTES ?? 10 * 1024 * 1024),
  },
  app.createHandler({
    files,
    renderPage,
    // No `fallback`: without an `app/404.jsx`, an unknown URL gets the built-in 404 page.
    // Behind a proxy that ends TLS, requests arrive as http://. Set ORIGIN to the public
    // origin (https://example.com), or TRUST_PROXY=1 to read the proxy's X-Forwarded-*.
    origin: env.ORIGIN,
    trustProxy: env.TRUST_PROXY === "1",
  }),
);

console.log(`listening on http://localhost:${(await server.addr).port}`);
