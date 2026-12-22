// Validated search params: one schema reads the query as typed values, on the client, in
// the server render and in loaders, and writes changes back to the URL.
//
//   export const search = defineSearch(z.object({ page: z.coerce.number().default(1) }));
//   search.value.page            // 2, live
//   search.set({ page: 3 })      // ?page=3, the other params kept
//   search.href("/users", { page: 3 })
//   search.parse(searchParams)   // in a loader

import { getRenderContext } from "../core/render-context.js";
import { computed } from "../core/signals.js";
import { hasApp, router, setSearch, shouldInterceptNav, startNavigation, targetSearch } from "./router.js";

const nameOf = (issue) => {
  const first = issue.path?.[0];
  return first === undefined ? null : String(typeof first === "object" ? first.key : first);
};

/** A param's text in the URL: a string, number, boolean or date. */
function text(name, value) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "boolean" || typeof value === "bigint" || Number.isFinite(value)) return String(value);
  throw new TypeError(`search param "${name}" must be a string, number, boolean or date, not ${typeof value === "number" ? value : typeof value}`);
}

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Read and write a page's query through `schema` (any Standard Schema: zod, valibot,
 * arktype…). `arrays` names the params that may repeat (`?tag=a&tag=b`) and are lists.
 */
export function defineSearch(schema, { arrays = [] } = {}) {
  if (typeof schema?.["~standard"]?.validate !== "function") {
    throw new TypeError("defineSearch(schema): the schema must implement Standard Schema (zod, valibot, arktype…)");
  }
  const lists = new Set(arrays);

  function validate(input) {
    const result = schema["~standard"].validate(input);
    if (typeof result?.then === "function") throw new TypeError("defineSearch(schema): the schema must validate synchronously");
    return result;
  }

  function parse(params) {
    const source = params instanceof URLSearchParams ? params : params instanceof URL ? params.searchParams : new URLSearchParams(params ?? "");
    const input = {};
    for (const name of new Set(source.keys())) {
      const values = source.getAll(name);
      // Defined, not assigned: `?__proto__=x` is a param like any other.
      Object.defineProperty(input, name, { value: lists.has(name) ? values : values.at(-1), enumerable: true, configurable: true, writable: true });
    }
    let result = validate(input);
    // Someone typed or shared a bad URL: leave the bad params out, so their defaults apply.
    if (result.issues) {
      const names = result.issues.map(nameOf);
      const kept = names.includes(null) ? {} : Object.fromEntries(Object.entries(input).filter(([name]) => !names.includes(name)));
      result = validate(kept);
      if (result.issues && Object.keys(kept).length) result = validate({});
    }
    if (result.issues) {
      const [issue] = result.issues;
      const name = nameOf(issue);
      throw new Error(`defineSearch: ${name === null ? "the schema refuses an empty query" : `"${name}" needs a default in the schema, for a URL without it`} (${issue.message})`);
    }
    return result.value;
  }

  const listOf = (name, value) => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) return [text(name, value)];
    if (!lists.has(name)) throw new TypeError(`search param "${name}" is a list: name it in defineSearch(schema, { arrays: ["${name}"] })`);
    return value.map((v) => text(name, v));
  };

  /** Write `values` into `params`; a value equal to its default leaves the URL. */
  function write(params, values) {
    const defaults = parse("");
    for (const [name, value] of Object.entries(values)) {
      const standard = defaults?.[name];
      let list = listOf(name, value);
      if (standard !== undefined && standard !== null && sameList(list, listOf(name, standard))) list = [];
      // Unchanged params, and a single value, keep their place in the URL.
      if (sameList(list, params.getAll(name))) continue;
      if (list.length === 1) {
        params.set(name, list[0]);
        continue;
      }
      params.delete(name);
      for (const v of list) params.append(name, v);
    }
    return params;
  }

  const current = computed(() => parse(router.searchParams));

  return {
    /** The current query's values. Reactive in bindings, effects and derived values. */
    get value() {
      // A server render reads its own request, never a value shared between requests.
      return getRenderContext()?.route ? parse(router.searchParams) : current.value;
    },
    parse,
    href(path, values = {}) {
      const [, before, hash = ""] = String(path).match(/^([^#]*)(#.*)?$/s);
      const [pathname, query = ""] = before.split(/\?(.*)/s);
      const next = write(new URLSearchParams(query), values).toString();
      return `${pathname}${next ? `?${next}` : ""}${hash}`;
    },
    async set(values, { replace = false, scroll = false } = {}) {
      if (typeof window === "undefined") return;
      const from = targetSearch();
      if (from === null) return; // on the way to another page: its query is not this one's
      const next = write(new URLSearchParams(from), typeof values === "function" ? values(parse(from)) : values);
      if (next.toString() === from.toString()) return;
      if (!hasApp()) return setSearch(next);
      const query = next.toString();
      const url = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
      if (!shouldInterceptNav()) return replace ? window.location.replace(url) : window.location.assign(url);
      await startNavigation(url, { replace, scroll });
    },
  };
}
