// Real-browser check of server functions in the esdev workflow (`tsr test-e2e-esdev-fns`),
// plus `PUBLIC_*` env vars rendered on the server and hydrated in the browser,
// per-route render policies (a static page and a client section, from `_config.js`), and
// `esdev start` adopting its server-rendered pages with component refresh on top:
// an installed-style project whose server target is the generated `@afw/server`
// (pages rendered on the server, app/_config.js), run by `esdev start` and driven in headless Chrome, then built with
// `esdev build` and run as a production server.
//
//   esdev scripts/verify-server-functions.mjs
import { Command } from "runtime:system";
import { copy, file, makeTempDir, mkdir, readDir, realPath, remove, stat, write } from "runtime:fs";
import { arch, cwd, env, platform } from "runtime:process";

const root = cwd(), children = [], logs = [], errors = [];
const cache = `${root}/.cache`;
await mkdir(cache, { recursive: true });
const project = await makeTempDir({ dir: cache, prefix: "fns-fixture-" });

async function copyPath(from, to) {
  if ((await stat(from)).isDir) {
    await mkdir(to, { recursive: true });
    for (const entry of await readDir(from)) await copyPath(`${from}/${entry.name}`, `${to}/${entry.name}`);
  } else { await mkdir(to.slice(0, to.lastIndexOf("/")), { recursive: true }); await copy(from, to); }
}
// Published package files only, as an install lays them out.
for (const name of ["afw", "afw-build", "esdev-plugin-afw", "afw-compiler"]) {
  const source = `${root}/packages/${name}`;
  const manifest = await file(`${source}/package.json`).json();
  for (const path of ["package.json", ...manifest.files.filter((p) => !p.startsWith("!") && p !== "bin")]) {
    await copyPath(`${source}/${path}`, `${project}/node_modules/@opentf/${name}/${path}`);
  }
}
for (const dep of Object.keys((await file(`${root}/packages/afw/package.json`).json()).dependencies ?? {})) {
  await copyPath(await realPath(`${root}/packages/afw/node_modules/${dep}`), `${project}/node_modules/${dep}`);
}
const os = { linux: "linux", macos: "darwin", windows: "win32" }[platform];
const cpu = { x86_64: "x64", aarch64: "arm64" }[arch];
const binary = platform === "windows" ? "afwc.exe" : "afwc";
await copyPath(`${root}/target/debug/${binary}`, `${project}/node_modules/@opentf/afw-compiler/bin/${os}-${cpu}/${binary}`);

