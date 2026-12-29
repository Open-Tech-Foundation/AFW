// The bundles a build driver of its own writes: `emitApiBundle` (dist/server/api.js) and
// `emitLoaderBundle` (the prerender's loaders). Both are the generated `@afw/server` module, so
// a deployment built this way answers what a server target answers.

import { afterAll, beforeAll, describe, expect, test } from "runtime:test";
import { file, stat } from "runtime:fs";
import { dirname, fromFileURL, join, toFileURL } from "runtime:path";

import { serverFunctionEndpoint } from "@opentf/afw-build";
import { discard, tempDir, writeTree } from "./fixture.js";
import { closeCompilers, emitApiBundle, emitLoaderBundle } from "../../site/index.js";
import { runPrerender } from "../../site/prerender.js";

const repo = dirname(dirname(dirname(dirname(dirname(fromFileURL(import.meta.url))))));
const afwEntry = join(repo, "packages/afw/index.js");
const NUMERIC_ID = `export default { "~standard": { version: 1, vendor: "t", validate: ({ id }) => (/^\\d+$/.test(id) ? { value: { id: Number(id) } } : { issues: [{ message: "no" }] }) } };`;

let root, app;
beforeAll(async () => {
  root = await tempDir("server-bundle");
  app = join(root, "app");
  await writeTree(root, {
    "package.json": '{"type":"module"}',
    "app/page.jsx": "export default () => <p>home</p>;",
    "app/api/hello/route.js": "export const GET = (request, { env }) => ({ hello: env?.NAME ?? null });",
    "app/(app)/_middleware.js": 'export default () => new Response("denied", { status: 401 });',
    "app/(app)/dash/page.jsx": "export default () => <p>dash</p>;",
    "app/(app)/dash/stats.server.js": 'import { query } from "@opentf/afw/server"; export const stats = query(async () => 3);',
    "app/todos/page.jsx": "export default () => <p>todos</p>;",
    "app/todos/todos.server.js": 'import { query } from "@opentf/afw/server"; export const list = query(async () => ["a"]); export const helper = () => 1;',
    "app/items/[id]/_params.js": NUMERIC_ID,
    "app/items/[id]/page.jsx": "export default () => <p>item</p>;",
    "app/items/[id]/loader.js": "export default ({ params, env }) => ({ id: params.id, db: env?.DB });",
    "app/deep/drafts/route.js": "export const GET = () => 1;",
  });
});
afterAll(async () => {
  await closeCompilers();
  await discard(root);
});

describe("emitApiBundle", () => {
  let api;
  const call = (path, env) => api.createHandler()(new Request(`http://x${path}`, { headers: { origin: "http://x" } }), env);
  beforeAll(async () => {
    const outDir = join(root, "dist/server");
    const result = await emitApiBundle({ root, appDir: app, afwEntry, exclude: new Set(["drafts"]), outDir });
    expect(result.routes).toEqual([join(app, "api/hello/route.js")]);
    expect(result.middleware).toEqual([join(app, "(app)/_middleware.js")]);
    api = await import(toFileURL(join(outDir, "api.js")).href);
  });

  test("createHandler answers API routes, server functions and loader data", async () => {
    expect(await (await call("/api/hello", { NAME: "ada" })).json()).toEqual({ hello: "ada" });
    const list = serverFunctionEndpoint(app, join(app, "todos/todos.server.js"), "list");
    expect((await (await call(list)).json()).v).toEqual(["a"]);
    expect(await (await call("/items/7/__data.json", { DB: "d1" })).json()).toEqual({ id: 7, db: "d1" });
  });

  test("a _params schema refuses the data request", async () => {
    expect((await call("/items/x/__data.json")).status).toBe(404);
  });

  test("a route group's middleware covers the group's pages and functions, and nothing else", async () => {
    expect((await call("/dash")).status).toBe(401);
    expect((await call(serverFunctionEndpoint(app, join(app, "(app)/dash/stats.server.js"), "stats"))).status).toBe(401);
    expect((await call("/api/hello")).status).toBe(200);
  });

  test("an excluded folder is left out at any depth", async () => {
    expect((await call("/deep/drafts")).status).toBe(404);
  });

  test("the parts are still exported, and the build leaves no temporary folder", async () => {
    expect((await api.apiHandler(new Request("http://x/api/hello"))).status).toBe(200);
    expect(await api.apiRoutes(new Request("http://x/nope"))).toBe(null);
    expect(api.middleware.scopes).toEqual(["/(app)"]);
    expect(await stat(join(root, ".afw-api-build")).then(() => true, () => false)).toBe(false);
  });
});

test("an app with nothing to serve emits nothing; server functions alone are enough", async () => {
  const dir = await tempDir("server-bundle-empty");
  try {
    await writeTree(dir, { "package.json": '{"type":"module"}', "app/page.jsx": "export default () => <p>home</p>;" });
    const options = { root: dir, appDir: join(dir, "app"), afwEntry, outDir: join(dir, "out") };
    expect(await emitApiBundle(options)).toBe(null);
    expect(await emitLoaderBundle(options)).toBe(null);
    await writeTree(dir, { "app/a.server.js": 'import { query } from "@opentf/afw/server"; export const one = query(async () => 1);' });
    expect(await emitApiBundle(options)).toEqual({ routes: [], middleware: [] });
  } finally {
    await discard(dir);
  }
});

test("the prerender's loaders check params, and never load API routes or middleware", async () => {
  const dir = await tempDir("loader-bundle");
  try {
    await writeTree(dir, {
      "package.json": '{"type":"module"}',
      "app/api/route.js": 'globalThis.__routeLoaded = true; export const GET = () => 1;',
      "app/_middleware.js": 'globalThis.__routeLoaded = true; export default (r, c, next) => next();',
      "app/items/[id]/_params.js": NUMERIC_ID,
      "app/items/[id]/page.jsx": `export const getStaticPaths = () => [{ params: { id: "7" } }];
        export default function Item({ params }) { return <p>{typeof params.id}</p>; }`,
      "app/items/[id]/loader.js": "export default ({ params }) => ({ id: params.id });",
    });
    const appDir = join(dir, "app");
    await emitLoaderBundle({ root: dir, appDir, afwEntry, outDir: join(dir, "out") });
    const { loaders } = await import(toFileURL(join(dir, "out/loaders.js")).href);
    expect(globalThis.__routeLoaded).toBe(undefined);
    expect(loaders.match("/items/7").params).toEqual({ id: 7 });
    expect(loaders.match("/items/x").refused).toBe(true);
    // The page itself gets the checked param too, as it does in the browser.
    const outDir = join(dir, "dist");
    const result = await runPrerender({
      root: dir, appDir, pages: [join(appDir, "items/[id]/page.jsx")], afwEntry, afwc: join(repo, "target/debug/afwc"), loaders, outDir,
      shellHtml: '<html><head></head><body><div id="app"></div></body></html>', baseUrl: "https://example.com",
    });
    expect(result.failed).toEqual([]);
    expect((await file(join(outDir, "items/7/index.html")).text()).replace(/<!--[^>]*-->/g, "")).toContain("<p>number</p>");
  } finally {
    await discard(dir);
  }
});
