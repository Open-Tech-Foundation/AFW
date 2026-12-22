import { describe, expect, test } from "runtime:test";

import { checkParams, paramFolders, paramNames } from "./route-params.js";

const schema = (validate) => ({ default: { "~standard": { version: 1, vendor: "test", validate } } });
const id = schema(({ id }) => (/^\d+$/.test(id) ? { value: { id: Number(id) } } : { issues: [{ message: "not a number" }] }));

describe("checkParams", () => {
  test("names and folders", () => {
    expect(paramNames("/a/[id]/v[major].[minor]/[[lang]]/[...rest]/[[...all]]")).toEqual(["id", "major", "minor", "lang", "rest", "all"]);
    expect(paramFolders("/a/[id]/edit", { "/a/[id]": 1, "/a": 1, "/a/[id]/ed": 1 })).toEqual(["/a", "/a/[id]"]);
    expect(paramFolders("/", {})).toEqual([]);
  });

  test("returns what the schema returns, or null when it refuses", () => {
    expect(checkParams("/p/[id]", { id: "7" }, { "/p/[id]": id })).toEqual({ id: 7 });
    expect(checkParams("/p/[id]", { id: "abc" }, { "/p/[id]": id })).toBe(null);
    const raw = { id: "abc" };
    expect(checkParams("/p/[id]", raw, {})).toBe(raw);
  });

  test("governs the folders below, each schema seeing only its own params", () => {
    const seen = [];
    const table = {
      "/p/[id]": schema((input) => (seen.push(input), { value: { id: Number(input.id) } })),
      "/p/[id]/[tab]": schema((input) => (seen.push(input), { value: {} })),
    };
    expect(checkParams("/p/[id]/[tab]/x", { id: "7", tab: "a" }, table)).toEqual({ id: 7, tab: "a" });
    expect(seen).toEqual([{ id: "7" }, { id: "7", tab: "a" }]);
  });

  test("an absent optional segment is left out, so a default applies", () => {
    const lang = schema((input) => ({ value: { lang: "lang" in input ? input.lang : "en" } }));
    expect(checkParams("/[[lang]]", { lang: undefined }, { "/[[lang]]": lang })).toEqual({ lang: "en" });
  });

  test("passes over a module that is not loaded, and rejects a wrong export or an async schema", () => {
    expect(checkParams("/p/[id]", { id: "abc" }, { "/p/[id]": () => {} })).toEqual({ id: "abc" });
    expect(() => checkParams("/p/[id]", { id: "1" }, { "/p/[id]": { default: {} } })).toThrow("app/p/[id]/_params must export default a schema");
    expect(() => checkParams("/p/[id]", { id: "1" }, { "/p/[id]": schema(async () => ({ value: {} })) })).toThrow("validate synchronously");
  });
});
