// Checked route params. A `_params.{js,ts}` file default-exports a schema for the dynamic
// segments of its folder's path, and governs every page in that folder and below:
//
//   // app/products/[id]/_params.js
//   export default z.object({ id: z.coerce.number().int().positive() });
//
// `/products/7` gives the page and its loader `params.id === 7`; `/products/abc` is the 404
// page. The server and the browser both check, so the file is part of both bundles.

/** The names of the dynamic segments in a folder route: `/a/[id]/[...rest]` → id, rest. */
export const paramNames = (route) => [...route.matchAll(/\[(?:\.\.\.)?([^[\]]+)\]/g)].map((m) => m[1]);

/** The folders of `route` that `table` has a schema for, outermost first. */
export function paramFolders(route, table) {
  const out = [];
  for (let p = route; p && p !== "/"; p = p.slice(0, p.lastIndexOf("/"))) {
    if (Object.hasOwn(table, p)) out.unshift(p);
  }
  return out;
}

/** The schema a `_params` module exports. */
export function paramSchema(module, folder) {
  const schema = module?.default;
  if (typeof schema?.["~standard"]?.validate !== "function") {
    throw new TypeError(`app${folder}/_params must export default a schema that implements Standard Schema (zod, valibot, arktype…)`);
  }
  return schema["~standard"];
}

/**
 * `params` as the schemas in `table` (folder route → module) return them, or null when one
 * refuses. Each schema gets only its own folder's params, and a param it does not mention
 * stays as it is. A module still to be loaded (a function) is passed over.
 */
export function checkParams(route, params, table) {
  let out = params;
  for (const folder of paramFolders(route, table)) {
    if (typeof table[folder] === "function") continue;
    const input = {};
    for (const name of paramNames(folder)) {
      if (params[name] !== undefined) Object.defineProperty(input, name, { value: params[name], enumerable: true, configurable: true, writable: true });
    }
    const result = paramSchema(table[folder], folder).validate(input);
    if (typeof result?.then === "function") {
      result.then(null, () => {});
      throw new TypeError(`app${folder}/_params: the schema must validate synchronously. Look a record up in the page's loader, and call notFound() there.`);
    }
    if (result.issues) return null;
    out = { ...out, ...result.value };
  }
  return out;
}
