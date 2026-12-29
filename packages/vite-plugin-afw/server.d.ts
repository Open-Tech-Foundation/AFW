import type { Server } from "node:http";

type Handler = (request: Request) => Promise<Response>;

/** A `files` step serving the built client (`null` passes to the next step). */
export function staticFiles(clientDir: string | URL, options?: { html?: boolean; followSymlinks?: boolean }): (request: Request) => Promise<Response | null>;
/** An SPA fallback: built files, else `index.html` for page navigations, else 404. */
export function staticFallback(clientDir: string | URL, options?: { followSymlinks?: boolean }): (request: Request) => Promise<Response>;
/** Start the built app on Node. */
export function startServer(options: {
  app?: {
    createHandler: (options: { files?: unknown; renderPage?: unknown; fallback?: unknown }) => Handler;
    createPageRenderer?: (options: { shell: string; baseUrl?: string }) => unknown;
  };
  createHandler?: (options: { files?: unknown; renderPage?: unknown; fallback?: unknown }) => Handler;
  clientDir: string | URL;
  /** How the app renders overall: `client` (default), `static` or `server`. */
  render?: "client" | "static" | "server";
  baseUrl?: string;
  port?: number;
  host?: string;
  /** The app's public origin when a proxy ends TLS (default: `ORIGIN`). */
  origin?: string;
  /** Read `X-Forwarded-Proto`/`-Host` (default: `TRUST_PROXY=1`). Only behind a proxy that sets them. */
  trustProxy?: boolean;
  /** Largest request body, in bytes (default: `MAX_BODY_BYTES`, else 10 MiB). */
  maxBodyBytes?: number;
  /** Compress text responses with brotli or gzip (default: on, unless `COMPRESS=0`). */
  compress?: boolean;
  /** Serve files that a link in `clientDir` points to outside it (default: off, unless `FOLLOW_SYMLINKS=1`). */
  followSymlinks?: boolean;
  /**
   * How long SIGTERM or SIGINT waits for requests in progress before the process exits, in ms
   * (default: `SHUTDOWN_TIMEOUT`, else 8000). `false` leaves the signals to you.
   */
  shutdownTimeout?: number | false;
}): Promise<Server>;

/**
 * Wrap a Fetch handler for a custom server, as `startServer` does: `304 Not Modified` for an
 * unchanged ETag, and brotli or gzip bodies for text (`compress: false` turns that off).
 */
export function withHttpCaching<A extends unknown[]>(
  handler: (request: Request, ...args: A) => Response | Promise<Response>,
  options?: { compress?: boolean },
): (request: Request, ...args: A) => Promise<Response>;

/** A `readStatic` for `createPageRenderer`: the prerendered HTML of a static route under `clientDir`, or null. */
export function prerenderedPages(clientDir: string | URL, options?: { followSymlinks?: boolean }): (pathname: string) => Promise<string | null>;
