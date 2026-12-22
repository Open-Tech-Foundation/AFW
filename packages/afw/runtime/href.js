// Building a URL from a route pattern and its params: `href()` for app code, and the
// paths static generation renders (server/render.js).

import { urlOf } from "./route-match.js";

/**
 * The URL of `route` with `params` filled in. Route groups drop out, and so does an
 * optional segment (`[[lang]]`, `[[...rest]]`) left out of `params` or undefined.
 * `encode(value, key)` turns one value into a URL segment; `fail(message)` makes the error.
 */
export function fillRoute(route, params, { encode, fail }) {
  if (!params || typeof params !== "object" || Array.isArray(params)) throw fail("params must be an object.");
  const url = urlOf(route).replace(/\/\[\[(\.\.\.)?([^\]]+)\]\]/g, (_, rest, key) =>
    params[key] === undefined || (rest && Array.isArray(params[key]) && params[key].length === 0) ? "" : `/[${rest ?? ""}${key}]`);
  return url.replace(/\[(\.\.\.)?([^\]]+)\]/g, (_, rest, key) => {
    if (!Object.hasOwn(params, key)) throw fail(`missing parameter "${key}".`);
    const value = params[key];
    if (!rest) return encode(value, key);
    const segments = Array.isArray(value) ? value : [value];
    if (!segments.length) throw fail(`catch-all "${key}" must not be empty.`);
    return segments.map((segment) => encode(segment, key)).join("/");
  }) || "/";
}

/**
 * The URL of a route: `href("/users/[id]", { id: 7 })` is `/users/7`. Values are encoded.
 * A catch-all (`[...rest]`) takes an array. Throws when a param is missing, or could not
 * be read back from the URL (empty, `.` or `..`).
 */
export function href(route, params = {}) {
  const fail = (message) => new Error(`href("${route}"): ${message}`);
  return fillRoute(route, params, {
    fail,
    encode(value, key) {
      if (typeof value !== "string" && !Number.isFinite(value)) {
        throw fail(`parameter "${key}" must be a string or finite number.`);
      }
      const text = String(value);
      if (!text || text === "." || text === "..") throw fail(`parameter "${key}" cannot be ${JSON.stringify(text)}.`);
      try {
        return encodeURIComponent(text);
      } catch {
        throw fail(`invalid Unicode in "${key}".`);
      }
    },
  });
}
