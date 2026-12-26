import { afterEach, describe, expect, test } from "../../esdev-plugin-afw/tests/site/harness.js";
import { makeTempDir, remove } from "runtime:fs";
import { join } from "runtime:path";

import { writeFile } from "../../esdev-plugin-afw/tests/site/fixture.js";
import "../build/index.js"; // installs the esdev build host
import { renderLlmsFullTxt, renderLlmsTxt } from "../build/llms.js";

const roots = [];

async function fixture() {
  const root = await makeTempDir({ prefix: "afw-llms-" });
  const appDir = join(root, "app");
  await writeFile(
    join(appDir, "docs", "guide", "page.mdx"),
    [
      "---",
      "title: Guide",
      "description: Learn the basics.",
      "---",
      "",
      "import { Callout } from '@opentf/afw-docs';",
      "",
      "# Guide",
      "",
      "Use AFW.",
    ].join("\n"),
  );
  await writeFile(
    join(appDir, "blog", "hello", "page.mdx"),
    ["---", "title: Hello", "description: Launch notes.", "---", "", "# Hello", "", "Post body."].join("\n"),
  );
  await writeFile(join(appDir, "docs", "[slug]", "page.mdx"), "# Dynamic");
  roots.push(root);
  return {
    appDir,
    pages: [
      join(appDir, "docs", "guide", "page.mdx"),
      join(appDir, "blog", "hello", "page.mdx"),
      join(appDir, "docs", "[slug]", "page.mdx"),
    ],
  };
}

afterEach(async () => {
  for (const root of roots.splice(0)) await remove(root, { recursive: true });
});

describe("renderLlmsTxt", () => {
  test("renders grouped absolute route links and excludes dynamic routes", async () => {
    const { appDir, pages } = await fixture();
    const txt = await renderLlmsTxt({
      appDir,
      pages,
      baseUrl: "https://example.com",
      config: { docs: { title: "Example" }, blog: { dir: "blog" } },
    });

    expect(txt).toContain("# Example");
    expect(txt).toContain("## Documentation");
    expect(txt).toContain("- [Guide](https://example.com/docs/guide): Learn the basics.");
    expect(txt).not.toContain("## Blog");
    expect(txt.split("## Optional")[1]).toContain("- [Hello](https://example.com/blog/hello): Launch notes.");
    expect(txt).toContain("[llms-full.txt](https://example.com/llms-full.txt)");
    expect(txt).not.toContain("[slug]");
  });

  test("summarizes the site with its own description, not a fixed blurb", async () => {
    const { appDir, pages } = await fixture();
    const txt = await renderLlmsTxt({
      appDir,
      pages,
      baseUrl: "https://example.com",
      config: { docs: { title: "Example" } },
      siteDescription: "Everything about Example.",
    });

    expect(txt).toContain("> Everything about Example.");
    expect(txt).not.toContain("AFW framework");
  });

  test("prefers an explicit docs.description over the resolved site description", async () => {
    const { appDir, pages } = await fixture();
    const txt = await renderLlmsTxt({
      appDir,
      pages,
      baseUrl: "https://example.com",
      config: { docs: { title: "Example", description: "Configured summary." } },
      siteDescription: "Everything about Example.",
    });

    expect(txt).toContain("> Configured summary.");
  });

  test("falls back to the home page description, then to the site title", async () => {
    const { appDir, pages } = await fixture();
    const home = join(appDir, "page.mdx");
    await writeFile(home, ["---", "title: Home", "description: The Example project.", "---", "", "# Home"].join("\n"));

    expect(
      await renderLlmsTxt({ appDir, pages: [...pages, home], baseUrl: "https://example.com", config: { docs: { title: "Example" } } }),
    ).toContain("> The Example project.");
    expect(
      await renderLlmsTxt({ appDir, pages, baseUrl: "https://example.com", config: { docs: { title: "Example" } } }),
    ).toContain("> Documentation for Example.");
  });
});

describe("renderLlmsFullTxt", () => {
  test("renders cleaned Markdown content for filesystem routes", async () => {
    const { appDir, pages } = await fixture();
    const txt = await renderLlmsFullTxt({
      appDir,
      pages,
      baseUrl: "https://example.com",
      config: { docs: { title: "Example" } },
    });

    expect(txt).toContain("# Example Full Documentation");
    expect(txt).toContain("URL: https://example.com/docs/guide");
    expect(txt).toContain("Description: Learn the basics.");
    expect(txt).toContain("# Guide");
    expect(txt).toContain("Use AFW.");
    expect(txt).not.toContain("import { Callout }");
    expect(txt).not.toContain("---");
  });

  test("the documentation comes first; blog posts are optional links, and not in the full file", async () => {
    const { appDir, pages } = await fixture();
    const news = join(appDir, "a-news", "post", "page.mdx");
    const kit = join(appDir, "ui", "button", "page.mdx");
    await writeFile(news, "---\ntitle: News\n---\n\nPost.");
    await writeFile(kit, "---\ntitle: Button\n---\n\n# Button\n\nPress it.");
    const all = [news, ...pages, kit];
    const order = (txt) => [...txt.matchAll(/https:\/\/example\.com(\/(?:docs|ui|blog|a-news)\/(?!rss|atom)\w+)/g)].map((m) => m[1]);
    for (const [dir, written, post] of [
      ["blog", ["/docs/guide", "/a-news/post", "/ui/button"], "/blog/hello"],
      ["a-news", ["/docs/guide", "/blog/hello", "/ui/button"], "/a-news/post"],
    ]) {
      const options = { appDir, pages: all, baseUrl: "https://example.com", config: { blog: { dir } } };
      const index = await renderLlmsTxt(options);
      expect(order(index)).toEqual([...written, post]);
      expect(order(index.split("## Optional")[1])).toEqual([post]);
      expect(index.match(/^## Optional$/gm).length).toBe(1);
      expect(order(await renderLlmsFullTxt(options))).toEqual(written);
    }
  });

  test("a site with only a blog keeps its posts as the content", async () => {
    const { appDir, pages } = await fixture();
    const home = join(appDir, "page.mdx");
    await writeFile(home, "---\ntitle: Home\n---\n\nWelcome.");
    const options = { appDir, pages: [home, pages[1]], baseUrl: "https://example.com", config: { blog: { dir: "blog" } } };
    const index = await renderLlmsTxt(options);
    expect(index).toContain("## Blog\n\n- [Hello]");
    expect(index.split("## Optional")[1]).not.toContain("Hello");
    expect(await renderLlmsFullTxt(options)).toContain("Post body.");
  });

  test("each page has one title, above its own sections", async () => {
    const { appDir, pages } = await fixture();
    await writeFile(pages[0], "---\ntitle: Guide\n---\n\n# Guide (`$x`)\n\nUse AFW.\n\n## Install\n\n```sh\n# a comment\n```");
    const txt = await renderLlmsFullTxt({ appDir, pages, baseUrl: "https://example.com" });
    expect(txt.match(/^# Guide/gm).length).toBe(1);
    expect(txt).toContain("# Guide\n\nURL: https://example.com/docs/guide\n\nUse AFW.\n\n## Install");
    expect(txt).not.toContain("# Guide (`$x`)");
    expect(txt).toContain("# a comment");
  });
});
