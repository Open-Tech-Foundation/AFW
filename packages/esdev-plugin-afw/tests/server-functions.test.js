import { afterAll, expect, test } from "runtime:test";
import { build } from "runtime:build";
import { makeTempDir, mkdir, remove, write } from "runtime:fs";
import { dirname, fromFileURL, join, resolve } from "runtime:path";
import { cwd } from "runtime:process";

import { serverFunctionEndpoint } from "@opentf/afw-build";
import { closeCompilers, createAfwAppPlugin } from "../index.js";

afterAll(() => closeCompilers());

// The server bundle keeps @opentf/afw external; this package does not depend on it,
// so the test points the import at the workspace copy.
const AFW_SERVER = join(dirname(fromFileURL(import.meta.url)), "../../afw/server/index.js");
const PACKAGES = join(dirname(fromFileURL(import.meta.url)), "../..");
// A bare @opentf/* specifier left in a bundle → its workspace file.
function workspaceFile(spec) {
  const table = {
    "@opentf/afw": "afw/index.js", "@opentf/afw/server": "afw/server/index.js",
    "@opentf/afw-build/document": "afw-build/document.js",
  };
  if (!table[spec]) throw new Error(`unmapped external ${spec}`);
  return join(PACKAGES, table[spec]);
}

async function fixture() {
  await mkdir(".cache", { recursive: true });
  const dir = resolve(cwd(), await makeTempDir({ dir: ".cache", prefix: "server-fns-" }));
  const app = join(dir, "app");
  await mkdir(join(app, "todos"), { recursive: true });
  await mkdir(join(app, "admin"), { recursive: true });
  await write(join(app, "todos", "todos.server.js"), `
    import { action, query } from "@opentf/afw/server";
    const SECRET = "server-only-secret-91c2";
    export const listTodos = query(async ({ prefix }, { locals }) => ({ prefix, user: locals.user, ok: SECRET.length > 0 }));
    export const addTodo = action(async ({ title }) => ({ added: title }));
    export const helper = () => SECRET;
  `);
  await write(join(app, "admin", "stats.server.js"), `
    import { query } from "@opentf/afw/server";
    export const stats = query(async () => ({ users: 3 }));
  `);
  await write(join(app, "_middleware.js"), `
    export default async function middleware(request, context, next) {
      if (new URL(request.url).pathname.startsWith("/admin")) return new Response("denied", { status: 403 });
      context.locals.user = "ada";
      return next();
    }
  `);
  await write(join(dir, "client.js"), `import { addTodo, listTodos } from "./app/todos/todos.server.js"; globalThis.fns = { addTodo, listTodos };`);
  await write(join(dir, "server.js"), `import { createHandler } from "@afw/server"; export const handle = createHandler({ fallback: () => new Response("fallback", { status: 404 }) });`);
  return { dir, app };
}

const bundleCode = async (input, platform, options) => {
  const bundle = await build({ input, platform, plugins: [createAfwAppPlugin(options)] });
  try {
    const { output } = await bundle.generate({ format: "esm" });
    return output.map((chunk) => chunk.code ?? "").join("\n");
  } finally {
    await bundle.close();
  }
};