const appPort = 25000 + Math.floor(Math.random() * 10000);
await write(`${project}/package.json`, JSON.stringify({ private: true, type: "module" }));
await write(`${project}/esdev.json`, JSON.stringify({
  plugins: [{ module: "@opentf/esdev-plugin-afw" }],
  build: { targets: {
    web: { entry: "index.html", outDir: "dist" },
    server: { entry: "server.js", out: "dist/server.js" },
  } },
  dev: { servers: { server: { port: appPort } } },
}));
await write(`${project}/index.html`, '<!doctype html><html><head><title>fns</title></head><body><div id="app"></div><script type="module" src="./entry.js"></script></body></html>');
await write(`${project}/entry.js`, 'import { mountApp } from "@opentf/afw"; import { loaderRoutes, pages } from "@afw/routes"; mountApp({ pages, loaders: loaderRoutes, target: document.getElementById("app") });');
// The whole server: the generated handler, the built assets and the shell.
await write(`${project}/server.js`, `import { serve } from "runtime:http";
import { file } from "runtime:fs";
import { env } from "runtime:process";
import { createHandler, createPageRenderer } from "@afw/server";

// Beside this bundle: dist/ in production, .dev/dist/ under esdev start.
const outDir = new URL("./", import.meta.url);
const TYPES = { js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", map: "application/json" };
async function files(request) {
  const { pathname } = new URL(request.url);
  if (pathname === "/" || pathname.endsWith(".html")) return null;
  const asset = file(new URL("." + pathname, outDir));
  if (!(await asset.exists())) return null;
  return new Response(asset.stream(), { headers: { "content-type": TYPES[pathname.split(".").pop()] ?? "application/octet-stream" } });
}
const shell = await file(new URL("./index.html", outDir)).text();
const handle = createHandler({ files, renderPage: createPageRenderer({ shell }), fallback: () => new Response("Not found", { status: 404 }) });
const server = serve({ hostname: "127.0.0.1", port: Number(env.PORT ?? "${appPort}"), maxRequestBodySize: Number(env.MAX_BODY_BYTES ?? 10 * 1024 * 1024) }, handle);
console.log("listening on http://127.0.0.1:" + (await server.addr).port);
`);
await mkdir(`${project}/app/todos`, { recursive: true });
await mkdir(`${project}/app/api/size`, { recursive: true });
await write(`${project}/app/api/size/route.js`, "export const POST = async (request) => ({ size: (await request.text()).length });");
await write(`${project}/app/_config.js`, 'export default { render: "server" };\n');
await mkdir(`${project}/app/news`, { recursive: true });
await write(`${project}/app/news/_config.js`, `export default { render: "server", revalidate: 600 };
`);
await write(`${project}/app/news/news.server.js`, `import { action } from "@opentf/afw/server";
import { revalidatePath } from "@opentf/afw/server";
let n = 0;
export const count = () => ++n;
export const refreshNews = action(async () => { revalidatePath("/news"); return true; });
`);
await write(`${project}/app/news/loader.js`, `import { count } from "./news.server.js";
export default () => ({ n: count() });
`);
await write(`${project}/app/news/page.jsx`, `import { invalidate, router } from "@opentf/afw";
import { refreshNews } from "./news.server.js";
export default function News() { return <button id="news" onclick={async () => { await refreshNews(); await invalidate(); }}>news {router.data?.n}</button>; }
`);
// cors(): `localhost` and `127.0.0.1` are two origins (and two sites) for one server.
await mkdir(`${project}/app/api/shared`, { recursive: true });
await write(`${project}/app/api/shared/_middleware.js`, `import { cors } from "@opentf/afw/server";
export default cors({ origin: (origin) => new URL(origin).hostname === "localhost", credentials: true, exposeHeaders: ["x-total"] });
`);
await write(`${project}/app/api/shared/route.js`, `export const PUT = async (request) => Response.json(await request.json(), { headers: { "x-total": "7" } });
`);
await write(`${project}/app/_middleware.js`, `export default async function middleware(request, context, next) {
  context.locals.user = "ada";
  return next();
}`);
await write(`${project}/app/page.jsx`, 'export default function Home() { return <h1 id="home">Home</h1>; }');
await write(`${project}/app/todos/todos.server.js`, `import { action, query } from "@opentf/afw/server";
const todos = ["write the server functions", "test them on esdev"];
export const listTodos = query(async (_, { locals }) => ({ todos, user: locals.user, version: "A" }));
export const addTodo = action(async ({ title } = {}, { locals }) => {
  if (!title) throw new Response(null, { status: 400 });
  todos.push(title);
  return { todos, user: locals.user };
});
let hitCount = 0;
export const hits = query(async () => ({ n: ++hitCount }));
export const countTodos = query(async () => todos.length);
export const addCounted = action(async ({ title }, { refresh }) => {
  todos.push(title);
  refresh(countTodos);
  return true;
});
export const SECRET = "server-only-secret-5d1e";`);
await write(`${project}/app/todos/loader.js`, `import { listTodos } from "./todos.server.js";
export default async function loader({ locals }) { return listTodos(undefined, { locals }); }`);
await write(`${project}/app/todos/page.jsx`, `import { resource, router } from "@opentf/afw";
import { addCounted, addTodo, countTodos, hits, listTodos } from "./todos.server.js";

export default function Todos() {
  const count = resource(countTodos);
  const live = resource(listTodos);
  if (typeof window !== "undefined") window.__count = () => count.data;
  let added = $state(null);
  const todos = $derived(added ?? router.data?.todos ?? []);
  if (typeof window !== "undefined") window.__fns = { addCounted, addTodo, hits, listTodos };
  return (
    <section>
      <p id="user">{router.data?.user}</p>
      <p id="version">{live.data?.version}</p>
      <p id="loader-from">{router.data?.from ?? "loader"}</p>
      <ul id="list">{todos.map((todo) => <li>{todo}</li>)}</ul>
      <button id="add" onclick={async () => { added = (await addTodo({ title: "ship it" })).todos; }}>Add</button>
    </section>
  );
}`);

