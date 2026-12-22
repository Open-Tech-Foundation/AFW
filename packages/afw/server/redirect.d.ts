/**
 * A redirect `Response` whose headers stay writable, so `setCookie(res, …)` works on it
 * (unlike `Response.redirect()`'s). `url` is absolute, or a path on this site. Return it
 * from middleware or an API route; throw it from a loader or a server function.
 */
export function redirect(
  url: string | URL,
  init?: 301 | 302 | 303 | 307 | 308 | { status?: 301 | 302 | 303 | 307 | 308; headers?: HeadersInit },
): Response;
