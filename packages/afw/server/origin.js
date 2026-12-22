// The public URL of a request behind a proxy. A server behind a TLS-terminating proxy
// is spoken to over plain HTTP, so `request.url` says `http://` while the browser is on
// `https://`: redirects built from it downgrade, and the server functions' `Origin`
// check refuses the app's own pages. The app says what its public address is:
//
//   origin      the public origin, "https://example.com". Takes precedence.
//   trustProxy  read `X-Forwarded-Proto` and `X-Forwarded-Host`. Off by default: any
//               client can send these headers, so turn it on only behind a proxy that
//               sets them itself.

/** A public origin setting as an origin string; throws when it is not an http(s) origin. */
export function parseOrigin(origin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    throw new TypeError(`invalid origin ${JSON.stringify(origin)}: expected a URL like "https://example.com"`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new TypeError(`invalid origin ${JSON.stringify(origin)}: expected http:// or https://`);
  }
  return url.origin;
}

// A chain of proxies appends to these headers; the first value is the browser's side.
const first = (headers, name) => headers.get(name)?.split(",")[0].trim() || null;

/** `url` (a request's URL string) as the browser sees it. Unchanged without a setting. */
export function publicUrl(url, headers, { origin, trustProxy = false } = {}) {
  if (!origin && !trustProxy) return url;
  const from = new URL(url);
  let base = origin ? parseOrigin(origin) : null;
  if (!base) {
    const proto = first(headers, "x-forwarded-proto")?.toLowerCase();
    const scheme = proto === "http" || proto === "https" ? `${proto}:` : from.protocol;
    const host = first(headers, "x-forwarded-host") ?? from.host;
    try {
      const forwarded = new URL(`${scheme}//${host}`);
      // Anything beyond a host (a path, credentials) is not a host: ignore it.
      base = forwarded.href === `${forwarded.origin}/` ? forwarded.origin : `${scheme}//${from.host}`;
    } catch {
      base = `${scheme}//${from.host}`;
    }
  }
  return `${base}${from.pathname}${from.search}`;
}

/** `request` with its public URL: the same request when nothing changes. */
export function withPublicUrl(request, options) {
  const url = publicUrl(request.url, request.headers, options);
  return url === request.url ? request : new Request(url, request);
}