// PUBLIC_* env: compiled into the server render and the client alike; the secret
// beside it in .env reaches neither.
await write(`${project}/.env`, "PUBLIC_GREETING=hello-from-env\nSECRET_TOKEN=do-not-ship-me\n");
await mkdir(`${project}/app/env`, { recursive: true });
await write(`${project}/app/env/EnvGreeting.jsx`, `export default function EnvGreeting() {
  let clicks = $state(0);
  return <button id="env-greeting" onclick={() => clicks++}>{import.meta.env.PUBLIC_GREETING} {clicks}</button>;
}`);
await write(`${project}/app/env/page.jsx`, `import EnvGreeting from "./EnvGreeting.jsx";
export default function EnvPage() {
  return <div><EnvGreeting /><p id="env-mode">{import.meta.env.MODE}</p><p id="env-secret">[{import.meta.env.SECRET_TOKEN ?? "none"}]</p></div>;
}`);

// The app renders on the server; per-route policies add a static page, and a client section whose page
// reads `window` as it loads, so the server must never import it.
await mkdir(`${project}/app/about`, { recursive: true });
await write(`${project}/app/about/_config.js`, 'export default { render: "static" };\n');
await write(`${project}/app/about/page.jsx`, 'export default function About() { return <h1 id="about">About</h1>; }');
await mkdir(`${project}/app/dashboard`, { recursive: true });
await write(`${project}/app/dashboard/_config.js`, 'export default { render: "client" };\n');
await write(`${project}/app/dashboard/loader.js`, "export default function loader() { return { visits: 42 }; }");
await write(`${project}/app/dashboard/page.jsx`, `import { router } from "@opentf/afw";
const wide = window.innerWidth > 0 ? "yes" : "no";
export default function Dashboard() { return <p id="dash" data-wide={wide}>visits {router.data?.visits}</p>; }`);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function launch(args, options = {}) {
  const child = await new Command(args[0], { args: args.slice(1), cwd: project, inheritEnv: true, stdout: "piped", stderr: "piped", ...options }).spawn();
  children.push(child);
  logs.push(Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]));
  return child;
}
async function ready(url) {
  for (let i = 0; i < 300; i++) {
    try { const response = await fetch(url); if (response.ok) return response; } catch {}
    await delay(100);
  }
  throw Error(`Server unavailable: ${url}`);
}
function assert(value, label) { if (!value) throw Error(label); console.log(`PASS ${label}`); }
const stopAll = async () => { for (const child of children.splice(0).reverse()) { try { child.kill(); await child.status; } catch {} } };

