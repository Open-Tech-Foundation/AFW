// Real-browser check of a docs site built with the Vite workflow
// (`tsr test-e2e-docs-vite`): build the fixture site, serve it with `vite preview`, and
// in headless Chrome confirm prerendered pages hydrate in place, the sidebar navigates
// on the client, search finds a page through the index the build wrote, and the theme meets
// WCAG 2.2 AA as far as axe-core can tell (scripts/axe.mjs).
//
// Run with Node: `node packages/afw-docs/node-tests/e2e-vite.mjs`.

import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

import { preview } from "vite";

import { axeAudit } from "../../../scripts/axe.mjs";
import { copySite, pkg } from "./helpers.mjs";

const chrome = process.env.CHROME_BIN || process.env.CHROMIUM_BIN || "/usr/bin/chromium";
const results = [];
function check(ok, label) {
  results.push([ok, label]);
  console.log(`${ok ? "PASS" : "FAIL"} ${label}`);
}

// Recorded before any page script runs: nodes removed from the prerendered #app. A
// <Portal> moving its content to <body> is a relocation by design, not a rebuild.
const WATCH_ADOPTION = `
  window.__removed = [];
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.removedNodes) {
      if (n.nodeType === 1 && r.target.closest?.("#app") && !n.hasAttribute("data-afw-portal")) window.__removed.push(n.outerHTML.slice(0, 60));
    }
  }).observe(document, { childList: true, subtree: true });
`;

