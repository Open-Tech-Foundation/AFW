// Browser e2e for the mobile sidebar drawer — the half the `--dom` unit tests
// (tests/MobileDrawer.test.js) can't cover, because it depends on real CSS: the
// off-canvas transform, the 768px breakpoint, the slide-in, the backdrop, and the
// body-scroll lock.
//
// It is self-contained: it builds a tiny harness (drawer-harness.js — just <Sidebar> +
// <SidebarToggle>) with the afwc build plugin, serves it with the real theme CSS, and
// drives headless Chromium over the DevTools Protocol. No `afw build` of the website,
// no external deps — a static HTTP server + a ~40-line CDP client over a WebSocket.
//
//   esdev packages/afw-docs/tests/e2e/mobile-drawer.mjs
//
// Needs the workspace afwc debug build (../../../../target/debug/afwc) and Chromium
// (override with CHROME_BIN). Exits 0 if every assertion holds, 1 otherwise.

import { launchChrome } from "./chrome.js";
import { build } from "runtime:build";
import { exists, file } from "runtime:fs";
import { serve } from "runtime:http";
import { dirname, fromFileURL, join } from "runtime:path";
import { env } from "runtime:process";
import { Command } from "runtime:system";

const HERE = dirname(fromFileURL(import.meta.url));
const ROOT = dirname(dirname(dirname(dirname(HERE))));
const AFWC = env.AFWC_BIN || join(ROOT, "target/debug/afwc");
const THEME_CSS = join(ROOT, "packages/afw-docs/theme/index.css");
const ENTRY = join(HERE, "drawer-harness.js");
const CHROME = env.CHROME_BIN || "/usr/bin/chromium";
const MOBILE = { width: 390, height: 800, deviceScaleFactor: 1, mobile: true };
const DESKTOP = { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false };

if (!(await exists(AFWC))) {
  console.error(`✗ no afwc at ${AFWC} (run \`cargo build\` for the compiler first)`);
  throw new Error("afwc is required");
}

let passed = 0;
const ok = (label) => (passed++, console.log(`  ✓ ${label}`));
function assert(cond, label) {
  if (!cond) throw new Error(`assertion failed: ${label}`);
  ok(label);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Build the harness bundle (afwc compiles the .jsx imports) ────────────────
const afwPlugin = {
  name: "afw-jsx",
  transform: { filter: { id: /\.[jt]sx$/ }, handler: async (code, id) => {
    const proc = await new Command(AFWC, { args: ["build", "--component", "--stdin", id], stdin: code }).output();
    if (!proc.success) throw new Error(`afwc failed for ${id}:\n${new TextDecoder().decode(proc.stderr)}`);
    return { code: new TextDecoder().decode(proc.stdout), type: "js" };
  } },
};

const bundle = await build({ input: ENTRY, platform: "browser", plugins: [afwPlugin] });
const { output } = await bundle.generate({ format: "esm" });
const bundleJS = output.find((entry) => entry.type === "chunk" && entry.isEntry)?.code;
if (!bundleJS) throw new Error("no browser entry chunk produced");
const themeCSS = await file(THEME_CSS).text();
const html = `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><style>${themeCSS}</style></head>
<body><script type="module">${bundleJS}</script></body></html>`;

// ── Serve it ──────────────────────────────────────────────────────────────────
const server = serve({ hostname: "127.0.0.1", port: 0 }, () => new Response(html, { headers: { "content-type": "text/html" } }));
const origin = `http://127.0.0.1:${(await server.addr).port}`;

// ── Minimal CDP client (page-target WebSocket; no session plumbing) ───────────
async function fetchJSON(url) {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch {}
    await sleep(100);
  }
  throw new Error(`timed out fetching ${url}`);
}

const chrome = await launchChrome(CHROME, ["--hide-scrollbars"]);
const port = chrome.port;

async function connectPage() {
  const targets = await fetchJSON(`http://127.0.0.1:${port}/json`);
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = rej)));
  let id = 0;
  const pending = new Map();
  const waiters = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) {
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error")
        console.error("  [page error]", msg.params.args.map((a) => a.value || a.description).join(" "));
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].method === msg.method) waiters.splice(i, 1)[0].res(msg.params);
      }
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const m = ++id;
      pending.set(m, { res, rej });
      ws.send(JSON.stringify({ id: m, method, params }));
    });
  const once = (method) => new Promise((res) => waiters.push({ method, res }));
  return { send, once, close: () => ws.close() };
}

async function evalJS(client, expression) {
  const r = await client.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`eval: ${r.exceptionDetails.text} in ${expression}`);
  return r.result.value;
}

