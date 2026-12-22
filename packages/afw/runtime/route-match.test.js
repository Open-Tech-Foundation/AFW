import { describe, expect, test } from "runtime:test";

import { compareRoutes, compileRoute, compileScope, decodeParams, hasGroup, isFilePath, resolvedPath, scopeMatcher, stripAppDir, urlCollisions, urlOf } from "./route-match.js";

describe("compareRoutes", () => {
  const rank = (...routes) => [...routes].sort(compareRoutes);

  test("a static segment beats a param, which beats a catch-all", () => {
    expect(rank("/blog/[...rest]", "/blog/[slug]", "/blog/new")).toEqual([
      "/blog/new", "/blog/[slug]", "/blog/[...rest]",
    ]);
  });

  test("a page outranks its sibling optional catch-all, which matches its URL too", () => {
    expect(rank("/qa/routing/[[...filters]]", "/qa/routing")).toEqual(["/qa/routing", "/qa/routing/[[...filters]]"]);
    expect(rank("/qa/routing", "/qa/routing/[[...filters]]")).toEqual(["/qa/routing", "/qa/routing/[[...filters]]"]);
    expect(rank("/shop/[[page]]", "/shop")).toEqual(["/shop", "/shop/[[page]]"]);
    expect(rank("/a/[[b]]/[[...c]]", "/a")).toEqual(["/a", "/a/[[b]]/[[...c]]"]);
    // Groups are dropped before ranking.
    expect(rank("/(shop)/shop/[[...f]]", "/shop")).toEqual(["/shop", "/(shop)/shop/[[...f]]"]);
  });

  test("a required extra segment still makes the longer route more specific", () => {
    expect(rank("/docs", "/docs/[slug]")).toEqual(["/docs/[slug]", "/docs"]);
    expect(rank("/docs", "/docs/[...rest]")).toEqual(["/docs/[...rest]", "/docs"]);
    // A required segment after an optional one is not optional as a whole.
    expect(rank("/a", "/a/[[b]]/c")).toEqual(["/a/[[b]]/c", "/a"]);
  });

  test("ranking ignores param name length", () => {
    expect(rank("/api/[...r]", "/api/[identifier]")).toEqual(["/api/[identifier]", "/api/[...r]"]);
    expect(rank("/api/[...everything]", "/api/[id]")).toEqual(["/api/[id]", "/api/[...everything]"]);
  });

  test("the first differing segment decides, before route length", () => {
    expect(rank("/[lang]/docs/intro", "/blog/[slug]")).toEqual(["/blog/[slug]", "/[lang]/docs/intro"]);
    expect(rank("/docs/[...rest]", "/docs/a/[id]")).toEqual(["/docs/a/[id]", "/docs/[...rest]"]);
  });

  test("equal kinds: more segments first, then a lexical tie-break", () => {
    expect(rank("/a", "/a/b")).toEqual(["/a/b", "/a"]);
    expect(rank("/b", "/a", "/")).toEqual(["/a", "/b", "/"]);
  });
});

describe("compileRoute", () => {
  test("matches params, catch-alls and an optional trailing slash", () => {
    expect("/users/7".match(compileRoute("/users/[id]")).groups).toEqual({ id: "7" });
    expect("/docs/a/b".match(compileRoute("/docs/[...rest]")).groups).toEqual({ rest: "a/b" });
    expect(compileRoute("/users/[id]").test("/users/7/")).toBe(true);
    expect(compileRoute("/users/[id]").test("/users/7/edit")).toBe(false);
  });

  test("escapes literal regex characters", () => {
    expect(compileRoute("/v1.0").test("/v1X0")).toBe(false);
    expect(compileRoute("/v1.0").test("/v1.0")).toBe(true);
  });
});

describe("compileScope", () => {
  test("covers the folder and everything nested under it", () => {
    const s = compileScope("/admin");
    expect(s.test("/admin")).toBe(true);
    expect(s.test("/admin/users")).toBe(true);
    expect(s.test("/administrator")).toBe(false);
  });

  test("dynamic folder scopes match concrete paths", () => {
    const s = compileScope("/users/[id]");
    expect(s.test("/users/7")).toBe(true);
    expect(s.test("/users/7/edit")).toBe(true);
    expect(s.test("/users")).toBe(false);
    expect(compileScope("/docs/[...rest]").test("/docs/a/b")).toBe(true);
  });

  test("the root scope covers every path", () => {
    expect(compileScope("/").test("/")).toBe(true);
    expect(compileScope("/").test("/anything/at/all")).toBe(true);
  });
});

describe("decodeParams", () => {
  test("percent-decodes params and splits catch-alls before decoding", () => {
    expect(decodeParams("/u/[name]", { name: "John%20Doe" })).toEqual({ name: "John Doe" });
    expect(decodeParams("/f/[...path]", { path: "a%2Fb/c" })).toEqual({ path: ["a/b", "c"] });
  });

  test("malformed encoding stays raw, or fails the match when strict", () => {
    expect(decodeParams("/u/[name]", { name: "%E0%A4%A" })).toEqual({ name: "%E0%A4%A" });
    expect(decodeParams("/u/[name]", { name: "%E0%A4%A" }, { strict: true })).toBe(null);
  });
});

