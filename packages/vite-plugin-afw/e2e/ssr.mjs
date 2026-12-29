// Real-browser check of server-rendered pages in the Vite workflow (`tsr test-e2e-vite`):
// build the full-stack fixture rendered on the server (app/_config.js), start the built Node server, and in
// headless Chrome confirm the client adopts the server's DOM instead of rebuilding it,
// then stays interactive and navigates on the client.
//
// Run with Node: `node packages/vite-plugin-afw/e2e/ssr.mjs`.

import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { createBuilder } from "vite";

import afw from "@opentf/vite-plugin-afw";
import { copyFixture } from "../node-tests/helpers.mjs";

const chrome = process.env.CHROME_BIN || process.env.CHROMIUM_BIN || "/usr/bin/chromium";
const results = [];
function check(ok, label) {
  results.push([ok, label]);
  console.log(`${ok ? "PASS" : "FAIL"} ${label}`);
}

// Recorded before any page script runs: nodes removed from the server-rendered #app.
// Adoption keeps every server node; a client rebuild would remove them.
const WATCH_ADOPTION = `
  window.__removed = [];
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.removedNodes) {
      if (n.nodeType === 1 && r.target.closest?.("#app")) window.__removed.push(n.outerHTML.slice(0, 60));
    }
  }).observe(document, { childList: true, subtree: true });
`;

