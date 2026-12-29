// `esdev build` of a static site: the plugin prerenders it in its `finish` step, with
// nothing else in the project. Real builds of a small app, through the workspace packages.
import { expect, test } from "runtime:test";
import { copy, exists, file, makeTempDir, mkdir, readDir, realPath, stat } from "runtime:fs";
import { dirname, fromFileURL, join } from "runtime:path";
import { env } from "runtime:process";
import { Command } from "runtime:system";

import { discard, writeFile, writeTree } from "./fixture.js";

const root = dirname(dirname(dirname(dirname(dirname(fromFileURL(import.meta.url))))));
const text = (bytes) => new TextDecoder().decode(bytes);

const APP = {
  "package.json": '{"type":"module"}',
  "index.html": '<!doctype html><html><head><title>Shell</title></head><body><div id="app"></div><script type="module" src="./entry.js"></script></body></html>',
  "entry.js": 'import { mountApp } from "@opentf/afw"; import { pages } from "@afw/routes"; mountApp({ pages, target: document.getElementById("app") });',
  "app/_config.js": 'export default { render: "static" };',
  "app/layout.jsx": "export default function Root({ children }) { return <div id=\"root\">{children}</div>; }",
  "app/page.jsx": 'export const metadata = { title: "Home" }; export default function Home() { let n = $state(1); return <h1>Home {n}</h1>; }',
  "app/docs/page.mdx": "# Docs\n\nBody text.\n",
};
const WEB = { web: { entry: "index.html", outDir: "dist" } };

async function copyPath(from, to) {
  if ((await stat(from)).isDir) {
    await mkdir(to, { recursive: true });
    for (const entry of await readDir(from)) await copyPath(join(from, entry.name), join(to, entry.name));
  } else {
    await mkdir(dirname(to), { recursive: true });
    await copy(from, to);
  }
}

/** Install the packages' published files, as a project has them. `afw-cli` is not one a site needs. */
async function install(dir) {
  const modules = join(dir, "node_modules/@opentf");
  for (const name of ["afw", "afw-build", "afw-compiler", "afw-docs", "esdev-plugin-afw"]) {
    const source = join(root, "packages", name);
    const manifest = await file(join(source, "package.json")).json();
    for (const path of ["package.json", ...manifest.files.filter((path) => !path.startsWith("!") && path !== "bin")]) {
      await copyPath(join(source, path), join(modules, name, path));
    }
  }
  for (const [owner, name] of [["afw", "serialize"], ["afw-docs", "syntax-highlighter"]]) {
    await copyPath(await realPath(join(root, "packages", owner, "node_modules/@opentf", name)), join(modules, name));
  }
}

/** Run `body` in a project with `files` added to the app; `build()` runs `esdev build` there. */
async function project({ files = {}, targets = WEB, options = {}, plugins = [] }, body) {
  await mkdir(join(root, ".cache"), { recursive: true });
  const dir = await makeTempDir({ dir: join(root, ".cache"), prefix: "static-site-" });
  try {
    await writeTree(dir, { ...APP, ...files });
    await writeFile(join(dir, "esdev.json"), JSON.stringify({ plugins: [{ module: "@opentf/esdev-plugin-afw", options: { appDir: "app", ...options } }, ...plugins], build: { targets } }));
    await install(dir);
    const build = async (...args) => {
      const out = await new Command(env.ESDEV_BIN || "esdev", {
        args: ["build", ...args], cwd: dir, inheritEnv: true, timeout: 30000,
        env: { AFWC_BIN: join(root, "target/debug/afwc") },
      }).output();
      return { ok: out.success, log: text(out.stdout) + text(out.stderr) };
    };
    await body({ dir, build, page: (path) => file(join(dir, "dist", path)).text(), has: (path) => exists(join(dir, "dist", path)) });
  } finally {
    await discard(dir);
  }
}

test("a static app is prerendered with no step, target or file of its own", async () => {
  await project({ files: { "app/404.jsx": "export default function Missing() { return <h1>Nope</h1>; }" } }, async ({ dir, build, page, has }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(log).toContain("Pre-rendered 2 page(s)");
    const home = await page("index.html");
    expect(home).toContain('data-afw-hydrate="/"');
    expect(home).toContain("Home ");
    expect(home).toMatch(/<title[^>]*>Home<\/title>/);
    expect(await page("docs/index.html")).toContain("Body text.");
    expect(await page("404.html")).toContain("Nope");
    expect(await has("robots.txt")).toBe(true);
    // The build's own work leaves nothing behind.
    const left = (await readDir(dir)).map((entry) => entry.name);
    expect(left.filter((name) => name.startsWith(".afw") || name.startsWith(".esdev-build"))).toEqual([]);
  });
});

test("loaders run at build time, and only their data is deployed", async () => {
  await project({
    files: {
      "app/page.jsx": 'import { router } from "@opentf/afw"; export default function Home() { return <h1>{router.data?.name}</h1>; }',
      "app/loader.js": 'export default async () => ({ name: "from the loader" });',
    },
  }, async ({ build, page, has }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(await page("index.html")).toContain("from the loader");
    expect(JSON.parse(await page("__data.json"))).toEqual({ name: "from the loader" });
    expect(await has("server")).toBe(false);
  });
});