describe("stripAppDir", () => {
  test("strips the exact app dir, else the last /app segment", () => {
    expect(stripAppDir("/root/app/app/x/route.js", "/root/app")).toBe("/app/x/route.js");
    expect(stripAppDir("/root/app/appointments/route.js")).toBe("/appointments/route.js");
  });
});

describe("route groups", () => {
  test("group folders drop out of the URL", () => {
    expect(urlOf("/(marketing)/pricing")).toBe("/pricing");
    expect(urlOf("/(marketing)")).toBe("/");
    expect(urlOf("/(app)/(admin)/users/[id]")).toBe("/users/[id]");
    expect(urlOf("/")).toBe("/");
    expect(hasGroup("/(app)/x")).toBe(true);
    expect(hasGroup("/app/x")).toBe(false);
  });

  test("a grouped route matches its URL, never one with the group in it", () => {
    expect(compileRoute("/(app)/dashboard").test("/dashboard")).toBe(true);
    expect(compileRoute("/(app)/dashboard").test("/(app)/dashboard")).toBe(false);
    expect(compileRoute("/(marketing)").test("/")).toBe(true);
    const m = "/users/7".match(compileRoute("/(app)/users/[id]"));
    expect(decodeParams("/(app)/users/[id]", m.groups)).toEqual({ id: "7" });
  });

  test("ranking compares URLs, so a group adds no specificity", () => {
    expect([...["/(app)/[slug]", "/about"]].sort(compareRoutes)).toEqual(["/about", "/(app)/[slug]"]);
  });

  test("two groups holding the same path collide", () => {
    expect(urlCollisions(["/(a)/about", "/(b)/about", "/(a)/x"])).toEqual([["/about", "/(a)/about", "/(b)/about"]]);
    expect(urlCollisions(["/about", "/[[lang]]/about"])).toEqual([]);
  });

  test("a grouped middleware scope covers only what its group holds", () => {
    const m = scopeMatcher("/(app)", { scopes: ["/(app)/dashboard"], paths: ["/__fn/abc"] });
    expect(m.test("/dashboard")).toBe(true);
    expect(m.test("/dashboard/settings")).toBe(true);
    expect(m.test("/__fn/abc")).toBe(true);
    expect(m.test("/pricing")).toBe(false);
    expect(m.test("/")).toBe(false);
    expect(scopeMatcher("/api").test("/api/x")).toBe(true); // ungrouped: the URL prefix
  });
});

describe("optional segments", () => {
  const match = (route, path) => {
    const m = path.match(compileRoute(route));
    return m ? decodeParams(route, m.groups) : null;
  };

  test("[[param]] matches with or without the segment", () => {
    expect(match("/[[lang]]/docs", "/docs")).toEqual({ lang: undefined });
    expect(match("/[[lang]]/docs", "/fr/docs")).toEqual({ lang: "fr" });
    expect(match("/[[lang]]/docs", "/fr/de/docs")).toBe(null);
    expect(match("/[[lang]]", "/")).toEqual({ lang: undefined });
  });

  test("[[...rest]] matches zero or more segments", () => {
    expect(match("/shop/[[...filters]]", "/shop")).toEqual({ filters: undefined });
    expect(match("/shop/[[...filters]]", "/shop/")).toEqual({ filters: undefined });
    expect(match("/shop/[[...filters]]", "/shop/red/large")).toEqual({ filters: ["red", "large"] });
    expect(match("/shop/[[...filters]]", "/shopping")).toBe(null);
  });

  test("ranking: static, [param], [[param]], [...rest], [[...rest]]", () => {
    expect(["/x/[[...o]]", "/x/[...r]", "/x/[[p]]", "/x/[p]", "/x/a"].sort(compareRoutes)).toEqual([
      "/x/a", "/x/[p]", "/x/[[p]]", "/x/[...r]", "/x/[[...o]]",
    ]);
  });

  test("an optional scope covers the folder with and without the segment", () => {
    expect(compileScope("/[[lang]]/docs").test("/docs/intro")).toBe(true);
    expect(compileScope("/[[lang]]/docs").test("/fr/docs/intro")).toBe(true);
  });
});

describe("paths and files", () => {
  test("resolvedPath is where a file server would look", () => {
    for (const path of ["/admin", "/admin/", "//admin/", "/%61dmin/", "/x/..%2fadmin", "/x/%2e%2e%2Fadmin/", "/admin%2f", "/%5cadmin", "/./admin"]) {
      expect(resolvedPath(path)).toBe("/admin");
    }
    expect(resolvedPath("/")).toBe("/");
    expect(resolvedPath("/..%2f..%2f")).toBe("/");
    expect(resolvedPath("/caf%C3%A9")).toBe("/café");
    expect(resolvedPath("/%E0%A4%A")).toBe(null);
  });

  test("isFilePath accepts the paths browsers send", () => {
    for (const path of ["/", "/assets/app-1a2b.js", "/about/", "/a%20b.png", "/caf%C3%A9/menu.pdf", "/100%25.txt", "/.well-known/x", "/a..b"]) {
      expect(isFilePath(path)).toBe(true);
    }
  });

  test("isFilePath refuses a disguised separator, dot, letter or slash", () => {
    for (const path of ["/..%2f.env", "/..%5C.env", "/%2e%2e/.env", "/%61dmin/", "/%41", "/%5F", "/%7e", "/%30", "//admin", "/a//b", "/a%00.js", "/%E0%A4%A"]) {
      expect(isFilePath(path)).toBe(false);
    }
  });
});
