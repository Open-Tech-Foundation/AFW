// What the Node server adds to every response on its way out: compression, and `304 Not
// Modified` for a copy the browser already has. It wraps the whole handler, so the app's
// middleware sees plain, uncompressed bodies and may rewrite them.

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { Readable, pipeline } from "node:stream";
import { promisify } from "node:util";
import { brotliCompress, constants, createBrotliCompress, createGzip, gzip } from "node:zlib";

const COMPRESSIBLE = /^(?:text\/(?!event-stream)|application\/(?:json|javascript|xml|manifest\+json|wasm)|image\/svg\+xml|[^;]+\+(?:json|xml)\b)/i;
// Smaller than this, compression saves less than it costs.
const MIN_BYTES = 1024;
// A built file up to this size is compressed once and kept.
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_CACHE_BYTES = 64 * 1024 * 1024;

// A built file's body → its content hash. A middleware that passes the body on keeps the
// identity; one that writes a new body loses it, and with it the file's ETag and cache.
const built = new WeakMap();
const hashes = new Map(); // path → { key, hash }

const digest = (data) => createHash("sha256").update(data).digest("base64url").slice(0, 27);
// Weak: the compressed and the plain body share it. The prefix tells it from an app's own ETag.
const TAG = 'W/"afw-';
const tagOf = (hash) => `${TAG}${hash}"`;

/** The content hash of the file at `path`, read once per version of the file. */
async function fileHash(path, info) {
  const key = `${info.mtimeMs}:${info.size}`;
  const known = hashes.get(path);
  if (known?.key === key) return known.hash;
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  const value = hash.digest("base64url").slice(0, 27);
  hashes.set(path, { key, hash: value });
  return value;
}

/**
 * The body and `etag` header of a built file, or of a part of it (`range`, inclusive). The hash
 * is of its content: a deploy may keep a file's size and date.
 */
export async function fileBody(path, info, range = null) {
  const hash = await fileHash(path, info);
  const body = Readable.toWeb(createReadStream(path, range ?? {}));
  if (!range) built.set(body, { hash, size: info.size });
  return { body, etag: tagOf(hash) };
}

/** The best of `br` and `gzip` that `accept-encoding` allows, or null. */
export function chooseEncoding(header) {
  const weights = new Map();
  for (const part of (header ?? "").toLowerCase().split(",")) {
    const [name, ...params] = part.split(";").map((s) => s.trim());
    const q = params.find((p) => p.startsWith("q="));
    if (name) weights.set(name, q ? Number(q.slice(2)) || 0 : 1);
  }
  const weight = (name) => weights.get(name) ?? weights.get("*") ?? 0;
  const br = weight("br"), gz = weight("gzip");
  if (!br && !gz) return null;
  return br >= gz ? "br" : "gzip";
}

/** Does `if-none-match` name `etag`? (Weak comparison, as the standard says for it.) */
function matches(header, etag) {
  if (!header || !etag) return false;
  const bare = (tag) => tag.trim().replace(/^W\//, "");
  return header.trim() === "*" || header.split(",").some((tag) => bare(tag) === bare(etag));
}

const compressed = new Map(); // `${hash}:${encoding}` → { data: Promise<Buffer>, bytes }, least recently used first
let compressedBytes = 0;

function compressOnce(hash, encoding, read) {
  const key = `${hash}:${encoding}`;
  const hit = compressed.get(key);
  if (hit) {
    compressed.delete(key);
    compressed.set(key, hit);
    return hit.data;
  }
  const entry = { bytes: 0, data: null };
  entry.data = read().then(async (data) => {
    const out = encoding === "br"
      ? await promisify(brotliCompress)(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } })
      : await promisify(gzip)(data, { level: 9 });
    entry.bytes = out.length;
    compressedBytes += out.length;
    for (const [old, { bytes }] of compressed) {
      if (compressedBytes <= MAX_CACHE_BYTES) break;
      if (old === key || bytes === 0) continue; // 0: still being compressed
      compressed.delete(old);
      compressedBytes -= bytes;
    }
    return out;
  });
  compressed.set(key, entry);
  entry.data.catch(() => compressed.delete(key));
  return entry.data;
}

