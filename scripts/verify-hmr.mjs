import { Command } from "runtime:system";
import { copy, file, makeTempDir, mkdir, readDir, realPath, remove, stat, write } from "runtime:fs";
import { arch, cwd, env, platform } from "runtime:process";
const root = cwd(), children = [], logs = [], errors = [];
const cache = `${root}/.cache`;
await mkdir(cache, { recursive: true });
const project = await makeTempDir({ dir: cache, prefix: "hmr-fixture-" });
async function copyPath(from, to) {
  if ((await stat(from)).isDir) {
    await mkdir(to, { recursive: true });
    for (const entry of await readDir(from)) await copyPath(`${from}/${entry.name}`, `${to}/${entry.name}`);
  } else { await mkdir(to.slice(0, to.lastIndexOf('/')), { recursive: true }); await copy(from, to); }
}
for (const name of ["afw", "afw-build", "esdev-plugin-afw", "afw-compiler"]) {
  const source = `${root}/packages/${name}`;
  const manifest = await file(`${source}/package.json`).json();
  for (const path of ["package.json", ...manifest.files.filter(path => !path.startsWith('!') && path !== 'bin')]) {
    await copyPath(`${source}/${path}`, `${project}/node_modules/@opentf/${name}/${path}`);
  }
}
// The framework's registry dependencies, as an install would add them.
for (const dep of Object.keys((await file(`${root}/packages/afw/package.json`).json()).dependencies ?? {})) {
  await copyPath(await realPath(`${root}/packages/afw/node_modules/${dep}`), `${project}/node_modules/${dep}`);
}
// The fixture resolves the local compiler through the packaged resolver, with
// no registry dependencies or workspace links.
const os = { linux: "linux", macos: "darwin", windows: "win32" }[platform];
const cpu = { x86_64: "x64", aarch64: "arm64" }[arch];
const binary = platform === "windows" ? "afwc.exe" : "afwc";
await copyPath(`${root}/target/debug/${binary}`, `${project}/node_modules/@opentf/afw-compiler/bin/${os}-${cpu}/${binary}`);
await mkdir(`${project}/app/other`, { recursive: true });
await write(`${project}/package.json`, JSON.stringify({ private: true, type: "module" }));
await write(`${project}/tsconfig.json`, JSON.stringify({ compilerOptions: { paths: {
  "@opentf/afw": ["./node_modules/@opentf/afw/index.js"],
  "@opentf/afw/hmr": ["./node_modules/@opentf/afw/runtime/hmr.js"],
} } }));
await write(`${project}/esdev.json`, JSON.stringify({
  plugins: [{ module: "@opentf/esdev-plugin-afw", options: { typedRoutes: true } }],
  resolve: { alias: {
    "@opentf/afw": "./node_modules/@opentf/afw/index.js",
    "@opentf/afw/hmr": "./node_modules/@opentf/afw/runtime/hmr.js",
  } },
  build: { targets: { web: { entry: "index.html", outDir: "dist" } } },
  dev: { servers: { web: { port: 5173 } } },
}));
await write(`${project}/index.html`, '<html><body><div id="app"></div><script type="module" src="./entry.js"></script></body></html>');
await write(`${project}/entry.js`, 'import { mountApp, navigate } from "@opentf/afw"; import { pages } from "@afw/routes"; import "./style.css"; window.__navigate=navigate; mountApp({pages, guard:(to,tools)=>{window.__guards=(window.__guards||0)+1;tools.next();}, target:document.getElementById("app")});');
await write(`${project}/style.css`, 'body {min-height:3000px} #counter {color:rgb(10,20,30)}');
await mkdir(`${project}/app/notes`, { recursive: true });
await write(`${project}/app/notes/page.mdx`, '---\ntitle: Notes A\n---\n\nimport Counter from "../../Counter.jsx";\n\n# Notes\n\nFirst paragraph A.\n\n<Counter />\n\n## Usage\n\nMore text.\n');
await write(`${project}/app/other/page.jsx`, 'export default function Other(){return <h1>Other A</h1>;}');
await write(`${project}/app/page.jsx`, 'import Counter from "../Counter.jsx"; import Shell from "../Shell.jsx"; import Exposer from "../Exposer.jsx"; export const metadata = { title: "Home A" }; export default function Home() { let visits = $state(0); return <section><h1>Page D</h1><button id="visits" onclick={() => visits++}>Visits {visits}</button><Shell><Counter/></Shell><Exposer/><input id="draft"/></section>; }');
await write(`${project}/Exposer.jsx`, 'export default function Exposer() { let n = $state(0); $expose({ greet() { n++; return "hi A " + n; } }); return <span id="exposer">{n}</span>; }');
await write(`${project}/app/layout.jsx`, 'export default function Layout(props) { return <main><p id="layout">Layout B</p>{props.children}</main>; }');
await write(`${project}/Shell.jsx`, 'export default function Shell({children}) { return <div id="shell">Shell A{children}</div>; }');
await write(`${project}/Counter.jsx`, `export default function Counter() {
 let count=$state(0);
 let draft=$state("");
 let input=$ref();
 let doubled=$derived(count*2);
 onMount(()=>{window.__mounts=(window.__mounts||0)+1;return()=>{window.__disposals=(window.__disposals||0)+1;};});
 $effect(()=>{window.__effectRuns=(window.__effectRuns||0)+1;window.__observed=count;return()=>{window.__effectDisposals=(window.__effectDisposals||0)+1;};});
 $effect(()=>{window.__currentRef=input;});
 return <div><Badge/><button id="counter" onclick={()=>count++}>Component A: {count}</button><p id="derived">{doubled}</p><input id="internal" ref={input} value={draft} oninput={event=>draft=event.target.value}/></div>;
}
function Badge() {
 onMount(()=>{window.__badgeMounts=(window.__badgeMounts||0)+1;return()=>{window.__badgeDisposals=(window.__badgeDisposals||0)+1;};});
 return <span>Badge</span>;
}`);