// Poll the geometry/style PROBE until `predicate(snapshot)` holds, then return that snapshot.
// Replaces the fixed settle sleeps: an open/close CSS transition (and a viewport media-query
// switch) advances over frames, so we wait for the *end state* the assertions check rather
// than guessing the animation's duration — headless still advances the transition over time.
async function waitForProbe(client, predicate, label, { timeout = 6000, interval = 40 } = {}) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const s = await evalJS(client, PROBE);
    if (predicate(s)) return s;
    if (Date.now() > deadline) throw new Error(`timed out (${timeout}ms) waiting for ${label}`);
    await sleep(interval);
  }
}

// Geometry/style probe for the three drawer pieces, read in-page.
const PROBE = `(() => {
  const aside = document.querySelector('#afw-sidebar');
  const backdrop = document.querySelector('.afwd-sidebar-backdrop');
  const burger = document.querySelector('.afwd-navbar-burger');
  const navNav = document.querySelector('.afwd-navbar-nav');
  const drawerLinks = document.querySelector('.afwd-drawer-links');
  const cs = (el) => el ? getComputedStyle(el) : null;
  const r = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, width: b.width }; };
  return {
    asideRect: aside ? r(aside) : null,
    asidePosition: aside ? cs(aside).position : null,
    asideVisibility: aside ? cs(aside).visibility : null,
    asideOpen: aside ? aside.classList.contains('is-open') : null,
    backdropDisplay: backdrop ? cs(backdrop).display : null,
    backdropOpacity: backdrop ? cs(backdrop).opacity : null,
    burgerDisplay: burger ? cs(burger).display : null,
    burgerExpanded: burger ? burger.getAttribute('aria-expanded') : null,
    bodyOverflow: getComputedStyle(document.body).overflow,
    asideRole: aside ? aside.getAttribute('role') : null,
    asideModal: aside ? aside.getAttribute('aria-modal') : null,
    pageInert: !!document.querySelector('[inert]'),
    shellInert: aside ? !!aside.closest('[inert]') : null,
    focus: document.activeElement ? (document.activeElement.className || document.activeElement.tagName) : null,
    hasSidebar: document.documentElement.hasAttribute('data-afw-has-sidebar'),
    linkCount: aside ? aside.querySelectorAll('.afwd-sidebar-link').length : 0,
    navNavDisplay: navNav ? cs(navNav).display : null,
    drawerLinksDisplay: drawerLinks ? cs(drawerLinks).display : null,
    drawerLinkCount: drawerLinks ? drawerLinks.querySelectorAll('.afwd-navbar-link').length : 0,
    drawerLinkLabels: drawerLinks ? Array.from(drawerLinks.querySelectorAll('a'), a => a.textContent.trim()) : [],
  };
})()`;

async function setViewport(client, vp) {
  await client.send("Emulation.setDeviceMetricsOverride", { ...vp, screenWidth: vp.width, screenHeight: vp.height });
}

