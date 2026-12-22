import assert from "node:assert/strict";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { build } from "vite";

import afw from "@opentf/vite-plugin-afw";
import { copyFixture } from "./helpers.mjs";

const quiet = { logLevel: "silent", configFile: false };

test("an SPA builds: compiled components, code-split routes, Markdown pages", async () => {
  const { dir, cleanup } = await copyFixture("spa");
  try {
    await build({ ...quiet, root: dir, plugins: [afw()], build: { outDir: join(dir, "dist") } });
    const assets = await readdir(join(dir, "dist", "assets"));
    const js = await Promise.all(assets.filter((f) => f.endsWith(".js")).map((f) => readFile(join(dir, "dist", "assets", f), "utf8")));
    const all = js.join("\n");
    assert.ok(assets.filter((f) => f.startsWith("page-")).length >= 2, `route chunks: ${assets}`);
    assert.match(all, /customElements\.define/);
    assert.match(all, /Rendered from/);
    assert.match(all, /toUpperCase/, "the .tsx component is compiled and its types stripped");
    assert.doesNotMatch(all, /interface BadgeProps|: string/);
    assert.doesNotMatch(all, /<button/);
    assert.doesNotMatch(all, /registerHot|import\.meta\.hot/, "release builds carry no refresh code");
    assert.match(await readFile(join(dir, "dist", "index.html"), "utf8"), /<script type="module"/);
  } finally {
    await cleanup();
  }
});

test("a compile error fails the build with the file and position", async () => {
  const { dir, cleanup } = await copyFixture("spa");
  try {
    await writeFile(join(dir, "app", "Counter.jsx"), "export default function Counter() {\n  return <button>;\n}\n");
    await assert.rejects(
      build({ ...quiet, root: dir, plugins: [afw()], build: { outDir: join(dir, "dist") } }),
      (e) => /Counter\.jsx/.test(`${e.id ?? ""} ${e.message}`),
    );
  } finally {
    await cleanup();
  }
});

test("typedRoutes writes the route types, drafts included; without it nothing is written", async () => {
  const { dir, cleanup } = await copyFixture("spa");
  const run = (options) => build({ ...quiet, root: dir, plugins: [afw(options)], build: { outDir: join(dir, "dist") } });
  try {
    await writeFile(join(dir, "app", "about", "page.md"), "---\ndraft: true\n---\n# Draft\n");
    await run();
    await assert.rejects(readFile(join(dir, "afw-routes.d.ts")), { code: "ENOENT" });
    await run({ typedRoutes: true });
    assert.match(await readFile(join(dir, "afw-routes.d.ts"), "utf8"), /"\/about": /);
    assert.throws(() => afw({ typedRoutes: "yes" }), /typedRoutes option must be a boolean/);
  } finally {
    await cleanup();
  }
});

test("a build reports links no page answers, and can fail or stay quiet", async () => {
  const { dir, cleanup } = await copyFixture("spa");
  const run = async (options) => {
    const warnings = [];
    const customLogger = { info() {}, warn: (m) => warnings.push(m), warnOnce: (m) => warnings.push(m), error() {}, clearScreen() {}, hasErrorLogged: () => false, hasWarned: false };
    await build({ configFile: false, customLogger, root: dir, plugins: [afw(options)], build: { outDir: join(dir, "dist") } });
    return warnings.join("\n");
  };
  try {
    assert.doesNotMatch(await run(), /broken link/, "the fixture's own links are sound");
    await writeFile(join(dir, "app", "about", "page.md"), "# About\n\n[home](/) and [gone][1], [logo](/logo.svg), [old](/old/x)\n\n[1]: /gone\n");
    assert.match(await run({ ignoreLinks: ["/old/*"] }), /1 broken link \(no page or API route answers\):\n {2}app\/about\/page\.md:3:15 {2}\/gone/);
    await assert.rejects(run({ brokenLinks: "error" }), /2 broken links[^]*\/old\/x/);
    assert.doesNotMatch(await run({ brokenLinks: "off" }), /broken link/);
    assert.throws(() => afw({ brokenLinks: true }), /brokenLinks option must be/);
  } finally {
    await cleanup();
  }
});

test("draft pages are left out of release routes", async () => {
  const { dir, cleanup } = await copyFixture("spa");
  try {
    await writeFile(join(dir, "app", "about", "page.md"), "---\ndraft: true\n---\n# Secret draft\n");
    await build({ ...quiet, root: dir, plugins: [afw()], build: { outDir: join(dir, "dist") } });
    const assets = await readdir(join(dir, "dist", "assets"));
    const all = (await Promise.all(assets.map((f) => readFile(join(dir, "dist", "assets", f), "utf8")))).join("\n");
    assert.doesNotMatch(all, /Secret draft/);
  } finally {
    await cleanup();
  }
});

test("unknown options fail before anything starts", () => {
  for (const mode of ["spa", "ssr", "ssg"]) assert.throws(() => afw({ mode }), /`mode` option was removed: set how pages render in app\/_config\.js/);
});