/** Compress a body as it is produced: each chunk is sent at once, so a streamed page still streams. */
function compressStream(body, encoding) {
  const stream = encoding === "br"
    ? createBrotliCompress({ flush: constants.BROTLI_OPERATION_FLUSH, params: { [constants.BROTLI_PARAM_QUALITY]: 4 } })
    : createGzip({ flush: constants.Z_SYNC_FLUSH });
  // A failure on either side ends the other; the reader of `stream` sees the error.
  pipeline(Readable.fromWeb(body), stream, () => {});
  return Readable.toWeb(stream);
}

function addVary(headers, name) {
  const vary = headers.get("vary");
  if (vary === "*" || vary?.toLowerCase().split(",").some((v) => v.trim() === name)) return;
  headers.append("vary", name);
}

/**
 * Wrap a Fetch handler: `304` for a `GET` whose `if-none-match` names the response's ETag, and
 * a brotli or gzip body for text. Built files and prebuilt pages get an ETag of their content;
 * a response with its own `etag` keeps it. A response with `content-encoding`,
 * `cache-control: no-transform` or a `text/event-stream` body is not compressed, and none is
 * with `compress: false` (a proxy or CDN that does it).
 */
export function withHttpCaching(handler, { compress = true } = {}) {
  return async (request, ...rest) => {
    const res = await handler(request, ...rest);
    const method = request.method.toUpperCase();
    if (!res?.body) return res;
    const headers = new Headers(res.headers);
    let body = res.body;
    let file = built.get(body);
    const notModified = async () => {
      if (!res.bodyUsed) await res.body.cancel();
      for (const name of ["content-length", "content-range", "content-type", "content-encoding"]) headers.delete(name);
      if (compress) addVary(headers, "accept-encoding");
      return new Response(null, { status: 304, headers });
    };

    // A part of a file the browser already has.
    if (method === "GET" && res.status === 206 && matches(request.headers.get("if-none-match"), headers.get("etag"))) return notModified();
    if (method === "GET" && res.status === 200) {
      if (!file && headers.get("etag")?.startsWith(TAG)) {
        // A middleware rewrote the file: its ETag no longer names this body.
        headers.delete("etag");
      } else if (!headers.has("etag") && (headers.get("x-afw-render") === "static" || headers.has("x-afw-cache"))) {
        // A page the build made or the page cache kept, as text from the page renderer.
        const data = Buffer.from(await res.arrayBuffer());
        file = { hash: digest(data), size: data.length, data };
        body = data;
        headers.set("etag", tagOf(file.hash));
      }
      if (matches(request.headers.get("if-none-match"), headers.get("etag"))) return notModified();
    }

    const size = file?.size ?? (headers.has("content-length") ? Number(headers.get("content-length")) : Infinity);
    const encodable = compress && size >= MIN_BYTES && COMPRESSIBLE.test(headers.get("content-type") ?? "")
      && !headers.has("content-encoding") && !headers.has("content-range") && !/\bno-transform\b/i.test(headers.get("cache-control") ?? "");
    if (encodable) {
      addVary(headers, "accept-encoding");
      const encoding = chooseEncoding(request.headers.get("accept-encoding"));
      if (encoding) {
        headers.set("content-encoding", encoding);
        headers.delete("accept-ranges"); // a range is of the plain file, not of this body
        if (file && file.size <= MAX_FILE_BYTES) {
          const source = body;
          let read = false;
          body = await compressOnce(file.hash, encoding, async () => {
            read = true;
            return file.data ?? Buffer.from(await new Response(source).arrayBuffer());
          });
          if (!read && !file.data) await source.cancel();
          headers.set("content-length", String(body.length));
        } else {
          body = compressStream(body, encoding);
          headers.delete("content-length");
        }
      }
    }
    return new Response(body, { status: res.status, statusText: res.statusText, headers });
  };
}