// Import a server bundle with its @opentf/* externals pointed at the workspace.
async function loadServer(dir, name, options) {
  let code = await bundleCode(join(dir, "server.js"), "server", options);
  for (const spec of new Set([...code.matchAll(/from "(@opentf\/[^"]+)"/g)].map((m) => m[1]))) {
    code = code.replaceAll(`"${spec}"`, JSON.stringify(workspaceFile(spec)));
  }
  await write(join(dir, name), code);
  return import(join(dir, name));
}

test("a browser build gets stubs; the server answers them under the folder's middleware", async () => {
  const { dir, app } = await fixture();
  try {
    const client = await bundleCode(join(dir, "client.js"), "browser");
    const listEndpoint = serverFunctionEndpoint(app, join(app, "todos/todos.server.js"), "listTodos");
    expect(client).toContain(listEndpoint);
    expect(client).not.toContain("server-only-secret");

    const server = await bundleCode(join(dir, "server.js"), "node");
    expect(server).toContain("locals.user"); // the real module
    await write(join(dir, "server.bundle.js"), server.replaceAll('"@opentf/afw/server"', JSON.stringify(AFW_SERVER)));
    const { handle } = await import(join(dir, "server.bundle.js"));
    const origin = "http://app.test";
    const call = (path, init = {}) => handle(new Request(`${origin}${path}`, { ...init, headers: { origin, ...init.headers } }));

    const listed = await call(`${listEndpoint}?a=${encodeURIComponent('{"v":{"prefix":"t"}}')}`);
    expect((await listed.json()).v).toEqual({ prefix: "t", user: "ada", ok: true });
    const added = await call(serverFunctionEndpoint(app, join(app, "todos/todos.server.js"), "addTodo"), {
      method: "POST", headers: { "content-type": "application/json" }, body: '{"v":{"title":"x"}}',
    });
    expect((await added.json()).v).toEqual({ added: "x" });
    expect((await call(serverFunctionEndpoint(app, join(app, "admin/stats.server.js"), "stats"))).status).toBe(403);
    expect((await call(serverFunctionEndpoint(app, join(app, "todos/todos.server.js"), "helper"))).status).toBe(404);
  } finally {
    await remove(dir, { recursive: true });
  }
});

test("a server-rendered app's @afw/server renders pages, and a loader calls a server function directly", async () => {
  const { dir, app } = await fixture();
  try {
    await write(join(app, "_config.js"), 'export default { render: "server" };');
    await write(join(app, "todos", "loader.js"), `
      import { listTodos } from "./todos.server.js";
      export default async function loader({ locals }) { return listTodos({ prefix: "p" }, { locals }); }
    `);
    await write(join(app, "todos", "page.jsx"), `
      import { router } from "@opentf/afw";
      export default function Todos() { return <p id="who">{router.data?.user} {router.data?.prefix}</p>; }
    `);
    await write(join(dir, "server.js"), `
      import { createHandler, createPageRenderer } from "@afw/server";
      const shell = '<!doctype html><html><head><title>t</title></head><body><div id="app"></div></body></html>';
      export const handle = createHandler({ renderPage: createPageRenderer({ shell }), fallback: () => new Response("fallback", { status: 404 }) });
    `);
    const { handle } = await loadServer(dir, "ssr.bundle.js");
    const res = await handle(new Request("http://app.test/todos", { headers: { accept: "text/html" } }));
    expect(res.status).toBe(200);
    const html = await res.text();
    // The loader's data, from a direct call that saw the middleware's locals.
    expect(html.replace(/<!--[^>]*-->/g, "")).toContain('<p id="who">ada p</p>');
    expect(html).toContain("data-afw-hydrate");
  } finally {
    await remove(dir, { recursive: true });
  }
});

test("importing a server-only helper into a browser build fails", async () => {
  const { dir } = await fixture();
  try {
    await write(join(dir, "client.js"), `import { helper } from "./app/todos/todos.server.js"; console.log(helper);`);
    await expect(bundleCode(join(dir, "client.js"), "browser")).rejects.toThrow("helper");
  } finally {
    await remove(dir, { recursive: true });
  }
});

const RENDERING_SERVER = `
  import { createHandler, createPageRenderer } from "@afw/server";
  const shell = '<!doctype html><html><head><title>t</title></head><body><div id="app"></div></body></html>';
  export const handle = createHandler({ renderPage: createPageRenderer({ shell }) });
`;

test("the i18n option: a guard, a loader and the page answer locale URLs", async () => {
  const { dir, app } = await fixture();
  try {
    await write(join(app, "_config.js"), 'export default { render: "server" };');
    await write(join(app, "_middleware.js"), "export default (request, context, next) => next();");
    await write(join(app, "admin", "_middleware.js"), 'export default () => new Response("denied", { status: 401 });');
    await write(join(app, "admin", "page.jsx"), "export default function Admin() { return <p>secret</p>; }");
    await write(join(app, "todos", "loader.js"), "export default ({ locale }) => ({ locale });");
    await write(join(app, "todos", "page.jsx"), `
      import { router } from "@opentf/afw";
      export default function Todos() { return <p>{router.locale} {router.data?.locale}</p>; }
    `);
    await write(join(dir, "server.js"), RENDERING_SERVER);
    const { handle } = await loadServer(dir, "i18n.bundle.js", { i18n: { locales: ["en", "fr"], defaultLocale: "en" } });
    const get = (path) => handle(new Request(`http://app.test${path}`, { headers: { accept: "text/html" } }));
    for (const path of ["/admin", "/fr/admin", "/fr/admin/__data.json"]) expect((await get(path)).status).toBe(401);
    expect(await (await get("/fr/todos/__data.json")).json()).toEqual({ locale: "fr" });
    const html = (await (await get("/fr/todos")).text()).replace(/<!--[^>]*-->/g, "");
    expect(html).toContain("<p>fr fr</p>");
    expect(html).toContain('lang="fr"');
  } finally {
    await remove(dir, { recursive: true });
  }
});

test("an i18n option without locales is refused", () => {
  for (const i18n of [{}, { locales: [] }, "en"]) expect(() => createAfwAppPlugin({ i18n })).toThrow("i18n");
});

test("loaders get env and ctx, for the page and for its data; a page may import optimistic()", async () => {
  const { dir, app } = await fixture();
  try {
    await write(join(app, "_config.js"), 'export default { render: "server" };');
    await write(join(app, "todos", "loader.js"), "export default ({ env, ctx }) => ({ db: env?.DB, ctx: typeof ctx?.waitUntil });");
    await write(join(app, "todos", "page.jsx"), `
      import { optimistic, router, setQueryData } from "@opentf/afw";
      import { addTodo, listTodos } from "./todos.server.js";
      export default function Todos() {
        const add = () => optimistic(addTodo({ title: "x" }), listTodos, (todos) => todos);
        return <button onclick={add} ondblclick={() => setQueryData(listTodos, {}, [])}>{router.data?.db} {router.data?.ctx}</button>;
      }
    `);
    await write(join(dir, "server.js"), RENDERING_SERVER);
    const { handle } = await loadServer(dir, "env.bundle.js");
    const get = (path) => handle(new Request(`http://app.test${path}`), { DB: "d1" }, { waitUntil() {} });
    expect(await (await get("/todos/__data.json")).json()).toEqual({ db: "d1", ctx: "function" });
    expect((await (await get("/todos")).text()).replace(/<!--[^>]*-->/g, "")).toContain("d1 function</button>");
  } finally {
    await remove(dir, { recursive: true });
  }
});

test("browser code that imports a server-only module fails the build, and names the file", async () => {
  const { dir, app } = await fixture();
  try {
    const client = (code) => write(join(dir, "client.js"), code);
    await mkdir(join(dir, "node_modules/fakepg"), { recursive: true });
    await write(join(dir, "node_modules/fakepg/package.json"), '{"name":"fakepg","type":"module","main":"index.js"}');
    await write(join(dir, "node_modules/fakepg/index.js"), 'import net from "node:net"; export default net;');
    await mkdir(join(app, "lib"), { recursive: true });
    await write(join(app, "lib/db.js"), 'import { connect } from "runtime:db"; export const db = () => connect("x"); export const name = (u) => u.first;');
    await client('import { name } from "./app/lib/db.js"; console.log(name({}));');
    await expect(bundleCode(join(dir, "client.js"), "browser")).rejects.toThrow(/"runtime:db", imported by .*app\/lib\/db\.js/);
    // A package that needs the server, such as a database driver.
    await client('import pg from "fakepg"; console.log(pg);');
    await expect(bundleCode(join(dir, "client.js"), "browser")).rejects.toThrow(/"node:net", imported by .*fakepg\/index\.js/);
    // Fine: a guarded dynamic import, the same file in a server build, and a .server module.
    await client('export const read = () => (globalThis.process ? import("node:fs") : null); console.log(read);');
    expect(await bundleCode(join(dir, "client.js"), "browser")).toContain("node:fs");
    await client('import { name } from "./app/lib/db.js"; console.log(name({}));');
    expect(await bundleCode(join(dir, "client.js"), "server")).toContain("runtime:db");
    await write(join(app, "db.server.js"), 'import { connect } from "runtime:db"; import { query } from "@opentf/afw/server"; export const rows = query(async () => connect("x"));');
    await client('import { rows } from "./app/db.server.js"; console.log(rows);');
    expect(await bundleCode(join(dir, "client.js"), "browser")).not.toContain("runtime:db");
  } finally {
    await remove(dir, { recursive: true });
  }
});
