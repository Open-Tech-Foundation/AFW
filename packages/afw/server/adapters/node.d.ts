// Type definitions for the Node.js adapter (SPEC §11.4).
import type { IncomingMessage, ServerResponse } from "node:http";

import type { RequestHandler } from "../api.js";

export interface WebRequestOptions {
  /** The app's public origin, e.g. `"https://example.com"`, when a proxy ends TLS. */
  origin?: string;
  /** Read `X-Forwarded-Proto` and `X-Forwarded-Host`. Only behind a proxy that sets them. */
  trustProxy?: boolean;
  /** Largest request body, in bytes (default: 10 MiB; `Infinity` for none). Over it: 413. */
  maxBodyBytes?: number;
}

/** The default `maxBodyBytes`: 10 MiB. */
export const MAX_BODY_BYTES: number;

/** A request body over `maxBodyBytes`. */
export class BodyTooLargeError extends Error {
  readonly status: 413;
}

/** A request whose `Host` header or URL is malformed. */
export class BadRequestError extends Error {
  readonly status: 400;
}

/** May this URL pathname (still encoded) be mapped to a file? See `@opentf/afw/server`. */
export function isFilePath(pathname: string): boolean;

/** The default 404: an HTML page for browsers. See `@opentf/afw/server`. */
export { notFoundResponse } from "../not-found.js";

export interface NodeAdapterOptions extends WebRequestOptions {
  /** Response for requests that match no API route (default: a 404). */
  fallback?: (request: Request) => Response | Promise<Response>;
}

/** Build a WHATWG `Request` from a Node `IncomingMessage`. */
export function toWebRequest(req: IncomingMessage, options?: WebRequestOptions & { protocol?: string; signal?: AbortSignal }): Promise<Request>;

/** Write a WHATWG `Response` to a Node `ServerResponse`. */
export function sendWebResponse(res: ServerResponse, webRes: Response): Promise<void>;

/**
 * Turn a Fetch handler into a Node `(req, res)` listener:
 *
 *   import { createServer } from "node:http";
 *   import { apiHandler } from "./dist/server/api.js";
 *   import { toNodeListener } from "@opentf/afw/server/adapters/node";
 *   createServer(toNodeListener(apiHandler)).listen(3000);
 *
 * The request's `signal` aborts when the client goes away before its answer is sent.
 */
export function toNodeListener(
  handler: RequestHandler,
  options?: NodeAdapterOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
