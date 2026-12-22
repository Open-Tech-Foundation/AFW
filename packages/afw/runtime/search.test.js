import { describe, expect, test } from "runtime:test";
import { z } from "zod";

import { defineSearch } from "./search.js";

const search = defineSearch(z.object({
  page: z.coerce.number().int().min(1).default(1),
  sort: z.enum(["name", "date"]).default("name"),
  tag: z.array(z.string()).default([]),
  q: z.string().optional(),
}), { arrays: ["tag"] });

describe("parse", () => {
  test("reads a URLSearchParams, a URL, a string or a query object", () => {
    const expected = { page: 2, sort: "name", tag: ["a", "b"] };
    expect(search.parse(new URLSearchParams("page=2&tag=a&tag=b"))).toEqual(expected);
    expect(search.parse(new URL("http://x/y?page=2&tag=a&tag=b"))).toEqual(expected);
    expect(search.parse("?page=2&tag=a&tag=b")).toEqual(expected);
    expect(search.parse({ page: "2" })).toEqual({ page: 2, sort: "name", tag: [] });
    expect(search.parse("page=1&page=3").page).toBe(3);
  });

  test("a refused param falls back to its default, and the others stay", () => {
    expect(search.parse("page=abc&sort=date&q=x")).toEqual({ page: 1, sort: "date", tag: [], q: "x" });
    expect(search.parse("page=0&sort=nope")).toEqual({ page: 1, sort: "name", tag: [] });
    expect(search.parse("__proto__=x&constructor=y&page=2").page).toBe(2);
  });

  test("a rule across params that refuses the query falls back to all defaults", () => {
    const range = defineSearch(z.object({ from: z.coerce.number().default(0), to: z.coerce.number().default(9) }).refine((v) => v.from <= v.to));
    expect(range.parse("from=5&to=2")).toEqual({ from: 0, to: 9 });
  });

  test("a schema that needs a param, or is async, is an error that says so", () => {
    expect(() => defineSearch(z.object({ id: z.string() })).parse("")).toThrow('"id" needs a default in the schema');
    expect(() => defineSearch({ "~standard": { validate: async () => ({ value: {} }) } }).parse("")).toThrow("must validate synchronously");
    expect(() => defineSearch({})).toThrow("must implement Standard Schema");
  });
});

describe("href", () => {
  test("writes values, leaves defaults out, and keeps the path's own query and hash", () => {
    expect(search.href("/users", { page: 2, tag: ["a&b", "c"], q: "é" })).toBe("/users?page=2&tag=a%26b&tag=c&q=%C3%A9");
    expect(search.href("/users", { page: 1, sort: "name", tag: [], q: undefined })).toBe("/users");
    expect(search.href("/users?tab=1&page=9#top", { page: 3 })).toBe("/users?tab=1&page=3#top");
    expect(search.href("/users?page=9&tab=1", { page: 3 })).toBe("/users?page=3&tab=1");
    expect(search.href("/users")).toBe("/users");
  });

  test("refuses what a URL cannot hold", () => {
    expect(() => search.href("/", { q: { a: 1 } })).toThrow('"q" must be a string, number, boolean or date');
    expect(() => search.href("/", { page: NaN })).toThrow('"page" must be');
    expect(() => search.href("/", { q: ["a"] })).toThrow('arrays: ["q"]');
  });
});
