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

  // The search field's combobox: focus stays in the field, the arrow keys move the selection.
  const press = async (key, code = key, vk = 0, text) => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
  };
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, ...(type === "mouseMoved" ? {} : { button: "left", clickCount: 1 }) });
  const middle = (selector) => evaluate(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
  const clickOn = async (selector) => {
    const [x, y] = await middle(selector);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await mouse(type, x, y);
  };
  const searchState = `(() => {
    const input = document.querySelector('.afwd-search-input-field'), options = [...document.querySelectorAll('.afwd-search-results [role=option]')];
    return { focused: document.activeElement === input, options: options.length, selected: options.findIndex((o) => o.getAttribute('aria-selected') === 'true'),
      points: options.findIndex((o) => o.id === input.getAttribute('aria-activedescendant')), controls: document.getElementById(input.getAttribute('aria-controls'))?.getAttribute('role'),
      expanded: input.getAttribute('aria-expanded'), status: document.querySelector('.afwd-search-modal [role=status]').textContent };
  })()`;
  await clickOn(".afwd-search-trigger");
  await until("document.activeElement?.classList.contains('afwd-search-input-field')");
  await send("Input.insertText", { text: "guide" });
  await until("document.querySelectorAll('.afwd-search-result').length > 1", 3000);
  let found = await evaluate(searchState);
  check(found.options > 1 && found.selected === 0 && found.points === 0 && found.controls === "listbox" && found.expanded === "true" && found.status === `${found.options} results`, `the field names its selected result, and the count is announced (${JSON.stringify(found)})`);
  await press("ArrowDown", "ArrowDown", 40);
  found = await evaluate(searchState);
  check(found.focused && found.selected === 1 && found.points === 1, `ArrowDown selects the next one, with focus still in the field (${JSON.stringify(found)})`);
  await press("ArrowUp", "ArrowUp", 38);
  await press("ArrowUp", "ArrowUp", 38);
  found = await evaluate(searchState);
  check(found.selected === found.options - 1 && found.points === found.selected, "ArrowUp wraps to the last");
  const target = await evaluate("document.querySelector('.afwd-search-result[aria-selected=true]').getAttribute('href')");
  await press("Enter", "Enter", 13, "\r");
  const samePage = (href) => `location.pathname.replace(/\\/$/, '') === new URL(${JSON.stringify(href)}, location.href).pathname.replace(/\\/$/, '')`;
  check(await until(`${samePage(target)} && !document.querySelector('.afwd-search-modal').open`), `Enter goes to it and closes the search (${target})`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 2 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 2 });
  check(await until("document.querySelector('.afwd-search-modal').matches(':modal') && document.activeElement?.classList.contains('afwd-search-input-field')"), "Ctrl+K opens it again");
  await send("Input.insertText", { text: "zzzz" });
  check(await until("document.querySelector('.afwd-search-status').textContent.startsWith('No results')"), "no match says so");
  await clickOn(".afwd-search-modal .afw-ui-dialog-x");
  check(await until("!document.querySelector('.afwd-search-modal').open && document.querySelector('.afwd-search-input-field').value === ''"), "the close button closes and clears it");
  await clickOn(".afwd-search-trigger");
  await until("document.querySelector('.afwd-search-modal').matches(':modal')");
  await delay(200);
  for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, 20, 500);
  check(await until("!document.querySelector('.afwd-search-modal').open"), "and so does a press outside");

  // The theme menu, from the keyboard, and its hint.
  const themeMenu = "document.querySelector('.afwd-theme [popover=auto]').matches(':popover-open')";
  const hint = "document.querySelector('.afwd-theme [popover=hint]').matches(':popover-open')";
  const item = "document.activeElement.textContent.trim()";
  await mouse("mouseMoved", ...(await middle(".afwd-theme-trigger")));
  check(await until(hint), "hovering the theme button shows its hint");
  await press("Escape", "Escape", 27);
  check(await until(`!${hint}`), "Escape closes the hint");
  await mouse("mouseMoved", 20, 500);
  await evaluate("document.querySelector('.afwd-theme-trigger').focus()");
  await press("Enter", "Enter", 13, "\r");
  check(await until(`${themeMenu} && ${item} === 'Light'`), `Enter opens the theme menu on its first mode (${await evaluate(item)})`);
  await press("ArrowDown", "ArrowDown", 40);
  check(await until(`${item} === 'Dark'`), "ArrowDown moves to the next");
  await press("Enter", "Enter", 13, "\r");
  check(await until(`!${themeMenu} && document.documentElement.dataset.theme === 'dark' && localStorage.getItem('theme') === 'dark'`), "Enter applies it and closes the menu");
  check(await evaluate("document.activeElement.classList.contains('afwd-theme-trigger')"), "focus returns to the button");
  await clickOn(".afwd-theme-trigger");
  check(await until(`${themeMenu} && document.querySelector('.afwd-theme-item[aria-checked=true]').textContent.trim() === 'Dark'`), "the menu marks the mode in use");
  await delay(200);
  const place = await evaluate("(() => { const m = document.querySelector('.afwd-theme [popover=auto]').getBoundingClientRect(), t = document.querySelector('.afwd-theme-trigger').getBoundingClientRect(); return [Math.round(m.right - t.right), Math.round(m.top - t.bottom)]; })()");
  check(place[0] === 0 && place[1] > 0 && place[1] < 12, `it hangs under the button, end to end (${place})`);
  await clickOn(".afwd-theme-item:first-child");
  await until("document.documentElement.dataset.theme !== 'dark'");
  await evaluate("localStorage.removeItem('theme')");

  // Tabs.
  await send("Page.navigate", { url: origin + "/docs/guides/advanced" });
  await until("document.readyState === 'complete' && !!document.querySelector('.afwd-tabs [role=tab]')");
  await delay(300);
  await evaluate("document.querySelector('.afwd-tabs [role=tab]').focus()");
  await press("ArrowRight", "ArrowRight", 39);
  check(await until("(() => { const t = [...document.querySelectorAll('.afwd-tabs')[0].querySelectorAll('[role=tab]')]; const p = document.querySelector(`[aria-labelledby=${t[1].id}]`); return document.activeElement === t[1] && t[1].getAttribute('aria-selected') === 'true' && !p.hidden && p.querySelector('pre').checkVisibility() && !document.querySelector(`[aria-labelledby=${t[0].id}]`).querySelector('pre').checkVisibility(); })()"), "ArrowRight selects the next tab and shows its panel");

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
  check(await until("!!document.querySelector('.afwd-search-result[aria-selected=true]')"), "the first search result is highlighted");
  await clean("the search dialog meets WCAG AA", await audit());
  await open("/docs/guides/advanced", 1280);
  await evaluate("document.querySelector('.afwd-theme-trigger').click()");
  await until(themeMenu);
  await delay(200);
  await clean("the theme menu meets WCAG AA", await audit());
  await open("/docs/guides/advanced", 390);
  await evaluate("document.querySelector('[aria-controls=\"afw-sidebar\"]').click()");
  check(await until("document.querySelector('#afw-sidebar').getAttribute('aria-modal') === 'true' && document.querySelector('#afw-sidebar').contains(document.activeElement)"), "the mobile drawer opens");
  await clean("the mobile drawer meets WCAG AA", await audit());

  // A long code block scrolls in itself; a short one, and paper, show everything.
  await open("/docs/guides/advanced", 1280);
  const blocks = `(() => { const pres = [...document.querySelectorAll('.afw-code pre')].filter((p) => p.checkVisibility()); return pres.map((p) => [p.clientHeight, p.scrollHeight > p.clientHeight]); })()`;
  check((await evaluate(blocks)).every(([, scrolls]) => !scrolls), "short code blocks do not scroll");
  await evaluate(`(() => { const pre = [...document.querySelectorAll('.afw-code pre')].find((p) => p.checkVisibility()); pre.id = 'long'; pre.firstElementChild.textContent = Array.from({ length: 60 }, (_, i) => 'line ' + i).join('\\n'); pre.focus(); })()`);
  const long = (what) => evaluate(`document.querySelector('#long').${what}`);
  check((await long("clientHeight")) === 480 && (await long("scrollHeight")) > 1000, `a long one is limited to 30rem (${await long("clientHeight")}px)`);
  await press("End", "End", 35);
  check(await until("document.querySelector('#long').scrollTop > 500"), "and scrolls from the keyboard");
  await clean("a long code block meets WCAG AA", await audit());
  await send("Emulation.setDeviceMetricsOverride", { width: 800, height: 400, deviceScaleFactor: 1, mobile: false });
  check((await long("clientHeight")) === 300, `on a low screen it leaves room for the page (${await long("clientHeight")}px)`);
  await send("Emulation.setEmulatedMedia", { media: "print" });
  check((await long("scrollHeight")) === (await long("clientHeight")), "print shows all of it");
  await send("Emulation.setEmulatedMedia", { media: "" });

  // On a site that also loads the UI kit's theme (first), these parts keep the docs look.
  await open("/docs/guides/advanced", 1280);
  const kitTheme = (await Promise.all(["tokens.css", "theme.css"].map((f) => readFile(join(pkg, "../afw-ui-theme", f), "utf8")))).join("\n").replace(/@import[^;]*;/g, "");
  const looks = `(() => {
    const read = (selector, ...props) => { const c = getComputedStyle(document.querySelector(selector)); return props.map((p) => c.getPropertyValue(p)).join(" "); };
    const box = ["display", "height", "padding", "border-top-width", "border-radius", "background-color", "color"];
    return JSON.stringify([read(".afwd-navbar-menu-toggle", "display"), ...[".afwd-tab[aria-selected=true]", ".afwd-theme-item", ".afwd-theme-trigger"].flatMap((s) => ["::before", "::after"].map((p) => getComputedStyle(document.querySelector(s), p).content)), read(".afwd-theme-trigger", ...box), read(".afwd-tab", "height", "padding", "border-top-width", "border-radius", "background-color", "color"),
      read(".afwd-theme [popover=auto]", "padding", "border-radius", "background-color", "color"), read(".afwd-tooltip [popover=hint]", "padding", "border-top-width", "background-color", "color"),
      read(".afwd-search-modal", "width", "padding", "border-radius", "background-color"), read(".afwd-search-modal .afw-ui-dialog-x", "position", "width", "height", "background-color")]);
  })()`;
  const alone = await evaluate(looks);
  await evaluate(`(() => { const style = document.createElement("style"); style.textContent = ${JSON.stringify(kitTheme)}; document.head.prepend(style); })()`);
  await delay(300);
  const beside = await evaluate(looks);
  check(alone === beside && alone.startsWith('["none"'), `beside the kit's theme they look the same (${alone === beside ? "same" : `${alone} / ${beside}`})`);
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
