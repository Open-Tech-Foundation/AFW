import type { Route } from "./href.js";

type SearchIssue = { message: string; path?: ReadonlyArray<PropertyKey | { key: PropertyKey }> };
type SearchResult<T> = { value: T; issues?: undefined } | { issues: ReadonlyArray<SearchIssue> };

/** A schema of any Standard Schema library (zod, valibot, arktype…). */
interface SearchSchema<Output> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => SearchResult<Output> | Promise<SearchResult<Output>>;
    readonly types?: { readonly input: unknown; readonly output: Output };
  };
}

/** Values to change: any of them. `undefined` removes a param, so its default applies. */
export type SearchValues<T> = { [K in keyof T]?: T[K] | undefined };

export interface Search<T> {
  /** The current query's values, checked by the schema. Live in bindings and `$derived`. */
  readonly value: T;
  /** The values of any query: a loader's `searchParams`, a `URL`, or a query string. */
  parse(params: URLSearchParams | URL | string | Record<string, string>): T;
  /**
   * Change some values and keep the rest of the query. Adds a history entry (`replace: true`
   * does not) and leaves the scroll position alone (`scroll: true` goes to the top).
   */
  set(values: SearchValues<T> | ((current: T) => SearchValues<T>), options?: { replace?: boolean; scroll?: boolean }): Promise<void>;
  /** `path` with these values as its query; values equal to their default are left out. */
  href(path: Route, values?: SearchValues<T>): Route;
}

/**
 * Read and write a page's query as typed values. Every param needs a default (or to be
 * optional), for a URL without it. A param the schema refuses falls back to its default.
 * `arrays` names the params that may repeat (`?tag=a&tag=b`).
 */
export function defineSearch<T>(schema: SearchSchema<T>, options?: { arrays?: ReadonlyArray<Extract<keyof T, string>> }): Search<T>;
