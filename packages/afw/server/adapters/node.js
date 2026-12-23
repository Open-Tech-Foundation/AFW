// Node.js adapter for AFW API routes (SPEC §11.4). The API handler speaks the
// standard Fetch `Request`/`Response`; Bun, Cloudflare Workers, and Deno provide
// those natively, but `node:http` speaks its own `IncomingMessage`/`ServerResponse`.
// This adapter translates between the two so `dist/server/api.js` runs on Node.
//
//   import { createServer } from "node:http";
//   import { apiHandler } from "./dist/server/api.js";
//   import { toNodeListener } from "@opentf/afw/server/adapters/node";
//   createServer(toNodeListener(apiHandler)).listen(3000);

import { notFoundResponse } from "../not-found.js";
import { parseOrigin, publicUrl } from "../origin.js";

export { isFilePath } from "../../runtime/route-match.js";
export { notFoundResponse };

/** The largest request body read by default: 10 MiB. */
export const MAX_BODY_BYTES = 10 * 1024 * 1024;

/** A request body over the limit; `toNodeListener` answers it with a 413. */
export class BodyTooLargeError extends Error {
  constructor(limit) {
    super(`Request body too large (limit: ${limit} bytes)`);
    this.name = "BodyTooLargeError";
    this.status = 413;
  }
}

/** A request whose `Host` header or URL cannot be read; `toNodeListener` answers it with a 400. */
export class BadRequestError extends Error {
  constructor(message) {
    super(message);
    this.name = "BadRequestError";
    this.status = 400;
  }
}

/** The request's URL. A `Host` that is more than a host would change the path the app sees. */
function requestUrl(protocol, host, path) {
  const url = `${protocol}://${host}${path}`;
  if (/[\s/?#@\\]/.test(host) || !URL.canParse(url)) throw new BadRequestError("Malformed Host header or URL");
  return url;
}

/**
 * Build a WHATWG `Request` from a Node `IncomingMessage`. `origin` and `trustProxy` give
 * it the public URL behind a proxy (../origin.js). A body over `maxBodyBytes` rejects
 * with {@link BodyTooLargeError} without being held in memory (`Infinity`: no limit). A
 * malformed `Host` rejects with {@link BadRequestError}. `signal` becomes the request's.
 */
export async function toWebRequest(req, { protocol = "http", origin, trustProxy, maxBodyBytes = MAX_BODY_BYTES, signal } = {}) {
  const host = req.headers.host ?? "localhost";
  const url = requestUrl(protocol, host, req.url);
  const method = req.method ?? "GET";
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) for (const one of v) headers.append(k, one);
    else if (v != null) headers.set(k, v);
  }
  // GET/HEAD must not carry a body; everything else streams the request in.
  const hasBody = method !== "GET" && method !== "HEAD";
  const body = hasBody ? await readBody(req, maxBodyBytes) : undefined;
  return new Request(publicUrl(url, headers, { origin, trustProxy }), { method, headers, body, signal });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers["content-length"]) > limit) return reject(new BodyTooLargeError(limit));
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size <= limit) return chunks.push(c);
      chunks.length = 0; // what still arrives before the connection closes is dropped
      reject(new BodyTooLargeError(limit));
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Write a WHATWG `Response` to a Node `ServerResponse`. */
export async function sendWebResponse(res, webRes) {
  const headers = {};
  webRes.headers.forEach((value, key) => {
    if (key !== "set-cookie") headers[key] = value;
  });
  // `Headers` iteration collapses repeated Set-Cookie values into one string, which
  // breaks multi-cookie responses (session + CSRF). Recover the individual cookies;
  // Node accepts an array header value and writes one Set-Cookie line per entry.
  const cookies = webRes.headers.getSetCookie?.() ?? [];
  if (cookies.length > 0) headers["set-cookie"] = cookies;
  res.writeHead(webRes.status, headers);
  if (!webRes.body) {
    res.end();
    return;
  }
  // Stream the body chunk by chunk, so server-sent events and large downloads reach
  // the client as they are produced instead of after the whole body is buffered.
  // Honour backpressure (`write()` returning false waits for "drain") and stop
  // reading when the client goes away.
  const reader = webRes.body.getReader();
  let closed = false;
  let drained = null; // resumes a write that waits for "drain", which a closed response never sends
  const onClose = () => {
    closed = true;
    drained?.();
    reader.cancel().catch(() => {});
  };
  res.on?.("close", onClose);
  try {
    while (!closed) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(value)) await new Promise((resolve) => res.once("drain", (drained = resolve)));
    }
  } finally {
    res.off?.("close", onClose);
    if (!closed) res.end();
  }
}

/**
 * Turn a Fetch handler `(request) => Response | null` into a Node
 * `(req, res)` listener. A `null` result (no API route matched) becomes the
 * optional `fallback(request)` response, or a 404. The other options are
 * {@link toWebRequest}'s. The request's `signal` aborts when the client goes away before
 * its answer is sent, so a handler can stop work nobody waits for.
 */
export function toNodeListener(handler, { fallback, origin, trustProxy, maxBodyBytes } = {}) {
  if (origin) parseOrigin(origin); // a bad setting fails at startup, not per request
  return async (req, res) => {
    const gone = new AbortController();
    res.on?.("close", () => {
      if (!res.writableFinished) gone.abort();
    });
    try {
      const request = await toWebRequest(req, { origin, trustProxy, maxBodyBytes, signal: gone.signal });
      let webRes = await handler(request);
      if (!webRes) webRes = fallback ? await fallback(request) : notFoundResponse(request);
      await sendWebResponse(res, webRes);
    } catch (e) {
      if (e instanceof BodyTooLargeError) {
        // The rest of the body is still on its way: close the connection after answering.
        res.writeHead(413, { "content-type": "application/json", connection: "close" });
        res.end(JSON.stringify({ error: "Request body too large" }));
        return;
      }
      if (e instanceof BadRequestError) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "Bad Request" }));
        return;
      }
      console.error("✗ API (node adapter):", e?.stack ?? e);
      if (res.headersSent) {
        // Mid-stream failure: the status is already out, so appending an error body
        // would corrupt the response. Abort the connection instead.
        res.destroy?.(e);
        return;
      }
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Internal Server Error" }));
    }
  };
}
