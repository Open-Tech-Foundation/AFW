// `redirect(url)`: a redirect Response whose headers can still be written, unlike
// `Response.redirect()`'s. So a login can set its cookie and redirect in one answer:
//
//   const res = redirect("/dashboard");
//   setCookie(res, "session", token, { httpOnly: true });
//   return res;                     // a loader or server function throws it instead

const STATUSES = [301, 302, 303, 307, 308];

/**
 * @param {string | URL} url  absolute, or a path on this site ("/login")
 * @param {number | { status?: number, headers?: HeadersInit }} [init]  the status
 *        (default 302), or an object with it and more headers
 */
export function redirect(url, init = {}) {
  const { status = 302, headers } = typeof init === "number" ? { status: init } : init;
  if (!STATUSES.includes(status)) throw new RangeError(`redirect: ${status} is not a redirect status (${STATUSES.join(", ")})`);
  const target = String(url);
  if (target === "" || /[\r\n]/.test(target)) throw new TypeError(`redirect: invalid URL ${JSON.stringify(target)}`);
  const out = new Headers(headers);
  // A header holds ASCII only: percent-encode the rest, as a link would.
  out.set("location", target.replace(/[^\x21-\x7e]+/g, encodeURIComponent));
  return new Response(null, { status, headers: out });
}
