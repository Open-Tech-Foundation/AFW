import { expect, test } from "runtime:test";
import { join } from "runtime:path";
import { discard, tempDir, writeTree } from "../../esdev-plugin-afw/tests/site/fixture.js";
import "../build/index.js"; // installs the esdev build host
import { docsNavPlugin } from "../build/docs-nav-plugin.js";

async function navigation(files, options = {}, hookCtx) {
  const dir = await tempDir("docs-nav");
  try {
    await writeTree(dir, files);
    const plugin = docsNavPlugin({ appDir: join(dir, "app"), ...options });
    const resolved = plugin.resolve.handler("@opentf/afw-docs/nav");
    const result = await plugin.load.handler(resolved.id, hookCtx);
    return { tree: JSON.parse(result.code.slice("export default ".length).trim().replace(/;$/, "")), watched: result.dependsOn };
  } finally { await discard(dir); }
}

const page = (title) => `---\ntitle: ${title}\n---\n# ${title}`;

test("automatic navigation omits dynamic branches and retains ordered static pages", async () => {
  const { tree, watched } = await navigation({
    "app/docs/page.mdx": page("Docs"),
    "app/docs/_meta.json": JSON.stringify({ index: "Introduction", topic: "Topics", "[slug]": "Generated", guide: "Start here" }),
    "app/docs/topic/page.mdx": page("Topic"),
    "app/docs/topic/_meta.json": JSON.stringify({ "[slug]": "Dynamic topic", overview: "Overview" }),
    "app/docs/topic/[slug]/page.jsx": 'throw Error("A navigation scan must not evaluate page generators");',
    "app/docs/topic/[slug]/details/page.mdx": page("Dynamic details"),
    "app/docs/topic/overview/page.mdx": page("Overview"),
    "app/docs/[slug]/page.mdx": page("Dynamic docs"),
    "app/docs/guide/page.mdx": page("Guide"),
  });
  expect(tree).toEqual({ "/docs": [
    { title: "Introduction", path: "/docs" },
    { title: "Topics", path: "/docs/topic", items: [{ title: "Overview", path: "/docs/topic/overview" }] },
    { title: "Start here", path: "/docs/guide" },
  ] });
  expect(watched.some(path => path.includes("[slug]"))).toBe(false);
  expect(watched.some(path => path.endsWith("topic/_meta.json"))).toBe(true);
});

test("a group whose _meta lists index keeps a plain heading and lists its page as a child", async () => {
  const { tree } = await navigation({
    "app/docs/page.mdx": page("Docs"),
    "app/docs/deploy/page.mdx": page("Deployment"),
    "app/docs/deploy/_meta.json": JSON.stringify({ index: "Overview", build: "Build" }),
    "app/docs/deploy/build/page.mdx": page("Production build"),
    "app/docs/guides/page.mdx": page("Guides"),
    "app/docs/guides/first/page.mdx": page("First guide"),
  });
  expect(tree["/docs"]).toEqual([
    { title: "Docs", path: "/docs" },
    { title: "Deployment", items: [
      { title: "Overview", path: "/docs/deploy" },
      { title: "Build", path: "/docs/deploy/build" },
    ] },
    // Without `index` in its _meta, a folder's page stays the heading's link.
    { title: "Guides", path: "/docs/guides", items: [{ title: "First guide", path: "/docs/guides/first" }] },
  ]);
});

test("a route-group folder is a sidebar group whose pages keep URLs without the group", async () => {
  const { tree } = await navigation({
    "app/docs/page.mdx": page("Docs"),
    "app/docs/_meta.json": JSON.stringify({ index: "Introduction", "(guides)": "Guides" }),
    "app/docs/(guides)/install/page.mdx": page("Install"),
    "app/docs/(guides)/deploy/page.mdx": page("Deploy"),
    "app/docs/(reference)/api/page.mdx": page("API"),
  });
  expect(tree["/docs"]).toEqual([
    { title: "Introduction", path: "/docs" },
    { title: "Guides", items: [{ title: "Deploy", path: "/docs/deploy" }, { title: "Install", path: "/docs/install" }] },
    { title: "Reference", items: [{ title: "API", path: "/docs/api" }] },
  ]);
});

test("dynamic top-level sections and catch-all branches never appear in navigation", async () => {
  const { tree } = await navigation({
    "app/[locale]/docs/page.mdx": page("Localized docs"),
    "app/[...path]/page.mdx": page("Catch-all section"),
    "app/docs/page.mdx": page("Docs"),
    "app/docs/[...path]/page.jsx": "export default function Page() {}",
    "app/docs/reference/[version]/api/page.mdx": page("Versioned API"),
    "app/docs/reference/stable/page.mdx": page("Stable API"),
  });
  expect(tree).toEqual({ "/docs": [
    { title: "Docs", path: "/docs" },
    { title: "Reference", items: [{ title: "Stable API", path: "/docs/reference/stable" }] },
  ] });
});

test("dynamic-only groups disappear while their static landing pages and exclusions remain valid", async () => {
  const { tree } = await navigation({
    "app/docs/generated/[id]/page.tsx": "export default function Page() {}",
    "app/docs/topic/page.md": page("Topic landing"),
    "app/docs/topic/[id]/page.mdx": page("Generated topic"),
    "app/docs/.draft/page.mdx": page("Draft"),
    "app/docs/_private/page.mdx": page("Private"),
    "app/docs/excluded/page.mdx": page("Excluded"),
    "app/excluded/page.mdx": page("Excluded section"),
  }, { exclude: new Set(["excluded"]) });
  expect(tree).toEqual({ "/docs": [{ title: "Topic landing", path: "/docs/topic" }] });
});

test("a draft page is in the dev server's nav only; its children stay listed", async () => {
  const files = {
    "app/docs/page.mdx": page("Docs"),
    "app/docs/wip/page.mdx": "---\ntitle: WIP\ndraft: true\n---\n# WIP",
    "app/docs/wip/child/page.mdx": page("Child"),
  };
  const built = await navigation(files, {}, { command: "build" });
  expect(built.tree["/docs"]).toEqual([
    { title: "Docs", path: "/docs" },
    { title: "WIP", items: [{ title: "Child", path: "/docs/wip/child" }] },
  ]);
  const dev = await navigation(files, {}, { command: "start" });
  expect(dev.tree["/docs"][1].path).toBe("/docs/wip");
});