test("a docs site gets its search index and LLM files, and needs site.url", async () => {
  const docs = { "afw.config.json": JSON.stringify({ site: { url: "https://example.com" }, docs: { title: "Fixture", search: { provider: "afw" } } }) };
  await project({ files: docs }, async ({ dir, build, page, has }) => {
    const first = await build();
    if (!first.ok) throw new Error(first.log);
    expect(await has("_search/manifest.json")).toBe(true);
    expect(await page("llms.txt")).toContain("https://example.com/docs");
    expect(await page("sitemap.xml")).toContain("<loc>https://example.com/docs</loc>");
    // Without the URL the build fails, and the site already deployed stays.
    await writeFile(join(dir, "afw.config.json"), JSON.stringify({ docs: { title: "Fixture" } }));
    const second = await build();
    expect(second.ok).toBe(false);
    expect(second.log).toContain("site.url is required");
    expect(await has("_search/manifest.json")).toBe(true);
  });
});

test("a page that throws fails the build and names its path", async () => {
  await project({ files: { "app/bad/page.jsx": 'export function generateMetadata() { throw new Error("no title"); } export default function Bad() { return <p>x</p>; }' } }, async ({ build, has }) => {
    const { ok, log } = await build();
    expect(ok).toBe(false);
    expect(log).toContain("/bad");
    expect(await has("index.html")).toBe(false);
  });
});

test("client pages, a server target, and `prerender: false` leave index.html as the shell", async () => {
  const shell = async ({ build, page, has }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(log.includes("Pre-rendered")).toBe(false);
    expect(await page("index.html")).toContain('<div id="app"></div>');
    expect(await has("docs/index.html")).toBe(false);
  };
  await project({ files: { "app/_config.js": 'export default { render: "client" };' } }, shell);
  await project({ options: { prerender: false } }, shell);
  await project({ files: { "server.js": 'import { createHandler } from "@afw/server"; export default { fetch: createHandler({}) };' }, targets: { ...WEB, server: { entry: "server.js", out: "out/server.js" } } }, shell);
});

test("a project that still runs its own prerender step is left to it", async () => {
  const step = 'import { write } from "runtime:fs"; import { dirname, fromFileURL, join } from "runtime:path"; await write(join(dirname(fromFileURL(import.meta.url)), "index.html"), "by the step");';
  await project({ files: { "ssg.js": step }, targets: { ...WEB, "site-ssg": { entry: "ssg.js", out: "dist/ssg.js", then: "run" } } }, async ({ build, page, has }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(await page("index.html")).toBe("by the step");
    expect(await has("docs/index.html")).toBe(false);
  });
});

test("an app with API routes but no server in this build is not prerendered, and says so", async () => {
  await project({ files: { "app/api/hello/route.js": 'export const GET = () => new Response("hi");' } }, async ({ build, page }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(log).toContain("static pages were not prerendered");
    expect(await page("index.html")).toContain('<div id="app"></div>');
  });
});

test("server functions called from a build with no server target are named", async () => {
  const files = {
    "app/_config.js": 'export default { render: "client" };',
    "app/data.server.js": 'import { query } from "@opentf/afw/server"; export const one = query(async () => 1);',
    "app/page.jsx": 'import { one } from "./data.server.js"; export default function Home() { return <button onclick={() => one()}>1</button>; }',
  };
  await project({ files }, async ({ build }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(log).toContain("server functions need a server");
    expect(log).toContain("app/data.server.js");
  });
  const server = { "server.js": 'import { createHandler } from "@afw/server"; export default { fetch: createHandler({}) };' };
  await project({ files: { ...files, ...server }, targets: { ...WEB, server: { entry: "server.js", out: "out/server.js" } } }, async ({ build }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(log.includes("server functions need a server")).toBe(false);
  });
});

test("a static app with revalidate and no server target is told that it needs one", async () => {
  const files = { "app/_config.js": 'export default { render: "static", revalidate: 60 };', "app/page.jsx": "export default function Home() { return <h1>home</h1>; }" };
  await project({ files }, async ({ build }) => {
    const { ok, log } = await build();
    if (!ok) throw new Error(log);
    expect(log).toContain("`revalidate` in a _config.js needs a server");
    expect(log).toMatch(/static \(60s\)/);
  });
});

// esdev 0.32 holds a command for a second when a plugin's modules use top-level `await`.
test("no module the plugin loads uses top-level await", async () => {
  const dirs = ["packages/esdev-plugin-afw", "packages/esdev-plugin-afw/site", "packages/afw-build", "packages/afw-cli/src", "packages/afw-docs/build", "packages/afw-docs/build/hosts"];
  for (const dir of dirs) {
    for (const entry of await readDir(join(root, dir))) {
      if (!entry.name.endsWith(".js")) continue;
      const source = await file(join(root, dir, entry.name)).text();
      expect([entry.name, /^(?:(?:export )?(?:const|let|var) [^\n]*=\s*)?await\b/m.test(source)]).toEqual([entry.name, false]);
    }
  }
});