const port = 24000 + Math.floor(Math.random() * 10000);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function launch(args, options = {}) {
  const child = await new Command(args[0], { args: args.slice(1), cwd: root, inheritEnv: true, stdout: "piped", stderr: "piped", ...options }).spawn();
  children.push(child);
  logs.push(Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]));
  return child;
}
async function ready(url) {
  for (let i = 0; i < 200; i++) {
    try { const response = await fetch(url); if (response.ok) return response; } catch {}
    await delay(100);
  }
  throw Error(`Server unavailable: ${url}`);
}
function assert(value, label) { if (!value) throw Error(label); console.log(`PASS ${label}`); }
const profile = await makeTempDir({ dir: `${root}/.cache`, prefix: "site-chrome-" });
let ws;
let passed = false;
try {
  await launch([env.CHROMIUM_BIN || "/usr/bin/chromium", "--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${profile}`, `--remote-debugging-port=${port + 2}`, "about:blank"]);
  const targets = await (await ready(`http://127.0.0.1:${port + 2}/json`)).json();
  ws = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map();
  ws.onmessage = event => { const message = JSON.parse(event.data); if (pending.has(message.id)) { const { resolve, reject } = pending.get(message.id); pending.delete(message.id); message.error ? reject(Error(message.error.message)) : resolve(message.result); } if (message.method === "Network.responseReceived" && message.params.response.status >= 400) errors.push(`${message.params.response.status} ${message.params.response.url}`); if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description); };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const request = ++id; pending.set(request, { resolve, reject }); ws.send(JSON.stringify({ id: request, method, params })); });
  const evaluate = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description); return result.result.value; };
  async function until(expression) { for (let i = 0; i < 150; i++) { const result = await evaluate(expression); if (result) return result; await delay(100); } throw Error(`Browser timeout: ${expression}`); }
  await send("Runtime.enable"); await send("Page.enable");
  await send("Network.enable");
  const serverPort=port+10;
  await launch(["esdev","start",`--port=${serverPort}`],{cwd:project});
  const origin=`http://127.0.0.1:${serverPort}`;
  await ready(origin);
  await send("Page.addScriptToEvaluateOnNewDocument",{source:"window.__hmrDocumentToken=crypto.randomUUID();"});
  await send("Page.navigate",{url:origin});
  await until(`!!document.getElementById('counter')`);
  const token=await evaluate('window.__hmrDocumentToken');
  const routeTypes=()=>file(project+'/afw-routes.d.ts').text().catch(()=>'');
  const typesUntil=async(check,label)=>{for(let i=0;i<100;i++){if(check(await routeTypes()))return assert(true,label);await delay(100);}throw Error(label+': '+await routeTypes());};
  assert((await routeTypes()).includes('"/other": '),'starting the dev server writes the route types');
  await evaluate("document.getElementById('counter').click();document.getElementById('counter').click();document.getElementById('draft').value='unsaved';document.getElementById('internal').value='local draft';document.getElementById('internal').dispatchEvent(new Event('input'));document.getElementById('internal').focus();document.getElementById('internal').setSelectionRange(2,5);window.scrollTo(0,100);window.__originalHost=document.querySelector('.afw-counter');");
  await write(project+'/style.css','body {min-height:3000px} #counter {color:rgb(44,55,66)}');
  await until('getComputedStyle(document.getElementById("counter")).color==="rgb(44, 55, 66)"');
  assert(await evaluate('window.__hmrDocumentToken')===token,'CSS retains document');
  const initial=await file(project+'/Counter.jsx').text();
  for(const label of ['B','C']) {
    const current=await file(project+'/Counter.jsx').text();await write(project+'/Counter.jsx',current.replace(/Component [ABC]/,'Component '+label));
    await until(`document.getElementById('counter')?.textContent==='Component ${label}: 2'`);
    assert(await evaluate('window.__hmrDocumentToken')===token,'component '+label+' retains document');
    assert(await evaluate('document.querySelector(".afw-counter")===window.__originalHost'),'stable host');
    assert(await evaluate('scrollY===100'),'component refresh retains scroll');
    assert(await evaluate('document.getElementById("internal").selectionStart===2 && document.getElementById("internal").selectionEnd===5'),'component refresh retains selection');
    assert(await evaluate('document.getElementById("draft").value==="unsaved" && document.activeElement.id==="internal"'),'external draft and component focus retained');
  }
  assert(await evaluate('document.getElementById("internal").value==="local draft"'),'component state-backed input retained');
  assert(await evaluate('window.__currentRef===document.getElementById("internal")'),'ref rebound to new node');
  assert(await evaluate('document.getElementById("derived").textContent==="4"'),'derived value recreated from retained state');
  assert(await evaluate('window.__mounts===3 && window.__disposals===2'),'mount cleanup once per refresh');
  await delay(50);
  assert(await evaluate('window.__badgeMounts===3 && window.__badgeDisposals===2'),'co-located child mounts once per module refresh');
  await evaluate('document.getElementById("counter").click()');
  await until('window.__observed===3');
  assert(await evaluate('window.__effectRuns===6 && window.__effectDisposals===5'),'old effects disposed and no duplicate subscription');
  const shell=await file(project+'/Shell.jsx').text();
  await write(project+'/Shell.jsx',shell.replace('Shell A','Shell B'));
  await until('document.getElementById("shell").textContent.startsWith("Shell B")');
  assert(await evaluate('document.querySelector(".afw-counter")===window.__originalHost && document.getElementById("counter").textContent.endsWith(": 3")'),'slotted child host and state survive parent refresh');
  assert(await evaluate('window.__mounts===3 && window.__disposals===2'),'slot movement does not remount child');
  await evaluate('(async()=>{const host=window.__originalHost;const parent=host.parentNode;host.remove();await Promise.resolve();parent.appendChild(host);})()');
  await until('document.getElementById("counter").textContent==="Component C: 0"');
  assert(await evaluate('window.__mounts===4 && window.__disposals===3'),'genuine remount initializes fresh state and cleans up');
  for (const [path,from,to,check] of [
    ['app/page.jsx','Page D','Page E',"document.querySelector('h1')?.textContent==='Page E'"],
    ['app/layout.jsx','Layout B','Layout C',"document.getElementById('layout')?.textContent==='Layout C'"],
  ]) {
    const url=await evaluate('location.href');const guardCount=await evaluate('window.__guards');const historyLength=await evaluate('history.length');const old=await file(project+'/'+path).text();
    await evaluate('document.getElementById("visits").click();document.getElementById("counter").click()');
    const visits=await evaluate('document.getElementById("visits").textContent');
    const counter=await evaluate('document.getElementById("counter").textContent');
    const pageHost=await evaluate('window.__pageSection=document.querySelector("section");true');
    await write(project+'/'+path,old.replace(from,to));await until(check);
    assert(pageHost && await evaluate('window.__hmrDocumentToken')===token,path+' refresh retains document');
    assert(await evaluate('location.href')===url,path+' retains URL');
    assert(await evaluate('window.__guards')===guardCount,path+' does not rerun guard');
    assert(await evaluate('history.length')===historyLength,path+' does not mutate history');
    assert(await evaluate('document.getElementById("visits").textContent')===visits,path+' keeps page state');
    if (path==='app/layout.jsx') {
      assert(await evaluate('document.querySelector("section")===window.__pageSection'),'app/layout.jsx keeps the page view in place');
      assert(await evaluate('document.getElementById("counter").textContent')===counter,'app/layout.jsx keeps child component state');
    } else {
      // The page view is rebuilt, so its components get new elements; their state carries over.
      assert(await evaluate('document.querySelector("section")!==window.__pageSection'),'app/page.jsx rebuilds the page view');
      assert(await evaluate('document.getElementById("counter").textContent')===counter,'app/page.jsx keeps child component state');
    }
  }
  // A page's metadata is route data the router re-reads: editing it refreshes in place.
  const metaToken=await evaluate('window.__hmrDocumentToken');
  await until('document.title==="Home A"');
  await write(project+'/app/page.jsx',(await file(project+'/app/page.jsx').text()).replace('Home A','Home B'));
  await until('document.title==="Home B"');
  assert(await evaluate('window.__hmrDocumentToken')===metaToken,'page metadata edit refreshes without a reload');
  // `$expose`: an edited method body is re-installed on the same host; state survives.
  assert(await evaluate('document.querySelector(".afw-exposer").greet()')==='hi A 1','exposed method callable');
  const exposeHost=await evaluate('window.__exposeHost=document.querySelector(".afw-exposer");true');
  await write(project+'/Exposer.jsx',(await file(project+'/Exposer.jsx').text()).replace('hi A','hi B'));
  await until('String(document.querySelector(".afw-exposer")?.greet).includes("hi B")');
  assert(exposeHost && await evaluate('window.__hmrDocumentToken')===metaToken,'$expose module edit refreshes without a reload');
  assert(await evaluate('document.querySelector(".afw-exposer").greet()')==='hi B 2','the new method body runs against the kept state');
  assert(await evaluate('document.querySelector(".afw-exposer")===window.__exposeHost && document.getElementById("exposer").textContent==="2"'),'exposed host and its state survive');
  // Renaming an exposed method changes the API callers use: the module is invalidated, so
  // its importer re-runs (or the page reloads) and no host keeps the stale method.
  const counterBefore=await evaluate('document.getElementById("counter").textContent');
  await write(project+'/Exposer.jsx',(await file(project+'/Exposer.jsx').text()).replace('greet()','wave()'));
  await until('typeof document.querySelector(".afw-exposer")?.wave==="function"');
  assert(await evaluate('document.querySelector(".afw-exposer").greet===undefined'),'renaming an exposed method leaves no stale method on the host');
  // The page re-runs; the unchanged Counter it renders keeps its state.
  assert(await evaluate('document.getElementById("counter")?.textContent')===counterBefore,'a sibling module re-run keeps Counter state');
  const counterBase=Number(counterBefore.split(": ")[1]);
  await evaluate('document.getElementById("counter").click();document.getElementById("counter").click();document.getElementById("counter").click()');
  await until('document.getElementById("counter")?.textContent==="Component C: '+(counterBase+3)+'"');
  const token2=await evaluate('window.__hmrDocumentToken');
  await write(project+'/Counter.jsx',(await file(project+'/Counter.jsx').text()).replace('let count=$state(0);','let count=$state(0); let extra=$state(1);'));
  await until('window.__hmrDocumentToken!=='+JSON.stringify(token2));
  await until('document.getElementById("counter")?.textContent==="Component C: 0"');
  assert(true,'incompatible state declaration reloads');
  // A module whose exports change hands the update to its importers. The page takes it in
  // place (esdev 0.34; older ones reloaded), and the component keeps its state.
  const mixedToken=await evaluate('window.__hmrDocumentToken');
  const inPlace=async label=>assert(await evaluate('window.__hmrDocumentToken')===mixedToken&&await evaluate('document.querySelectorAll(".afw-counter").length')===1,label);
  await evaluate('document.getElementById("counter").click()');
  await until('document.getElementById("counter")?.textContent==="Component C: 1"');
  await write(project+'/Counter.jsx','export const helper = 1;\n'+(await file(project+'/Counter.jsx').text()));
  const beforeHelper=await file(project+'/app/page.jsx').text();
  await write(project+'/app/page.jsx',beforeHelper.replace('import Counter from','import Counter, { helper } from').replace('<h1>Page E</h1>','<h1>Page E</h1><i id="helper">{helper}</i>'));
  await until('document.getElementById("helper")?.textContent==="1"');
  await until('document.getElementById("counter")?.textContent==="Component C: 1"');
  await inPlace('introducing a helper export, and using it, refreshes in place');
  await write(project+'/Counter.jsx',(await file(project+'/Counter.jsx').text()).replace('Component C','Component M'));
  await until('document.getElementById("counter")?.textContent==="Component M: 1"');
  await inPlace('so does a component edit in a module with a helper export');
  await write(project+'/Counter.jsx',(await file(project+'/Counter.jsx').text()).replace('Component M','Component C'));
  await until('document.getElementById("counter")?.textContent==="Component C: 1"');
  // Twice: the second update must reach the importer that took the first.
  for (const value of [2,3]) {
    await write(project+'/Counter.jsx',(await file(project+'/Counter.jsx').text()).replace(/helper = \d;/,'helper = '+value+';'));
    await until('document.getElementById("helper")?.textContent==="'+value+'"');
    await until('document.getElementById("counter")?.textContent==="Component C: 1"');
    await inPlace('a changed helper export reaches the page that uses it: '+value);
  }
  await write(project+'/app/page.jsx',(await file(project+'/app/page.jsx').text()).replace('import Counter, { helper } from','import Counter from').replace('<i id="helper">{helper}</i>',''));
  await until('!document.getElementById("helper")');
  const helperToken=await evaluate('window.__hmrDocumentToken');
  const withProps=(await file(project+'/Counter.jsx').text()).replace('export const helper = 3;\n','').replace('function Counter()','function Counter({label = "Label"})').replace('<Badge/>','<Badge/><span id="prop">{label}</span>');
  await write(project+'/Counter.jsx',withProps);
  await until('window.__hmrDocumentToken!=='+JSON.stringify(helperToken));
  await until('document.getElementById("prop")?.textContent==="Label"');
  assert(true,'changing observed props reloads with the new constructor');
  await evaluate('window.__navigate("/other")');await until('document.querySelector("h1")?.textContent==="Other A"');
  await evaluate('window.__navigate("/")');await until('document.getElementById("counter")?.textContent==="Component C: 0"');
  const activeToken=await evaluate('window.__hmrDocumentToken');
  await evaluate('document.getElementById("counter").click()');
  await write(project+'/app/other/page.jsx',(await file(project+'/app/other/page.jsx').text()).replace('Other A','Other B'));
  await delay(600);
  assert(await evaluate('window.__hmrDocumentToken')===activeToken,'inactive route edit retains document');
  assert(await evaluate('document.querySelector("h1").textContent==="Page E" && document.getElementById("counter").textContent==="Component C: 1"'),'inactive route edit leaves active view and state intact');
  await evaluate('window.__navigate("/other")');await until('document.querySelector("h1")?.textContent==="Other B"');
  assert(await evaluate('window.__hmrDocumentToken')===activeToken,'updated inactive route renders on client navigation');
  const otherPage=await file(project+'/app/other/page.jsx').text();
  await write(project+'/app/other/page.jsx',otherPage.replace('<h1>Other B</h1>','<h1>Other B</h1 <<'));
  await delay(1500);
  assert(await evaluate('document.querySelector("h1")?.textContent==="Other B"'),'compile error keeps the previous view');
  await write(project+'/app/other/page.jsx',otherPage.replace('Other B','Other C'));
  await until('document.querySelector("h1")?.textContent==="Other C"');
  assert((await fetch(origin)).ok,'dev server survives fixing a compile error');
  // An MDX page exports `metadata` and `toc`: body, frontmatter and heading edits all
  // refresh in place, with the page's state and the document kept.
  await evaluate('window.__navigate("/notes")');
  // The dev server compiles a route on its first visit and may reload the page once it
  // has (esdev's on-demand compile, not a refresh). Wait for the page to render and the
  // document to stay put before measuring the refresh.
  for (let settled = false, tries = 0; !settled; tries++) {
    if (tries === 10) throw Error("/notes never settled: the page keeps reloading");
    try {
      await until('!!document.getElementById("counter") && document.querySelector("h1")?.textContent==="Notes"');
      const before = await evaluate('window.__hmrDocumentToken');
      await delay(1500);
      settled = (await evaluate('window.__hmrDocumentToken')) === before && await evaluate('!!document.getElementById("counter")');
    } catch (error) {
      if (!String(error).includes("navigated")) throw error;
      await delay(300);
    }
  }
  await until('document.title==="Notes A"');
  await evaluate('document.getElementById("counter").click();document.getElementById("counter").click()');
  await until('document.getElementById("counter")?.textContent.endsWith(": 2")');
  const mdxToken=await evaluate('window.__hmrDocumentToken');
  const notes=project+'/app/notes/page.mdx';
  await write(notes,(await file(notes).text()).replace('First paragraph A.','First paragraph B.'));
  await until('document.body.textContent.includes("First paragraph B.")');
  assert(await evaluate('window.__hmrDocumentToken')===mdxToken,'MDX body edit refreshes without a reload');
  await write(notes,(await file(notes).text()).replace('title: Notes A','title: Notes B'));
  await until('document.title==="Notes B"');
  assert(await evaluate('window.__hmrDocumentToken')===mdxToken,'MDX frontmatter edit updates the title without a reload');
  await write(notes,(await file(notes).text()).replace('## Usage','## Getting started'));
  await until('document.getElementById("getting-started")?.textContent.startsWith("Getting started")');
  assert(await evaluate('window.__hmrDocumentToken')===mdxToken,'MDX heading edit refreshes without a reload');
  assert(await evaluate('window.__navigate && location.pathname==="/notes"'),'MDX refresh keeps the URL');
  // Pages that come and go: the route types follow, and writing them reloads nothing more.
  await mkdir(project+'/app/items/[id]',{recursive:true});
  await write(project+'/app/items/[id]/page.jsx','export default function Item({params}){return <h1>Item {params.id}</h1>;}');
  await typesUntil(text=>text.includes('"/items/[id]": '),'a new page joins the route types');
  await delay(1500);
  const typesToken=await until('window.__hmrDocumentToken');
  await delay(1500);
  assert(await evaluate('window.__hmrDocumentToken')===typesToken,'writing the route types does not reload the page');
  await remove(project+'/app/items',{recursive:true});
  await typesUntil(text=>text.includes('"/other": ')&&!text.includes('items'),'a deleted page leaves the route types');
  // Validated search params: typing into a box bound to the URL keeps the page.
  await write(project+'/search.js',`// A hand-written Standard Schema: the check needs no schema library.
import { defineSearch } from "@opentf/afw";
const read = (v) => {
  const page = v.page === undefined ? 1 : Number(v.page);
  if (!Number.isInteger(page) || page < 1) return { issues: [{ message: "a page number", path: ["page"] }] };
  return { value: { page, q: v.q ?? "" } };
};
export const search = defineSearch({ "~standard": { version: 1, vendor: "test", validate: read } });
`);
  await mkdir(project+'/app/find',{recursive:true});
  await write(project+'/app/find/page.jsx',`import { Link, router } from "@opentf/afw";
import { search } from "../../search.js";
export default function Find() {
  let clicks = $state(0);
  return <section id="find" style="min-height:3000px">
    <input id="q" value={search.value.q} oninput={(e) => search.set({ q: e.target.value, page: 1 }, { replace: true })} />
    <button id="next" onclick={() => search.set({ page: search.value.page + 1 })}>next</button>
    <Link href={search.href("/find", { page: 7 })}>seven</Link>
    <button id="clicks" onclick={() => clicks++}>{clicks}</button>
    <p id="found">page {search.value.page} q {search.value.q || "none"} rows {router.data?.rows ?? "none"}</p>
  </section>;
}
`);
  await delay(1500);
  await send('Page.navigate',{url:origin+'/find?page=2'});
  await until('document.getElementById("found")?.textContent==="page 2 q none rows none"');
  await evaluate('window.__find=document.getElementById("find");document.getElementById("clicks").click();document.getElementById("q").focus()');
  for(const key of 'ada') await send('Input.insertText',{text:key});
  await until('location.search==="?q=ada" && document.getElementById("found").textContent==="page 1 q ada rows none"');
  assert(await evaluate('document.activeElement.id==="q" && document.getElementById("q").value==="ada" && document.getElementById("find")===window.__find && document.getElementById("clicks").textContent==="1"'),'typing into a URL-bound box keeps the page, its state and focus');
  // A layout kept across a navigation still refreshes in place, around the page shown now.
  await evaluate('window.__navigate("/other")');
  await until('document.querySelector("main h1")?.textContent.startsWith("Other")');
  const layoutFile=project+'/app/layout.jsx';
  await write(layoutFile,(await file(layoutFile).text()).replace(/Layout [A-Z]/,'Layout K'));
  await until('document.getElementById("layout")?.textContent==="Layout K"');
  await until('document.querySelectorAll("main h1").length===1 && document.querySelector("main h1").textContent.startsWith("Other")');
  await evaluate('window.__main=document.querySelector("main");window.__navigate("/find?page=2")');
  await until('document.getElementById("found")?.textContent==="page 2 q none rows none"');
  assert(await evaluate('document.querySelector("main")===window.__main && document.querySelectorAll("main > *").length>0 && !document.body.textContent.includes("Other")'),'a refreshed layout is kept by the next navigation');
  const failures=errors.filter(error => error && !error.includes('/favicon.ico'));
  assert(failures.length===0,'no browser errors: '+JSON.stringify(failures));
  passed = true;

} finally {
  if (errors.some(error => error && !error.includes("/favicon.ico"))) console.error("Browser errors", JSON.stringify(errors));
  ws?.close();
  for (const child of children.reverse()) { child.kill(); await child.status; }
  const output = await Promise.all(logs);
  if (!passed || env.HMR_VERBOSE) for (const [out, err] of output) if (out || err) console.log("SERVER OUTPUT",out,err);
  await remove(project, { recursive: true });
  for (let retry = 0; retry < 5; retry++) { try { await remove(profile, { recursive: true }); break; } catch { await delay(100); } }
}
