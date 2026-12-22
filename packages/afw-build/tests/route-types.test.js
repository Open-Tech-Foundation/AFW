import { describe, expect, test } from "runtime:test";

import { routeTypes, writeRouteTypes } from "../index.js";
import { memoryHost } from "./memory-host.js";

const entry = (route) => routeTypes([route]).match(/^    (.*);$/m)[1];

describe("routeTypes", () => {
  test("params and paths of each kind of segment", () => {
    expect(entry("/")).toBe('"/": { params: { }; path: `/` }');
    expect(entry("/users/[id]")).toBe('"/users/[id]": { params: { "id": string }; path: `/users/${string}` }');
    expect(entry("/docs/[...rest]")).toBe('"/docs/[...rest]": { params: { "rest": string[] }; path: `/docs/${string}` }');
    expect(entry("/a/v[major].[minor]")).toBe('"/a/v[major].[minor]": { params: { "major": string; "minor": string }; path: `/a/v${string}.${string}` }');
  });

  test("optional segments answer the URL with and without them", () => {
    expect(entry("/[[lang]]/about")).toBe('"/[[lang]]/about": { params: { "lang"?: string }; path: `/about` | `/${string}/about` }');
    expect(entry("/[[...all]]")).toBe('"/[[...all]]": { params: { "all"?: string[] }; path: `/` | `/${string}` }');
  });

  test("route groups drop out, routes are sorted, and names are escaped", () => {
    const types = routeTypes(["/z", "/(app)/settings", "/(app)/a`${b}"]);
    expect([...types.matchAll(/^    ("[^"]*")/gm)].map((m) => m[1])).toEqual(['"/a`${b}"', '"/settings"', '"/z"']);
    expect(types).toContain("path: `/a\\`\\${b}` }");
  });
});

describe("writeRouteTypes", () => {
  const FILE = "/site/afw-routes.d.ts";

  test("covers pages only, drafts too, and is written once per change", async () => {
    const host = memoryHost({
      "/site/app/page.jsx": "", "/site/app/layout.jsx": "", "/site/app/404.jsx": "", "/site/app/api/x/route.js": "",
      "/site/app/blog/page.md": "---\ndraft: true\n---\n", "/site/app/skip/page.jsx": "",
    });
    expect(await writeRouteTypes(host, "/site/app", { exclude: ["skip"] })).toBe(true);
    const text = host.files.get(FILE);
    expect([...text.matchAll(/^    ("[^"]*")/gm)].map((m) => m[1])).toEqual(['"/"', '"/blog"']);
    expect(await writeRouteTypes(host, "/site/app", { exclude: ["skip"] })).toBe(false);
    // A Windows checkout with converted line endings is still up to date.
    host.files.set(FILE, text.replaceAll("\n", "\r\n"));
    expect(await writeRouteTypes(host, "/site/app", { exclude: ["skip"] })).toBe(false);
    host.files.set("/site/app/new/page.jsx", "");
    expect(await writeRouteTypes(host, "/site/app", { exclude: ["skip"] })).toBe(true);
    expect(host.files.get(FILE)).toContain('"/new"');
  });

  test("a file that cannot be written does not fail the build", async () => {
    const host = memoryHost({ "/site/app/page.jsx": "" });
    host.writeText = async () => { throw new Error("EROFS"); };
    expect(await writeRouteTypes(host, "/site/app")).toBe(false);
    expect(host.files.has(FILE)).toBe(false);
  });
});

describe("typed _params files", () => {
  test("a TypeScript schema types the params of its folder and below; a JavaScript one is any", async () => {
    const host = memoryHost({
      "/site/app/p/[id]/page.tsx": "", "/site/app/p/[id]/edit/page.tsx": "", "/site/app/p/[id]/_params.ts": "",
      "/site/app/q/[slug]/page.jsx": "", "/site/app/q/[slug]/_params.js": "",
    });
    await writeRouteTypes(host, "/site/app");
    const text = host.files.get("/site/afw-routes.d.ts");
    const checked = 'import("@opentf/afw").CheckedParams<{ "id": string }, typeof import("./app/p/[id]/_params.js")>';
    expect(text).toContain(`"/p/[id]": { params: ${checked}; path: \`/p/\${string}\` };`);
    expect(text).toContain(`"/p/[id]/edit": { params: ${checked};`);
    expect(text).toContain('CheckedParams<{ "slug": string }, { "slug": any }>');
  });
});
