/**
 * The app's routes by URL pattern, filled in by the generated `afw-routes.d.ts` (the AFW
 * plugin option `typedRoutes: true`). While it is empty, every type below accepts any path.
 */
export interface AppRoutes {}

type Typed = [keyof AppRoutes] extends [never] ? false : true;
type AnyParams = Record<string, string | string[]>;
type PathOf<P> = P extends keyof AppRoutes ? (AppRoutes[P] extends { path: infer U extends string } ? U : string) : string;

/** A route pattern of the app, e.g. `"/users/[id]"`. */
export type RoutePattern = Typed extends true ? Extract<keyof AppRoutes, string> : string;

/** The params a route's page and loader receive: `{ id: string }` for `"/users/[id]"`. */
export type ParamsOf<P extends RoutePattern> =
  P extends keyof AppRoutes ? (AppRoutes[P] extends { params: infer U } ? U : AnyParams) : AnyParams;

/**
 * A path in the app, with an optional `?query` or `#hash`. For a path that is only known
 * at run time (from a CMS, say), cast it: `path as Route`.
 */
export type Route = Typed extends true
  ? PathOf<keyof AppRoutes> | `${PathOf<keyof AppRoutes>}?${string}` | `${PathOf<keyof AppRoutes>}#${string}`
  : string;

/** What `navigate()` and `router.push()` take: a {@link Route} once routes are typed. */
export type NavigateTarget = Typed extends true ? Route : any;

/** `router.params`: which page is showing is not known to the type, so any name may be absent. */
export type CurrentParams = Typed extends true ? Record<string, string | string[] | undefined | ParamValue> : any;

type ParamValue = { [P in keyof AppRoutes]: AppRoutes[P] extends { params: infer U } ? U[keyof U] : never }[keyof AppRoutes];

/** What a `_params` module's schema returns; a plain object type stands for itself. */
type SchemaOutput<M> = M extends { default: { "~standard": { types?: infer T } } }
  ? NonNullable<T> extends { output: infer O } ? O : {}
  : M;

/** A route's params `T` with those its `_params` file checks as that file's schema returns them. */
export type CheckedParams<T, M> = Omit<T, keyof SchemaOutput<M>> & SchemaOutput<M>;

/** The props of a page: `PageProps<"/users/[id]">`. */
export interface PageProps<P extends RoutePattern = RoutePattern> {
  params: ParamsOf<P>;
  /** One string per name; a repeated name keeps its last value. */
  query: Record<string, string>;
}

type Input<T> = [keyof T] extends [never]
  ? Record<string, never>
  : string extends keyof T
    ? Record<string, string | number | readonly (string | number)[] | undefined>
    : { [K in keyof T]: NonNullable<T[K]> extends readonly unknown[] ? readonly (string | number)[] : string | number };
type HrefArgs<T> = {} extends Input<T> ? [params?: Input<T>] : [params: Input<T>];

/**
 * The URL of a route: `href("/users/[id]", { id: 7 })` is `/users/7`. Values are encoded.
 * A catch-all (`[...rest]`) takes an array. Throws when a param is missing, or could not
 * be read back from the URL (empty, `.` or `..`).
 */
export function href<P extends RoutePattern>(route: P, ...args: HrefArgs<ParamsOf<P>>): PathOf<P>;