const profile = await makeTempDir({ dir: cache, prefix: "fns-chrome-" });
let ws, passed = false;
try {
  const chromePort = appPort + 3;
  await launch([env.CHROMIUM_BIN || env.CHROME_BIN || "/usr/bin/chromium", "--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${profile}`, `--remote-debugging-port=${chromePort}`, "about:blank"]);
  const targets = await (await ready(`http://127.0.0.1:${chromePort}/json`)).json();
  ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map();
  ws.onmessage = (event) => {
    const m = JSON.parse(event.data);
    if (pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(Error(m.error.message)) : resolve(m.result); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result.value; };
  async function until(expression) { for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return true; await delay(100); } throw Error(`Browser timeout: ${expression}; browser errors: ${JSON.stringify(errors)}`); }
  await send("Runtime.enable");
  await send("Page.enable");

  // ------------------------------------------------------------------ esdev start
  const devServer = await launch(["esdev", "start", `--port=${appPort}`]);
  const origin = `http://127.0.0.1:${appPort}`;
  await ready(origin);
  const ssr = await (await fetch(`${origin}/todos`, { headers: { accept: "text/html" } })).text();
  assert(ssr.includes("write the server functions") && /id="user"[^>]*>(?:<!--[^>]*-->)*ada/.test(ssr), "the page is server-rendered with its loader's direct server function call");
  // The dev client is the hydrate target with component refresh, so dev pages are marked
  // for adoption as in production.
  assert(ssr.includes('data-afw-hydrate="/todos"'), "the dev server marks pages for hydration");
  const stub = await (await fetch(`${origin}/app/todos/todos.server.js`)).text().catch(() => "");
  assert(!stub.includes("server-only-secret"), "the server module's source is never served");

  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__doc = crypto.randomUUID();
    window.__removed = [];
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.removedNodes) {
        if (n.nodeType === 1 && r.target.closest?.("#app")) window.__removed.push(n.outerHTML.slice(0, 60));
      }
    }).observe(document, { childList: true, subtree: true });` });
  await send("Page.navigate", { url: `${origin}/todos` });
  await until("document.querySelectorAll('#list li').length === 2 && !!window.__fns");
  const doc = await evaluate("window.__doc");
  await evaluate("document.getElementById('add').click()");
  await until("[...document.querySelectorAll('#list li')].some((li) => li.textContent === 'ship it')");
  assert(true, "a click calls the action through its stub and the list updates");
  assert((await evaluate("window.__fns.listTodos().then((r) => r.user + ' ' + r.todos.length)")) === "ada 3", "a query sees the middleware's locals and the action's write");
  assert((await evaluate("window.__fns.addTodo({}).catch((e) => e.name + ' ' + e.status)")) === "ServerFunctionError 400", "a refused call rejects with ServerFunctionError and its status");
  assert((await evaluate("Promise.all([window.__fns.hits(), window.__fns.hits()]).then(([a, b]) => a.n + ' ' + b.n)")) === "1 1", "identical query calls in flight share one request");
  assert((await evaluate("window.__fns.hits().then((r) => r.n)")) === 2, "a later query call makes a new request");
  await until("typeof window.__count?.() === 'number'");
  const singleFlight = await evaluate(`(async () => {
    const fnRequests = () => performance.getEntriesByType("resource").filter((e) => e.name.includes("/__fn/")).length;
    const requests = fnRequests();
    await window.__fns.addCounted({ title: "counted" });
    await new Promise((r) => setTimeout(r, 300));
    const sent = fnRequests() - requests;
    const total = (await window.__fns.listTodos()).todos.length;
    return [window.__count() === total, sent].join(" ");
  })()`);
  assert(singleFlight === "true 1", `an action's refresh() updates the shown query in its own response, one request (got ${singleFlight})`);
  const source = `${project}/app/todos/todos.server.js`;
  await write(source, (await file(source).text()).replace('version: "A"', 'version: "B"'));
  // The restart leaves a brief gap with no server: a call that lands in it is "not yet".
  await until("window.__fns?.listTodos().then((r) => r.version === 'B', () => false)");
  assert(true, "an edited server function answers after the restart");
  assert((await evaluate("window.__doc")) === doc, "the server function edit does not reload the page");
  // A loader is server-only: the page loads nothing from it, so esdev 0.28 leaves the page
  // alone and sends esdev:server-update, and the page refetches its loader data in place.
  const loaderFile = `${project}/app/todos/loader.js`;
  await write(loaderFile, (await file(loaderFile).text()).replace("return listTodos(undefined, { locals });", 'return { ...(await listTodos(undefined, { locals })), from: "edited" };'));
  await until("document.getElementById('loader-from')?.textContent === 'edited'");
  assert(true, "a loader edit refetches the page's loader data in place (esdev:server-update)");
  assert((await evaluate("window.__doc")) === doc, "the loader edit does not reload the page");
  const plain = async (url) => (await (await fetch(url, { headers: { accept: "text/html" } })).text()).replace(/<!--[\s\S]*?-->/g, "");
  const envDev = await plain(`${origin}/env`);
  assert(envDev.includes(">hello-from-env 0</button>") && envDev.includes(">development</p>") && envDev.includes("[none]") && !envDev.includes("do-not-ship-me"), "esdev start renders PUBLIC_* and MODE on the server, and no other variable");
  await send("Page.navigate", { url: `${origin}/env` });
  await until("document.readyState === 'complete' && document.getElementById('env-greeting')?.textContent === 'hello-from-env 0'");
  await delay(300);
  await evaluate("document.getElementById('env-greeting').click()");
  await until("document.getElementById('env-greeting').textContent === 'hello-from-env 1'");
  assert(true, "the browser component reads PUBLIC_* under esdev start");
  assert((await evaluate("JSON.stringify(window.__removed)")) === "[]", "esdev start's client adopts the server-rendered page");
  // Refresh on adopted views: a component edit and a page edit keep their state.
  const envDoc = await evaluate("window.__doc");
  const greeting = `${project}/app/env/EnvGreeting.jsx`;
  await write(greeting, (await file(greeting).text()).replace("{clicks}</button>", "clicks {clicks}</button>"));
  await until("document.getElementById('env-greeting').textContent === 'hello-from-env clicks 1'");
  assert((await evaluate("window.__doc")) === envDoc, "an adopted component's edit refreshes in place, keeping its state");
  const envPage = `${project}/app/env/page.jsx`;
  await write(envPage, (await file(envPage).text()).replace('<p id="env-mode">', '<p id="env-mode" data-edited="yes">'));
  await until("document.getElementById('env-mode')?.dataset.edited === 'yes'");
  assert((await evaluate("window.__doc")) === envDoc && (await evaluate("document.getElementById('env-greeting').textContent")) === "hello-from-env clicks 1",
    "an adopted page's edit refreshes in place, keeping its components' state");
  const failures = errors.filter((e) => e && !e.includes("favicon") && !e.includes("400"));
  assert(failures.length === 0, "no browser errors: " + JSON.stringify(failures));
  // Per-route policies under esdev start.
  const policy = async (base) => {
    const about = await fetch(`${base}/about`, { headers: { accept: "text/html" } });
    assert(about.headers.get("x-afw-render") === "static", `${base}: the static page says so`);
    const dash = await fetch(`${base}/dashboard`, { headers: { accept: "text/html" } });
    const dashHtml = await dash.text();
    assert(dash.headers.get("x-afw-render") === "client" && !dashHtml.includes("visits ") && dashHtml.includes('{"visits":42}'),
      `${base}: a client route sends its loader data and no page HTML`);
    await send("Page.navigate", { url: `${base}/dashboard` });
    await until("document.getElementById('dash')?.textContent === 'visits 42' && document.getElementById('dash').dataset.wide === 'yes'");
    assert(true, `${base}: the client page renders in the browser, with its browser-only code`);
  };
  await policy(origin);
  // Stop the dev server only; the browser stays for the production checks.
  try { devServer.kill(); await devServer.status; } catch {}

  // ------------------------------------------------------------------ production
  const built = await new Command("esdev", { args: ["build"], cwd: project, inheritEnv: true, stdout: "piped", stderr: "piped" }).output();
  assert(built.success, "esdev build succeeds: " + new TextDecoder().decode(built.stderr).slice(-400));
  const assets = `${project}/dist/assets`;
  let client = "";
  for (const entry of await readDir(assets)) if (entry.name.endsWith(".js")) client += await file(`${assets}/${entry.name}`).text();
  assert(!client.includes("server-only-secret"), "the client bundle has none of the server module");
  const endpoint = client.match(/\/todos\/__fn\/[0-9a-f]{16}/g);
  assert(endpoint?.length >= 1, "the client bundle calls the endpoints");
  const prodPort = appPort + 7;
  await launch(["esdev", "dist/server.js"], { env: { PORT: String(prodPort), MAX_BODY_BYTES: "65536" } });
  const prod = `http://127.0.0.1:${prodPort}`;
  await ready(`${prod}/`);
  const prodHtml = await (await fetch(`${prod}/todos`, { headers: { accept: "text/html" } })).text();
  assert(prodHtml.includes("test them on esdev"), "the built server renders the page");
  assert(prodHtml.includes("data-afw-hydrate"), "the built server marks the page for hydration");
  let answered = 0;
  for (const path of new Set(endpoint)) {
    const res = await fetch(`${prod}${path}`, { method: "POST", headers: { origin: prod, "content-type": "application/json" }, body: '{"v":{"title":"from prod"}}' });
    if (res.status === 200 && (await res.json()).v.user === "ada") answered++;
  }
  assert(answered >= 1, "the built server answers its server functions under the middleware");
  // The server's body limit: refused before the app runs when the size is declared, and
  // answered 413 (not 500) by the API handler when a streamed body turns out too large.
  const upload = (body, init) => fetch(`${prod}/api/size`, { method: "POST", body, ...init });
  const streamed = (size) => new ReadableStream({
    async start(controller) {
      for (let sent = 0; sent < size; sent += 16384) { controller.enqueue(new Uint8Array(16384)); await delay(1); }
      controller.close();
    },
  });
  assert((await (await upload("x".repeat(65536))).json()).size === 65536, "an API route reads a body at the limit");
  assert((await upload("x".repeat(65537))).status === 413, "a declared body over the limit is a 413");
  assert((await (await upload(streamed(32768), { duplex: "half" })).json()).size === 32768, "a streamed body within the limit is read");
  assert((await upload(streamed(131072), { duplex: "half" })).status === 413, "a streamed body over the limit is a 413");
  // This server keeps its bundle beside the assets and maps paths to files itself, as the
  // starter did before 0.11: the generated handler still keeps it inside its public files.
  await write(`${project}/private.txt`, "outside-dist");
  for (const path of ["/..%2fprivate.txt", "/..%2fserver.js", "/server.js", "//server.js", "/%73erver.js"]) {
    const res = await fetch(prod + path);
    const body = await res.text();
    assert(res.status === 404 && !body.includes("outside-dist") && !body.includes("runtime:http"), `${path} names no public file`);
  }
  assert(client.includes("hello-from-env") && !client.includes("do-not-ship-me"), "the client bundle carries PUBLIC_* and no other variable");
  // The dev section above edited the greeting, so production renders the edited text.
  const envProd = (await (await fetch(`${prod}/env`, { headers: { accept: "text/html" } })).text()).replace(/<!--[\s\S]*?-->/g, "");
  assert(envProd.includes(">hello-from-env clicks 0</button>") && envProd.includes(">production</p>") && envProd.includes("[none]"), "the built server renders PUBLIC_* and MODE");
  assert(!(await file(`${project}/dist/server.js`).text()).includes("do-not-ship-me"), "the server bundle has no non-public variable compiled in");
  await send("Page.navigate", { url: `${prod}/env` });
  await until("document.readyState === 'complete' && document.getElementById('env-greeting')?.textContent === 'hello-from-env clicks 0'");
  await delay(300);
  await evaluate("document.getElementById('env-greeting').click()");
  await until("document.getElementById('env-greeting').textContent === 'hello-from-env clicks 1'");
  assert(true, "the hydrated component keeps the PUBLIC_ value in production");
  assert(!(await file(`${project}/dist/server.js`).text()).includes("window.innerWidth"), "the server bundle has no client page");
  await policy(prod);
  // `revalidate`: a load, an in-app navigation and a reload show one render, until an action refreshes it.
  const news = "document.getElementById('news')?.textContent";
  await send("Page.navigate", { url: `${prod}/news` });
  await until(`document.readyState === 'complete' && ${news} === 'news 1'`);
  await evaluate("document.querySelector('#app').dataset.kept = 'yes'");
  assert(await until("history.pushState({}, '', '/about'), dispatchEvent(new PopStateEvent('popstate')), true"), "revalidate: a cached page opens");
  await until("document.getElementById('news') === null");
  await evaluate("history.back()");
  assert(await until(`${news} === 'news 1'`), "revalidate: in-app navigation shows the cached render");
  await delay(200);
  await evaluate("document.getElementById('news').click()");
  assert(await until(`${news} === 'news 2'`), "revalidate: an action that calls revalidatePath() refreshes the page in place");
  await send("Page.navigate", { url: `${prod}/news?` });
  assert(await until(`document.readyState === 'complete' && ${news} === 'news 2'`), "revalidate: a reload shows the same render");
  const putTo = (url) => `fetch("${url}", { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: '{"n":1}' }).then(async (r) => [(await r.json()).n, r.headers.get("x-total")].join(), (e) => e.name)`;
  const other = prod.replace("127.0.0.1", "localhost");
  await send("Page.navigate", { url: `${other}/about` });
  await until("location.hostname === 'localhost' && document.readyState === 'complete'");
  assert((await evaluate(putTo(`${prod}/api/shared`))) === "1,7", "cors(): an allowed origin sends JSON with credentials and reads an exposed header");
  await send("Page.navigate", { url: `${prod}/about` });
  await until("location.hostname === '127.0.0.1' && document.readyState === 'complete'");
  assert((await evaluate(putTo(`${other}/api/shared`))) === "TypeError", "cors(): the browser blocks an origin that is not allowed");
  passed = true;
} finally {
  ws?.close();
  await stopAll();
  const output = await Promise.all(logs);
  if (!passed || env.FNS_VERBOSE) for (const [out, err] of output) if (out || err) console.log("OUTPUT", out, err);
  await remove(project, { recursive: true });
  for (let retry = 0; retry < 5; retry++) { try { await remove(profile, { recursive: true }); break; } catch { await delay(100); } }
}
