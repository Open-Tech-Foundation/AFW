import { describe, expect, test } from "runtime:test";

import { href } from "./href.js";
import { compileRoute, decodeParams } from "./route-match.js";

describe("href", () => {
  test("fills params, encodes them, and drops groups", () => {
    expect(href("/")).toBe("/");
    expect(href("/(app)/about")).toBe("/about");
    expect(href("/users/[id]", { id: 7 })).toBe("/users/7");
    expect(href("/v[major].[minor]", { major: 1, minor: 2 })).toBe("/v1.2");
    expect(href("/docs/[...rest]", { rest: ["a b", "c"] })).toBe("/docs/a%20b/c");
  });

  test("optional segments may be left out", () => {
    expect(href("/[[lang]]/about")).toBe("/about");
    expect(href("/[[lang]]/about", { lang: "de" })).toBe("/de/about");
    expect(href("/shop/[[...f]]", { f: [] })).toBe("/shop");
    expect(href("/[[...all]]")).toBe("/");
  });

  test("the router reads the same params back", () => {
    for (const [route, params] of [
      ["/files/[name]", { name: "a/b?c#d %.txt" }],
      ["/files/[...path]", { path: ["x/y", "ü"] }],
    ]) {
      const match = new URL(href(route, params), "http://x").pathname.match(compileRoute(route));
      expect(decodeParams(route, match.groups)).toEqual(params);
    }
  });

  test("a value that would give another page's URL throws", () => {
    expect(() => href("/users/[id]")).toThrow('href("/users/[id]"): missing parameter "id".');
    expect(() => href("/users/[id]", { id: undefined })).toThrow("must be a string or finite number");
    for (const id of ["", ".", ".."]) expect(() => href("/users/[id]", { id })).toThrow("cannot be");
    expect(() => href("/users/[id]", { id: "\ud800" })).toThrow("invalid Unicode");
    expect(() => href("/d/[...r]", { r: [] })).toThrow("must not be empty");
    expect(() => href("/users/[id]", null)).toThrow("params must be an object");
  });
});