const { dir, cleanup } = await copySite();
const profile = await mkdtemp(join(tmpdir(), "afw-docs-vite-chrome-"));
let server, browser, ws;
try {
  await promisify(execFile)(process.execPath, [join(pkg, "node_modules", "vite", "bin", "vite.js"), "build", "--logLevel", "error"], { cwd: dir });
  server = await preview({ root: dir, logLevel: "silent", preview: { port: 0, host: "127.0.0.1" } });
  const origin = server.resolvedUrls.local[0].replace(/\/$/, "");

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
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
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

  await send("Page.navigate", { url: `${origin}/docs/getting-started` });
  check(await until("document.readyState === 'complete' && !!document.querySelector('.afwd-sidebar-link')"), "the prerendered docs page loads with its sidebar");
  await delay(400);
  check((await evaluate("JSON.stringify(window.__removed)")) === "[]", `the page hydrates in place (removed: ${await evaluate("JSON.stringify(window.__removed)")})`);

  await evaluate("window.__marker = 'kept'");
  // The docs layout stays between pages: same sidebar, and everything around the page follows.
  const around = `JSON.stringify({
    kept: document.querySelector('#afw-sidebar') === window.__sidebar,
    pages: document.querySelectorAll('.afwd-prose h1').length,
    crumb: document.querySelector('.afwd-breadcrumbs').textContent.trim().endsWith(document.querySelector('.afwd-sidebar-nav [aria-current="page"]')?.textContent.trim() ?? '?'),
    toc: [...document.querySelectorAll('.afwd-toc-link')].map((a) => a.getAttribute('href').slice(1)).join() === [...document.querySelectorAll('#afw-content :is(h2, h3)[id]')].map((h) => h.id).join(),
    active: [...document.querySelectorAll('.afwd-sidebar-nav [aria-current="page"]')].map((a) => new URL(a.href).pathname).join() === location.pathname,
    neighbours: ![...document.querySelectorAll('.afwd-page-link')].some((a) => new URL(a.href).pathname === location.pathname),
  })`;
  const follows = JSON.stringify({ kept: true, pages: 1, crumb: true, toc: true, active: true, neighbours: true });
  await evaluate("window.__sidebar = document.querySelector('#afw-sidebar')");
  await evaluate(`[...document.querySelectorAll('.afwd-sidebar-link')].find((a) => a.textContent.includes('Advanced guide')).click()`);
  check(await until("location.pathname === '/docs/guides/advanced' && document.querySelector('h1')?.textContent.includes('Advanced guide')"), "the sidebar navigates on the client");
  check((await evaluate("window.__marker")) === "kept", "sidebar navigation does not reload");
  check(await until(`document.querySelector('.afwd-sidebar-link.afwd-active')?.textContent.includes('Advanced guide')`), "the active sidebar link follows the route");

  check(await until(`${around} === '${follows}'`, 3000), `the sidebar stays, and breadcrumbs, outline and pagination follow the page (${await evaluate(around)})`);
  // The outline tracks the headings of the page shown now.
  await evaluate("(document.querySelector('#afw-content h2[id]'))?.scrollIntoView()");
  check(await until("!document.querySelector('#afw-content h2[id]') || !!document.querySelector('.afwd-toc-link.afwd-active')", 3000), "the outline highlights the section in view");
  const before = await evaluate("location.pathname");
  await evaluate("document.querySelector('.afwd-page-prev').click()");
  check(await until(`location.pathname !== '${before}' && ${around} === '${follows}'`, 3000), `and again after the pagination link (${await evaluate(around)})`);
  await evaluate("history.back()");
  check(await until(`location.pathname === '${before}' && ${around} === '${follows}'`, 3000), "and after going back");

  await evaluate("document.querySelector('.afwd-search-trigger').click()");
  check(await until("document.querySelector('.afwd-search-modal')?.open === true"), "the search dialog opens");
  check(await until("document.querySelector('.afwd-search-modal')?.matches(':modal') && document.activeElement?.classList.contains('afwd-search-input-field')"), "the search opens as a modal, with focus in its field");
  await evaluate(`(() => { const input = document.querySelector('.afwd-search-input-field'); input.value = 'quixotic'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  check(await until(`[...document.querySelectorAll('.afwd-search-result')].some((r) => r.getAttribute('href')?.startsWith('/docs/guides/advanced'))`), "search finds the page through the built index");
  // Real Escape key presses. In a search field with text the first one clears the field
  // (native behaviour); the next is the dialog's close request, and `close` resets it.
  const escape = async () => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  };
  await escape();
  check(await until("document.querySelector('.afwd-search-input-field').value === ''"), "Escape first clears the search field");
  await escape();
  check(await until("document.querySelector('.afwd-search-modal')?.open === false && !document.querySelector('.afwd-search-result')"), "the next Escape closes the search and clears its results");

  // Accessibility: each kind of page in both themes, wide and at 320px, then what opens.
  const source = await readFile(createRequire(join(pkg, "../../package.json")).resolve("axe-core/axe.min.js"), "utf8");
  const audit = axeAudit({ evaluate, send, source });
  const clean = async (label, problems) => check(problems.length === 0, `${label}${problems.length ? `:\n  ${problems.join("\n  ")}` : ""}`);
  const open = async (path, width) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: origin + path });
    await until(`document.readyState === 'complete' && location.pathname.replace(/\\/$/, '') === '${path}' && !!document.querySelector('.afwd-search-trigger')`);
    await delay(300);
  };
  for (const path of ["/docs/guides/advanced", "/blog", "/blog/hello"]) {
    await open(path, 1280);
    await clean(`${path} meets WCAG AA`, await audit());
    await clean(`${path} fits a 320px screen`, await audit.reflow());
    await clean(`${path} meets WCAG AA at 320px`, await audit());
  }
  // A fallback font can be shorter than ours, so the size must not come from the text.
  await open("/docs/guides/advanced", 1280);
  const short = await evaluate(`(() => {
    const links = [...document.querySelectorAll('.afwd-toc-link')];
    for (const link of links) link.style.lineHeight = '1';
    return links.length ? links.map((link) => link.getBoundingClientRect().height).filter((h) => h < 24) : ['no links'];
  })()`);
  check(short.length === 0, `outline links are at least 24px tall in any font (${JSON.stringify(short)})`);
  await open("/docs/guides/advanced", 1280);
  await evaluate("document.querySelector('.afwd-search-trigger').click()");
  await until("document.activeElement?.classList.contains('afwd-search-input-field')");
  await send("Input.insertText", { text: "quixotic" });
  check(await until("!!document.querySelector('.afwd-search-result.is-active')"), "the first search result is highlighted");
  await clean("the search dialog meets WCAG AA", await audit());
  await open("/docs/guides/advanced", 390);
  await evaluate("document.querySelector('[aria-controls=\"afw-sidebar\"]').click()");
  check(await until("document.querySelector('#afw-sidebar').getAttribute('aria-modal') === 'true' && document.querySelector('#afw-sidebar').contains(document.activeElement)"), "the mobile drawer opens");
  await clean("the mobile drawer meets WCAG AA", await audit());

  check(errors.length === 0, `no browser errors: ${JSON.stringify(errors)}`);
} catch (error) {
  check(false, `unexpected error: ${error?.stack ?? error}`);
} finally {
  ws?.close();
  browser?.kill();
  await server?.close();
  await cleanup();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}

const failed = results.filter(([ok]) => !ok).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed` : `\nAll ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
