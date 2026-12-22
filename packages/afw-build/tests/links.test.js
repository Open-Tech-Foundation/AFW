import { describe, expect, test } from "runtime:test";

import { compileRoute } from "../../afw/runtime/route-match.js";
import { createLinkCheck, findBrokenLinks } from "../index.js";
import { routeMatcher } from "../links.js";
import { memoryHost } from "./memory-host.js";

const app = {
  "/site/app/page.jsx": "", "/site/app/layout.jsx": "", "/site/app/404.jsx": "", "/site/app/(shop)/cart/page.jsx": "",
  "/site/app/users/[id]/page.tsx": "", "/site/app/docs/[[...path]]/page.mdx": "", "/site/app/api/hello/route.js": "",
  "/site/app/café/page.jsx": "", "/site/app/draft/page.md": "---\ndraft: true\n---\n", "/site/app/skip/page.jsx": "",
};
const broken = async (urls, options, files = app) => {
  const links = urls.map((url, i) => ({ url, line: i + 1, column: 1 }));
  return (await findBrokenLinks(memoryHost(files), "/site/app", new Map([["/site/app/page.jsx", links]]), options)).map((l) => l.url);
};

test("routeMatcher agrees with the router", () => {
  const routes = ["/", "/(a)/x", "/x/v1.0", "/u/[id]", "/u/[id]/e", "/f/[name].[ext]", "/d/[...p]", "/d/[[...p]]", "/[[lang]]/g", "/[[...all]]"];
  const paths = ["/", "/x", "/x/", "/a/x", "/x/v1.0", "/x/v1a0", "/u", "/u/1", "/u/1/e", "/u/1/2", "/f/a.b", "/f/ab", "/d", "/d/", "/d/a/b", "/g", "/fr/g", "/a/b/g"];
  for (const route of routes) {
    for (const path of paths) expect([route, path, routeMatcher(route).test(path)]).toEqual([route, path, compileRoute(route).test(path)]);
  }
});

describe("findBrokenLinks", () => {
  test("pages, params, groups, optional segments and API routes answer", async () => {
    expect(await broken([
      "/", "/?a=1", "/#top", "/cart", "/cart/", "/users/7?tab=a#b", "/docs", "/docs/a/b", "/api/hello", "/café", "/caf%C3%A9",
    ])).toEqual([]);
  });

  test("missing pages, group names, 404 files and drafts do not", async () => {
    const urls = ["/crat", "/shop/cart", "/users", "/users/7/edit", "/404", "/draft", "/api", "/%E0%A4%A"];
    expect(await broken(urls)).toEqual(urls);
    expect(await broken(["/skip"], { exclude: ["skip"] })).toEqual(["/skip"]);
  });

  test("files, ignored paths and locale prefixes are accepted", async () => {
    expect(await broken(["/logo.svg", "/docs.v1/x"])).toEqual(["/docs.v1/x"]);
    expect(await broken(["/old", "/old/a", "/older", "/one", "/one/a"], { ignoreLinks: ["/old/*", "/one"] })).toEqual(["/older", "/one/a"]);
    expect(await broken(["/fr", "/fr/cart", "/de/cart", "/fr/crat"], { locales: ["fr"] })).toEqual(["/de/cart", "/fr/crat"]);
  });

  test("a folder without pages is not an app", async () => {
    expect(await broken(["/x"], {}, { "/site/app/api/x/route.js": "" })).toEqual([]);
  });
});

describe("createLinkCheck", () => {
  const compiler = (calls) => ({
    async compile(file, source, component, target) {
      calls.push([file, target]);
      return { code: JSON.stringify({ links: JSON.parse(source) }), map: null };
    },
  });

  test("reports each file once, in order, and starts over for the next build", async () => {
    const calls = [];
    const check = createLinkCheck(memoryHost(app));
    const c = compiler(calls);
    const links = JSON.stringify([{ url: "/nope", line: 12, column: 3 }, { url: "/cart", line: 13, column: 3 }]);
    check.record(() => c, "/site/app", "/site/lib/Nav.jsx", links);
    check.record(() => c, "/site/app", "/site/app/page.jsx", JSON.stringify([{ url: "/gone", line: 1, column: 1 }]));
    check.record(() => c, "/site/app", "/site/lib/Nav.jsx", links);
    check.record(() => c, "/site/app", "/site/node_modules/ui/Nav.jsx", links);
    expect(await check.report()).toBe(
      "2 broken links (no page or API route answers):\n  app/page.jsx:1:1  /gone\n  lib/Nav.jsx:12:3  /nope",
    );
    expect(calls).toEqual([["/site/lib/Nav.jsx", "links"], ["/site/app/page.jsx", "links"]]);
    expect(await check.report()).toBe(null);
  });

  test("a failed scan fails the report, not the module being compiled", async () => {
    const check = createLinkCheck(memoryHost(app));
    check.record(() => ({ compile: async () => { throw new Error("afwc serve exited"); } }), "/site/app", "/site/app/page.jsx", "[]");
    await Promise.resolve();
    await expect(check.report()).rejects.toThrow("afwc serve exited");
  });

  test("off asks the compiler nothing, and bad options are refused", async () => {
    const calls = [];
    const check = createLinkCheck(memoryHost(app), { brokenLinks: "off" });
    check.record(() => compiler(calls), "/site/app", "/site/app/page.jsx", "[]");
    expect([calls.length, check.enabled]).toEqual([0, false]);
    expect(() => createLinkCheck(memoryHost(), { brokenLinks: true })).toThrow('must be "warn", "error" or "off"');
    expect(() => createLinkCheck(memoryHost(), { ignoreLinks: ["legacy"] })).toThrow("ignoreLinks option must be a list of paths");
  });
});