const { dir, cleanup } = await copyFixture("fullstack");
const profile = await mkdtemp(join(tmpdir(), "afw-vite-ssr-chrome-"));
let server, browser, ws;
try {
  // A <Pending> page: the server renders its fallback, the client adopts it, then reveals.
  await mkdir(join(dir, "app/pending"), { recursive: true });
  await writeFile(join(dir, "app/pending/page.jsx"), `import { Pending, resource } from "@opentf/afw";
export default function PendingPage() {
  const status = resource(() => new Promise((resolve) => setTimeout(() => resolve("ready"), 400)));
  return (
    <Pending fallback={<p id="skeleton">Loading…</p>}>
      <p id="status">{status.data}</p>
    </Pending>
  );
}
`);
  // loading.jsx / error.jsx: a loader that fails, one that is slow, and links to both.
  const page = async (path, source) => {
    await mkdir(join(dir, "app", path, ".."), { recursive: true });
    await writeFile(join(dir, "app", path), source);
  };
  await page("broken/loader.js", `export default function loader() { throw new Error("db password is hunter2"); }\n`);
  await page("broken/page.jsx", `export default function Broken() { return <p id="broken-page">never</p>; }\n`);
  await page("broken/error.jsx", `export default function BrokenError({ error, retry }) {
  return <p id="route-error" data-status={error.status} onclick={retry}>{error.message}</p>;
}
`);
  await page("slow/loader.js", `export default async function loader() { await new Promise((r) => setTimeout(r, 900)); return { ok: "loaded" }; }\n`);
  await page("slow/loading.jsx", `export default function SlowLoading() { return <p id="slow-loading">Loading slow…</p>; }\n`);
  await page("slow/page.jsx", `import { router } from "@opentf/afw";
export default function Slow() { return <p id="slow-page">{router.data?.ok}</p>; }
`);
  await page("links/page.jsx", `import { Link } from "@opentf/afw";
export default function Links() { return <nav><Link href="/slow">slow</Link> <Link href="/broken">broken</Link> <Link href="/notes/missing">missing note</Link> <Link href="/notes/hello">note</Link></nav>; }
`);
  // Function props on server-rendered components: a callback and a render prop.
  await page("props/Parts.jsx", `export function Press({ onPress, label }) { return <button id="press" onclick={onPress}>{label}</button>; }
export function Each({ items, render }) { return <div id="each">{items.map((x) => render(x))}</div>; }
`);
  await page("props/page.jsx", `import { Press, Each } from "./Parts.jsx";
export default function PropsPage() { let n = $state(0); return <div><Press label="press" onPress={() => n++} /><p id="presses">{n}</p><Each items={["a", "b"]} render={(x) => <b>{x}</b>} /></div>; }
`);
  // notFound() from a loader under a nested layout, and the app's 404 page.
  await page("404.jsx", `export default function NotFound() { return <p id="not-found">no such page</p>; }\n`);
  await page("notes/layout.jsx", `export default function Notes({ children }) { return <section id="notes-shell">{children}</section>; }\n`);
  await page("notes/[slug]/loader.js", `import { notFound } from "@opentf/afw/server";
export default function loader({ params }) { if (params.slug !== "hello") notFound(); return { title: "Hello note" }; }
`);
  await page("notes/[slug]/page.jsx", `import { router } from "@opentf/afw";
export default function Note() { return <p id="note-page">{router.data?.title}</p>; }
`);
  // Layout loaders: one feeding a shell and two pages (one without a loader of its own),
  // and one that fails under an error.jsx above it.
  await page("shell/layout.jsx", `import { Link, router } from "@opentf/afw";
export default function Shell({ children }) {
  return <div><aside id="shell-user">{router.data?.user}</aside><Link href="/shell/settings">settings</Link>{children}</div>;
}
`);
  await page("shell/layout.loader.js", `export default function loader() { return { user: "ada", plan: "pro" }; }\n`);
  await page("shell/page.jsx", `import { router } from "@opentf/afw";
export default function ShellHome() { return <p id="shell-page">{router.data?.page} {router.data?.plan}</p>; }
`);
  await page("shell/loader.js", `export default function loader() { return { page: "home" }; }\n`);
  await page("shell/settings/page.jsx", `import { router } from "@opentf/afw";
export default function Settings() { return <p id="settings-page">settings for {router.data?.user}</p>; }
`);
  await page("team/error.jsx", `export default function TeamError({ error }) { return <p id="team-error">{error.message}</p>; }\n`);
  await page("team/x/layout.jsx", `export default function X({ children }) { return <div id="x-shell">{children}</div>; }\n`);
  await page("team/x/layout.loader.js", `export default function loader() { throw new Error("team service down"); }\n`);
  await page("team/x/page.jsx", `export default function XPage() { return <p id="x-page">never</p>; }\n`);
  // Route groups and optional segments: a (shop) group with its own layout and
  // middleware, a [[lang]] page and a [[...filters]] page.
  await page("(shop)/layout.jsx", `import { Link } from "@opentf/afw";
export default function ShopShell({ children }) { return <div id="shop-shell"><Link href="/cart">cart</Link>{children}</div>; }
`);
  await page("(shop)/_middleware.js", `export default async function middleware(request, context, next) {
  const response = await next();
  const headers = new Headers(response.headers);
  headers.set("x-group", "shop");
  return new Response(response.body, { status: response.status, headers });
}
`);
  await page("(shop)/catalog/page.jsx", `export default function Catalog() { return <p id="catalog">catalog</p>; }\n`);
  await page("(shop)/cart/page.jsx", `export default function Cart() { return <p id="cart">cart</p>; }\n`);
  await page("[[lang]]/guide/page.jsx", `export default function Guide({ params }) { return <p id="guide">guide {params.lang ?? "en"}</p>; }\n`);
  // A lazy component: shown on demand, inline when server-rendered.
  await page("lazy/LazyMap.jsx", `export default function LazyMap({ city }) { return <p id="lazy-map">map of {city}</p>; }\n`);
  await page("lazy/page.jsx", `import { Pending } from "@opentf/afw";
const LazyMap = () => import("./LazyMap.jsx");
const Inline = () => import("./LazyMap.jsx").then((m) => m.default);
export default function LazyPage() {
  let open = $state(false);
  return (
    <div>
      <button id="open-map" onclick={() => (open = true)}>Open</button>
      <div id="inline-wrap"><Inline city="Lyon" /></div>
      {open && <Pending fallback={<p id="map-loading">Loading…</p>}><LazyMap city="Paris" /></Pending>}
    </div>
  );
}
`);
  await page("browse/[[...filters]]/page.jsx", `export default function Browse({ params }) { return <p id="browse">{(params.filters ?? ["all"]).join("+")}</p>; }\n`);
  // An imported asset: the same public URL on the server and in the browser. (A
  // `new URL("./logo.svg", import.meta.url)` is a file:// URL on the server, by Vite's design.)
  // Past Vite's 4 KiB inline limit, so it is emitted as a file rather than a data: URL.
  await page("asset/logo.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><!-- ${"pad ".repeat(1200)}--><rect width="8" height="8"/></svg>\n`);
  await page("asset/page.jsx", `import logo from "./logo.svg";
export default function AssetPage() { return <img id="logo" src={logo} alt="logo" />; }
`);
  await page("news/_config.js", `export default { render: "server", revalidate: 600 };
`);
  await page("news/news.server.js", `import { action } from "@opentf/afw/server";
import { revalidatePath } from "@opentf/afw/server";
let n = 0;
export const count = () => ++n;
export const refreshNews = action(async () => { revalidatePath("/news"); return true; });
`);
  await page("news/loader.js", `import { count } from "./news.server.js";
export default () => ({ n: count() });
`);
  await page("news/page.jsx", `import { invalidate, router } from "@opentf/afw";
import { refreshNews } from "./news.server.js";
export default function News() { return <button id="news" onclick={async () => { await refreshNews(); await invalidate(); }}>news {router.data?.n}</button>; }
`);
  // cors(): `localhost` and `127.0.0.1` are two origins (and two sites) for one server.
  await page("api/shared/_middleware.js", `import { cors } from "@opentf/afw/server";
export default cors({ origin: (origin) => new URL(origin).hostname === "localhost", credentials: true, exposeHeaders: ["x-total"] });
`);
  await page("api/shared/route.js", `export const PUT = async (request) => Response.json(await request.json(), { headers: { "x-total": "7" } });
`);
  // PUBLIC_* env: the server render and the hydrated component read the same value;
  // a secret from the same .env never reaches either.
  await writeFile(join(dir, ".env"), "PUBLIC_GREETING=hello-from-env\nSECRET_TOKEN=do-not-ship-me\n");
  await page("env/EnvGreeting.jsx", `export default function EnvGreeting() {
  let clicks = $state(0);
  return <button id="env-greeting" onclick={() => clicks++}>{import.meta.env.PUBLIC_GREETING} {clicks}</button>;
}
`);
  await page("env/page.jsx", `import EnvGreeting from "./EnvGreeting.jsx";
export default function EnvPage() {
  return <div><EnvGreeting /><p id="env-secret">[{import.meta.env.SECRET_TOKEN ?? "none"}]</p></div>;
}
`);
  // Layouts that stay between two pages: a server section and, inside it, a static page,
  // a page with several roots, a client page and one below a layout that copies the path.
  await page("keep/layout.jsx", `import { Link, router } from "@opentf/afw";
export default function Keep({ children }) {
  let clicks = $state(0);
  return <div id="keep"><aside id="rail" style="height:60px;overflow:auto"><button id="bump" onclick={() => clicks++}>{clicks}</button><div style="height:400px"></div></aside>
    {["one", "many", "client", "fixed", "copy/x", "copy/y"].map((p) => <Link key={p} href={"/keep/" + p} class={router.pathname === "/keep/" + p ? "here" : "away"}>{p}</Link>)}
    <main id="slot">{children}</main></div>;
}
`);
  const keepPage = (name) => `import { router } from "@opentf/afw";
export default function P() { let n = $state(0); return <h1 id="title" onclick={() => n++}>${name} {router.pathname} {n}</h1>; }
`;
  await page("keep/one/page.jsx", keepPage("one"));
  await page("keep/fixed/page.jsx", keepPage("fixed"));
  await page("keep/fixed/_config.js", 'export default { render: "static" };\n');
  await page("keep/client/page.jsx", keepPage("client"));
  await page("keep/client/_config.js", 'export default { render: "client" };\n');
  await page("keep/many/page.jsx", `export default function Many() { let more = $state(false); return <><h1 id="title" onclick={() => (more = true)}>many</h1>{more && <p class="more">more</p>}<p id="tail">tail</p>{more && <p class="more">more</p>}</>; }\n`);
  await page("keep/copy/layout.jsx", `import { router } from "@opentf/afw";
export default function Copy({ children }) { const at = router.pathname; return <div id="copy"><i>{at}</i>{children}</div>; }
`);
  // Layouts that use `children` as a value: shown and hidden, passed as a prop, hidden at first.
  const showLayout = (name, view, start = true) => page(`${name}/layout.jsx`, `import { Link } from "@opentf/afw";
import Main from "../Main.jsx";
export default function Show({ children }) {
  let show = $state(${start});
  return <div id="shell"><button id="toggle" onclick={() => (show = !show)}>toggle</button><Link href="/${name}/many">many</Link>${view}</div>;
}
`);
  // Components that start closed: the caller's content is not in the served HTML.
  await page("Fold.jsx", `export default function Fold({ children }) { let open = $state(false); return <section><button class="fold" onclick={() => (open = !open)}>fold</button>{open && <div>{children}</div>}</section>; }\n`);
  await page("Faq.jsx", `import Fold from "./Fold.jsx";
export default function Faq() { let n = $state(0); return <Fold><button class="inner" onclick={() => n++}>faq {n}</button></Fold>; }\n`);
  await page("fold/part/page.jsx", `import Faq from "../../Faq.jsx";
export default function P() { return <div><h1 id="title">part</h1><Faq /></div>; }\n`);
  await page("fold/whole/page.jsx", `import Fold from "../../Fold.jsx";
export default function P() { let n = $state(0); return <div><h1 id="title">whole</h1><div style="height:3000px">tall</div><Fold><button class="inner" onclick={() => n++}>faq {n}</button></Fold></div>; }\n`);
  await page("Main.jsx", "export default function Main({ body }) { return <main>{body}</main>; }\n");
  await showLayout("show", "{show && children}");
  await showLayout("showprop", "<Main body={children} />{show && <i>on</i>}");
  await showLayout("showlater", "{show ? children : <i>hidden</i>}", false);
  for (const name of ["show", "showprop", "showlater"]) {
    await page(`${name}/one/page.jsx`, keepPage("one"));
    await page(`${name}/client/page.jsx`, keepPage("client"));
    await page(`${name}/client/_config.js`, 'export default { render: "client" };\n');
    await page(`${name}/many/page.jsx`, `export default function Many() { let n = $state(0); return <><h1 id="title" onclick={() => n++}>many {n}</h1><p id="tail">tail</p></>; }\n`);
  }
  await page("keep/copy/x/page.jsx", keepPage("x"));
  await page("keep/copy/y/page.jsx", keepPage("y"));
  // Validated search params, on a server page with a loader and on a static page.
  await writeFile(join(dir, "search.js"), `// A hand-written Standard Schema: the check needs no schema library.
import { defineSearch } from "@opentf/afw";
const read = (v) => {
  const page = v.page === undefined ? 1 : Number(v.page);
  if (!Number.isInteger(page) || page < 1) return { issues: [{ message: "a page number", path: ["page"] }] };
  return { value: { page, q: v.q ?? "" } };
};
export const search = defineSearch({ "~standard": { version: 1, vendor: "test", validate: read } });
`);
  const findPage = `import { Link, router } from "@opentf/afw";
import { search } from "../../search.js";
export default function Find() {
  let clicks = $state(0);
  return <section id="find" style="min-height:3000px">
    <input id="q" value={search.value.q} oninput={(e) => search.set({ q: e.target.value, page: 1 }, { replace: true })} />
    <button id="next" onclick={() => search.set({ page: search.value.page + 1 })}>next</button>
    <Link href={search.href("/%s", { page: 7 })}>seven</Link>
    <button id="clicks" onclick={() => clicks++}>{clicks}</button>
    <p id="found">page {search.value.page} q {search.value.q || "none"} rows {router.data?.rows ?? "none"}</p>
  </section>;
}
`;
  await page("find/page.jsx", findPage.replace("%s", "find"));
  await page("find/loader.js", `import { search } from "../../search.js";
export default function loader({ searchParams }) { const { page, q } = search.parse(searchParams); return { rows: \`\${q || "all"}-\${page}\` }; }
`);
  // Copies made in a body, on a page the client adopts: in the page, and in a component.
  await page("find-copy/Tenfold.jsx", `export default function Tenfold({ page }) { const n = page * 10; return <b id="tenfold">{n}</b>; }\n`);
  await page("find-copy/page.jsx", `import { router } from "@opentf/afw";
export default function Copy() { const { rows } = router.data; return <p id="copied">{rows}</p>; }
`);
  await page("find-copy/loader.js", `export default function loader({ query }) { return { rows: "rows " + query.page }; }\n`);
  await page("find-copy/child/page.jsx", `import Tenfold from "../Tenfold.jsx";
export default function Child({ query }) { return <div><Tenfold page={Number(query.page)} /></div>; }
`);
  await page("find-static/page.jsx", findPage.replace("%s", "find-static"));
  await page("find-static/_config.js", 'export default { render: "static" };\n');
  // The app renders on the server; per-route policies add a static page and a client section whose page
  // reads `window` as it loads (so the server must never import it).
  await page("about/_config.js", 'export default { render: "static" };\n');
  await page("dashboard/_config.js", 'export default { render: "client" };\n');
  await page("dashboard/loader.js", "export default function loader() { return { visits: 42 }; }\n");
  await page("dashboard/page.jsx", `import { router } from "@opentf/afw";
const width = window.innerWidth;
export default function Dashboard() {
  let clicks = $state(0);
  return <section id="dashboard" data-wide={width > 0 ? "yes" : "no"} onclick={() => clicks++}>visits {router.data?.visits} clicks {clicks}</section>;
}
`);
  await writeFile(join(dir, "app", "_config.js"), 'export default { render: "server" };\n');
  await writeFile(join(dir, "vite.config.js"), 'import afw from "@opentf/vite-plugin-afw";\nexport default { plugins: [afw()] };\n');
  await (await createBuilder({ logLevel: "silent", configFile: false, root: dir, plugins: [afw()] })).buildApp();
  server = spawn(process.execPath, ["dist/server/index.js"], { cwd: dir, env: { ...process.env, PORT: "0", HOST: "127.0.0.1" } });
  const origin = await new Promise((resolve, reject) => {
    let out = "";
    server.stdout.on("data", (c) => { out += c; const m = out.match(/listening on (http:\/\/\S+)/); if (m) resolve(m[1]); });
    server.once("exit", (code) => reject(new Error(`server exited (${code}): ${out}`)));
  });

  browser = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const devtools = await new Promise((resolve, reject) => {
    let text = "";
    browser.stderr.on("data", (chunk) => { text += chunk; const m = text.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (m) resolve(new URL(m[1])); });
    browser.once("exit", (code) => reject(new Error(`Chrome exited (${code}): ${chrome}`)));
  });
  const targets = await (await fetch(`http://${devtools.host}/json`)).json();
  ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) errors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
    if (pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
  };
  const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
  const until = async (expression, ms = 10000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = await evaluate(expression); if (v) return v; await delay(100); }
    return evaluate(expression);
  };

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: WATCH_ADOPTION });

  await send("Page.navigate", { url: `${origin}/` });
  check(await until("document.readyState === 'complete' && !!document.getElementById('counter')"), "the server-rendered home page loads");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", `hydration adopts the server DOM (removed: ${await evaluate("JSON.stringify(window.__removed)")})`);
  await evaluate("window.__marker = 'kept'; document.getElementById('counter').click()");
  check(await until("document.getElementById('counter').textContent === 'Count 2'"), "the adopted component handles events");

  await evaluate(`document.querySelector('a[href="/todos"]').click()`);
  check(await until("document.querySelectorAll('#todos li').length === 2"), "client navigation renders a loader page");
  check((await evaluate("window.__marker")) === "kept", "client navigation does not reload");

  await send("Page.navigate", { url: `${origin}/todos` });
  check(await until("document.readyState === 'complete' && document.querySelectorAll('#todos li').length === 2"), "a loader page renders on the server");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the loader page adopts the server DOM");

  const html = await (await fetch(`${origin}/pending`)).text();
  check(html.includes('<template shadowrootmode="open">') && html.includes('id="skeleton"'), "a <Pending> page renders its fallback on the server");
  await send("Page.navigate", { url: `${origin}/pending` });
  const shows = (id) => `(document.getElementById('${id}')?.getClientRects().length ?? 0) > 0`;
  check(await until(`document.readyState === 'complete' && ${shows("skeleton")} && !${shows("status")}`), "the server fallback is displayed while the resource loads");
  check(await until(`${shows("status")} && document.getElementById('status').textContent === 'ready' && !${shows("skeleton")}`), "the content is revealed once the resource resolves");
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", `the <Pending> page adopts the server DOM, fallback included (removed: ${await evaluate("JSON.stringify(window.__removed)")})`);

  // error.jsx on the server: a failed loader renders it with status 500, without the
  // loader's message (production), and the client adopts it.
  const broken = await fetch(`${origin}/broken`);
  const brokenHtml = await broken.text();
  check(broken.status === 500 && brokenHtml.includes('id="route-error"'), `a failed loader renders error.jsx with status 500 (got ${broken.status})`);
  check(brokenHtml.includes("Something went wrong") && !brokenHtml.includes("hunter2"), "the server error page hides the loader's message");
  await send("Page.navigate", { url: `${origin}/broken` });
  check(await until("document.readyState === 'complete' && document.getElementById('route-error')?.dataset.status === '500'"), "the error page shows in the browser");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the error page adopts the server DOM");

  // loading.jsx on a client navigation to a slow loader, then the page.
  await send("Page.navigate", { url: `${origin}/links` });
  check(await until("document.readyState === 'complete' && !!document.querySelector('a[href=\"/slow\"]')"), "the links page loads");
  await delay(200);
  await evaluate(`document.querySelector('a[href="/slow"]').click()`);
  check(await until(shows("slow-loading"), 800), "a slow navigation shows loading.jsx");
  check(await until(`document.getElementById('slow-page')?.textContent === 'loaded' && ${shows("slow-page")} && !${shows("slow-loading")}`), "the page replaces loading.jsx once its data arrives");

  // Function props survive hydration: the parent sets them before the child adopts.
  await send("Page.navigate", { url: `${origin}/props` });
  check(await until("document.readyState === 'complete' && document.getElementById('each')?.textContent === 'ab'"), "a render prop renders on a server-rendered page");
  await delay(300);
  // The render prop's array of JSX values is rebuilt for now; the components' own DOM is adopted.
  check(!(await evaluate("window.__removed.some((html) => /^<(button|div|afw-)/.test(html))")), `the components with function props adopt the server DOM (removed: ${await evaluate("JSON.stringify(window.__removed)")})`);
  await evaluate("document.getElementById('press').click()");
  check(await until("document.getElementById('presses').textContent === '1'"), "a callback prop works after hydration");

  // notFound() in a loader: the 404 page, on client navigation as on a page load.
  await send("Page.navigate", { url: `${origin}/links` });
  check(await until("document.readyState === 'complete' && !!document.querySelector('a[href=\"/notes/missing\"]')"), "the links page loads again");
  await evaluate("window.__marker = 'links'");
  await evaluate(`document.querySelector('a[href="/notes/missing"]').click()`);
  check(await until("!!document.getElementById('not-found') && location.pathname === '/notes/missing'"), "notFound() on client navigation shows the 404 page at the URL");
  check(!(await evaluate("!!document.getElementById('note-page') || !!document.getElementById('notes-shell')")), "the page and its layout are not rendered with no data");
  check((await evaluate("window.__marker")) === "links", "the 404 navigation does not reload");
  await evaluate("history.back()");
  check(await until("!!document.querySelector('a[href=\"/notes/hello\"]')"), "back returns to the links page");
  await evaluate(`document.querySelector('a[href="/notes/hello"]').click()`);
  check(await until("document.getElementById('note-page')?.textContent === 'Hello note' && !!document.getElementById('notes-shell')"), "a found note renders inside its layout on client navigation");
  const missing = await fetch(`${origin}/notes/missing`, { headers: { accept: "text/html" } });
  const missingHtml = await missing.text();
  check(missing.status === 404 && missingHtml.includes('id="not-found"') && !missingHtml.includes('id="notes-shell"'), `notFound() under a nested layout renders the 404 page with status 404 (got ${missing.status})`);
  await send("Page.navigate", { url: `${origin}/notes/missing` });
  check(await until("document.readyState === 'complete' && !!document.getElementById('not-found')"), "the 404 page shows in the browser");
  await delay(300);
  check(await evaluate("document.getElementById('not-found')?.textContent === 'no such page' && !document.getElementById('note-page')"), "hydration keeps the 404 view under a nested layout");
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", `the 404 page adopts the server DOM (removed: ${await evaluate("JSON.stringify(window.__removed)")})`);
  await send("Page.navigate", { url: `${origin}/notes/hello` });
  check(await until("document.readyState === 'complete' && document.getElementById('note-page')?.textContent === 'Hello note'"), "a found note loads directly");

  // Layout loaders: the merged data reaches the shell and the page on the server.
  const shellHtml = await (await fetch(`${origin}/shell`)).text();
  check(/id="shell-user"[^>]*>(?:<!--[^>]*-->)*ada/.test(shellHtml) && shellHtml.includes("home") && shellHtml.includes("pro"), "a layout loader and the page's loader merge on the server");
  await send("Page.navigate", { url: `${origin}/shell` });
  check(await until("document.readyState === 'complete' && document.getElementById('shell-page')?.textContent.includes('home pro')"), "the shell page shows both loaders' data");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the layout-loader page adopts the server DOM");
  await evaluate(`document.querySelector('a[href="/shell/settings"]').click()`);
  check(await until("document.getElementById('settings-page')?.textContent === 'settings for ada' && document.getElementById('shell-user')?.textContent === 'ada'"), "a page without its own loader gets the layout's data on client navigation");

  // A failed layout loader: the error.jsx above that layout, with status 500.
  const team = await fetch(`${origin}/team/x`);
  const teamHtml = await team.text();
  check(team.status === 500 && teamHtml.includes('id="team-error"') && !teamHtml.includes('id="x-shell"'), `a failed layout loader renders the error.jsx above its layout (got ${team.status})`);
  await send("Page.navigate", { url: `${origin}/team/x` });
  check(await until("document.readyState === 'complete' && !!document.getElementById('team-error') && !document.getElementById('x-shell')"), "the layout error page shows in the browser without the broken layout");

  // Route groups: the URL has no group, the page gets the group's layout and middleware.
  const catalog = await fetch(`${origin}/catalog`);
  const catalogHtml = await catalog.text();
  check(catalog.status === 200 && catalogHtml.includes('id="shop-shell"') && catalogHtml.includes('id="catalog"'), "a grouped page renders at its URL inside its group's layout");
  check(catalog.headers.get("x-group") === "shop", "the group's middleware runs for the group's pages");
  check((await fetch(`${origin}/todos`)).headers.get("x-group") === null, "the group's middleware does not run outside the group");
  check((await fetch(`${origin}/(shop)/catalog`)).status === 404, "the group folder is not part of any URL");
  await send("Page.navigate", { url: `${origin}/catalog` });
  check(await until("document.readyState === 'complete' && !!document.getElementById('catalog')"), "the grouped page loads in the browser");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the grouped page adopts the server DOM");
  await evaluate(`document.querySelector('a[href="/cart"]').click()`);
  check(await until("!!document.getElementById('cart') && !!document.getElementById('shop-shell')"), "client navigation inside the group keeps the group's layout");

  // Optional segments: one page, with or without the segment.
  const text = async (path) => (await (await fetch(`${origin}${path}`)).text()).replace(/<!--[\s\S]*?-->/g, "");
  check((await text("/guide")).includes("guide en"), "[[lang]] matches without the segment");
  check((await text("/fr/guide")).includes("guide fr"), "[[lang]] matches with the segment");
  check((await text("/browse")).includes(">all<"), "[[...filters]] matches with no segments");
  check((await text("/browse/red/large")).includes(">red+large<"), "[[...filters]] matches several segments");

  // Lazy components: the server sends the placeholder; the chunk loads when needed.
  const lazyHtml = await (await fetch(`${origin}/lazy`)).text();
  check(/<afw-lazy-inline-[0-9a-f]{8}[^>]*><template shadowrootmode="open">/.test(lazyHtml) && !lazyHtml.includes("map of"), "the server sends a lazy component's placeholder, not its content");
  await send("Page.navigate", { url: `${origin}/lazy` });
  check(await until("document.readyState === 'complete' && document.getElementById('lazy-map')?.textContent === 'map of Lyon'"), "a lazy component rendered on the page loads and renders after hydration");
  await delay(300);
  const chunks = () => evaluate("performance.getEntriesByType('resource').filter((e) => /LazyMap/.test(e.name)).length");
  check((await chunks()) === 1, "its code is a separate chunk, fetched once");
  await evaluate("document.getElementById('open-map').click()");
  check(await until("document.querySelectorAll('#lazy-map').length === 2"), "a second use renders from the same chunk");
  check((await chunks()) === 1, "no second download");

  // An imported asset's URL is the client's, in the server HTML too.
  const assetHtml = await text("/asset");
  const assetSrc = assetHtml.match(/<img id="logo"[^>]*\ssrc="([^"]+)"/)?.[1] ?? "";
  check(/^\/assets\/logo-[\w-]+\.svg$/.test(assetSrc), `an imported asset renders its public URL on the server (got ${assetSrc.slice(0, 60)})`);
  await send("Page.navigate", { url: `${origin}/asset` });
  check(await until("document.readyState === 'complete' && document.getElementById('logo')?.complete && document.getElementById('logo').naturalWidth === 8"), "the imported asset loads in the browser");
  check((await evaluate("document.getElementById('logo').getAttribute('src')")) === assetSrc, "the hydrated image keeps the server's URL");

  // PUBLIC_* env vars, rendered on the server and adopted by the client.
  const envHtml = await text("/env");
  check(envHtml.includes(">hello-from-env 0</button>") && envHtml.includes("[none]") && !envHtml.includes("do-not-ship-me"), "the server renders PUBLIC_* and not other variables");
  await send("Page.navigate", { url: `${origin}/env` });
  check(await until("document.readyState === 'complete' && document.getElementById('env-greeting')?.textContent === 'hello-from-env 0'"), "the env page loads with the PUBLIC_ value");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the env page adopts the server DOM");
  await evaluate("document.getElementById('env-greeting').click()");
  check(await until("document.getElementById('env-greeting').textContent === 'hello-from-env 1'"), "the hydrated component keeps the PUBLIC_ value");
  const clientJs = await Promise.all((await readdir(join(dir, "dist", "client", "assets"))).filter((f) => f.endsWith(".js")).map((f) => readFile(join(dir, "dist", "client", "assets", f), "utf8")));
  check(clientJs.some((js) => js.includes("hello-from-env")) && !clientJs.some((js) => js.includes("do-not-ship-me")), "the client bundle carries PUBLIC_* and no other variable");

  // Per-route policies in the browser.
  const dashHtml = await (await fetch(`${origin}/dashboard`, { headers: { accept: "text/html" } })).text();
  check(dashHtml.includes("<main><!--[--><!--]--></main>") && !dashHtml.includes("clicks") && dashHtml.includes('{"visits":42}'), "a client route's HTML has the layout, an empty region and its loader data");
  await send("Page.navigate", { url: `${origin}/dashboard` });
  check(await until("document.readyState === 'complete' && document.getElementById('dashboard')?.textContent === 'visits 42 clicks 0'"), "the client page renders in the browser with its loader data");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the layout around the client page is adopted, not rebuilt");
  check((await evaluate("document.getElementById('dashboard').dataset.wide")) === "yes", "the page's browser-only code ran in the browser");
  await evaluate("document.getElementById('dashboard').click()");
  check(await until("document.getElementById('dashboard').textContent === 'visits 42 clicks 1'"), "the client page is interactive");
  await evaluate(`document.querySelector('a[href="/about"]').click()`);
  check(await until("document.querySelector('main h1')?.textContent === 'About'"), "client navigation from a client route to a static one");
  await send("Page.navigate", { url: `${origin}/about` });
  check((await fetch(`${origin}/about`, { headers: { accept: "text/html" } })).headers.get("x-afw-render") === "static", "the static page is served as a prebuilt file");
  check(await until("document.readyState === 'complete' && document.querySelector('main h1')?.textContent === 'About'"), "the prebuilt static page loads");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the prebuilt static page is adopted");
  await evaluate(`document.querySelector('a[href="/"]').click()`);
  check(await until("!!document.getElementById('counter')"), "client navigation from a static route to a server one");

  // Validated search params on a server page: the query of the request, then live changes.
  const found = "document.getElementById('found')?.textContent";
  const findHtml = await (await fetch(`${origin}/find?page=2&q=ada`, { headers: { accept: "text/html" } })).text();
  check(findHtml.replace(/<!--.*?-->/g, "").includes("page 2 q ada rows ada-2"), "the server renders the query's values and the loader's data for them");
  check((await (await fetch(`${origin}/find?page=x`, { headers: { accept: "text/html" } })).text()).replace(/<!--.*?-->/g, "").includes("page 1 q none rows all-1"), "a bad param renders its default");
  await send("Page.navigate", { url: `${origin}/find?page=2` });
  check(await until(`document.readyState === 'complete' && ${found} === 'page 2 q none rows all-2'`), "the search page loads");
  await delay(300);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", "the search page adopts the server DOM");
  await evaluate("window.__find = document.getElementById('find'); document.getElementById('clicks').click(); document.getElementById('q').focus(); window.scrollTo(0, 10)");
  const depth = await evaluate("history.length");
  for (const key of "ada") await send("Input.insertText", { text: key });
  check(await until(`location.search === '?q=ada' && ${found} === 'page 1 q ada rows ada-1'`), "typing updates the URL and refetches the loader data");
  const same = "document.getElementById('find') === window.__find && document.getElementById('clicks').textContent === '1'";
  check(await evaluate(`${same} && document.activeElement.id === 'q' && document.getElementById('q').value === 'ada' && scrollY === 10 && history.length === ${depth}`),
    `typing keeps the page, its state, focus, scroll and history (${await evaluate("JSON.stringify([document.getElementById('find') === window.__find, document.getElementById('clicks').textContent, document.activeElement.id, document.getElementById('q').value, scrollY, history.length])")}, history was ${depth})`);
  await evaluate("document.getElementById('next').click()");
  check(await until(`location.search === '?q=ada&page=2' && ${found} === 'page 2 q ada rows ada-2'`), "a button changes one value and keeps the other");
  await evaluate("history.back()");
  check(await until(`location.search === '?q=ada' && ${found} === 'page 1 q ada rows ada-1'`) && (await evaluate(same)), "back restores the query and keeps the page");
  await evaluate("document.querySelector('#find a').click()");
  check(await until(`location.search === '?page=7' && ${found} === 'page 7 q none rows all-7' && scrollY === 0`) && (await evaluate(same)), "a link that changes only the query keeps the page and goes to the top");
  for (const [path, id, first, second] of [["/find-copy", "copied", "rows 1", "rows 2"], ["/find-copy/child", "tenfold", "10", "20"]]) {
    await send("Page.navigate", { url: `${origin}${path}?page=1` });
    await until(`document.readyState === 'complete' && document.getElementById('${id}')?.textContent === '${first}'`);
    await delay(300);
    await evaluate(`history.pushState({}, '', '${path}?page=2'); dispatchEvent(new PopStateEvent('popstate'))`);
    check(await until(`document.getElementById('${id}')?.textContent === '${second}'`), `an adopted view that copied the query is rebuilt (${path})`);
  }
  // A static page is built without a query: the browser applies the URL's.
  check((await (await fetch(`${origin}/find-static?page=3`)).text()).replace(/<!--.*?-->/g, "").includes("page 1 q none"), "a static page is built with the defaults");
  await send("Page.navigate", { url: `${origin}/find-static?page=3&q=eve` });
  check(await until(`document.readyState === 'complete' && ${found} === 'page 3 q eve rows none' && document.getElementById('q').value === 'eve'`), "a static page opened with a query shows its values");
  await evaluate("document.getElementById('next').click()");
  check(await until(`${found} === 'page 4 q eve rows none'`), "and changes them");
  // Content that starts closed: only the component that wrote it is built, or the route.
  for (const start of ["part", "whole"]) {
    const seen = [!(await (await fetch(`${origin}/fold/${start}`)).text()).includes('class="inner"')];
    await send("Page.navigate", { url: `${origin}/fold/${start}` });
    await until("document.readyState === 'complete' && !!document.querySelector('.fold')");
    await delay(400);
    const removed = await evaluate("JSON.stringify(window.__removed)");
    seen.push(start === "whole" || !removed.includes("title"));
    await evaluate("document.querySelector('.fold').click()");
    seen.push(await until("document.querySelector('.inner')?.textContent === 'faq 0'"));
    await evaluate("document.querySelector('.inner').click()");
    seen.push(await until("document.querySelector('.inner')?.textContent === 'faq 1' && document.querySelectorAll('#title').length === 1"));
    if (start === "whole") {
      // A reload keeps the scroll position through the rebuild.
      await evaluate("window.scrollTo(0, 1200)");
      await delay(200);
      await send("Page.reload");
      await delay(200);
      await until("document.readyState === 'complete'");
      await delay(500);
      seen.push((await evaluate("scrollY")) === 1200);
    }
    check(seen.every(Boolean), `content that starts closed opens and works: /fold/${start} (${JSON.stringify(seen)} removed ${removed})`);
  }

  // `children` as a value in a layout: served, adopted, hidden, shown again, navigated.
  for (const name of ["show", "showprop", "showlater"]) {
    for (const start of ["one", "many", "client"]) {
      const html = await (await fetch(`${origin}/${name}/${start}`)).text();
      const served = html.replace(/<script[^]*?<\/script>| data-hp="[^"]*"/g, "");
      const seen = [name === "showlater" || start === "client" ? !served.includes('id="title"') : served.includes('id="title"') && !served.includes("&lt;")];
      await send("Page.navigate", { url: `${origin}/${name}/${start}` });
      const count = "document.querySelectorAll('#title').length";
      const toggle = () => evaluate("document.getElementById('toggle').click()");
      if (name === "showlater") {
        seen.push(await until("document.querySelector('#shell i')?.textContent === 'hidden'"));
        await delay(300);
        await toggle();
      }
      seen.push(await until(`${count} === 1`));
      await delay(200);
      await evaluate("window.__title = document.getElementById('title'); 0");
      if (name !== "showprop") {
        await toggle();
        seen.push(await until(`${count} === 0`));
        await toggle();
      }
      seen.push(await until(`${count} === 1 && document.getElementById('title') === window.__title`));
      await evaluate("document.querySelector('#shell a').click()");
      if (name === "showlater") {
        // The layout is rebuilt by a navigation, so it starts hidden again.
        seen.push(await until("location.pathname.endsWith('/many') && document.querySelector('#shell i')?.textContent === 'hidden'"));
        await toggle();
      }
      seen.push(await until(`location.pathname.endsWith('/many') && ${count} === 1 && document.getElementById('title').textContent.startsWith('many') && document.querySelectorAll('#tail').length === 1`));
      check(seen.every(Boolean), `children as a value: /${name}/${start} (${JSON.stringify(seen)})`);
    }
  }

  // Layouts stay between pages, from whichever page the server rendered first.
  const slot = "document.getElementById('slot').textContent.trim()";
  for (const start of ["one", "many", "client", "fixed", "copy/x"]) {
    await send("Page.navigate", { url: `${origin}/keep/${start}` });
    await until("document.readyState === 'complete' && !!document.getElementById('title')");
    await delay(300);
    await evaluate("window.__keep = document.getElementById('keep'); document.getElementById('bump').click(); document.getElementById('rail').scrollTop = 50; document.getElementById('title').click()");
    const seen = [];
    for (const [to, text] of [["copy/y", "/keep/copy/yy /keep/copy/y 0"], ["many", "manytail"], ["client", "client /keep/client 0"], ["copy/x", "/keep/copy/xx /keep/copy/x 0"], ["fixed", "fixed /keep/fixed 0"], ["one", "one /keep/one 0"]]) {
      if (to === start && seen.length === 0) continue;
      await evaluate(`document.querySelector('a[href="/keep/${to}"]').click()`);
      await until(`${slot} === '${text}'`);
      seen.push(await evaluate(`${slot} === '${text}' && window.__keep === document.getElementById('keep') && document.getElementById('bump').textContent === '1' && document.getElementById('rail').scrollTop === 50 && document.querySelector('a.here').textContent === '${to}' && document.querySelectorAll('a.here').length === 1 && document.activeElement.id === 'title'`));
    }
    await evaluate("history.back()");
    seen.push(!!(await until(`${slot} === 'fixed /keep/fixed 0'`)) && (await evaluate("window.__keep === document.getElementById('keep')")));
    check(seen.every(Boolean), `a layout keeps its state and scroll between pages, starting at /keep/${start} (${JSON.stringify(seen)})`);
  }
  // `revalidate`: a load, an in-app navigation and a reload show one render, until an action refreshes it.
  const news = "document.getElementById('news')?.textContent";
  await send("Page.navigate", { url: `${origin}/news` });
  await until(`document.readyState === 'complete' && ${news} === 'news 1'`);
  await evaluate("document.querySelector('#app').dataset.kept = 'yes'");
  check(await until("history.pushState({}, '', '/about'), dispatchEvent(new PopStateEvent('popstate')), true"), "revalidate: a cached page opens");
  await until("document.getElementById('news') === null");
  await evaluate("history.back()");
  check(await until(`${news} === 'news 1'`), "revalidate: in-app navigation shows the cached render");
  await delay(200);
  await evaluate("document.getElementById('news').click()");
  check(await until(`${news} === 'news 2'`), "revalidate: an action that calls revalidatePath() refreshes the page in place");
  await send("Page.navigate", { url: `${origin}/news?` });
  check(await until(`document.readyState === 'complete' && ${news} === 'news 2'`), "revalidate: a reload shows the same render");
  const putTo = (url) => `fetch("${url}", { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: '{"n":1}' }).then(async (r) => [(await r.json()).n, r.headers.get("x-total")].join(), (e) => e.name)`;
  const other = origin.replace("127.0.0.1", "localhost");
  await send("Page.navigate", { url: `${other}/about` });
  check(await until("location.hostname === 'localhost' && document.readyState === 'complete'"), "the app opens on a second origin");
  check((await evaluate(putTo(`${origin}/api/shared`))) === "1,7", "cors(): an allowed origin sends JSON with credentials and reads an exposed header");
  await send("Page.navigate", { url: `${origin}/about` });
  await until("location.hostname === '127.0.0.1' && document.readyState === 'complete'");
  check((await evaluate(putTo(`${other}/api/shared`))) === "TypeError", "cors(): the browser blocks an origin that is not allowed");
  check(errors.length === 0, `no browser errors or warnings: ${JSON.stringify(errors)}`);
} catch (error) {
  check(false, `unexpected error: ${error?.stack ?? error}`);
} finally {
  ws?.close();
  browser?.kill();
  server?.kill();
  await cleanup();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}

const failed = results.filter(([ok]) => !ok).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nAll ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
