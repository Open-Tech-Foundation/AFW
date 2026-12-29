import type { Middleware } from "./api.js";

export interface CorsOptions {
  /**
   * Who may read the responses: one exact origin (`"https://app.example.com"`), a list, a
   * function, or `"*"` for every site. Required. A function returns exactly `true` to allow;
   * compare the whole origin, or its parsed `hostname`, not a part of the string.
   */
  origin: "*" | (string & {}) | readonly string[] | ((origin: string, request: Request) => boolean | Promise<boolean>);
  /** Let the browser send cookies. Default `false`. Not with `origin: "*"`. */
  credentials?: boolean;
  /** Methods a preflight allows. Default: GET, HEAD, POST, PUT, PATCH, DELETE. */
  methods?: readonly string[];
  /** Request headers a preflight allows. Default: `content-type`. */
  allowHeaders?: readonly string[];
  /** Response headers that scripts may read, besides the basic ones. */
  exposeHeaders?: readonly string[];
  /** How long the browser may keep a preflight's answer, in seconds. Default: the browser's own. */
  maxAge?: number;
}

/**
 * A middleware that lets other origins call its folder from a browser (CORS):
 *
 *   // app/api/_middleware.js
 *   export default cors({ origin: ["https://app.example.com"], credentials: true });
 *
 * Put it in the same folder as a login guard, or above it: a preflight has no cookies.
 * Inside your own middleware, call it: `return cors(options)(request, context, next)`.
 */
export function cors(options: CorsOptions): Middleware;