async function run() {
  const client = await connectPage();
  const probe = () => evalJS(client, PROBE);
  await client.send("Page.enable");
  await client.send("Runtime.enable");

  // ── Mobile: drawer behavior ────────────────────────────────────────────────
  await setViewport(client, MOBILE);
  const loaded = client.once("Page.loadEventFired");
  await client.send("Page.navigate", { url: origin + "/" });
  await loaded;
  // Wait for client JS to mount (the Sidebar flags the root on mount).
  let s = await waitForProbe(client, (s) => s.hasSidebar, "the sidebar to mount (root flagged)");

  console.log("mobile (390px):");
  assert(s.hasSidebar, "sidebar mounted (root flagged)");
  assert(s.linkCount >= 2, "drawer rendered its nav tree");
  assert(s.burgerDisplay && s.burgerDisplay !== "none", "burger is visible on mobile");
  assert(s.navNavDisplay === "none", "navbar top-level links are hidden on mobile");
  assert(s.drawerLinksDisplay !== "none", "drawer surfaces the top-level links on mobile");
  assert(s.drawerLinkCount === 3, "drawer shows all three top-level links");
  assert(JSON.stringify(s.drawerLinkLabels) === JSON.stringify(["Home", "Docs", "API"]), "drawer anchors contain their slotted labels");
  assert(s.asideOpen === false, "drawer starts closed");
  assert(s.asideRect.right <= 1, "drawer is off-canvas to the left");
  assert(s.asideVisibility === "hidden", "drawer is visibility:hidden while closed");
  assert(s.backdropOpacity === "0", "backdrop is hidden");

  assert(s.asideRole === "dialog", "the mobile drawer is a dialog");
  assert(s.asideModal === null, "the closed drawer is not modal");

  // Open via the burger (focused first, as a keyboard user would have it).
  await evalJS(client, `(() => { const b = document.querySelector('.afwd-navbar-burger'); b.focus(); b.click(); })()`);
  s = await waitForProbe(
    client,
    (s) => s.asideOpen === true && s.backdropOpacity === "1" && s.asideVisibility === "visible" && s.asideRect.left >= -1 && String(s.focus).includes("afwd-sidebar-close"),
    "the drawer to finish opening (slid in, backdrop faded up, focus inside)",
  );
  assert(s.asideOpen === true, "burger opens the drawer");
  assert(s.asideRect.left >= -1 && s.asideRect.width > 0, "drawer slid into view");
  assert(s.asideVisibility === "visible", "drawer is visible when open");
  assert(s.backdropOpacity === "1", "backdrop is shown");
  assert(s.asideModal === "true", "the open drawer is modal (aria-modal)");
  assert(s.pageInert && s.shellInert === false, "the rest of the page is inert, the drawer is not");
  assert(String(s.focus).includes("afwd-sidebar-close"), "focus moves to the drawer's close button");
  assert(s.bodyOverflow !== "hidden", "the page's overflow is not locked (scroll is contained by CSS)");
  // Inert content outside the drawer cannot take focus.
  const outside = await evalJS(client, `(() => { const a = document.querySelector('main a, footer a, .afwd-navbar a'); a?.focus(); return a ? document.activeElement === a : null; })()`);
  assert(outside === false, "the inert page behind the drawer cannot be focused");
  assert(s.burgerExpanded === "true", "burger aria-expanded is true");

  // Backdrop click closes and releases the page.
  await evalJS(client, `document.querySelector('.afwd-sidebar-backdrop').click()`);
  s = await waitForProbe(
    client,
    (s) => s.asideOpen === false && !s.pageInert && s.burgerExpanded === "false",
    "the drawer to close via the backdrop (page released)",
  );
  assert(s.asideOpen === false, "backdrop click closes the drawer");
  assert(!s.pageInert && s.asideModal === null, "the page is released after close");
  assert(String(s.focus).includes("afwd-navbar-burger"), "focus returns to the burger");
  assert(s.burgerExpanded === "false", "burger aria-expanded back to false");

  // On a slow device the focus step can run before the slide-in has started: the open
  // panel must already be focusable then, or focus is lost for good.
  await client.send("Emulation.setCPUThrottlingRate", { rate: 20 });
  for (let i = 0; i < 4; i++) {
    await evalJS(client, `document.querySelector('.afwd-navbar-burger').click()`);
    await waitForProbe(client, (s) => s.asideOpen === true && String(s.focus).includes("afwd-sidebar-close"), "focus to move into the drawer on a slow device");
    await evalJS(client, `window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
    await waitForProbe(client, (s) => s.asideOpen === false && s.asideVisibility === "hidden", "the drawer to close again");
  }
  await client.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  ok("focus moves into the drawer on a slow device");

  // Re-open, then Escape closes.
  await evalJS(client, `document.querySelector('.afwd-navbar-burger').click()`);
  await waitForProbe(client, (s) => s.asideOpen === true, "the drawer to re-open");
  assert((await probe()).asideOpen === true, "burger re-opens the drawer");
  await evalJS(client, `window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
  s = await waitForProbe(
    client,
    (s) => s.asideOpen === false && s.backdropOpacity === "0",
    "Escape to close the drawer (backdrop faded out)",
  );
  assert(s.asideOpen === false, "Escape closes the drawer");
  assert(s.backdropOpacity === "0", "backdrop hidden again after Escape");

  // ── Desktop: sticky in-flow column, no burger ──────────────────────────────
  await setViewport(client, DESKTOP);
  s = await waitForProbe(
    client,
    (s) =>
      s.burgerDisplay === "none" &&
      s.asideVisibility === "visible" &&
      s.asidePosition === "sticky" &&
      s.asideRect.left >= 0 &&
      s.backdropDisplay === "none",
    "the desktop layout to apply (burger hidden, sidebar a sticky in-flow column)",
  );
  console.log("desktop (1280px):");
  assert(s.burgerDisplay === "none", "burger is hidden on desktop");
  assert(s.asideVisibility === "visible", "sidebar is visible on desktop");
  assert(s.asidePosition === "sticky", "sidebar is a sticky column on desktop");
  assert(s.asideRect.left >= 0, "sidebar sits in the page flow (not off-canvas)");
  assert(s.backdropDisplay === "none", "backdrop is removed on desktop");
  assert(s.navNavDisplay !== "none", "navbar top-level links are shown on desktop");
  assert(s.drawerLinksDisplay === "none", "drawer's top-level links are hidden on desktop");

  client.close();
}

try {
  await run();
  console.log(`\n✅ mobile-drawer e2e — ${passed} checks passed`);
} catch (err) {
  console.error(`\n❌ ${err.message}`);
  throw err;
} finally {
  await chrome.kill();
  await server.stop();
}
