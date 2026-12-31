// Real-browser suite for @opentf/afw-ui: a prerendered (SSG) page in headless Chromium,
// driven with trusted keyboard and pointer input over the DevTools protocol.
//
// Why it exists: the unit suites run in esdev's DOM realm, which has no invoker
// commands, focusgroup, interest invokers or anchor positioning — so they only ever test
// our fallbacks — and it delivers custom-element reactions differently from a browser.
// The kit once passed every unit test while Chrome lost a dialog's context, never fired
// `onfocusout`, and left a menu at 0,0. This suite drives the native paths, and the
// server-render → adopt path no unit test reaches:
//
//   1. Server HTML works before any script: an invoker trigger opens its dialog.
//   2. Hydration adopts the server DOM: no kit node is replaced, ids are unchanged,
//      nothing is logged.
//   3. Keyboard and pointer behavior on the native platform features.
//   4. WCAG 2.2 AA as far as axe-core can tell (scripts/axe.mjs), closed and open.
//
//   esdev packages/afw-ui/e2e/run.mjs
//
// Builds the fixture with `esdev build --config=esdev.ui-kit.json` (prerender included),
// serves packages/afw-ui/e2e/dist, and needs Chromium (CHROME_BIN overrides) and the
// workspace afwc build (AFWC_BIN overrides). Exits 1 on any failed assertion.

import { axeAudit } from "../../../scripts/axe.mjs";
import { launchChrome } from "../../afw-docs/tests/e2e/chrome.js";
import { exists, file } from "runtime:fs";
import { serve } from "runtime:http";
import { dirname, extname, fromFileURL, join, normalize } from "runtime:path";
import { env, exit } from "runtime:process";
import { Command } from "runtime:system";

const HERE = dirname(fromFileURL(import.meta.url));
const ROOT = dirname(dirname(dirname(HERE)));
const DIST = join(HERE, "dist");
const AFWC = env.AFWC_BIN || join(ROOT, "target/debug/afwc");
const CHROME = env.CHROME_BIN || "/usr/bin/chromium";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
const failures = [];
function check(cond, label, detail) {
  if (cond) {
    passed++;
    console.log(`    ✓ ${label}`);
  } else {
    failures.push(label);
    console.log(`    ✗ ${label}${detail === undefined ? "" : `  — ${JSON.stringify(detail)}`}`);
  }
}

// ── Build ─────────────────────────────────────────────────────────────────────
if (!(await exists(AFWC))) {
  console.error(`✗ no afwc at ${AFWC} (run \`cargo build\` first)`);
  exit(1);
}
console.log("• building the fixture (SSG)…");
const built = await new Command("esdev", {
  args: ["build", "--config=esdev.ui-kit.json"],
  cwd: ROOT,
  env: { AFWC_BIN: AFWC },
  stdout: "piped",
  stderr: "piped",
}).output();
if (!built.success) {
  console.error(new TextDecoder().decode(built.stdout) + new TextDecoder().decode(built.stderr));
  console.error("✗ fixture build failed");
  exit(1);
}

// The app without the theme: the headless kit and Tailwind classes only.
const own = await new Command("esdev", { args: ["build", "--config=esdev.ui-headless.json"], cwd: ROOT, env: { AFWC_BIN: AFWC }, stdout: "piped", stderr: "piped" }).output();
if (!own.success) {
  console.error(new TextDecoder().decode(own.stdout) + new TextDecoder().decode(own.stderr));
  console.error("✗ headless fixture build failed");
  exit(1);
}

// ── Serve dist ────────────────────────────────────────────────────────────────
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain" };
const serveDir = (dir) =>
  serve({ hostname: "127.0.0.1", port: 0 }, async (request) => {
    let path = decodeURIComponent(new URL(request.url).pathname);
    if (path.endsWith("/")) path += "index.html";
    const target = normalize(join(dir, path));
    if (!target.startsWith(dir) || !(await exists(target))) return new Response("not found", { status: 404 });
    return new Response(file(target).stream(), { headers: { "content-type": TYPES[extname(target)] ?? "application/octet-stream" } });
  });
const server = serveDir(DIST);
const ownServer = serveDir(join(HERE, "headless/dist"));
const origin = `http://127.0.0.1:${(await server.addr).port}`;
const ownOrigin = `http://127.0.0.1:${(await ownServer.addr).port}`;

// ── CDP ───────────────────────────────────────────────────────────────────────
const chrome = await launchChrome(CHROME, ["--hide-scrollbars", "--window-size=1100,900"]);
async function connect() {
  let targets;
  for (let i = 0; i < 60 && !targets; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${chrome.port}/json`)).json();
    } catch {
      await sleep(100);
    }
  }
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = rej)));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const m = ++id;
      pending.set(m, { res, rej });
      ws.send(JSON.stringify({ id: m, method, params }));
    });
  return { send, close: () => ws.close() };
}
const cdp = await connect();
const js = async (expression) => {
  const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`eval: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};
const until = async (expression, ms = 3000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await js(expression)) return true;
    await sleep(25);
  }
  return false;
};

// Trusted input: what a person's keyboard and mouse send, so the browser runs its native
// behavior (invoker commands, focusgroup arrows, interest, light dismiss).
const KEYS = {
  Enter: { code: "Enter", keyCode: 13, text: "\r" },
  " ": { code: "Space", keyCode: 32, text: " " },
  Escape: { code: "Escape", keyCode: 27 },
  Tab: { code: "Tab", keyCode: 9 },
  ArrowDown: { code: "ArrowDown", keyCode: 40 },
  ArrowUp: { code: "ArrowUp", keyCode: 38 },
  ArrowRight: { code: "ArrowRight", keyCode: 39 },
  ArrowLeft: { code: "ArrowLeft", keyCode: 37 },
  End: { code: "End", keyCode: 35 },
  Home: { code: "Home", keyCode: 36 },
  PageUp: { code: "PageUp", keyCode: 33 },
  PageDown: { code: "PageDown", keyCode: 34 },
  Backspace: { code: "Backspace", keyCode: 8 },
  ContextMenu: { code: "ContextMenu", keyCode: 93 },
};
async function press(key, { shift = false } = {}) {
  const modifiers = shift ? 8 : 0;
  const k = KEYS[key] ?? { code: `Key${key.toUpperCase()}`, keyCode: key.toUpperCase().charCodeAt(0), text: key };
  // `keyDown` with no text does not bring up a context menu; `rawKeyDown` is what a real key sends.
  await cdp.send("Input.dispatchKeyEvent", { type: key === "ContextMenu" ? "rawKeyDown" : "keyDown", modifiers, key, code: k.code, windowsVirtualKeyCode: k.keyCode, text: k.text });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", modifiers, key, code: k.code, windowsVirtualKeyCode: k.keyCode });
  await sleep(60);
}
async function center(selector) {
  return js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
}
async function click(selector) {
  await js(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: "nearest", behavior: "instant" })`);
  const { x, y } = await center(selector);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await sleep(80);
}
const active = () => js(`(document.activeElement?.id || document.activeElement?.textContent || "").trim()`);

// At document start: tag every node the parser inserts (a rebuilt subtree drops them),
// remember the server ids, and collect anything logged.
const OBSERVER = `
  window.__removed = [];
  window.__errors = [];
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) if (!window.__parsed && !n.__server) n.__server = true;
      for (const n of r.removedNodes) if (n.__server && n.nodeType === 1 && (n.className || "").toString().includes("afw-ui-")) window.__removed.push(n.id ? n.className + "#" + n.id : n.className);
    }
  }).observe(document, { childList: true, subtree: true }); // no documentElement yet at document start
  document.addEventListener("readystatechange", () => {
    if (document.readyState !== "interactive") return;
    window.__parsed = true;
    window.__serverIds = [...document.querySelectorAll("[id^='afw-']")].map((el) => el.id);
  });
  addEventListener("error", (e) => window.__errors.push(String(e.message)));
  addEventListener("afw:error", (e) => window.__errors.push(String(e.detail && e.detail.error)));
  const ce = console.error;
  console.error = (...a) => { window.__errors.push(a.map(String).join(" ")); ce(...a); };
`;

async function load({ scripts = true, path = "/" } = {}) {
  await cdp.send("Emulation.setScriptExecutionDisabled", { value: !scripts });
  await cdp.send("Page.navigate", { url: `${origin}${path}` });
  await until(`document.readyState === "complete"`, 5000);
  // Hydrated: the tooltip (/) or the shell's layout (/shell) is set on mount.
  if (scripts) {
    await until(
      path === "/"
        ? `!!document.querySelector("#share")?.getAttribute("aria-describedby")`
        : path === "/forms/"
        ? `document.querySelector("#some")?.indeterminate === true` // set by an effect
        : path === "/menu/"
        ? `window.__afwMenuReady === true`
        : path === "/data/"
        ? `window.__afwDataReady === true`
        : path === "/status/"
        ? `window.__afwStatusReady === true`
        : ["/numbers/", "/picker/", "/upload/", "/dates/", "/confirm/", "/toggles/", "/dialogs/", "/details/", "/form/", "/texts/", "/steps/", "/tree/", "/extras/", "/rail/", "/navbar/", "/panels/", "/virtual/", "/longtable/", "/more/", "/fields/", "/essentials/", "/sections/", "/options/", "/commands/", "/tabs/", "/clock/"].includes(path)
        ? `window.__afwReady === true`
        : path === "/responsive/"
        ? `document.readyState === "complete"`
        : `!!window.__afwShellReady || document.querySelector(".afw-ui-shell-sidebar")?.isConnected && document.readyState === "complete"`,
      5000,
    );
  }
  await sleep(150);
}
const viewport = (width, height = 900) =>
  cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });

// Close `el` and watch every frame until it is gone: its box (without the slide, which is a
// `translate`) must stay where it was open. A rule that applies only while it is open lets the
// browser's own dialog or popover position show for the length of the exit.
const closesInPlace = async (el, close, label) => {
  const seen = await js(`(async () => {
    const el = ${el};
    const inner = [...el.querySelectorAll("*")].find((e) => e.offsetHeight); // the content must not shift either
    const box = () => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, (inner ?? el).getBoundingClientRect().top - el.getBoundingClientRect().top].map(Math.round).join();
    const open = box(), boxes = new Set();
    let frames = 0;
    ${close};
    const end = performance.now() + 1500;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      if (getComputedStyle(el).display === "none") break;
      frames++;
      boxes.add(box());
    }
    return { open, frames, moved: [...boxes].filter((b) => b !== open), gone: getComputedStyle(el).display === "none" };
  })()`);
  check(seen.frames > 1 && seen.gone && seen.moved.length === 0, label, seen);
};

// ── Run ───────────────────────────────────────────────────────────────────────
try {
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const audit = axeAudit({ evaluate: js, send: cdp.send, source: await file(join(ROOT, "node_modules/axe-core/axe.min.js")).text() });
  const clean = (label, problems) => check(problems.length === 0, label, problems);
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: OBSERVER });

  console.log("\n▶ hydration");
  await load();
  const hydration = await js(`(() => {
    const dialog = document.querySelector("dialog.afw-ui-dialog");
    const ids = [...document.querySelectorAll("[id^='afw-']")].map((el) => el.id);
    return {
      removed: window.__removed, errors: window.__errors,
      dialogAdopted: !!dialog.__server, tabAdopted: !!document.querySelector(".afw-ui-tab").__server,
      idsKept: (window.__serverIds || []).every((id) => ids.includes(id)), serverIds: (window.__serverIds || []).length,
      commandfor: document.querySelector(".afw-ui-dialog-trigger").getAttribute("commandfor") === dialog.id,
    };
  })()`);
  // #split is the one paragraph a slotted <div> makes the parser split: rebuilt on purpose.
  const replaced = hydration.removed.filter((c) => !c.endsWith("#split"));
  check(replaced.length === 0, "no server-rendered kit node was replaced", replaced);
  const split = await js(`(() => { const p = document.querySelector("#split"); return { tag: p?.tagName, block: !!p?.querySelector(".blk")?.__server, text: p?.textContent.replace(/\\s+/g, " ").trim(), paras: p?.parentElement.querySelectorAll("p").length }; })()`);
  check(split.tag === "P" && split.block && split.text === "Before block after" && split.paras === 1, "a block slotted into Text: one paragraph, rebuilt around the served nodes", split);
  check(hydration.dialogAdopted && hydration.tabAdopted, "the dialog and tabs are the server nodes");
  check(hydration.idsKept && hydration.serverIds > 0, "every server id is still there", hydration.serverIds);
  check(hydration.commandfor, "trigger and dialog still agree after hydration");
  check(hydration.errors.length === 0, "nothing logged", hydration.errors);

  console.log("\n▶ server HTML, before any script");
  await load({ scripts: false });
  const server = await js(`(() => {
    const trigger = document.querySelector(".afw-ui-dialog-trigger");
    const dialog = document.querySelector("dialog.afw-ui-dialog");
    const tabs = [...document.querySelectorAll(".afw-ui-tab")];
    const panels = [...document.querySelectorAll(".afw-ui-tab-panel")];
    const label = document.querySelector(".afw-ui-field-label");
    const input = document.querySelector("input[name=email]");
    return {
      commandfor: trigger.getAttribute("commandfor"), dialogId: dialog.id,
      labelledby: dialog.getAttribute("aria-labelledby"), title: document.getElementById(dialog.getAttribute("aria-labelledby"))?.textContent,
      selected: tabs.map((t) => t.getAttribute("aria-selected")), hidden: panels.map((p) => p.getAttribute("hidden")),
      panelLabels: panels.map((p, i) => p.getAttribute("aria-labelledby") === tabs[i].id),
      labelFor: label.getAttribute("for") === input.id, described: input.getAttribute("aria-describedby"),
      uidHosts: document.querySelectorAll("[data-afw-uid]").length,
      roles: [".afw-ui-tab-list", ".afw-ui-tab", ".afw-ui-menu-list", ".afw-ui-menu-item"].map((s) => document.querySelector(s).getAttribute("role")),
      type: [...document.querySelectorAll("#type .afw-ui-heading, #type .afw-ui-text, #type .afw-ui-link, #type kbd, #type pre")].map((e) => e.tagName),
    };
  })()`);
  check(server.type.join() === "H2,H3,P,P,P,P,A,KBD,KBD,KBD,PRE", "typography renders its real elements on the server", server.type);
  check(server.commandfor && server.commandfor === server.dialogId, "the trigger's commandfor names the dialog", server);
  check(server.title === "Delete this project?", "the dialog is named by its title");
  check(JSON.stringify(server.selected) === '["false","true","false"]', "the default tab is selected in the HTML", server.selected);
  check(JSON.stringify(server.hidden) === '["until-found",null,"until-found"]', "other panels are hidden until found", server.hidden);
  check(server.panelLabels.every(Boolean), "each panel is labelled by its tab");
  check(server.labelFor && !!server.described, "the field label and description are linked");
  check(server.roles.join() === "tablist,tab,menu,menuitem", "tabs and menus have their roles in the HTML", server.roles);
  check(server.uidHosts > 0, "hosts carry their $id base (data-afw-uid)", server.uidHosts);
  await click(".afw-ui-dialog-trigger");
  check(await until(`document.querySelector("dialog.afw-ui-dialog").matches(":modal")`), "the trigger opens the dialog with no script (invoker)");

  await load(); // scripts back on for the interaction checks
  console.log("\n▶ dialog (keyboard)");
  await js(`document.querySelector(".afw-ui-dialog-trigger").focus()`);
  await press("Enter");
  check(await until(`document.querySelector("dialog.afw-ui-dialog").matches(":modal")`), "Enter on the trigger opens it as a modal");
  check((await active()) === "keep", "focus moves to the autofocus button", await active());
  await press("Escape");
  check(await until(`!document.querySelector("dialog.afw-ui-dialog").open`), "Esc closes it");
  check((await active()) === "dialog-trigger", "focus returns to the trigger", await active());

  console.log("\n▶ menu (keyboard, native focusgroup)");
  await js(`document.querySelector(".afw-ui-menu-trigger").focus()`);
  await press("Enter");
  check(await until(`document.querySelector(".afw-ui-menu").matches(":popover-open")`), "Enter opens the menu");
  check((await active()) === "Rename", "a keyboard open focuses the first item", await active());
  check((await js(`document.querySelector(".afw-ui-menu-trigger").getAttribute("aria-expanded")`)) === "true", "the trigger is expanded");
  await press("ArrowDown");
  check((await active()) === "Duplicate", "ArrowDown moves to the next item", await active());
  await press("End");
  check((await active()) === "Archive", "End moves to the last item", await active());
  const place = await js(`(() => { const t = document.querySelector(".afw-ui-menu-trigger").getBoundingClientRect(); const m = document.querySelector(".afw-ui-menu").getBoundingClientRect(); return { dy: Math.round(m.top - t.bottom), dx: Math.round(m.left - t.left) }; })()`);
  check(place.dy >= 0 && place.dy <= 8 && Math.abs(place.dx) <= 1, "it sits just below its trigger, aligned to its start", place);
  await press("Escape");
  check(await until(`!document.querySelector(".afw-ui-menu").matches(":popover-open")`), "Esc closes it");
  check((await js(`document.activeElement.classList.contains("afw-ui-menu-trigger")`)), "focus returns to the trigger");

  console.log("\n▶ tabs (keyboard, native focusgroup)");
  await js(`document.querySelector(".afw-ui-tab[aria-selected=true]").focus()`);
  await press("ArrowRight");
  const tabs = await js(`({ focus: document.activeElement.textContent, selected: document.querySelector(".afw-ui-tab[aria-selected=true]").textContent, shown: [...document.querySelectorAll(".afw-ui-tab-panel")].filter((p) => !p.hidden).map((p) => p.textContent) })`);
  check(tabs.focus === "Members" && tabs.selected === "Members", "ArrowRight moves to and selects the next tab", tabs);
  check(JSON.stringify(tabs.shown) === '["Members panel"]', "only its panel shows", tabs.shown);
  await press("Home");
  check((await js(`document.querySelector(".afw-ui-tab[aria-selected=true]").textContent`)) === "Overview", "Home selects the first tab");

  console.log("\n▶ tooltip (interest from keyboard focus)");
  await js(`document.querySelector(".afw-ui-popover-trigger").focus()`);
  await press("Tab");
  check((await active()) === "share", "Tab reaches the tooltip's trigger", await active());
  check(await until(`document.querySelector(".afw-ui-tooltip").matches(":popover-open")`, 2000), "keyboard focus opens the tooltip");
  const tip = await js(`(() => { const t = document.querySelector("#share").getBoundingClientRect(); const h = document.querySelector(".afw-ui-tooltip").getBoundingClientRect(); return { above: h.bottom <= t.top + 1 }; })()`);
  check(tip.above, "it sits above its trigger", tip);
  await press("Escape");
  check(await until(`!document.querySelector(".afw-ui-tooltip").matches(":popover-open")`), "Esc dismisses it");

  console.log("\n▶ popover (pointer)");
  await click(".afw-ui-popover-trigger");
  check(await until(`document.querySelector(".afw-ui-popover").matches(":popover-open")`), "a click opens it");
  check((await js(`document.querySelector(".afw-ui-popover-trigger").getAttribute("aria-expanded")`)) === "true", "the trigger reports expanded");
  // Far from the panel: bottom-left of the viewport.
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 10, y: 880, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 10, y: 880, button: "left", clickCount: 1 });
  check(await until(`!document.querySelector(".afw-ui-popover").matches(":popover-open")`), "a click outside closes it (light dismiss)");
  check(await until(`document.querySelector(".afw-ui-popover-trigger").getAttribute("aria-expanded") === "false"`), "the trigger follows");

  console.log("\n▶ combobox (typing)");
  check((await js(`document.querySelector("[role=combobox]").value`)) === "Banana", "the chosen option's label is the text");
  await js(`(() => { const i = document.querySelector("[role=combobox]"); i.focus(); i.select(); })()`);
  await cdp.send("Input.insertText", { text: "ap" });
  check(await until(`document.querySelector(".afw-ui-combobox-popup").matches(":popover-open")`), "typing opens the list");
  const typed = await js(`(() => { const i = document.querySelector("[role=combobox]").getBoundingClientRect(); const p = document.querySelector(".afw-ui-combobox-popup").getBoundingClientRect(); return { options: [...document.querySelectorAll("[role=option]")].map((o) => o.textContent), below: p.top >= i.bottom - 1 && p.top - i.bottom <= 8, wide: p.width >= i.width - 1 }; })()`);
  check(JSON.stringify(typed.options) === '["Apple","Apricot","Grape"]', "and filters it", typed.options);
  check(typed.below && typed.wide, "the list sits under the input, at least as wide", typed);
  await press("ArrowDown");
  check((await js(`document.getElementById(document.querySelector("[role=combobox]").getAttribute("aria-activedescendant"))?.textContent`)) === "Apple", "ArrowDown highlights the first option");
  await press("Enter");
  const chosen = await js(`({ text: document.querySelector("[role=combobox]").value, hidden: document.querySelector("input[name=fruit]").value, open: document.querySelector(".afw-ui-combobox-popup").matches(":popover-open"), focus: document.activeElement.getAttribute("role") })`);
  check(chosen.text === "Apple" && chosen.hidden === "apple" && !chosen.open, "Enter chooses it and closes the list", chosen);
  check(chosen.focus === "combobox", "focus stays in the input");

  console.log("\n▶ toast");
  await click("#first");
  check(await until(`document.querySelector(".afw-ui-toaster")?.matches(":popover-open")`), "a toast shows its region");
  check((await js(`document.querySelector(".afw-ui-toast-message")?.textContent`)) === "Saved", "with the message");
  // Each position, in both reading directions: the gaps to the edges it belongs to, and centered.
  const placed = await js(`(async () => {
    const region = document.querySelector(".afw-ui-toaster"), out = {}, wrong = [];
    const width = document.documentElement.clientWidth, root = document.documentElement;
    out.default = region.dataset.position;
    out.moved = [];
    out.blocked = [];
    for (const dir of ["ltr", "rtl"]) for (const block of ["top", "bottom"]) for (const inline of ["start", "center", "end"]) {
      root.dir = dir;
      region.dataset.position = block + "-" + inline;
      await new Promise(requestAnimationFrame);
      const r = region.getBoundingClientRect(), near = (a, b) => Math.abs(a - b) <= 1;
      const left = r.left, right = width - r.right, side = (inline === "start") === (dir === "ltr") ? left : right;
      const ok = near(block === "top" ? r.top : innerHeight - r.bottom, 16) && (inline === "center" ? near(left, right) && left > 16 : near(side, 16));
      if (!ok) wrong.push([dir, region.dataset.position, r.top, innerHeight - r.bottom, left, right].join(" "));
      // A longer toast arrives: the short one keeps its width and its side, and the room beside
      // it still takes clicks for the page.
      const short = region.querySelector(".afw-ui-toast"), before = short.getBoundingClientRect(), long = short.cloneNode(true);
      long.querySelector(".afw-ui-toast-message").textContent = "The connection was lost while the report was uploading, so only part of it was kept.";
      short.after(long);
      const after = short.getBoundingClientRect(), all = region.getBoundingClientRect(), y = after.top + after.height / 2;
      if (!near(before.left, after.left) || !near(before.width, after.width) || all.width < after.width + 50) out.moved.push([dir, region.dataset.position, before.left, after.left, before.width, after.width].join(" "));
      const beside = after.left - all.left > 10 ? all.left + 5 : all.right - 5;
      if (region.contains(document.elementFromPoint(beside, y)) || !short.contains(document.elementFromPoint(after.left + after.width / 2, y))) out.blocked.push(dir + " " + region.dataset.position);
      long.remove();
    }
    root.removeAttribute("dir");
    region.dataset.position = out.default;
    return { ...out, wrong };
  })()`);
  check(placed.default === "bottom-end" && !placed.wrong.length, "each position sits at its edges, and mirrors in a right-to-left page", placed);
  check(!placed.moved.length, "a longer toast doesn't resize or move the one showing", placed.moved);
  check(!placed.blocked.length, "the room beside a short toast takes clicks for the page", placed.blocked);

  console.log("\n▶ typography (rendered by the theme)");
  const type = await js(`(() => {
    const css = (sel) => getComputedStyle(document.querySelector(sel));
    const clamp = document.querySelector("#clamp"), cut = document.querySelector("#cut"), block = document.querySelector("#block");
    return {
      headings: [...document.querySelectorAll("#type .afw-ui-heading")].map((h) => h.tagName + ":" + h.dataset.size),
      h2px: css("#type h2").fontSize, h3px: css("#type h3").fontSize,
      // A one-line Text (#cut) is the line height.
      clamped: clamp.scrollHeight > clamp.clientHeight + 1 && Math.round(clamp.clientHeight / cut.clientHeight) === 2,
      cut: cut.scrollWidth > cut.clientWidth && css("#cut").textOverflow === "ellipsis",
      cutText: cut.textContent,
      underline: css("#ext").textDecorationLine,
      extName: document.querySelector("#ext").textContent.trim(),
      mono: css("#code").fontFamily.includes("Mono") || css("#code").fontFamily.includes("mono"),
      keys: [...document.querySelectorAll("#combo kbd")].map((k) => k.textContent),
      keyBorder: css("#combo kbd").borderBottomWidth,
      scrolls: block.scrollWidth > block.clientWidth, blockTab: block.tabIndex,
    };
  })()`);
  check(type.headings.join() === "H2:3xl,H3:lg", "level picks the element, size the look", type.headings);
  check(type.h2px === "28px" && type.h3px === "16px", "sizes come from the scale", [type.h2px, type.h3px]);
  check(type.clamped, "lines={2} clips the paragraph to two lines");
  check(type.cut && type.cutText === "quarterly-usage-report-final-version-two.pdf", "truncate ends in an ellipsis and keeps the full text");
  check(type.underline === "underline", "links are underlined", type.underline);
  check(type.extName === "Status page (opens in a new tab)", "an external link says it opens a new tab", type.extName);
  check(type.mono && type.keys.join() === "Ctrl,K" && type.keyBorder === "2px", "code is mono; a combo is one keycap per key", type);
  check(type.scrolls && type.blockTab === 0, "a long code block scrolls sideways and is a tab stop", type);

  // Reads the controls the way a person or a form submission finds them.
  const FORMS = `(() => {
    const form = document.querySelector("#form");
    const country = form.elements.country;
    return {
      data: [...new FormData(form)].map(([k, v]) => k + "=" + v).join("&"),
      picked: country.selectedOptions[0]?.textContent, options: [...country.options].map((o) => o.value).join(),
      open: [...document.querySelectorAll("#faq details")].map((d) => d.open).join(),
      page: document.querySelector("#pages [aria-current=page]")?.textContent,
      state: document.querySelector("#state").textContent,
    };
  })()`;

  console.log("\n▶ form controls: server HTML, before any script");
  await load({ scripts: false, path: "/forms/" });
  const sentForms = await js(FORMS);
  check(sentForms.data === "terms=on&plan=team&country=in&size=m&bio=Line one&handle=", "initial values are in the HTML and would submit", sentForms.data);
  check(sentForms.picked === "India", "the select shows its chosen option", sentForms.picked);
  check(sentForms.open === "false,true", "the open accordion item is open", sentForms.open);
  check(sentForms.page === "5", "the current page is marked", sentForms.page);

  console.log("\n▶ form controls: hydration");
  await load({ path: "/forms/" });
  const forms = await js(`({ ...${FORMS}, removed: window.__removed, errors: window.__errors,
    rebuilt: [...document.querySelectorAll("#form input, #form select, #form option, #form textarea, #faq details, #faq summary, #pages a, #pages button")].filter((n) => !n.__server).map((n) => n.outerHTML.slice(0, 80)) })`);
  check(forms.removed.length === 0 && forms.rebuilt.length === 0, "every control is the server node, options included", forms);
  check(forms.data === sentForms.data && forms.picked === "India", "and keeps its value", forms.data);
  check(forms.errors.length === 0, "nothing logged", forms.errors);
  const ids = await js(`({
    twice: [...document.querySelectorAll("[id]")].map((n) => n.id).filter((id, i, all) => all.indexOf(id) !== i),
    terms: document.querySelector("#terms")?.localName, nick: document.querySelector("#nick")?.localName,
    titled: [...document.querySelectorAll("[title='Field nick']")].map((n) => n.localName),
    unnamed: [...document.querySelectorAll("input, select, textarea")].filter((n) => !n.labels.length).map((n) => n.outerHTML),
  })`);
  check(ids.terms === "input" && ids.nick === "input", "an id given to a control stays on the control", ids);
  check(ids.twice.length === 0 && ids.titled.join() === "input", "and is not repeated on its host", ids);
  check(ids.unnamed.length === 0, "every control still has its label", ids.unnamed);

  console.log("\n▶ checkbox (keyboard)");
  await js(`document.querySelector("#terms").focus()`);
  await press(" ");
  check(await until(`document.querySelector("#state").textContent.startsWith("false|")`), "Space clears it and reports the change");
  await press("Tab");
  check((await active()) === "some", "Tab reaches the next checkbox", await active());
  await press(" ");
  check(await until(`!document.querySelector("#some").indeterminate && document.querySelector("#state").textContent.startsWith("false|false|")`), "Space settles a mixed checkbox");

  console.log("\n▶ radio group (keyboard)");
  await press("Tab");
  check((await js(`document.activeElement.value`)) === "team", "Tab lands on the chosen radio");
  await press("ArrowDown");
  check((await js(`document.activeElement.value + document.activeElement.checked + document.querySelector("#state").textContent.split("|")[2]`)) === "orgtrueorg", "ArrowDown chooses the next one");
  const group = await js(`(() => { const g = document.querySelector("#plan"); return { tag: g.tagName, name: g.querySelector("legend").textContent, described: document.getElementById(g.getAttribute("aria-describedby"))?.textContent }; })()`);
  check(group.tag === "FIELDSET" && group.name === "Plan" && group.described === "Change it any time.", "the group is named and described", group);

  console.log("\n▶ select (keyboard)");
  await press("Tab");
  check((await js(`document.activeElement.name`)) === "country", "Tab leaves the radios for the select", await js(`document.activeElement.name`));
  await press("Enter");
  check(await until(`document.querySelector("select[name=country]").matches(":open")`), "Enter opens the list");
  await press("ArrowDown");
  await press("Enter");
  check(await until(`document.querySelector("#state").textContent.split("|")[3] === "jp"`), "ArrowDown and Enter choose the next option", await js(FORMS));
  check((await js(`document.activeElement.name`)) === "country", "focus stays on the select");
  await click("#more");
  const grown = await js(FORMS);
  check(grown.options === "br,fr,in,jp" && grown.picked === "Japan", "new options keep the choice", grown);

  console.log("\n▶ textarea and field errors");
  await js(`(() => { const t = document.querySelector("textarea"); t.focus(); t.setSelectionRange(t.value.length, t.value.length); })()`);
  await cdp.send("Input.insertText", { text: "!" });
  check((await js(`document.querySelector("#state").textContent.split("|")[4]`)) === "Line one!", "typing reports the value");
  await click("#fail");
  const invalid = await js(`(() => { const i = document.querySelector("[name=handle]"); return { invalid: i.getAttribute("aria-invalid"), required: i.required, text: i.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id)?.textContent).join("|") }; })()`);
  check(invalid.invalid === "true" && invalid.required && invalid.text === "Letters only.|Enter a handle", "an error marks the control and joins its description", invalid);

  console.log("\n▶ number field and slider");
  {
    const said = (i) => js(`document.querySelector("#state").textContent.split("|")[${i}]`);
    const field = (name) => `document.querySelector("[name=${name}]")`;
    const steps = (name, n) => js(`(() => { const r = ${field(name)}.closest(".afw-ui-input-group").querySelectorAll("button")[${n}].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const mouse = (type, { x, y }) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: type === "mouseMoved" ? 0 : 1 });
    await load({ scripts: false, path: "/numbers/" });
    const sent = `[...new FormData(document.querySelector("#numbers"))].map((e) => e.join("=")).join("&")`;
    check((await js(sent)) === "seats=3&price=1.5&volume=40", "values are in the HTML and would submit", await js(sent));
    await load({ path: "/numbers/" });
    const up = await js(`({ removed: window.__removed, errors: window.__errors, data: ${sent}, rebuilt: [...document.querySelectorAll("#numbers input, #numbers button")].filter((n) => !n.__server).length })`);
    check(!up.removed.length && !up.errors.length && !up.rebuilt && up.data === "seats=3&price=1.5&volume=40", "hydrates in place, values kept", up);

    const frame = await js(`(() => {
      const plain = document.querySelector("[data-plain]").getBoundingClientRect().height;
      return [...document.querySelectorAll(".afw-ui-number")].map((g) => {
        const r = g.getBoundingClientRect(), s = g.querySelector(".afw-ui-number-steps").getBoundingClientRect(), i = g.querySelector("input").getBoundingClientRect(), unit = [...g.querySelectorAll(".afw-ui-input-affix")].at(-1)?.getBoundingClientRect();
        return [Math.abs(r.height - plain) <= 1, Math.abs(r.right - 2 - s.right) <= 1, Math.abs(s.height - (r.height - 4)) <= 1, s.left >= i.right, !unit || unit.right <= s.left].join();
      });
    })()`);
    check(frame.length === 4 && frame.every((f) => f === "true,true,true,true,true"), "as high as a text field, with the buttons at its end, after a unit", frame);

    // Typing: nothing typed may be rewritten on the way to a number.
    await js(`${field("price")}.focus(); ${field("price")}.select()`);
    const typed = [];
    for (const key of ["-", "0", ".", "0", "5"]) {
      await cdp.send("Input.insertText", { text: key });
      await sleep(30);
      typed.push(await said(1));
    }
    check((await js(`${field("price")}.value`)) === "-0.05" && typed.at(-1) === "-0.05", "a decimal is typed through as is", typed);
    await press("ArrowUp");
    check((await said(1)) === "-0.04", "ArrowUp steps by `step`, without rounding noise", await said(1));

    // The buttons.
    const plus = await steps("seats", 1);
    await mouse("mousePressed", plus);
    await mouse("mouseReleased", plus);
    check((await said(0)) === "4" && (await js(`document.activeElement.name`)) === "price", "+ steps once and leaves the focus alone", await said(0));
    const width0 = await js(`JSON.stringify(${field("seats")}.getBoundingClientRect())`);
    await mouse("mousePressed", plus);
    await sleep(700);
    const during = Number(await said(0));
    await until(`document.querySelector("#state").textContent.startsWith("12|")`);
    await mouse("mouseReleased", plus);
    await sleep(150);
    check(during > 5 && (await said(0)) === "12", "held, it repeats up to the limit", [during, await said(0)]);
    check((await js(`JSON.stringify(${field("seats")}.getBoundingClientRect())`)) === width0, "and nothing in the field moves");
    const minus = await steps("seats", 0);
    await mouse("mousePressed", minus);
    await sleep(650);
    await mouse("mouseReleased", minus);
    const after = await said(0);
    await sleep(250);
    check(Number(after) < 11 && (await said(0)) === after, "letting go stops it", [after, await said(0)]);
    await mouse("mousePressed", minus);
    await mouse("mouseReleased", minus);
    check(Number(await said(0)) === Number(after) - 1, "the next press is one step again", [after, await said(0)]);

    // The wheel scrolls the page.
    await js(`${field("seats")}.focus()`);
    const at = await center("[name=seats]");
    const seatsNow = await said(0);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at.x, y: at.y, deltaX: 0, deltaY: 200 });
    check((await until("scrollY > 100")) && (await said(0)) === seatsNow, "the wheel over a focused field scrolls the page", [await js("scrollY"), await said(0)]);
    await js(`${field("volume")}.scrollIntoView({ block: "center", behavior: "instant" })`);
    await js("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");

    // The slider: the fill meets the thumb, text and track stay put along a drag.
    const track = await js(`(() => { const r = ${field("volume")}.getBoundingClientRect(); return { x: r.x, w: r.width, y: r.y + r.height / 2 }; })()`);
    const xAt = (v) => track.x + 9 + (v / 100) * (track.w - 18);
    await mouse("mousePressed", { x: xAt(40), y: track.y });
    const widths = [];
    for (const v of [30, 9, 0, 55, 100]) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: xAt(v), y: track.y, button: "left", buttons: 1 });
      await js("new Promise(requestAnimationFrame)");
      widths.push(await js(`[${field("volume")}.value, ${field("volume")}.getBoundingClientRect().width].join()`));
    }
    const early = await said(3);
    await mouse("mouseReleased", { x: xAt(100), y: track.y });
    check(widths.map((w) => w.split(",")[0]).join() === "30,9,0,55,100", "the thumb stays under the pointer", widths);
    check(new Set(widths.map((w) => w.split(",")[1])).size === 1, "the track keeps its length while the text changes", widths);
    check(early === "0" && (await until(`document.querySelector("#state").textContent.endsWith("|100|1")`)), "the end of the drag is reported once", [early, await said(3)]);
    await js(`${field("volume")}.focus()`);
    await press("ArrowLeft");
    const spoken = await js(`[${field("volume")}.getAttribute("aria-valuetext"), document.querySelector("#state").textContent.split("|")[2]].join()`);
    check(spoken === "99%,99", "arrow keys move it, and its text is what is read", spoken);
    await press("Home");
    check((await said(2)) === "0", "Home goes to the start");
    await js(`document.querySelector("[data-fixed]").focus()`);
    await press("End");
    const fixed = await js(`(() => { const i = document.querySelector("[data-fixed]"); return [i.value, i.style.getPropertyValue("--afw-ui-filled").trim(), i.parentElement.textContent].join(); })()`);
    check(fixed === "100,1,100", "with a value that never changes, fill and text still follow the thumb", fixed);
    await viewport(320);
    check((await js("document.documentElement.scrollWidth - innerWidth")) <= 0, "fits a phone");
    check((await js("window.__errors.length")) === 0, "nothing logged", await js("window.__errors"));
    await viewport(1100);
    await load({ path: "/forms/" });
  }

  console.log("\n▶ range slider");
  {
    const said = () => js(`document.querySelector("#range").textContent`);
    const sent = `[...new FormData(document.querySelector("#ranges"))].map((e) => e.join("=")).join("&")`;
    const frames = () => js("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
    const mouse = async (type, x, y) => {
      await cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
      await frames();
    };
    const track = () => js(`(() => { const r = document.querySelector("#ranges [name=from]").getBoundingClientRect(); return { x: r.x, w: r.width, y: r.y + r.height / 2 }; })()`);
    let t;
    let rtl = false;
    const xAt = (v) => t.x + 9 + ((rtl ? 100 - v : v) / 100) * (t.w - 18);
    const drag = async (...stops) => {
      const seen = [];
      await mouse("mousePressed", xAt(stops[0]), t.y);
      for (const v of stops.slice(1)) {
        await mouse("mouseMoved", xAt(v), t.y);
        seen.push((await said()).split("|")[0]);
      }
      const held = await js(`[...document.querySelectorAll("[data-held]")].map((i) => i.name).join()`);
      const early = (await said()).split("|")[1];
      await mouse("mouseReleased", xAt(stops.at(-1)), t.y);
      await sleep(40);
      return { seen, held, early, focus: await js("document.activeElement.name"), saved: (await said()).split("|")[1], left: await js(`document.querySelectorAll("[data-held]").length`) };
    };
    const start = async () => {
      await load({ path: "/numbers/" });
      if (rtl) await js(`document.documentElement.dir = "rtl"`);
      await js(`document.querySelector("#ranges").scrollIntoView({ block: "center", behavior: "instant" })`);
      await frames();
      t = await track();
    };

    await load({ scripts: false, path: "/numbers/" });
    check((await js(sent)) === "from=20&to=80&loud=25", "both values are in the HTML and would submit", await js(sent));
    await js(`document.querySelector("#ranges").scrollIntoView({ block: "center", behavior: "instant" })`);
    t = await track();
    check((await js(`[[5, 45], [55, 95]].map((vs) => vs.map((v) => document.elementFromPoint(${t.x} + 9 + v / 100 * (${t.w} - 18), ${t.y}).name).join()).join()`)) === "from,from,to,to", "a press reaches the nearer thumb, before any script");

    await start();
    const up = await js(`({ removed: window.__removed, errors: window.__errors, rebuilt: [...document.querySelectorAll("#ranges input")].filter((n) => !n.__server).length })`);
    check(!up.removed.length && !up.errors.length && !up.rebuilt, "hydrates in place", up);

    // Drags. The length of the track must not follow the text.
    const width = t.w;
    let d = await drag(20, 35, 9, 0, 40);
    check(d.seen.join() === "35-80,9-80,0-80,40-80" && d.held === "from", "the low thumb stays under the pointer", d);
    check(d.early === "" && d.saved === "40-80" && d.left === 0, "the end of the drag is reported once", d);
    d = await drag(95, 100);
    check(d.seen.join() === "40-100" && d.focus === "to", "a press beside a thumb brings the nearer one", d);
    check((await track()).w === width, "the track keeps its length");
    d = await drag(40, 70, 100, 100, 60);
    check(d.seen.join() === "70-100,100-100,100-100,60-100" && d.saved.endsWith("60-100"), "it reaches the other thumb and comes back", d);
    d = await drag(100, 50, 20);
    check(d.seen.join() === "60-60,60-60" && d.saved.endsWith("60-60") && (await js(`document.querySelector("#ranges [name=to]").value`)) === "60", "a thumb stops at the other, and that is reported", d);

    // Both on 60: either half of the circle can go either way.
    const near = (v, by) => v + (by * 100) / (t.w - 18);
    d = await drag(near(60, -4), 85);
    check(d.seen.join() === "60-85" && d.held === "to" && d.focus === "to", "joined thumbs part to the right from the left half", d);
    await drag(85, 60);
    d = await drag(near(60, 4), 30);
    check(d.seen.join() === "30-60" && d.held === "from" && d.focus === "from", "and to the left from the right half", d);
    await drag(60, 100);
    await drag(30, 100);
    d = await drag(100, 90);
    check(d.seen.join() === "90-100", "both at the end aren't stuck", d);

    // Keys, on both joined and separate thumbs.
    await js(`document.querySelector("#ranges [name=from]").focus()`);
    await press("End");
    check((await said()).startsWith("100-100") && (await said()).endsWith("100-100"), "End stops at the other thumb and is reported", await said());
    await press("ArrowRight");
    check((await said()).startsWith("100-100") && (await js("document.activeElement.name")) === "from", "a key never moves the other thumb", await said());
    await press("Home");
    await press("Tab");
    check((await js("document.activeElement.name")) === "to", "Tab goes to the high thumb");
    await press("ArrowLeft");
    const spoken = await js(`document.activeElement.getAttribute("aria-valuetext") + document.querySelector("#ranges .afw-ui-slider-value").textContent`);
    check(spoken === "$99$0 – $99" && (await said()).endsWith("0-99"), "arrows move it, and its text is what is read", [spoken, await said()]);

    // A reset brings back the first values, and the app hears of it.
    await js(`(() => { const i = document.querySelector("[name=loud]"); i.value = 70; i.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#clear").click(); })()`);
    await sleep(60);
    const reset = await js(`[${sent}, document.querySelector("#range").textContent.split("|")[0], document.querySelector("[name=loud]").style.getPropertyValue("--afw-ui-filled").trim(), document.querySelector("[name=loud]").closest(".afw-ui-slider").textContent].join("|")`);
    check(reset === "from=20&to=80&loud=25|20-80|0.25|25", "a form reset is followed, by the plain slider too", reset);

    // A finger: a tap on the track, then a drag.
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true }); // first: touch targets are larger
    await start();
    const touch = async (type, v) => {
      await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: xAt(v), y: t.y }] });
      await frames();
    };
    await touch("touchStart", 70);
    await touch("touchEnd");
    await sleep(60);
    check((await said()) === "20-70|20-70", "a tap moves the nearer thumb", await said());
    await touch("touchStart", 20);
    for (const v of [30, 50, 70, 95]) await touch("touchMove", v);
    await touch("touchEnd");
    await sleep(60);
    check((await said()).startsWith("70-70|") && (await said()).endsWith("70-70"), "a finger's drag stops at the other thumb", await said());
    await touch("touchStart", near(70, -4));
    for (const v of [75, 80, 90]) await touch("touchMove", v);
    await touch("touchEnd");
    await sleep(60);
    check((await said()).startsWith("70-90|") && (await said()).endsWith("70-90"), "and parts joined thumbs", await said());
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });

    rtl = true;
    await start();
    d = await drag(20, 10);
    const right = await drag(95, 90);
    check(d.seen.join() === "10-80" && right.seen.join() === "10-90" && right.focus === "to", "right-to-left, the low thumb is on the right", [d, right]);
    rtl = false;
    await viewport(320);
    check((await js("document.documentElement.scrollWidth - innerWidth")) <= 0, "fits a phone");
    check((await js("window.__errors.length")) === 0, "nothing logged", await js("window.__errors"));
    await viewport(1100);
    await load({ path: "/forms/" });
  }

  console.log("\n▶ multi-select");
  {
    const chosen = () => js(`document.querySelector("#state").textContent`);
    const box = `document.querySelector("#picker .afw-ui-multiselect-box")`;
    const pop = `document.querySelector("#picker .afw-ui-combobox-popup")`;
    const sent = `new FormData(document.querySelector("#picker")).getAll("skills").join()`;
    await load({ scripts: false, path: "/picker/" });
    check((await js(sent)) === "CSS,Rust" && (await js(`document.querySelectorAll("#picker .afw-ui-tag").length`)) === 4, "tags and values are in the HTML", await js(sent));
    await load({ path: "/picker/" });
    const up = await js(`({ removed: window.__removed, errors: window.__errors, rebuilt: [...document.querySelectorAll("#picker input, #picker li, #picker button")].filter((n) => !n.__server).map((n) => n.outerHTML.slice(0, 90)) })`);
    check(!up.removed.length && !up.errors.length && !up.rebuilt.length, "hydrates in place", up);
    const heights = await js(`(() => { const h = (s) => Math.round(document.querySelector(s).getBoundingClientRect().height); const all = [...document.querySelectorAll(".afw-ui-multiselect-box")]; return [h("[data-plain]"), ...all.map((b) => Math.round(b.getBoundingClientRect().height))]; })()`);
    check(new Set(heights.slice(0, 4)).size === 1, "one line of tags is as high as a text field", heights);
    const long = await js(`(() => { const b = [...document.querySelectorAll(".afw-ui-multiselect-box")].at(-1).getBoundingClientRect(), t = [...document.querySelectorAll(".afw-ui-tag")].at(-1).getBoundingClientRect(), x = [...document.querySelectorAll(".afw-ui-tag-remove")].at(-1).getBoundingClientRect(); return t.right <= b.right && x.right <= t.right && x.width >= 24 && x.height >= 24; })()`);
    check(long, "a long tag is cut off inside the field, its button still there");

    await click("#picker .afw-ui-multiselect-input");
    check(await until(`${pop}.matches(":popover-open")`), "a click opens the list");
    await sleep(250);
    const place = await js(`(() => { const b = ${box}.getBoundingClientRect(), p = ${pop}.getBoundingClientRect(); return [Math.abs(b.left - p.left), Math.abs(b.width - p.width), p.top - b.bottom].map(Math.round); })()`);
    check(place[0] <= 1 && place[1] <= 1 && place[2] >= 0 && place[2] < 12, "under the whole field, as wide", place);
    await cdp.send("Input.insertText", { text: "py" });
    await press("ArrowDown");
    await press("Enter");
    check((await chosen()) === "CSS,Rust,Python" && (await js(`${pop}.matches(":popover-open") && document.activeElement.value === ""`)), "typing and Enter add one, and the list stays open", await chosen());
    await sleep(100);
    const again = await js(`(() => { const o = document.getElementById(document.activeElement.getAttribute("aria-activedescendant")), r = o?.getBoundingClientRect(), p = ${pop}.getBoundingClientRect(); return [o?.textContent, o?.ariaSelected, r?.top >= p.top && r?.bottom <= p.bottom]; })()`);
    check(again.join() === "Python,true,true", "the highlight stays on it, in view", again);
    const optionAt = (n) => `#picker .afw-ui-combobox-option:nth-child(${n})`;
    await click(optionAt(1));
    await click(optionAt(1));
    await click(optionAt(3));
    check((await chosen()) === "CSS,Rust,Python,Design" && (await js(`document.activeElement.getAttribute("role") + ${pop}.matches(":popover-open")`)) === "comboboxtrue", "clicks switch options, focus stays in the input", await chosen());
    await sleep(100);
    const under = await js(`(() => { const b = ${box}.getBoundingClientRect(), p = ${pop}.getBoundingClientRect(); return [Math.round(b.height), Math.round(p.top - b.bottom)]; })()`);
    check(under[0] > heights[1] && under[1] >= 0 && under[1] < 12, "when the tags wrap, the list stays below the field", under);
    await press("Escape");
    check(await until(`!${pop}.matches(":popover-open")`), "Esc closes it");
    await press("Backspace");
    check((await chosen()) === "CSS,Rust,Python", "Backspace removes the last tag", await chosen());
    await click("#picker .afw-ui-tag-remove");
    check((await chosen()) === "Rust,Python" && (await js(`document.activeElement.getAttribute("role") + ${pop}.matches(":popover-open")`)) === "comboboxfalse", "a tag's button removes it without opening the list", await chosen());
    check((await js(sent)) === "Rust,Python" && !(await js("window.__submitted")), "the form follows, and was never submitted", await js(sent));
    await click("#picker .afw-ui-multiselect-input");
    await until(`${pop}.matches(":popover-open")`);
    await sleep(250);
    const leaving = await js(`(async () => { document.activeElement.blur(); await new Promise(requestAnimationFrame); return getComputedStyle(${pop}).display; })()`);
    check(leaving === "none", "leaving the field closes the list at once", leaving);
    await viewport(320);
    check((await js("document.documentElement.scrollWidth - innerWidth")) <= 0 && (await js("window.__errors.length")) === 0, "fits a phone; nothing logged", await js("window.__errors"));
    await viewport(1100);
    await load({ path: "/forms/" });
  }

  console.log("\n▶ dates");
  {
    const button = "#when .afw-ui-date-button";
    const rangeButton = "#when [data-range] .afw-ui-date-button";
    const popup = `document.querySelector(".afw-ui-date-popup:popover-open")`;
    const day = (d) => `.afw-ui-date-popup:popover-open [data-date="${d}"]`;
    const focused = () => js(`document.activeElement.dataset?.date ?? document.activeElement.className`);
    const state = () => js(`document.querySelector("#state").textContent`);
    const title = () => js(`${popup}?.querySelector("table").getAttribute("aria-label")`);
    const spot = (el) => js(`(() => { const r = ${el}.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); })()`);
    await viewport(1100);
    await load({ path: "/dates/" });
    const up = await js(`({ removed: window.__removed, errors: window.__errors, rebuilt: [...document.querySelectorAll("#when input, #when button, #today td, #today button")].filter((n) => !n.__server).length })`);
    check(!up.removed.length && !up.errors.length && !up.rebuilt, "hydrates in place", up);
    check(await js(`document.querySelector("#today .afw-ui-calendar-select").selectedIndex === new Date().getMonth()`), "the month list shows the month");
    check(await js(`document.querySelectorAll("#today [aria-current=date]").length === 1`), "today is marked");

    await click(button);
    check(await until(`!!${popup}`), "the button opens the calendar");
    check(await until(`document.activeElement.dataset?.date === "2026-12-23"`), "focus is on the chosen day", await focused());
    check(await js(`(() => { const p = ${popup}.getBoundingClientRect(), b = document.querySelector("#when .afw-ui-date").getBoundingClientRect(); return Math.abs(p.left - b.left) <= 1 && Math.abs(p.top - b.bottom - 4) <= 2; })()`), "it sits under the field");
    const size = await spot(popup);
    await press("ArrowRight");
    await press("ArrowRight");
    check((await focused()) === "2026-12-25", "arrows reach a blocked day");
    await press("Enter");
    check((await state()).startsWith("2026-12-23") && (await js(`!!${popup}`)), "which Enter doesn't pick");
    await press("PageDown");
    check((await focused()) === "2027-01-25" && (await title()).includes("January"), "Page Down turns the month and keeps focus", [await focused(), await title()]);
    check((await spot(popup)) === size, "the popup keeps its size and place", [size, await spot(popup)]);
    await press("Enter");
    check((await state()).startsWith("2027-01-25") && (await until(`!${popup}`)), "Enter picks and closes", await state());
    check((await focused()).includes("afw-ui-date-button"), "focus returns to the button", await focused());
    check((await js(`new FormData(document.querySelector("#when")).get("due")`)) === "2027-01-25", "the form has the date");
    await press("Enter");
    await until(`document.activeElement.dataset?.date === "2027-01-25"`);
    check((await focused()) === "2027-01-25", "opening again starts at the new date", await focused());
    await click(".afw-ui-date-popup:popover-open .afw-ui-calendar-turn");
    check((await title()).includes("December") && (await focused()).includes("afw-ui-calendar-turn"), "the arrow turns the month and keeps focus", [await title(), await focused()]);
    await press("Escape");
    check(await until(`!${popup}`), "Escape closes it");

    // Typing in the native input.
    await js(`document.querySelector("#when input").focus()`);
    for (const k of ["1", "2", "2", "5", "2", "0", "2", "6"]) await press(k);
    check((await state()).startsWith("2026-12-25"), "a date can be typed", await state());
    check(await js(`document.querySelector("#when input").validationMessage === "This date isn't available"`), "a blocked one is invalid");
    await press("Backspace");
    check((await state()).startsWith("null") && (await js(`document.querySelector("#when input").validity.valueMissing`)), "a half-typed date is no date", await state());
    await press(" ");
    check(await until(`!!${popup}`), "Space in the input opens our calendar");
    await press("Escape");
    await until(`!${popup}`);
    await js(`document.querySelector("#reset").click()`);
    await sleep(60);
    check((await state()).startsWith("2026-12-23"), "a form reset is followed", await state());

    // A range.
    await click(rangeButton);
    await until(`document.activeElement.dataset?.date === "2026-12-23"`);
    const wide = await spot(popup);
    check((await js(`${popup}.querySelectorAll("table").length`)) === 2 && (await js(`(() => { const [a, b] = [...${popup}.querySelectorAll(".afw-ui-calendar-month")].map((e) => e.getBoundingClientRect()); return a.top === b.top && b.left > a.right; })()`)), "two months, side by side");
    check((await js(`${popup}.querySelectorAll("td[data-within]").length`)) === 5, "the range is filled");
    await click(day("2026-12-30"));
    check((await state()).endsWith("2026-12-30 null") && (await js(`!!${popup}`)), "the first pick keeps it open", await state());
    const to = await center(day("2027-01-02"));
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...to });
    await sleep(60);
    check((await js(`${popup}.querySelectorAll("td[data-within]").length`)) === 4, "the range follows the pointer into the next month");
    check((await spot(popup)) === wide, "nothing moves meanwhile");
    await click(day("2027-01-02"));
    check((await state()).endsWith("2026-12-30 2027-01-02") && (await until(`!${popup}`)), "the second pick closes it", await state());

    await click(button);
    await until(`!!${popup}`);
    await sleep(250);
    await closesInPlace(`document.querySelector(".afw-ui-date-popup:popover-open")`, `el.hidePopover()`, "the calendar closes in place");

    await js(`document.documentElement.dir = "rtl"`);
    await click(button);
    await until(`!!document.activeElement.dataset?.date`);
    const before = await focused();
    await press("ArrowLeft");
    check((await focused()) > before, "in right-to-left, the left arrow is the next day", [before, await focused()]);
    await press("Escape");

    // A page prerendered earlier: the server's today isn't the visitor's.
    const { identifier } = await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const D = Date, by = 400 * 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + by); } static now() { return D.now() + by; } }; }` });
    await load({ path: "/dates/" });
    const late = await js(`(() => { const d = new Date(), iso = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); const now = [...document.querySelectorAll("#today [aria-current=date]")]; return { iso, now: now.map((b) => b.dataset.date), text: now.map((b) => b.textContent.trim()), stop: document.querySelector("#today [tabindex='0'].afw-ui-calendar-day")?.dataset.date, month: document.querySelector("#today select").value, year: document.querySelectorAll("#today select")[1].value, removed: window.__removed, title: document.querySelector("#today table").getAttribute("aria-label"), days: document.querySelectorAll("#today .afw-ui-calendar-day:not([hidden])").length, last: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), errors: window.__errors }; })()`);
    check(late.now.join() === late.iso && late.text.join() === String(Number(late.iso.slice(8))) && late.stop === late.iso && late.month === late.iso.slice(5, 7) && late.year === late.iso.slice(0, 4) && !late.removed.length && late.days === late.last && !late.errors.length, "an old prerendered page shows the visitor's month", late);
    await cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }

  console.log("\n▶ file upload");
  {
    const FILES = ["packages/afw-ui/README.md", "packages/afw-ui/package.json", "website/public/logo.png", "website/public/img/react.svg", "AGENTS.md", "tasks.toml"].map((f) => join(ROOT, f));
    const [readme, pkg, logo, svg, agents, toml] = FILES;
    const drop = `document.querySelector("#up .afw-ui-upload-drop")`;
    const names = () => js(`document.querySelector("#state").textContent`);
    const sent = `new FormData(document.querySelector("#up")).getAll("docs").map((f) => f.name + ":" + (f.size > 0)).join()`;
    const choose = async (files) => {
      const { result } = await cdp.send("Runtime.evaluate", { expression: `document.querySelector("#up input[type=file]")` });
      await cdp.send("DOM.setFileInputFiles", { files, objectId: result.objectId });
      await sleep(80);
    };
    const drag = async (type, at, files) => cdp.send("Input.dispatchDragEvent", { type, ...at, data: { items: [], files, dragOperationsMask: 1 } });
    await load({ path: "/upload/" });
    const up = await js(`({ removed: window.__removed, errors: window.__errors, rebuilt: [...document.querySelectorAll("#up input, #up .afw-ui-upload-drop")].filter((n) => !n.__server).length })`);
    check(!up.removed.length && !up.errors.length && !up.rebuilt, "hydrates in place", up);
    check(await js(`!document.querySelector("#up").checkValidity() && document.querySelector("#up input").validity.valueMissing`), "required without a file is invalid");
    const over = await js(`(() => { const r = ${drop}.getBoundingClientRect(); return [[5, 5], [r.width / 2, r.height / 2], [r.width - 5, r.height - 5]].every(([x, y]) => document.elementFromPoint(r.x + x, r.y + y).type === "file"); })()`);
    check(over, "a press anywhere in the area is one on the native input");

    await choose([readme]);
    await choose([logo]);
    check((await names()) === "README.md,logo.png", "choosing again adds", await names());
    check((await js(sent)) === "README.md:true,logo.png:true" && (await js(`document.querySelector("#up").checkValidity()`)), "the form submits both", await js(sent));
    check(await until(`document.querySelector(".afw-ui-upload-thumb img")?.naturalWidth > 0`), "an image shows itself");

    const at = await center("#up .afw-ui-upload-drop");
    const before = await js(`${drop}.offsetHeight`);
    await drag("dragEnter", at, [pkg, toml]);
    await drag("dragOver", at, [pkg, toml]);
    await sleep(50);
    check(await js(`${drop}.hasAttribute("data-dragging") && ${drop}.offsetHeight === ${before}`), "dragging over marks the area, without moving it");
    await drag("drop", at, [pkg, toml]);
    await sleep(100);
    const dropped = await js(`({ names: document.querySelector("#state").textContent, why: [...document.querySelectorAll(".afw-ui-upload-rejected li")].map((l) => l.textContent).join("|"), marked: ${drop}.hasAttribute("data-dragging") })`);
    check(dropped.names === "README.md,logo.png,package.json" && dropped.why === "tasks.toml: This kind of file isn't accepted" && !dropped.marked, "a drop adds what is accepted and says why not the rest", dropped);
    await drag("dragEnter", at, [svg]);
    await drag("dragOver", at, [svg]);
    await drag("drop", at, [svg]);
    await sleep(100);
    check((await names()).split(",").length === 3 && (await js(`document.querySelector(".afw-ui-upload-rejected").textContent`)) === "react.svg: Only 3 files can be added", "no more than the most", await names());

    await drag("dragEnter", at, [svg]);
    await drag("dragOver", at, [svg]);
    await sleep(50);
    const isMarked = () => js(`${drop}.hasAttribute("data-dragging")`);
    const marks = [await isMarked()];
    await drag("dragOver", await center("h1"), [svg]);
    await sleep(50);
    marks.push(await isMarked());
    // Esc, or out of the window: a `dragleave` to nowhere. DevTools' dragCancel sends no event.
    await drag("dragOver", at, [svg]);
    await sleep(50);
    marks.push(await isMarked());
    await js(`document.querySelector("#up input").dispatchEvent(new DragEvent("dragleave", { bubbles: true, relatedTarget: null }))`);
    marks.push(await isMarked());
    await drag("dragCancel", at, [svg]);
    check(marks.join() === "true,false,true,false", "a drag that moves off or is given up leaves no mark", marks);
    await js(`document.querySelector("#beside").scrollIntoView({ block: "center", behavior: "instant" })`);
    const beside = await center("#beside");
    const url = await js("location.href");
    await js(`addEventListener("dragover", (e) => (window.__beside = [e.defaultPrevented, e.dataTransfer.dropEffect].join()))`);
    await drag("dragEnter", beside, [agents]);
    await drag("dragOver", beside, [agents]);
    await sleep(50);
    // "none" is what keeps the browser from dropping, and so from opening the file.
    const refused = await js("window.__beside");
    await drag("dragCancel", beside, [agents]);
    check(refused === "true,none" && (await js("location.href")) === url && (await names()).split(",").length === 3, "a file can't be dropped beside it, which would leave the page", refused);

    const rowHeights = () => js(`[...document.querySelectorAll(".afw-ui-upload-file")].map((r) => r.offsetHeight).join()`);
    const idle = await rowHeights();
    await click("#run");
    check((await rowHeights()) === idle, "a row keeps its height while its upload goes or fails", [idle, await rowHeights()]);
    const going = await js(`({ bar: document.querySelector(".afw-ui-upload-file progress")?.value, error: document.querySelector(".afw-ui-upload-file[data-error] .afw-ui-field-error")?.textContent, retry: document.querySelector(".afw-ui-upload-retry")?.ariaLabel })`);
    check(going.bar === 45 && going.error === "No connection" && going.retry === "Try again: package.json", "each file shows how its upload goes", going);
    clean("files, an upload and an error pass", await audit());
    await click(".afw-ui-upload-retry");
    await viewport(320);
    check((await js("document.documentElement.scrollWidth - innerWidth")) <= 0, "fits a phone with files");
    await viewport(1100);
    await click(".afw-ui-upload-remove");
    check((await names()) === "logo.png,package.json" && (await js(sent)) === "logo.png:true,package.json:true" && (await js(`document.activeElement.ariaLabel`)) === "Remove logo.png", "removing one takes it from the form too, and focus moves on", [await names(), await js(sent)]);
    await click("#reset");
    check((await names()) === "" && (await js(`document.querySelector("#up input").files.length`)) === 0, "a form reset empties it");
    check((await js("window.__errors.length")) === 0, "nothing logged", await js("window.__errors"));
    await load({ path: "/forms/" });
  }

  console.log("\n▶ accordion (keyboard)");
  await js(`document.querySelector("#faq summary").focus()`);
  await press("Enter");
  check(await until(`[...document.querySelectorAll("#faq details")].map((d) => d.open).join() === "true,false"`), "Enter opens an item and closes the other (single)");
  await press(" ");
  check(await until(`[...document.querySelectorAll("#faq details")].every((d) => !d.open)`), "Space closes it");
  // Every frame of a change: the heights of both items, how far the text sticks out of the one
  // that moves, and whether that is cut off.
  const faq = (item, frames = 26) => js(`(async () => {
    const all = [...document.querySelectorAll("#faq details")], d = all[${item}], text = d.querySelector(".afw-ui-accordion-content"), seen = [];
    d.querySelector("summary").click();
    for (let i = 0; i < ${frames}; i++) {
      await new Promise(requestAnimationFrame);
      seen.push([...all.map((x) => Math.round(x.getBoundingClientRect().height)), Math.round(text.getBoundingClientRect().bottom - d.getBoundingClientRect().bottom), getComputedStyle(d, "::details-content").overflowY]);
    }
    return seen;
  })()`);
  const contained = (seen) => seen.every(([, , out, overflow]) => out <= 1 || overflow === "clip");
  const steps = (seen, i) => new Set(seen.map((s) => s[i])).size;
  await sleep(300);
  const opens = await faq(0);
  check(steps(opens, 0) > 3 && opens.every((s, i) => !i || s[0] >= opens[i - 1][0]) && opens.at(-1)[0] > opens[0][0] + 10, "a section grows to its height", opens);
  check(contained(opens) && opens.at(-1)[3] === "visible", "with nothing drawn over what is below", opens);
  const swaps = await faq(1);
  const sums = swaps.map(([a, b]) => a + b);
  check(steps(swaps, 0) > 3 && steps(swaps, 1) > 3 && Math.max(...sums) - Math.min(...sums) <= 3, "one closes while the other opens, and what is below stays put", swaps);
  await faq(1, 4);
  const back = await faq(1, 26);
  check(contained(back) && back.at(-1)[1] > back[0][1], "turned around halfway, it goes back", back);
  const shuts = await faq(1);
  check(contained(shuts) && steps(shuts, 1) > 3 && shuts.every((s, i) => !i || s[1] <= shuts[i - 1][1]), "it shrinks the same way", shuts);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const calm = await faq(0, 6);
  check(steps(calm, 0) === 1 && calm[0][0] > 40, "at once with less motion", calm);
  await faq(0, 3);
  await cdp.send("Emulation.setEmulatedMedia", { features: [] });

  console.log("\n▶ pagination (keyboard)");
  await js(`document.querySelector("#pages [aria-label='Page 6']").focus()`);
  await press("Enter");
  const paged = await js(`({ state: document.querySelector("#state").textContent.split("|")[5], current: [...document.querySelectorAll("#pages [aria-current=page]")].map((n) => n.textContent), focus: document.activeElement.getAttribute("aria-label") })`);
  check(paged.state === "6" && paged.current.join() === "6", "Enter on a page makes it the only current one", paged);
  check(paged.focus === "Page 6", "focus stays on that page", paged);
  await js(`document.querySelector("#pages .afw-ui-pagination-next button").focus()`);
  for (let i = 0; i < 3; i++) await press("Enter");
  const last = await js(`({ state: document.querySelector("#state").textContent.split("|")[5], focus: document.activeElement.textContent })`);
  check(last.state === "9" && last.focus === "Next", "Next keeps focus while paging", last);
  for (let i = 0; i < 2; i++) await press("Enter");
  const end = await js(`({ state: document.querySelector("#state").textContent.split("|")[5], focus: document.activeElement.textContent, off: document.activeElement.getAttribute("aria-disabled") })`);
  check(end.state === "10" && end.focus === "Next" && end.off === "true", "on the last page Next does nothing, and still has focus", end);
  const logged = await js(`window.__errors`);
  check(logged.length === 0, "nothing logged", logged);

  console.log("\n▶ app shell: server HTML");
  await load({ scripts: false, path: "/shell/" });
  const shellHTML = await js(`(() => {
    const main = document.querySelector("main");
    const skip = document.querySelector(".afw-ui-skip-link");
    return {
      skip: skip?.getAttribute("href") === "#" + main?.id,
      current: [...document.querySelectorAll(".afw-ui-sidenav-item[aria-current=page]")].map((a) => a.textContent),
      crumb: document.querySelector(".afw-ui-breadcrumbs-link[aria-current=page]")?.textContent,
      banner: !!document.querySelector("header.afw-ui-shell-header"), navs: [...document.querySelectorAll("nav")].map((n) => n.getAttribute("aria-label")),
    };
  })()`);
  check(shellHTML.skip, "a skip link targets <main>");
  check(JSON.stringify(shellHTML.current) === '["App shell"]', "the route's page is aria-current in the server HTML", shellHTML.current);
  check(shellHTML.crumb === "App shell", "the last breadcrumb is the current page");
  check(shellHTML.banner && JSON.stringify(shellHTML.navs) === '["Main","Breadcrumbs"]', "header, main and breadcrumb navigation landmarks", shellHTML.navs);

  console.log("\n▶ app shell: wide");
  await viewport(1100);
  await load({ path: "/shell/" });
  const wide = await js(`(() => { const s = document.querySelector(".afw-ui-shell-sidebar").getBoundingClientRect(); return { layout: document.querySelector(".afw-ui-shell").dataset.layout, sidebar: s.width > 100 && s.height > 100, menu: document.querySelector(".afw-ui-shell-menu-button").hidden, popover: document.querySelector(".afw-ui-shell-sidebar").hasAttribute("popover"), errors: window.__errors }; })()`);
  check(wide.layout === "sidebar" && wide.sidebar && !wide.popover, "the sidebar is a visible column", wide);
  check(wide.menu, "no menu button");
  check(wide.errors.length === 0, "nothing logged", wide.errors);
  await press("Tab");
  check(await js(`document.activeElement.classList.contains("afw-ui-skip-link")`), "Tab reaches the skip link first");
  await press("Enter");
  check(await until(`document.activeElement?.tagName === "MAIN"`), "Enter on it moves focus to main");

  console.log("\n▶ app shell: narrow (drawer)");
  await viewport(600);
  await load({ path: "/shell/" });
  check(await until(`document.querySelector(".afw-ui-shell").dataset.layout === "drawer"`), "a narrow screen switches to the drawer layout");
  await sleep(300); // the switch hides the sidebar through a short display transition
  const narrow = await js(`({ menu: !document.querySelector(".afw-ui-shell-menu-button").hidden, role: document.querySelector(".afw-ui-shell-sidebar").getAttribute("role"), shown: document.querySelector(".afw-ui-shell-sidebar").checkVisibility() })`);
  check(narrow.menu && narrow.role === "dialog" && !narrow.shown, "the menu button shows; the sidebar is a hidden dialog", narrow);
  await js(`document.querySelector(".afw-ui-shell-menu-button").focus()`);
  await press("Enter");
  check(await until(`document.querySelector(".afw-ui-shell-sidebar").matches(":popover-open")`), "Enter on the menu button opens the drawer");
  const opened = await js(`({ modal: document.querySelector(".afw-ui-shell-sidebar").getAttribute("aria-modal"), inert: document.querySelector("main").inert, focus: document.querySelector(".afw-ui-shell-sidebar").contains(document.activeElement), x: Math.round(document.querySelector(".afw-ui-shell-sidebar").getBoundingClientRect().left) })`);
  check(opened.modal === "true" && opened.inert && opened.focus, "it is modal: the page is inert and focus is inside", opened);
  await press("Escape");
  check(await until(`!document.querySelector(".afw-ui-shell-sidebar").matches(":popover-open")`), "Esc closes it");
  check(await js(`document.activeElement.classList.contains("afw-ui-shell-menu-button") && !document.querySelector("main").inert`), "focus returns to the menu button; the page is live again");
  await viewport(1100);

  console.log("\n▶ responsive props (measured on their region)");
  const layoutAt = async (width) => {
    await viewport(width);
    await load({ path: "/responsive/" });
    await cdp.send("Page.captureScreenshot"); // a frame, so container queries apply
    await sleep(200);
    return js(`(() => {
      const css = (sel) => getComputedStyle(document.querySelector(sel));
      const cols = (sel) => css(sel).gridTemplateColumns.split(" ").length;
      return {
        direction: css("#stack").flexDirection, gap: css("#stack").rowGap,
        cols: cols("#grid"), sideCols: cols("#side-grid"),
        page: Math.round(document.querySelector("#page").getBoundingClientRect().width),
        display: parseFloat(css("#display").fontSize),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        errors: window.__errors,
      };
    })()`);
  };
  const phone = await layoutAt(375);
  check(phone.direction === "column" && phone.gap === "8px", "phone: the Stack is a column with the base gap", phone);
  check(phone.cols === 1, "phone: the Grid is one column", phone.cols);
  check(phone.display < 36 && phone.display >= 27, "phone: the display heading eases down within its floor", phone.display);
  check(phone.overflow <= 0, "phone: nothing scrolls sideways", phone.overflow);
  const tablet = await layoutAt(900);
  check(tablet.direction === "row" && tablet.cols === 2, "900px: md applies — a row and two columns", tablet);
  const desktop = await layoutAt(1400);
  check(desktop.cols === 4 && desktop.gap === "40px" && desktop.page === 1280, "1400px: lg applies — four columns, the xl gap, the page capped at 80rem", desktop);
  check(desktop.sideCols === 1, "a Grid in an 18rem region stays one column on a wide window", desktop.sideCols);
  check(desktop.display === 36, "the display heading is full size in a wide region", desktop.display);
  check(desktop.errors.length === 0, "nothing logged", desktop.errors);
  const tiny = await layoutAt(320);
  check(tiny.overflow <= 0, "320px: no horizontal scroll (WCAG 1.4.10)", tiny.overflow);

  console.log("\n▶ touch sizing");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }, { name: "any-pointer", value: "coarse" }] });
  await layoutAt(375);
  const touch = await js(`({ coarse: matchMedia("(pointer: coarse)").matches, button: document.querySelector("#stack button").getBoundingClientRect().height })`);
  check(touch.coarse && touch.button >= 44, "a coarse pointer makes controls at least 44px tall", touch);
  await cdp.send("Emulation.setEmulatedMedia", { features: [] });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await layoutAt(1400);
  const mouse = await js(`document.querySelector("#stack button").getBoundingClientRect().height`);
  check(mouse < 44, "a mouse keeps the compact height", mouse);
  await viewport(1100);

  const late = await js(`window.__errors`);
  check(late.length === 0, "nothing logged during the session", late);

  {
    await load({ path: "/" });
    // Whether the browser gets to act on it. Then it is stopped here: the page stays.
    const left = await js(`(() => { let out; addEventListener("click", (e) => { out = !e.defaultPrevented; e.preventDefault(); }, { once: true }); document.getElementById("ext").click(); return out; })()`);
    check(left === true, "a link to another site is followed", left);
  }

  console.log("\n▶ checkable menu items");
  await viewport(1100);
  await load({ path: "/options/" });
  await js(`document.querySelector('[data-name="file"]').focus()`);
  await press("Enter");
  await until(`!!document.querySelector(".afw-ui-menu:popover-open")`);
  const label = () => js(`document.activeElement.querySelector(".afw-ui-item-label")?.textContent`);
  await js(`document.querySelector('[role="menuitemcheckbox"]').focus()`);
  await press("ArrowDown");
  check((await label()) === "List", "ArrowDown goes on from a checkbox item", await label());
  await press("ArrowUp");
  check((await label()) === "Grid", "ArrowUp comes back to it", await label());
  await press("ArrowUp");
  check((await label()) !== "Grid", "and goes on", await label());

  console.log("\n▶ submenus and typeahead");
  await viewport(1100);
  await load({ path: "/menu/" });
  check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the nested menu hydrates in place", await js(`[window.__removed, window.__errors]`));
  const menuItem = (name) => `[...document.querySelectorAll(".afw-ui-menu-item")].find((i) => i.textContent.trim() === ${JSON.stringify(name)})`;
  const shown = (name) => `document.querySelector('[data-name="${name}"]').closest("[popover]").matches(":popover-open")`;
  const rootShown = `document.querySelector(".afw-ui-menu").matches(":popover-open")`;
  const over = (name) => js(`(() => { const r = ${menuItem(name)}.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const move = (x, y) => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const openRoot = async () => {
    await js(`document.querySelector(".afw-ui-menu-trigger").focus()`);
    await press("Enter");
    await until(rootShown);
  };
  await openRoot();
  await press("r");
  check((await active()) === "Rename", "typing focuses the item that starts with it", await active());
  await press("e");
  await press("v");
  check((await active()) === "Reveal in folder", "more letters narrow it", await active());
  await js(`${menuItem("Export")}.focus()`);
  await press("ArrowRight");
  check(await until(`document.activeElement === ${menuItem("PDF")}`), "ArrowRight opens a submenu on its first item", await active());
  await press("ArrowDown");
  check((await active()) === "Plain text", "arrows stay in the submenu", await active());
  await press("ArrowDown");
  await press("Enter");
  check(await until(`document.activeElement === ${menuItem("PNG")}`), "Enter opens a second level", await active());
  await press("Escape");
  check((await js(`[${shown("image-menu")}, ${shown("export-menu")}, document.activeElement === ${menuItem("Image")}].join()`)) === "false,true,true", "Esc closes one level, back on its trigger");
  await press("ArrowLeft");
  check((await js(`[${shown("export-menu")}, ${rootShown}, document.activeElement === ${menuItem("Export")}].join()`)) === "false,true,true", "ArrowLeft closes the next");
  await press("ArrowDown");
  check((await active()) === "Rename" && !(await js(shown("export-menu"))), "arrowing past a trigger opens nothing", await active());
  await js(`${menuItem("Export")}.focus()`);
  await press("ArrowRight");
  await press("Tab");
  check(await until(`!${rootShown} && !${shown("export-menu")}`), "Tab closes every level");
  check((await active()) === "after", "and moves on past the menu", await active());

  await openRoot();
  let at = await over("Export");
  await move(at.x + 40, at.y + at.h / 2);
  check((await js(shown("export-menu"))) === false, "hovering a trigger does not open it at once");
  check(await until(shown("export-menu")), "but does after a moment");
  await sleep(200); // the opening transition
  const side = await js(`(() => { const t = ${menuItem("Export")}.getBoundingClientRect(); const m = document.querySelector('[data-name="export-menu"]').closest("[popover]").getBoundingClientRect(); return { dx: Math.round(m.left - t.right), dy: Math.round(m.top - t.top) }; })()`);
  check(side.dx >= 0 && side.dx <= 12 && Math.abs(side.dy) <= 8, "it sits beside its trigger", side);
  await click(`[data-name="export"]`);
  check(await js(shown("export-menu")), "a click on the trigger does not close it");
  // Diagonally to the submenu's last item, across "Rename" and "Reveal in folder".
  at = await over("Export");
  const to = await over("Send");
  const begin = { x: at.x + at.w * 0.6, y: at.y + at.h / 2 };
  const goal = { x: to.x + 30, y: to.y + to.h / 2 };
  await move(begin.x, begin.y);
  let crossed = false;
  for (let i = 1; i <= 15; i++) {
    const p = { x: begin.x + ((goal.x - begin.x) * i) / 15, y: begin.y + ((goal.y - begin.y) * i) / 15 };
    await move(p.x, p.y);
    crossed ||= await js(`["Rename", "Reveal in folder"].includes(document.elementFromPoint(${p.x}, ${p.y})?.closest(".afw-ui-menu-item")?.textContent.trim())`);
    await sleep(15);
  }
  check(crossed && (await js(shown("export-menu"))) && (await active()) === "Send", "a diagonal move across other items keeps it open", { crossed, active: await active() });
  await move(begin.x, begin.y);
  at = await over("Delete");
  await move(begin.x, at.y + at.h / 2);
  check(await until(`!${shown("export-menu")}`), "moving to another item closes it");
  check((await active()) === "Delete", "and focuses that item", await active());
  at = await over("Export");
  await move(at.x + 40, at.y + at.h / 2);
  await until(shown("export-menu"));
  await sleep(200);
  await click(`[data-name="export-menu"] .afw-ui-menu-item`);
  check(await until(`!${rootShown} && !${shown("export-menu")}`), "choosing an item closes every level");
  check((await js(`document.querySelector("#chosen").textContent`)) === "pdf", "and runs it");
  check(await js(`document.activeElement === document.querySelector(".afw-ui-menu-trigger")`), "focus returns to the menu button");
  await viewport(320);
  await openRoot();
  await js(`${menuItem("Export")}.focus()`);
  await press("ArrowRight");
  await sleep(250);
  const narrowSub = await js(`(() => { const t = ${menuItem("Export")}.getBoundingClientRect(); const m = document.querySelector('[data-name="export-menu"]').closest("[popover]").getBoundingClientRect(); return { below: m.top >= t.bottom - 1, fits: m.left >= 0 && m.right <= innerWidth }; })()`);
  check(narrowSub.below && narrowSub.fits, "on a 320px screen it opens below its trigger, on screen", narrowSub);
  check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));

  console.log("\n▶ closing stays in place");
  await viewport(1100);
  for (const [name, path, width, trigger, el, close] of [
    ["the dialog", "/", 1100, ".afw-ui-dialog-trigger", "dialog.afw-ui-dialog", "close"],
    ["the menu", "/", 1100, ".afw-ui-menu-trigger", ".afw-ui-menu", "hidePopover"],
    ["the popover", "/", 1100, ".afw-ui-popover-trigger", ".afw-ui-popover", "hidePopover"],
    ["the app shell's drawer", "/shell/", 390, ".afw-ui-shell-menu-button", ".afw-ui-shell-sidebar", "hidePopover"],
  ]) {
    await viewport(width);
    await load({ path });
    await click(trigger);
    await sleep(300);
    await closesInPlace(`document.querySelector("${el}")`, `el.${close}()`, `${name} closes where it was`);
  }
  await viewport(1100);
  await load();
  await js(`document.querySelector("#share").focus()`);
  await press("Tab");
  await js(`document.querySelector("#share").focus()`);
  check(await until(`document.querySelector(".afw-ui-tooltip").matches(":popover-open")`, 2000), "the tooltip shows");
  await sleep(300);
  await closesInPlace(`document.querySelector(".afw-ui-tooltip")`, `el.hidePopover()`, "the tooltip closes where it was");
  // A toast goes at once. Its region must stay in its corner, and the others keep their size.
  await click("#first");
  await click("#first");
  await until(`document.querySelectorAll(".afw-ui-toast").length === 2`);
  await sleep(300);
  const corner = await js(`(async () => {
    const region = document.querySelector(".afw-ui-toaster"), seen = new Set();
    const watch = async () => { for (let i = 0; i < 15; i++) {
      await new Promise(requestAnimationFrame);
      const r = region.getBoundingClientRect();
      if (r.width) seen.add([innerWidth - r.right, innerHeight - r.bottom, r.width, region.querySelector(".afw-ui-toast")?.offsetHeight].map(Math.round).join());
    } };
    await watch();
    for (let i = 0; i < 2; i++) { region.querySelector(".afw-ui-toast-close").click(); await watch(); }
    return { seen: [...seen], open: region.matches(":popover-open") };
  })()`);
  check(corner.seen.length === 1 && !corner.open, "closing toasts leaves the region in its corner", corner);
  // Motion, frame by frame: the closed toast fades in its place, the other slides, never jumping back.
  const motion = async (reduced) => {
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }] });
    await click("#first");
    await click("#first");
    await until(`document.querySelectorAll(".afw-ui-toast").length === 2`);
    await sleep(300);
    return js(`(async () => {
      const region = document.querySelector(".afw-ui-toaster"), [closing, other] = region.querySelectorAll("li");
      const fades = [], tops = [], places = new Set();
      // A new one arrives below: the others go up from where they were.
      const start = closing.getBoundingClientRect().top;
      document.querySelector("#first").click();
      const rises = [];
      for (let i = 0; i < 20; i++) { await new Promise(requestAnimationFrame); rises.push(closing.getBoundingClientRect().top); }
      const settled = closing.getBoundingClientRect().top;
      closing.querySelector("button").focus();
      closing.querySelector("button").click();
      let inert = true;
      const live = region.querySelectorAll("li").length;
      for (let i = 0; i < 20; i++) {
        await new Promise(requestAnimationFrame);
        const copy = region.querySelector("[data-leaving]");
        if (!copy) continue;
        inert &&= copy.inert && copy.ariaHidden === "true";
        fades.push(+getComputedStyle(copy).opacity);
        places.add(Math.round(copy.getBoundingClientRect().top - settled));
      }
      const focus = document.activeElement === other.querySelector("button");
      region.querySelector("li button").click(); region.querySelector("li button").click();
      await new Promise(requestAnimationFrame);
      const staysOpen = region.matches(":popover-open");
      await new Promise((r) => setTimeout(r, 400));
      const falls = (l) => l.every((v, i) => !i || v <= l[i - 1] + 0.01);
      return { start, settled, rises: new Set(rises.map(Math.round)).size, smooth: falls(rises), fades: fades.length, fading: falls(fades), places: [...places], inert, live, focus, staysOpen, open: region.matches(":popover-open"), left: region.querySelectorAll(".afw-ui-toast").length };
    })()`);
  };
  const animated = await motion(false);
  check(animated.rises > 3 && animated.smooth && animated.settled < animated.start - 40, "a new toast slides the others up", animated);
  check(animated.fades > 2 && animated.fading && animated.places.join() === "0" && animated.inert, "a closed toast fades out in its place, inert", animated);
  check(animated.live === 2 && animated.focus, "it is out of the list at once, and focus moves to the next", animated);
  check(animated.staysOpen && !animated.open && !animated.left, "the region closes when the last fade ends", animated);
  const reduced = await motion(true);
  check(reduced.rises === 1 && reduced.fades === 0 && !reduced.staysOpen && !reduced.left && reduced.focus, "with reduced motion, nothing fades or slides", reduced);
  await cdp.send("Emulation.setEmulatedMedia", { features: [] });

  {
    console.log("\n▶ toggles and chips");
    const state = () => js(`document.querySelector("#state").textContent`);
    const at = (group, value) => `#${group} input[value="${value}"]`;
    await viewport(1100);
    await load({ scripts: false, path: "/toggles/" });
    check(await js(`document.querySelector('${at("view", "list")}').checked && getComputedStyle(document.querySelector('${at("view", "list")} + span')).borderColor !== getComputedStyle(document.querySelector('${at("view", "grid")} + span')).borderColor`), "the server HTML shows what is pressed");
    await load({ path: "/toggles/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt");
    // Pressing must not move anything: weight, border and size stay.
    const boxes = () => js(`[...document.querySelectorAll("#form .afw-ui-toggle, #beside")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(); }).join("|")`);
    const still = await boxes();
    await click(at("view", "grid"));
    check((await state()).startsWith("grid|"), "a press picks one", await state());
    await click(at("marks", "italic"));
    check((await state()).startsWith("grid|bold,italic|"), "and with multiple, another", await state());
    check((await boxes()) === still, "nothing moves when one is pressed");
    const tall = await js(`(() => { const h = (s) => document.querySelector(s).getBoundingClientRect(); return [h("#view").height, h("#beside").height, h("#view").top - h("#beside").top]; })()`);
    check(tall[0] === tall[1] && tall[2] === 0, "the group is as tall as a button beside it", tall);
    await press("ArrowRight");
    await js(`document.querySelector('${at("view", "grid")}').focus()`);
    await press("ArrowRight");
    check((await state()).startsWith("board|"), "an arrow key moves on, past a disabled one", await state());
    const ring = await js(`(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, parseFloat(s.outlineWidth)]; })()`);
    check(ring[0] === "solid" && ring[1] >= 2, "the focused one has a focus ring", ring);
    await press("Tab");
    check((await active()) === "beside", "the group is one Tab stop", await active());
    await press("Tab");
    await press(" ");
    check((await state()).startsWith("board|italic|"), "Space lifts one of several", await state());
    await click("#beside");
    check((await state()).endsWith("view=board&marks=italic"), "a form sends them", await state());
    check(await js(`(() => { const g = document.querySelector("#density"); return document.getElementById(g.getAttribute("aria-labelledby")).textContent.trim() === "Density"; })()`), "a Field names the group");

    const chip = () => js(`document.activeElement.closest(".afw-ui-chip")?.querySelector(".afw-ui-chip-label").textContent.trim() ?? document.activeElement.id`);
    const small = await js(`[...document.querySelectorAll(".afw-ui-chip-remove")].map((b) => b.getBoundingClientRect()).filter((r) => r.width < 24 || r.height < 24).length`);
    check(small === 0, "every remove button is at least 24 by 24", small);
    await js(`document.querySelector("#filters .afw-ui-chip-remove").focus()`);
    await press("Enter");
    await until(`document.querySelectorAll("#filters .afw-ui-chip").length === 2`);
    await sleep(50);
    check((await chip()) === "Status: Overdue", "Enter removes a chip, and focus goes to the next", await chip());
    await press("Tab");
    await press("Backspace");
    await until(`document.querySelectorAll("#filters .afw-ui-chip").length === 1`);
    await sleep(50);
    check((await chip()) === "Status: Overdue", "after the last one it goes back", await chip());
    await press(" ");
    await sleep(100);
    check((await chip()) === "filters" && (await state()).split("|")[2] === "", "with none left the group has it", await chip());

    const same = await js(`(() => { const s = (q) => { const c = getComputedStyle(document.querySelector(q)); return [c.backgroundColor, c.color, c.borderColor, c.fontWeight, c.height, c.padding].join(); }; return [s("#looks .afw-ui-dialog-trigger"), s("#same")]; })()`);
    check(same[0] === same[1], "a trigger with a variant looks like a Button", same);
    await click("#looks .afw-ui-dialog-trigger");
    await until(`document.querySelector(".edit").matches(":modal")`);
    await click('.edit [value="saved"]');
    check(await until(`!document.querySelector(".edit").open && document.querySelector("#state").textContent.split("|")[3] === "saved"`), "a styled close button closes with its value");
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await viewport(360);
    await load({ path: "/toggles/" });
    const touch = await js(`[matchMedia("(pointer: coarse)").matches, ...[...document.querySelectorAll(".afw-ui-toggle, .afw-ui-chip-remove")].map((e) => e.getBoundingClientRect()).filter((r) => r.width < 44)].length`);
    check(touch === 1, "on touch the targets are 44px wide", touch);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await viewport(1100);
  }

  {
    console.log("\n▶ a dialog's close button");
    const isOpen = (name) => `!!document.querySelector(".${name}")?.matches(":modal")`;
    const closed = (name, value) => until(`!document.querySelector(".${name}").open && document.querySelector("#closed").textContent === "${value}"`);
    const open = async (name) => {
      await click(`#${name}`);
      await until(isOpen(name));
      await sleep(250);
    };
    // Distances from the dialog's top and end edges, and what the button covers.
    const place = (name) => js(`(() => {
      const d = document.querySelector(".${name}"), x = d.querySelector(".afw-ui-dialog-x").getBoundingClientRect(), r = d.getBoundingClientRect(), t = d.querySelector(".afw-ui-dialog-title");
      const range = document.createRange(); range.selectNodeContents(t);
      const lines = [...range.getClientRects()].filter((l) => l.width), rtl = getComputedStyle(d).direction === "rtl";
      return { top: Math.round(x.top - r.top), end: Math.round(rtl ? x.left - r.left : r.right - x.right), size: [x.width, x.height], lines: new Set(lines.map((l) => Math.round(l.top))).size,
        level: Math.abs((lines[0].top + lines[0].bottom) / 2 - (x.top + x.bottom) / 2), covered: lines.some((l) => l.right > x.left && l.left < x.right && l.bottom > x.top && l.top < x.bottom), titleTop: Math.round(t.getBoundingClientRect().top - r.top) };
    })()`);
    await viewport(1100);
    await load({ scripts: false, path: "/dialogs/" });
    await click("#form");
    await until(isOpen("form"));
    await click(".form .afw-ui-dialog-x");
    check(await until(`!document.querySelector(".form").open`), "it closes the dialog with no script");
    await load({ path: "/dialogs/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt");
    await open("form");
    check(await js(`document.activeElement.name === "name"`), "the dialog opens on its own field, not on it");
    const corner = await place("form");
    check(corner.top > 0 && corner.top < 28 && corner.end > 0 && corner.end < 28 && corner.level < 1.5, "it sits in the top corner, level with the title", corner);
    check(corner.titleTop === 21 && corner.lines === 2 && !corner.covered, "it takes no room, and a long title wraps before it", corner);
    for (let i = 0; i < 3; i++) await press("Tab");
    check(await js(`document.activeElement.className === "afw-ui-dialog-x"`), "it is last in the Tab order");
    await press("Enter");
    check(await closed("form", "form:"), "Enter on it closes, with no value");
    check((await active()) === "form", "focus returns to the trigger", await active());

    await open("long");
    const before = await place("long");
    const kept = await js(`(() => { const d = document.querySelector(".long"); return { area: d.querySelector("textarea").offsetHeight, table: d.querySelector(".afw-ui-table-region").offsetHeight >= d.querySelector("table").offsetHeight, scrolls: d.scrollHeight > d.clientHeight, sideways: d.scrollWidth > d.clientWidth }; })()`);
    check(kept.area > 60 && kept.table && kept.scrolls && !kept.sideways, "a tall dialog scrolls, and nothing in it is squeezed", kept);
    await js(`document.querySelector(".long").scrollTo({ top: 1e6, behavior: "instant" })`);
    await sleep(80);
    const after = await place("long");
    check(after.top > 0 && after.top <= before.top && after.end === before.end, "it stays in the corner while the dialog scrolls", { before, after });
    await click(".long .afw-ui-dialog-x");
    check(await closed("long", "long:"), "and still closes it from there");

    await open("question");
    check((await js(`document.querySelectorAll(".question .afw-ui-dialog-x").length`)) === 0, "a question has none");
    await press("Escape");
    await open("guarded");
    await click(".guarded .afw-ui-dialog-x");
    check(await js(`${isOpen("guarded")} && document.querySelector(".guarded p").textContent.startsWith("Not saved")`), "a cancel guard can keep the dialog open");
    await click(".guarded .afw-ui-dialog-x");
    check(await until(`!document.querySelector(".guarded").open`), "and let it go the second time");

    await click("#add");
    check(await until(isOpen("added")) && (await js(`window.__errors.length`)) === 0, "a dialog added with defaultOpen opens", await js(`window.__errors`));
    await click(".added .afw-ui-dialog-x");
    await until(`!document.querySelector(".added").open`);
    await click("#tip");
    check(await until(`!!document.querySelector(".tipped")?.matches(":popover-open")`) && (await js(`window.__errors.length`)) === 0, "and so does a popover", await js(`window.__errors`));

    await js(`document.documentElement.dir = "rtl"`);
    await open("drawer");
    const mirrored = await place("drawer");
    check(mirrored.end > 0 && mirrored.end < 28 && !mirrored.covered, "right to left, it is in the other corner", mirrored);
    await click(".drawer .afw-ui-dialog-x");
    check(await closed("drawer", "drawer:"), "it closes a drawer too");
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await viewport(360);
    await load({ path: "/dialogs/" });
    await open("form");
    const finger = await place("form");
    check(finger.size[0] === 44 && finger.size[1] === 44 && finger.top >= 0 && finger.end >= 0 && !finger.covered, "on touch it is 44px, inside the dialog and clear of the title", finger);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await viewport(1100);
  }

  console.log("\n▶ confirm");
  const askingFor = (title) => `(() => { const d = document.querySelector(".afw-ui-confirm"); return d.matches(":modal") && d.querySelector("h2").textContent === ${JSON.stringify(title)}; })()`;
  const answered = (list) => until(`document.querySelector("#answers").textContent === "${list}" && !document.querySelector(".afw-ui-confirm").open`);
  const on = (selector) => js(`document.activeElement === document.querySelector("${selector}")`);
  await load({ path: "/confirm/" });
  check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt");
  const line = await js(`(() => { const r = document.querySelector("#bar > hr, #bar hr").getBoundingClientRect(), b = document.querySelector("#bar").getBoundingClientRect(); return { w: r.width, h: r.height, bar: b.height }; })()`);
  check(line.w === 1 && Math.abs(line.h - line.bar) < 1, "a vertical divider is as tall as its row", line);

  await js(`document.querySelector("#danger").focus()`);
  await press("Enter");
  check(await until(askingFor("Delete this project?")), "Enter on the button asks");
  check(await on(".afw-ui-confirm-cancel"), "a danger starts on Cancel");
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r", autoRepeat: true });
  await sleep(80);
  check(await js(`document.querySelector(".afw-ui-confirm").open`), "Enter still held does not answer");
  await press("Enter");
  check(await answered("false"), "Enter then cancels");
  check(await on("#danger"), "focus returns to the button");
  await press("Enter");
  await until(askingFor("Delete this project?"));
  await press("Tab");
  check(await on(".afw-ui-confirm-accept"), "Tab reaches the confirm button");
  await press("Enter");
  check(await answered("false,true"), "Enter on it confirms");

  await click("#plain");
  await until(askingFor("Publish now?"));
  check(await on(".afw-ui-confirm-accept"), "a plain question starts on its confirm button");
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 5, y: 5, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 5, y: 5, button: "left", clickCount: 1 });
  await sleep(100);
  check(await js(askingFor("Publish now?")), "a press outside does not answer");
  await press("Escape");
  check(await answered("false,true,false"), "Esc cancels");

  await load({ path: "/confirm/" });
  await js(`document.querySelector(".afw-ui-menu-trigger").focus()`);
  await press("Enter");
  await press("ArrowDown");
  await press("Enter");
  check(await until(askingFor("Archive it?")), "a menu item asks");
  check(!(await js(`!!document.querySelector(".afw-ui-menu:popover-open")`)), "with its menu closed");
  await press("Escape");
  await answered("false");
  check(await on(".afw-ui-menu-trigger"), "focus returns to the menu's trigger");

  await load({ path: "/confirm/" });
  await click("#two");
  await until(askingFor("First?"));
  await click(".afw-ui-confirm-accept");
  check(await until(askingFor("Second?")), "a second question follows the first");
  await sleep(250);
  await click(".afw-ui-confirm-cancel");
  check(await answered("true,false"), "each gets its own answer");

  // Everything in the dialog stays where it is while its action works, fails and is retried.
  await load({ path: "/confirm/" });
  await click("#slow");
  await until(askingFor("Delete this project?"));
  await sleep(300);
  await js(`(() => {
    const d = document.querySelector(".afw-ui-confirm");
    const parts = [d.querySelector("h2"), ...d.querySelectorAll("button")];
    const box = () => parts.map((el) => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight].join()).join(" "); // a pressed button only looks smaller
    window.__boxes = new Set([box()]);
    const watch = () => { if (!d.open) return; window.__boxes.add(box()); requestAnimationFrame(watch); };
    watch();
  })()`);
  await click(".afw-ui-confirm-accept");
  check(await until(`document.querySelector(".afw-ui-confirm-accept").getAttribute("aria-busy") === "true"`), "its button is busy while the action runs");
  await press("Escape");
  await press("Escape");
  check(await js(`document.querySelector(".afw-ui-confirm").open`), "Esc cannot close it halfway");
  check(await until(`document.querySelector(".afw-ui-confirm-error").textContent.startsWith("The server")`), "a failure shows its message");
  check((await js(`document.querySelector("#answers").textContent`)) === "", "without an answer yet");
  await sleep(100);
  check((await js(`window.__boxes.size`)) === 1, "nothing in it moves", await js(`[...window.__boxes]`));
  await click(".afw-ui-confirm-accept");
  check(await answered("true"), "trying again succeeds");

  await click("#danger");
  await until(askingFor("Delete this project?"));
  await sleep(300);
  await closesInPlace(`document.querySelector(".afw-ui-confirm")`, `el.querySelector(".afw-ui-confirm-accept").click()`, "it closes where it was, text and all");

  console.log("\n▶ data table");
  {
    await viewport(1100);
    const column = (id, n) => js(`[...document.querySelectorAll("#${id} tbody tr")].map((r) => r.querySelectorAll("th, td:not(.afw-ui-table-select)")[${n}].textContent.trim()).join(" ")`);
    await load({ path: "/data/", scripts: false });
    check((await column("own", 0)) === "INV-10 INV-1 INV-9 INV-2", "the server sends the rows sorted, empty values last", await column("own", 0));
    check((await column("own", 4)) === "Paid Draft Overdue Paid" && (await js(`document.querySelectorAll("#own .afw-ui-badge").length`)) === 4, "with the components its cells return");
    await load({ path: "/data/" });
    const kept = await js(`[window.__removed, window.__errors]`);
    check(kept.flat().length === 0, "it hydrates in place, components in cells too", kept);
    check(await js(`[...document.querySelectorAll("#own .afw-ui-badge, #own button, #own input, #own tr")].every((e) => e.__server)`), "every row, badge, button and checkbox is the server's");
    check(await js(`document.querySelectorAll("#plain .afw-ui-badge").length === 4 && [...document.querySelectorAll("#plain td, #plain .afw-ui-badge")].every((e) => e.__server)`), "also with cells but no handlers", await js(`[document.querySelectorAll("#plain .afw-ui-badge").length, ...[...document.querySelectorAll("#plain td, #plain .afw-ui-badge")].filter((e) => !e.__server).map((e) => e.outerHTML.slice(0, 90))].slice(0, 5)`));

    await js(`(() => { window.__said = []; document.ariaNotify = (text) => window.__said.push(text); window.__rows = [...document.querySelectorAll("#own tbody tr")]; })()`);
    const header = (id, n) => `#${id} thead th:nth-of-type(${n}) button`;
    const sorted = (id) => js(`[...document.querySelectorAll("#${id} [aria-sort]")].map((t) => t.textContent.trim() + " " + t.ariaSort).join()`);
    const widths = () => js(`[...document.querySelectorAll("#own thead :is(th, td)")].map((c) => c.offsetWidth).join()`);
    const before = await widths();
    await click(header("own", 1));
    check((await column("own", 0)) === "INV-1 INV-2 INV-9 INV-10", "a header sorts, numbers inside text by amount", await column("own", 0));
    check((await sorted("own")) === "Invoice ascending", "one header says the order", await sorted("own"));
    check((await js(`window.__said.join("|")`)) === "Sorted by Invoice, ascending", "it is announced once", await js(`window.__said`));
    check(await js(`document.activeElement === document.querySelector("${header("own", 1)}")`), "focus stays on the header");
    check(await js(`[...document.querySelectorAll("#own tbody tr")].every((r) => window.__rows.includes(r))`), "the rows moved, none was rebuilt");
    check((await widths()) === before, "no column changes width", [before, await widths()]);
    await press("Enter");
    check((await sorted("own")) === "Invoice descending" && (await column("own", 0)) === "INV-10 INV-9 INV-2 INV-1", "Enter reverses it");
    await click(header("own", 2));
    check((await column("own", 1)) === "adam Bea Émile Zoë", "text sorts by the alphabet, not by case or accent", await column("own", 1));
    await click(header("own", 3));
    await click(header("own", 3));
    check((await column("own", 2)) === "$1,200 $300 $90 –", "an amount sorts by its value, an empty one last both ways", await column("own", 2));

    const picked = () => js(`document.querySelector("#picked").textContent`);
    const boxes = () => js(`(() => { const [all, ...rows] = document.querySelectorAll("#own input"); return [all.indeterminate ? "some" : all.checked ? "all" : "none", rows.filter((r) => r.checked).length].join(); })()`);
    check((await boxes()) === "some,1", "sorting keeps the selection", await boxes());
    await click("#own thead input");
    check((await boxes()) === "all,4" && (await picked()).includes("OTHER-PAGE"), "select all adds the rows shown", [await boxes(), await picked()]);
    await click("#own thead input");
    check((await boxes()) === "none,0" && (await picked()) === "OTHER-PAGE", "and clears only those", [await boxes(), await picked()]);
    await js(`document.querySelector("#own tbody input").focus()`);
    await press(" ");
    check((await boxes()) === "some,1", "Space selects a row", await boxes());
    check((await js(`document.querySelector("#own tbody input").ariaLabel`)) === "Select INV-10", "a row's checkbox is named by its first column");
    const off = await js(`(() => { const mid = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }; return [...document.querySelectorAll("#own tr")].map((r) => Math.abs(mid(r.querySelector("input")) - mid(r))); })()`);
    check(off.every((d) => d <= 1), "every checkbox is centered in its row", off);
    const stuck = await js(`(() => { const r = document.querySelector("#own").closest(".afw-ui-table-region"); r.scrollTop = 999; const top = r.getBoundingClientRect().top; return [...r.querySelectorAll("thead :is(th, td)")].map((c) => Math.round(c.getBoundingClientRect().top - top)); })()`);
    check(new Set(stuck).size === 1 && stuck[0] <= 1, "the whole header stays, its checkbox too", stuck);

    await js(`window.__said.length = 0`);
    await click(header("server", 2));
    check(await until(`document.querySelector("#server tbody th").textContent.trim() === "INV-1" || window.__said.length > 0`), "a table the page sorts asks for the order");
    await until(`window.__said.length > 0`);
    check((await sorted("server")) === "Customer ascending" && (await js(`window.__said.join()`)) === "Sorted by Customer, ascending", "and says it once the rows arrive", await js(`window.__said`));
    check(await js(`(() => { const t = document.querySelector("#loading"); return t.ariaBusy === "true" && t.querySelectorAll("tbody tr").length === 2 && t.querySelectorAll(".afw-ui-skeleton").length === 12; })()`), "loading shows placeholder rows");
    check(await js(`document.querySelector("#none tbody td").colSpan === 7 && !!document.querySelector("#none .afw-ui-empty") && document.querySelector("#none thead input").disabled`), "no rows shows the empty state across the table");
    // Resizing: only the dragged column moves, and the line stays under the pointer.
    await load({ path: "/data/" });
    const line = (n) => `#own thead th:nth-of-type(${n}) .afw-ui-table-resize`;
    const cols = () => js(`[...document.querySelectorAll("#own thead :is(th, td)")].map((c) => Math.round(c.getBoundingClientRect().width))`);
    const mouse = (type, x, y) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    const drag = async (n, by, { release = true } = {}) => {
      const { x, y } = await center(line(n));
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await mouse("mousePressed", x, y);
      const gaps = [];
      for (let i = 1; i <= 8; i++) {
        await mouse("mouseMoved", x + (by * i) / 8, y);
        await js("new Promise(requestAnimationFrame)");
        gaps.push(Math.round((await center(line(n))).x - (x + (by * i) / 8)));
      }
      if (release) await mouse("mouseReleased", x + by, y);
      return gaps;
    };
    const w0 = await cols();
    const gaps = await drag(2, 60);
    const w1 = await cols();
    check(Math.abs(w1[2] - w0[2] - 60) <= 1 && w1.every((w, i) => i === 2 || Math.abs(w - w0[i]) <= 1), "dragging a line widens that column and no other", [w0, w1]);
    check(gaps.every((g) => Math.abs(g) <= 1), "the line follows the pointer on every frame", gaps);
    check((await js("window.__resized")) === `customer ${w1[2]}`, "the page is told the width once it is dropped", await js("window.__resized"));
    check((await sorted("own")) === "Amount descending", "a drag does not sort", await sorted("own"));
    await drag(2, 500);
    const wide = await js(`(() => { const r = document.querySelector("#own").closest(".afw-ui-table-region"); return [document.documentElement.scrollWidth - innerWidth, r.scrollWidth > r.clientWidth]; })()`);
    check(wide[0] <= 0 && wide[1], "wider than its space, the table scrolls and the page does not", wide);
    await js(`document.querySelector("#own").closest(".afw-ui-table-region").scrollLeft = 0`);
    await js(`document.querySelector("${line(2)}").focus()`);
    await press("Enter");
    const fitted = await js(`(() => { const t = document.querySelector("#own"); return { w: t.tHead.rows[0].cells[2].offsetWidth, lines: [...t.tBodies[0].rows].map((r) => { const g = document.createRange(); g.selectNodeContents(r.cells[2]); return g.getClientRects().length; }) }; })()`);
    check(fitted.w < 200 && fitted.lines.every((n) => n === 1), "Enter fits it to its content", fitted);
    await press("ArrowRight");
    await press("ArrowRight");
    await press("ArrowLeft");
    const said = await js(`(() => { const s = document.querySelector("${line(2)}"); return [s.ariaValueNow, s.ariaLabel, document.activeElement === s]; })()`);
    check((await cols())[2] === fitted.w + 16 && +said[0] === fitted.w + 16 && said[1] === "Resize Customer" && said[2], "arrow keys resize, and the line says the width", [fitted.w, await cols(), said]);
    await press("Home");
    check((await cols())[2] === 64, "never narrower than the minimum", await cols());
    const kept2 = await cols();
    await drag(1, 80, { release: false });
    await press("Escape");
    check((await cols()).join() === kept2.join(), "Esc puts a drag back", [kept2, await cols()]);
    await mouse("mouseReleased", 10, 10);
    await click(line(1));
    const steps = `#own .afw-ui-table-steps button`;
    check((await js(`document.querySelectorAll("${steps}").length`)) === 2, "a tap on the line shows two buttons, for who can't drag");
    const tap0 = (await cols())[1];
    await click(`${steps}:last-child`);
    await click(`${steps}:last-child`);
    check((await cols())[1] === tap0 + 32, "which resize without dragging", [tap0, await cols()]);
    await js("document.activeElement.blur()");
    check((await js(`document.querySelectorAll("${steps}").length`)) === 0, "and go when you leave");
    await js(`document.documentElement.dir = "rtl"`);
    const r0 = await cols();
    const rtlGaps = await drag(1, -40);
    check((await cols())[1] === r0[1] + 40 && rtlGaps.every((g) => Math.abs(g) <= 1), "right to left, dragging left widens", [r0, await cols(), rtlGaps]);
    await js(`document.documentElement.dir = "ltr"`);
    check((await js(`document.querySelectorAll("#server .afw-ui-table-resize").length`)) === 0, "resizable={false} has no lines");
    check((await js(`window.__errors.length`)) === 0, "nothing logged while resizing", await js(`window.__errors`));
    // The bar: selecting must not move the table, and the menu shows and hides columns.
    await load({ path: "/data/" });
    const place = () => js(`(() => { const bar = document.querySelector(".afw-ui-table-bar").getBoundingClientRect(); return JSON.stringify({ table: document.querySelector("#own").getBoundingClientRect().top - bar.top, bar: bar.height, above: bar.top }); })()`);
    const at0 = await place();
    check((await js(`document.querySelector("#remove").textContent`)) === "Remove 2", "actions get the selected rows, on other pages too");
    await js(`document.querySelector("#remove").focus()`);
    await press("Enter");
    check((await js(`document.querySelector(".afw-ui-table-bar [role=status]").textContent`)) === "None selected" && (await place()) === at0, "an emptied selection leaves the table where it was", [at0, await place()]);
    check(await js(`document.activeElement === document.querySelector("#own").closest(".afw-ui-table-region")`), "and moves focus to the table, not the top of the page");
    await click("#own tbody input");
    check((await place()) === at0, "selecting a row moves nothing", [at0, await place()]);
    const menuOf = `document.querySelector(".afw-ui-table-bar .afw-ui-popover")`;
    await click(".afw-ui-table-columns");
    check(await until(`${menuOf}.matches(":popover-open")`), "the column menu opens");
    await sleep(250);
    const menu = await js(`(() => { const r = ${menuOf}.getBoundingClientRect(); return { inside: r.left >= 0 && r.right <= innerWidth, items: [...${menuOf}.querySelectorAll("label")].map((l) => l.textContent.trim()).join() }; })()`);
    check(menu.inside && menu.items === "Customer,Amount,Due,Status,Action", "on screen, without the column that names the rows", menu);
    await js(`${menuOf}.querySelector("input[value=customer]").click()`);
    check((await column("own", 1)) === "$1,200 $300 $90 –" && (await js(`${menuOf}.matches(":popover-open")`)), "a column hides, and the menu stays open for the next", await column("own", 1));
    await js(`${menuOf}.querySelector("input[value=customer]").click()`);
    check((await column("own", 1)) === "Zoë Bea adam Émile", "and comes back in its place", await column("own", 1));
    await closesInPlace(menuOf, "el.hidePopover()", "the column menu closes where it was");
    await click("#broken button.afw-ui-button");
    check(await js(`document.querySelectorAll("#broken .afw-ui-skeleton").length > 0 && !document.querySelector("#broken [role=alert]") && document.activeElement === document.querySelector("#broken").closest(".afw-ui-table-region")`), "Try again shows placeholders, and keeps focus on the table");
    check((await js(`document.querySelector("#sizes select").value`)) === "25" && (await js(`window.__errors.length`)) === 0, "rows per page shows its size; nothing logged", await js(`window.__errors`));

    await load({ path: "/data/" });
    await viewport(320);
    const small = await place();
    await js(`document.querySelector("#remove").click()`); // not click(): it scrolls
    const smallEmpty = await place();
    await js(`document.querySelector("#own tbody input").click()`);
    check(smallEmpty === small && (await place()) === small, "on a phone too, selecting moves nothing", [small, smallEmpty, await place()]);
    await load({ path: "/data/" });
    await viewport(320);
    const phone = await js(`(() => { const r = document.querySelector("#own").closest(".afw-ui-table-region"); return { page: document.documentElement.scrollWidth - innerWidth, scrolls: r.scrollWidth > r.clientWidth, dates: [...document.querySelectorAll('#own tbody [data-type="date"]')].map((c) => { const g = document.createRange(); g.selectNodeContents(c); return g.getClientRects().length; }) }; })()`);
    check(phone.page <= 0 && phone.scrolls, "on a phone, in a plain grid, the table scrolls and the page does not", phone);
    check(phone.dates.every((n) => n === 1), "a date stays on one line", phone.dates);
    await viewport(1100);
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ a form of @opentf/afw-form");
    await viewport(1100);
    await load({ path: "/form/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt", await js(`[window.__removed, window.__errors]`));
    const values = () => js(`JSON.stringify(window.__form.values)`).then(JSON.parse);
    const errors = () => js(`[...document.querySelectorAll("form .afw-ui-field-error")].map((e) => e.textContent.trim())`);
    const type = async (selector, text) => {
      await click(selector);
      for (const key of text) await press(key);
    };
    check((await errors()).length === 0, "no error before anyone did anything");

    // Leaving a field empty validates it (the form's default mode).
    await click('input[name="email"]');
    check((await errors()).length === 0, "nor while in the first field");
    await press("Tab");
    const first = await js(`(() => { const i = document.querySelector('input[name="email"]'); return { shown: [...document.querySelectorAll(".afw-ui-field-error")].map((e) => e.textContent.trim()), invalid: i.getAttribute("aria-invalid"), described: i.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent.trim()) }; })()`);
    check(first.shown.join() === "email is required" && first.invalid === "true" && first.described.join("|") === "For receipts|email is required", "leaving a field empty shows its error, joined to it", first);
    await type('input[name="email"]', "ada");
    check(!(await errors()).includes("email is required") && (await values()).email === "ada", "typing clears it", await errors());

    // An error that appears on leaving moves the page. A press that is under way must not miss.
    await js(`window.__form.reset({})`);
    await js(`document.querySelector('input[name="email"]').focus()`);
    await js(`document.querySelector('input[name="terms"]').scrollIntoView({ block: "center", behavior: "instant" })`);
    const at = await center('input[name="terms"]');
    for (const type of ["mousePressed", "mouseReleased"]) {
      await cdp.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
      if (type === "mousePressed") {
        await sleep(100);
        const held = await center('input[name="terms"]');
        check(held.y === at.y && (await errors()).length === 0, "nothing moves while the mouse is down", [at, held]);
      }
    }
    await sleep(80);
    check((await values()).terms === true && (await errors()).includes("email is required"), "the click arrives, then the error shows", [await values(), await errors()]);
    await click('input[name="terms"]');

    // A refused submit shows the rest.
    await click('button[type="submit"]');
    const all = await errors();
    check(all.length === 16 && (await js(`document.querySelector("#sent").textContent`)) === "", "a refused submit shows the error of every field", all);
    check((await js(`document.activeElement.name + document.activeElement.type`)) === "emailemail", "and moves the focus to the first", await js(`document.activeElement.outerHTML.slice(0, 80)`));
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));

    await type('input[name="email"]', "ada");
    await type('input[name="password"]', "abc");
    await click(".afw-ui-password-toggle");
    check((await js(`document.querySelector('input[name="password"]').value`)) === "abc", "showing a password keeps it");
    await type("textarea", "hi");
    await js(`document.querySelector("select").focus()`);
    await press("i");
    check((await values()).country === "in", "a select", (await values()).country);
    await type('input[name="seats"]', "4");
    check((await values()).seats === 4, "a number is a number", (await values()).seats);
    await click('.afw-ui-number-steps button:last-child');
    check((await values()).seats === 5, "also from its buttons", (await values()).seats);
    await js(`document.querySelector('input[name="volume"]').focus()`);
    await press("ArrowRight");
    check((await values()).volume === 51, "a slider's too", (await values()).volume);
    await js(`document.querySelector('[data-thumb="start"]').focus()`);
    await press("ArrowRight");
    check(JSON.stringify((await values()).price) === "[1,500]", "a range is a pair", (await values()).price);
    await type(".afw-ui-combobox-input", "par");
    check((await values()).city === undefined, "search text is not the value", (await values()).city);
    await press("ArrowDown");
    await press("Enter");
    check((await values()).city === "par", "the chosen option is", (await values()).city);
    await click(".afw-ui-multiselect-input");
    for (const key of ["ArrowDown", "Enter", "ArrowDown", "Enter", "Escape"]) await press(key);
    check(JSON.stringify((await values()).skills) === '["maa","par"]', "several are a list", (await values()).skills);
    await press("Tab");

    // The calendar is part of its field: going there is not leaving.
    await js(`window.__form.reset({ ...window.__form.values, due: "" })`);
    await click('input[name="due"]');
    await click(".afw-ui-date-button");
    await sleep(200);
    check((await js(`window.__form.touched.due || false`)) === false && (await errors()).length === 0, "opening the calendar does not count as leaving the field", await errors());
    await press("Enter");
    await sleep(250);
    check(/^\d{4}-\d\d-\d\d$/.test((await values()).due), "a date is its text", (await values()).due);
    await click(".afw-ui-date-range .afw-ui-date-button");
    await sleep(200);
    for (const key of ["Enter", "ArrowRight", "Enter"]) await press(key);
    await sleep(250);
    const stay = (await values()).stay;
    check(stay?.start < stay?.end, "a stay has two", stay);

    await click('.afw-ui-toggle:has([value="grid"])');
    await click('input[name="plan"][value="team"]');
    await click('input[name="topics"][value="security"]');
    await click('input[name="topics"][value="billing"]');
    await click('input[name="alerts"]');
    await click('input[name="terms"]');
    const { root } = await cdp.send("DOM.getDocument");
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: 'input[type="file"]' });
    await cdp.send("DOM.setFileInputFiles", { nodeId, files: [join(HERE, "run.mjs")] });
    await sleep(150);
    const chosen = await js(`(() => { const v = window.__form.values; return JSON.stringify([v.view, v.plan, v.topics, v.alerts, v.terms, v.files.map((f) => f instanceof File && f.name)]); })()`);
    check(chosen === '["grid","team",["security","billing"],true,true,["run.mjs"]]', "choices, switches and files", chosen);
    await click('button[type="submit"]');
    const sent = await js(`document.querySelector("#sent").textContent`);
    check((await errors()).length === 0 && JSON.parse(sent || "{}").seats === 5, "then it is sent", [await errors(), sent]);

    // Whatever the first wrong field is, it gets the focus, and nothing pops up.
    const wrong = [];
    for (const name of ["password", "country", "seats", "volume", "price", "city", "skills", "due", "stay", "view", "files", "plan", "topics", "terms"]) {
      await js(`window.__was ??= { ...window.__form.values }; window.__form.reset({ ...window.__was, ${name}: null }); document.activeElement.blur()`);
      await click('button[type="submit"]');
      await sleep(30);
      const got = await js(`(() => { const a = document.activeElement, f = a.closest(".afw-ui-field, fieldset, [role=radiogroup], [role=group]"); return { tag: a.tagName, error: document.querySelector(".afw-ui-field-error")?.textContent.trim(), inside: !!a.closest("form") && a.type !== "submit" && [...document.querySelectorAll(".afw-ui-field-error")].some((e) => { let p = a; while (p && !p.contains(e)) p = p.parentElement; return p && p.tagName !== "FORM"; }), open: document.querySelectorAll(":popover-open").length }; })()`);
      if (!got.inside || got.open || got.error !== name + " is required") wrong.push([name, got]);
    }
    check(!wrong.length, "each field can be the first with an error", wrong);

    // Two dates in a phone's column are whole, one under the other.
    await viewport(320);
    await sleep(100);
    const dates = await js(`(() => {
      const box = document.querySelector(".afw-ui-date-range .afw-ui-input-group, .afw-ui-date-range .afw-ui-date").getBoundingClientRect();
      return [...document.querySelectorAll(".afw-ui-date-range input[type=date]")].map((i) => {
        const r = i.getBoundingClientRect(), style = i.getAttribute("style");
        i.style.cssText = "flex: none; inline-size: max-content";
        const needs = i.getBoundingClientRect().width;
        style === null ? i.removeAttribute("style") : i.setAttribute("style", style);
        return { width: r.width, needs, y: r.y, inside: r.left >= box.left && r.right <= box.right && r.bottom <= box.bottom + 0.5 };
      });
    })()`);
    check(dates.length === 2 && dates.every((d) => d.width >= d.needs - 0.5 && d.inside) && dates[1].y > dates[0].y, "two dates in a narrow column are not cut off", dates);
    await viewport(1100);

    // Reset, to no values and to some.
    const shown = () => js(`JSON.stringify([...document.querySelectorAll("form input:not([type=hidden]):not([type=file]), form select, form textarea")].filter((e) => !e.closest(".afw-ui-calendar")).map((e) => /radio|checkbox/.test(e.type) ? e.checked : e.value).concat(document.querySelectorAll(".afw-ui-tag, .afw-ui-upload-file").length))`);
    await js(`window.__form.reset({})`);
    await sleep(100);
    const none = await shown();
    check(none === '["","","","","","50","0","500","","","","","",false,false,false,false,false,false,false,false,0]', "a reset to nothing empties every field", none);
    await js(`window.__form.reset({ email: "a@b.c", password: "x", about: "hi", country: "fr", seats: 3, volume: 20, price: [50, 200], city: "tyo", skills: ["maa"], due: "2026-12-24", stay: { start: "2026-12-24", end: "2026-12-26" }, view: "list", files: [], plan: "free", topics: ["billing"], alerts: true, terms: true })`);
    await sleep(100);
    const some = await shown();
    check(some === '["a@b.c","x","hi","fr","3","20","50","200","Tokyo","","2026-12-24","2026-12-24","2026-12-26",true,false,true,false,true,false,true,true,1]', "a reset to values shows them", some);
    check((await js(`window.__errors.length`)) === 0, "nothing logged at the end", await js(`window.__errors`));
  }

  {
    console.log("\n▶ the kit's texts in the app's language");
    const name = (selector) => js(`document.querySelector(${JSON.stringify(selector)})?.getAttribute("aria-label")`);
    const words = (selector) => js(`document.querySelector(${JSON.stringify(selector)})?.textContent.trim()`);
    const seen = async () => [await words(".afw-ui-pagination-size label"), await words(".afw-ui-table-selection [role=status]"), await words(".afw-ui-upload-prompt"), await name("dialog .afw-ui-dialog-x"), await words(".afw-ui-table-columns")];
    const FR = ["Lignes par page", "1 ligne sélectionnée", "Déposez des fichiers ici ou choisissez-les sur votre appareil", "Fermer", "Colonnes"];
    await viewport(1100);
    const html = await (await fetch(`${origin}/texts/`)).text();
    check(["Lignes par page", "1 ligne sélectionnée", "Fermer", "Page numéro 3", "Jusqu’à 3 fichiers"].every((s) => html.includes(s)) && !/Rows per page|Drop files|"Close"/.test(html), "the server's HTML is translated");
    await load({ path: "/texts/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt", await js(`[window.__removed, window.__errors]`));
    check(JSON.stringify(await seen()) === JSON.stringify(FR), "and stays translated", await seen());
    await click("#invite");
    check(await until(`document.querySelector("dialog.afw-ui-dialog").matches(":modal")`), "an app's own component on the kit opens");
    check((await words("#people")) === "2 personnes" && (await name("dialog .afw-ui-dialog-x")) === "Fermer", "its words and the kit's are both translated");
    await press("Escape");
    await until(`!document.querySelector("dialog.afw-ui-dialog").open`);
    await click("#ask");
    check(await until(`document.querySelector(".afw-ui-confirm-cancel")?.textContent.trim() === "Annuler" && document.querySelector(".afw-ui-confirm-label").textContent === "Confirmer"`), "confirm() too");
    await press("Escape");
    await until(`!document.querySelector("dialog[open]")`);
    // Switching the language changes words, not elements: what the person was doing stays.
    await js(`window.__kept = ["main .afw-ui-pagination", "main .afw-ui-upload-prompt", "main .afw-ui-table-columns", "main tbody input", "main .afw-ui-date-button"].map((q) => [q, document.querySelector(q)]); document.querySelector("main tbody tr:nth-child(2) input").click(); 0`);
    const kept = () => js(`window.__kept.filter(([q, el]) => !el || document.querySelector(q) !== el).map(([q]) => q)`);
    // Calendars: day names inside their columns, and the header inside a very narrow one.
    const spills = () => js(`[...document.querySelectorAll("#calendars .afw-ui-calendar-month")].flatMap((month, m) => {
      const box = month.getBoundingClientRect(), pen = document.createElement("canvas").getContext("2d");
      // Drawn widths: a Range reports joined Arabic letters too narrow.
      const days = [...month.querySelectorAll("th")].filter((th) => { pen.font = getComputedStyle(th).font; return pen.measureText(th.textContent).width + 1 > th.clientWidth; }).map((th) => th.textContent);
      const parts = [...month.querySelectorAll(".afw-ui-calendar-head :is(button, select)")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < box.left - 1 || r.right > box.right + 1; }).map((e) => e.getAttribute("aria-label"));
      const year = month.querySelector(".afw-ui-calendar-select:last-child");
      if (year.scrollWidth > year.clientWidth) parts.push("the year is cut");
      return [...days, ...parts].map((what) => m + " " + what);
    })`);
    check((await spills()).length === 0, "a calendar's French day and month names fit", await spills());
    await click("#to-ar");
    check(await until(`document.querySelector(".afw-ui-pagination-size label").textContent === "عدد الصفوف في الصفحة"`), "switching the language changes them on the page", await seen());
    check((await words(".afw-ui-table-selection [role=status]")) === "صفان محددان", "with that language's own plural, for two", await seen());
    const passed = await js(`(() => { const f = document.querySelector("input[name=q]"), b = document.querySelector("#own-name"); return [f.placeholder, f.title, f.value, b.getAttribute("aria-label"), b.className].join(" | "); })()`);
    check(passed === "الاسم | الفريق | Zo | دعوة شخص | afw-ui-button is-other", "a placeholder, a title, a label and a class passed to the kit change too", passed);
    check((await words(".afw-ui-table-caption")) === "الفريق", "the table's caption changes too", await words(".afw-ui-table-caption"));
    check((await spills()).length === 0, "a calendar's Arabic day and month names fit", await spills());
    check((await name(".afw-ui-pagination")) === "Pagination des résultats", "what Arabic lacks shows in the app's default language", await name(".afw-ui-pagination"));
    check((await kept()).length === 0 && (await js(`document.activeElement.id`)) === "to-ar", "nothing is rebuilt, and the focus stays", await kept());
    check((await js(`document.documentElement.scrollWidth - innerWidth`)) <= 0, "right to left, nothing sticks out");
    await click("#to-en");
    check(await until(`document.querySelector("h1").textContent === "Team"`), "and to a language without the kit's texts", await seen());
    await click("#to-fr");
    check(await until(`document.querySelector(".afw-ui-pagination-size label").textContent === "Lignes par page"`) && JSON.stringify(await seen()) === JSON.stringify(["Lignes par page", "2 lignes sélectionnées", ...FR.slice(2)]), "and back", await seen());
    check((await js(`window.__errors.length`)) === 0, "without an error", await js(`window.__errors`));
  }

  {
    console.log("\n▶ description list");
    // Each pair's first value against its label (below, or beside and level), and where values start.
    const pairs = (id) => js(`[...document.querySelectorAll("#${id} > div")].map((row) => {
      // The words themselves: a badge's box reaches below them.
      const text = (el) => { const r = document.createRange(); r.selectNodeContents(document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) => (n.data.trim() ? 1 : 2)).nextNode()); return r.getClientRects()[0]; };
      const dt = text(row.querySelector("dt")), values = [...row.querySelectorAll("dd")], box = values.map((v) => v.getBoundingClientRect());
      return { below: box[0].top >= row.querySelector("dt").getBoundingClientRect().bottom - 1, level: Math.abs(dt.bottom - text(values[0]).bottom) <= 2, at: box.map((b) => Math.round(b.left)), end: Math.round(box[0].right), row: Math.round(row.getBoundingClientRect().left), top: Math.round(row.getBoundingClientRect().top), rowEnd: Math.round(row.getBoundingClientRect().right) };
    })`);
    await viewport(1100);
    await load({ path: "/details/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt");
    const wide = await pairs("inline");
    check(wide.every((p) => !p.below && p.level), "each value is beside its label, on its first line", wide);
    check(new Set(wide.flatMap((p) => p.at)).size === 1 && wide[0].at[0] - wide[0].row === 160, "the values line up, a second one too, after 9rem labels", wide);
    check(new Set((await pairs("wide")).map((p) => p.at[0] - p.row)).has(240), "labelWidth moves them", await pairs("wide"));
    const narrow = await pairs("narrow");
    check(narrow[0].below && narrow[0].at.every((x) => x === narrow[0].row), "in a narrow card on a wide screen, they go below the label", narrow);
    const totals = await pairs("totals");
    check(totals.every((p) => !p.below && p.level && p.end === p.rowEnd), "totals stay on one line, against the far edge", totals);
    const columns = await pairs("columns");
    check(columns.every((p) => p.below) && new Set(columns.map((p) => p.top)).size === 2 && new Set(columns.map((p) => p.row)).size === 3, "columns: three across, each value under its label", columns);
    await click("#change");
    check(await until(`document.querySelector("#inline .afw-ui-badge").textContent === "Overdue"`), "a value updates in place");
    await viewport(320);
    await sleep(150);
    const phone = await pairs("inline");
    check(phone.every((p) => p.below && p.at.every((x) => x === p.row)), "on a phone every value goes below, the second too", phone);
    check(new Set((await pairs("columns")).map((p) => p.row)).size === 1, "and columns become one");
    await viewport(1100);
  }

  {
    console.log("\n▶ pressing");
    const down = (x, y) => cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    const up = (x, y) => cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    const over = (x, y) => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    const settle = () => js(`Promise.allSettled(document.getAnimations().filter((a) => a.transitionProperty).map((a) => a.finished)).then(() => 1)`);
    const motion = (value) => cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });
    // What a part looks like: its paint, its own scale, and how readable its text is.
    const LOOK = `(el) => {
      const rgb = (c, under) => { const x = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); x.fillStyle = under ?? "#fff"; x.fillRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const css = (c) => "rgb(" + c.join() + ")";
      const behind = (e) => { const chain = []; for (let n = e; n; n = n.parentElement) chain.unshift(getComputedStyle(n).backgroundColor); return chain.reduce((under, c) => css(rgb(c, under)), "#fff"); };
      const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
      const s = getComputedStyle(el), bg = behind(el), fg = rgb(s.color, bg), [hi, lo] = [lum(fg), lum(rgb(bg))].sort((a, b) => b - a);
      return { bg, color: s.color, paint: [bg, s.color, s.borderColor, s.boxShadow, s.textDecorationThickness].join("|"), scale: s.scale, contrast: (hi + 0.05) / (lo + 0.05) };
    }`;
    const pressed = async (selector) => {
      // Marked: a press can change what the selector finds (a tab is selected at once).
      await js(`(() => { document.querySelector("[data-held]")?.removeAttribute("data-held"); const el = document.querySelector(${JSON.stringify(selector)}); el.dataset.held = ""; el.scrollIntoView({ block: "center", behavior: "instant" }); })()`);
      const { x, y } = await center("[data-held]");
      const look = () => js(`(${LOOK})(document.querySelector("[data-held]"))`);
      await over(x, y);
      await settle();
      const hover = await look();
      await down(x, y);
      const held = await look();
      await over(2, 2);
      await up(2, 2); // released elsewhere: no click
      await settle();
      return { hover, held };
    };
    await viewport(1100);
    for (const mode of ["light", "dark"]) {
      await load({ path: "/status/" });
      await js(`document.documentElement.dataset.theme = "${mode}"`);
      await settle();
      const names = await js(`[...document.querySelectorAll("[data-pair]")].map((b) => b.dataset.pair)`);
      const flat = [], faint = [], other = [];
      for (const name of names) {
        const { hover, held } = await pressed(`[data-pair="${name}"]`);
        if (held.paint === hover.paint || held.scale !== "0.97") flat.push([name, held.scale]);
        if (held.contrast < 4.5) faint.push([name, held.contrast.toFixed(2)]);
        // It stays the variant it is: a filled one filled, a link without a box.
        if (name.startsWith("link") ? held.bg !== hover.bg : held.color !== hover.color) other.push(name);
      }
      check(names.length === 30 && flat.length === 0, `${mode}: every button shows a press`, flat);
      check(faint.length === 0, `${mode}: and stays readable`, faint);
      check(other.length === 0, `${mode}: and stays the variant it is`, other);
      await motion("reduce");
      const calm = [];
      for (const name of ["filled-accent", "soft-danger", "outline-neutral", "ghost-info", "link-accent"]) {
        const { hover, held } = await pressed(`[data-pair="${name}"]`);
        if (held.paint === hover.paint || held.scale !== "none") calm.push([name, held]);
      }
      check(calm.length === 0, `${mode}: with less motion only the color changes`, calm);
      await motion("no-preference");
    }
    const idle = [];
    for (const selector of ["#gone", "[aria-busy=true]"]) {
      const { held } = await pressed(selector);
      if (held.scale !== "none") idle.push([selector, held.scale]);
    }
    check(idle.length === 0, "a disabled or loading button does not", idle);

    // The button shrinks away from a press on its very edge; that press is a click all the same.
    await load({ path: "/status/" });
    await js(`(() => { window.__clicks = 0; for (const s of ["[data-pair=filled-accent]", "#plus"]) document.querySelector(s).addEventListener("click", () => window.__clicks++); document.querySelector("[data-pair=filled-accent]").scrollIntoView({ block: "center", behavior: "instant" }); })()`);
    let edges = 0;
    for (const selector of ["[data-pair=filled-accent]", "#plus"]) {
      await js(`document.querySelector("${selector}").scrollIntoView({ block: "center", behavior: "instant" })`);
      const r = await js(`(() => { const r = document.querySelector("${selector}").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()`);
      const midX = (r[0] + r[2]) / 2, midY = (r[1] + r[3]) / 2;
      for (const [x, y] of [[r[0] + 0.5, midY], [r[2] - 0.5, midY], [midX, r[1] + 0.5], [midX, r[3] - 0.5]]) {
        await over(x, y);
        await down(x, y);
        await sleep(40);
        await up(x, y);
        await settle();
        edges++;
      }
    }
    check((await js(`window.__clicks`)) === edges, "a press on the edge is a click", [await js(`window.__clicks`), edges]);

    // Down at once, back over a few frames, and nothing around it moves.
    await js(`document.querySelector("[data-pair=filled-accent]").scrollIntoView({ block: "center", behavior: "instant" })`);
    const at = await center("[data-pair=filled-accent]");
    const around = () => js(`[...document.querySelectorAll("[data-pair]")].filter((b) => b.dataset.pair !== "filled-accent").map((b) => { const r = b.getBoundingClientRect(); return r.x + "," + r.y; }).join("|") + document.documentElement.scrollWidth`);
    const still = await around();
    await over(at.x, at.y);
    await down(at.x, at.y);
    check((await around()) === still, "nothing around a pressed button moves");
    await js(`(() => { const b = document.querySelector("[data-pair=filled-accent]"); window.__scales = []; b.addEventListener("pointerup", () => { const end = performance.now() + 400; const frame = () => { window.__scales.push(getComputedStyle(b).scale); if (performance.now() < end) requestAnimationFrame(frame); }; requestAnimationFrame(frame); }); })()`);
    await up(at.x, at.y);
    await sleep(500);
    const scales = (await js(`window.__scales`)).map((v) => (v === "none" ? 1 : Number(v)));
    check(scales.at(-1) === 1 && scales.some((v) => v > 0.97 && v < 1) && scales.every((v, i) => i === 0 || v >= scales[i - 1]), "it eases back", scales.slice(0, 12));
    await js(`document.querySelector("[data-pair=filled-accent]").focus()`);
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " });
    check((await js(`getComputedStyle(document.activeElement).scale`)) === "0.97", "the space bar presses it too");
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });

    // The smaller parts and the rows, each where the fixtures have one.
    for (const mode of ["light", "dark"]) {
      const flat = [];
      const each = async (path, parts, before) => {
        await load({ path });
        await js(`document.documentElement.dataset.theme = "${mode}"`);
        if (before) await before();
        await settle();
        for (const [selector, scale] of parts) {
          if (!(await js(`!!document.querySelector(${JSON.stringify(selector)})`))) { flat.push([selector, "missing"]); continue; }
          const { hover, held } = await pressed(selector);
          if (held.paint === hover.paint || held.scale !== scale) flat.push([selector, held.scale, held.paint === hover.paint ? "same paint" : "", held.contrast.toFixed(1)]);
          else if (held.contrast < 3) flat.push([selector, "faint", held.contrast.toFixed(2)]);
        }
      };
      await each("/status/", [["#plus", "0.9"], ["#failed .afw-ui-alert-close", "0.9"], ["#sign-in .afw-ui-password-toggle", "0.9"], [".afw-ui-tab:not([aria-selected=true])", "none"], [".afw-ui-accordion-summary", "none"]]);
      await each("/toggles/", [["#filters .afw-ui-chip-remove", "0.9"], ["#bare", "0.97"], ["#looks .afw-ui-dialog-trigger", "0.97"], ["#looks .afw-ui-popover-trigger", "none"], ["#looks .afw-ui-menu-trigger", "none"], ["#tipped", "none"]]);
      await each("/data/", [[".afw-ui-table-sort", "none"]]);
      await each("/dates/", [[".afw-ui-calendar-turn:not([aria-disabled=true])", "0.9"], [".afw-ui-calendar-day:not([hidden], [aria-disabled=true], [aria-pressed=true])", "none"], [".afw-ui-date-button", "0.9"]]);
      check(flat.length === 0, `${mode}: the smaller parts and the rows show a press`, flat);
    }
    const chips = [];
    for (const mode of ["light", "dark"]) {
      await load({ path: "/toggles/" });
      await js(`document.documentElement.dataset.theme = "${mode}"; document.querySelectorAll("#chips .afw-ui-chip-remove").forEach((b, i) => (b.id = "x" + i))`);
      for (let i = 0; i < 18; i++) {
        const { held } = await pressed(`#x${i}`);
        if (held.contrast < 3) chips.push([mode, i, held.contrast.toFixed(2)]);
      }
    }
    check(chips.length === 0, "the × of every chip stays visible", chips);
    // An opener is still easing back when its popover opens: the popover must not follow it.
    await load({ path: "/toggles/" });
    await js(`(() => { const pop = document.querySelector("#looks .afw-ui-popover"); window.__at = []; pop.addEventListener("toggle", () => { const end = performance.now() + 400; const frame = () => { window.__at.push(pop.offsetLeft + "," + pop.offsetTop); if (performance.now() < end) requestAnimationFrame(frame); }; frame(); }); })()`);
    await click("#looks .afw-ui-popover-trigger");
    await sleep(500);
    const places = await js(`[...new Set(window.__at)]`);
    check(places.length === 1, "a popover opens in its place", places);
    const tip = await center("#tipped");
    await over(tip.x, tip.y);
    await until(`!!document.querySelector(".afw-ui-tooltip:popover-open")`);
    await settle();
    const hint = () => js(`(() => { const r = document.querySelector(".afw-ui-tooltip:popover-open").getBoundingClientRect(); return [r.x, r.y].join(); })()`);
    const before = await hint();
    await down(tip.x, tip.y);
    check((await hint()) === before && (await js(`getComputedStyle(document.querySelector("#tipped svg")).scale`)) === "0.85", "a tooltip stays put while its button is pressed, and the icon shrinks", [before, await hint()]);
    await up(tip.x, tip.y);
    // A tap: the same press, held by a finger.
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await load({ path: "/toggles/" });
    const finger = await center("#beside");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
    await js(`(() => { window.__tap = new Set(); const end = performance.now() + 600; const frame = () => { window.__tap.add(getComputedStyle(document.querySelector("#beside")).scale); if (performance.now() < end) requestAnimationFrame(frame); }; frame(); })()`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    check(await until(`window.__tap.has("0.97") && getComputedStyle(document.querySelector("#beside")).scale === "none"`, 1500), "a tap presses it, and lets go", await js(`[...window.__tap].slice(0, 6)`));
    const face = await center('#view input[value="grid"]');
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await over(face.x, face.y);
    await down(face.x, face.y);
    check((await js(`getComputedStyle(document.querySelector('#view input[value="grid"] + span')).scale`)) === "0.95", "a toggle's face gives way, its target does not");
    await up(face.x, face.y);
  }

  console.log("\n▶ status, variants and table");
  await viewport(1100);
  await load({ path: "/status/" });
  // The one broken picture is replaced by initials, on purpose.
  const lost = await js(`[window.__removed.filter((c) => c !== "afw-ui-avatar-image"), window.__errors]`);
  check(lost.flat().length === 0, "every new component hydrates in place", lost);
  const weave = () => js(`["::before", "::after"].map((p) => getComputedStyle(document.querySelector("#spin .afw-ui-spinner, #spin.afw-ui-spinner"), p).clipPath)`);
  const w1 = await weave();
  await sleep(200);
  const w2 = await weave();
  check(w1[0] !== w2[0] && w1[0] !== w1[1], "the spinner's two parts move, apart from each other", [w1, w2]);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const still = [await weave(), await sleep(200), await weave()];
  check(still[0].join() === still[2].join(), "with less motion they stay put", still);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
  check((await js(`(() => { const s = getComputedStyle(document.querySelector(".afw-ui-spinner"), "::before"); return s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== getComputedStyle(document.body).backgroundColor; })()`)), "forced colors keep the spinner visible");
  await cdp.send("Emulation.setEmulatedMedia", { features: [] });
  await click("#more");
  check(await js(`document.querySelector("progress").value === 90 && document.querySelector(".afw-ui-progress-value").textContent === "90%"`), "progress follows its value");
  await click("#busy button, button#busy");
  check(await until(`document.querySelector("button#save, #save button").getAttribute("aria-busy") === "true" && !!document.querySelector("button#save .afw-ui-spinner, #save button .afw-ui-spinner")`), "a loading button shows the spinner");
  await click("button#save, #save button");
  check(await js(`document.querySelector("progress").value === 90`), "and ignores clicks");
  await js(`document.querySelector("#security").scrollIntoView({ block: "center" })`);
  await click("#security");
  check((await js(`[...new FormData(document.querySelector("#prefs")).getAll("topics")].join()`)) === "billing,security", "a checkbox group submits each choice under its name");
  check(await until(`document.querySelector(".afw-ui-avatar img") === null && [...document.querySelectorAll(".afw-ui-avatar")].at(-1).textContent === "AT"`), "a picture that failed before the script ran shows initials");
  const square = await js(`(() => { const r = document.querySelector(".afw-ui-icon-button").getBoundingClientRect(); return [r.width, r.height]; })()`);
  check(square[0] === square[1], "an icon button is square", square);
  check(await js(`(() => { const b = [...document.querySelectorAll(".afw-ui-icon-button")].find((e) => e.ariaLabel === "Adding"); return b.ariaBusy === "true" && !!b.querySelector(".afw-ui-spinner") && getComputedStyle(b.querySelector("svg")).display === "none"; })()`), "a loading icon button shows the spinner in place of its icon");
  await click(".afw-ui-password-toggle");
  check((await js(`document.querySelector('[name="password"]').type`)) === "text", "the toggle shows the password");
  await click("#sign");
  check(await until(`document.querySelector('[name="password"]').type === "password"`), "submitting hides it again");
  for (const [side, where] of [["start", "r.left <= 0 && r.right < innerWidth && r.height === innerHeight"], ["end", "r.right >= innerWidth && r.left > 0 && r.height === innerHeight"], ["top", "r.top <= 0 && r.bottom < innerHeight && r.width >= innerWidth - 20"], ["bottom", "r.bottom >= innerHeight && r.top > 0 && r.width >= innerWidth - 20"]]) {
    await click(`[data-drawer="${side}"]`);
    const at = `document.querySelector('.afw-ui-drawer[data-side="${side}"]')`;
    await until(`${at}.matches(":modal")`);
    await sleep(260); // it slides in
    check(await js(`(() => { const r = ${at}.getBoundingClientRect(); return ${where}; })()`), `the ${side} drawer sits on its edge`, await js(`JSON.stringify(${at}.getBoundingClientRect())`));
    if (side === "start") {
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 1000, y: 450, button: "left", clickCount: 1 });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 1000, y: 450, button: "left", clickCount: 1 });
      check(await until(`!${at}.open`), "a press outside closes it");
    } else await press("Escape");
    await until(`!${at}.open`);
    await sleep(220);
    await js(`scrollTo(0, 200)`); // on a scrolled page too
    await js(`document.querySelector('[data-drawer="${side}"]').click()`);
    await sleep(260);
    await closesInPlace(at, `${at}.close()`, `the ${side} drawer slides out from where it was`);
    await js(`scrollTo(0, 0)`);
  }
  await click("#add-row");
  check((await js(`document.querySelectorAll("tbody tr").length`)) === 3, "a table takes new rows");
  const head = await js(`(() => { const r = document.querySelector(".afw-ui-table-region"); r.scrollTop = 999; return { scrolled: r.scrollTop > 0, stuck: Math.abs(r.querySelector("thead th").getBoundingClientRect().top - r.getBoundingClientRect().top) <= 2 }; })()`);
  check(head.scrolled && head.stuck, "its header stays while it scrolls", head);
  await click(".afw-ui-alert-close");
  check(await until(`!!document.querySelector("#dismissed")`), "an alert is dismissed");
  await js(`window.__kept = true`);
  await click("a#go, #go a");
  check(await until(`location.pathname.startsWith("/menu") && !!document.querySelector(".afw-ui-menu-trigger")`) && (await js(`window.__kept === true`)), "a link button navigates on the client");

  {
    console.log("\n▶ stepper, one-time code and context menu");
    const said = () => js(`document.querySelector("#state").textContent`);
    const mouse = (type, x, y, button = "left") => cdp.send("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mousePressed" ? (button === "right" ? 2 : 1) : 0, clickCount: 1 });
    const errors = () => js(`window.__removed.length + window.__errors.length`);
    await viewport(1100);
    await load({ scripts: false, path: "/steps/" });
    check(await js(`document.querySelector("#booking [aria-current=step]").textContent.includes("Guests") && document.querySelectorAll(".afw-ui-otp-box").length === 14`), "the step and the boxes are in the HTML");
    await load({ path: "/steps/" });
    check((await errors()) === 0, "the page is adopted, not rebuilt", await js(`[window.__removed, window.__errors]`));

    // Stepper
    check((await js(`document.querySelectorAll("#booking button").length`)) === 2, "finished steps and the current one are buttons");
    check((await js(`document.querySelector("#booking li").innerText.includes("Completed")`)), "a finished one says so to a screen reader");
    const line = () => js(`(() => { const m = [...document.querySelectorAll("#booking .afw-ui-step-marker")].map((e) => e.getBoundingClientRect()); return m.map((r) => [r.x, r.y, r.width].map(Math.round).join()).join("|"); })()`);
    const before = await line();
    await click("#booking li:first-child button");
    check((await said()).startsWith("1|"), "a press goes back", await said());
    check(await js(`document.activeElement.closest("li")?.getAttribute("aria-current") === "step"`), "and the focus stays on it");
    check((await line()) === before, "the markers stay in place", [before, await line()]);
    const beside = await js(`[...document.querySelectorAll("#upright .afw-ui-step")].map((li) => { const [m, l] = ["marker", "label"].map((c) => li.querySelector(".afw-ui-step-" + c).getBoundingClientRect()); return [l.left - m.right, l.top + l.height / 2 - m.top - m.height / 2].map(Math.round).join(); })`);
    check(beside.length === 3 && beside.every((b) => /^12,(-1|0|1)$/.test(b)), "upright, each label is beside its marker, on one line", beside);
    const under = await js(`[...document.querySelectorAll("#booking .afw-ui-step")].every((li) => { const [m, l] = ["marker", "label"].map((c) => li.querySelector(".afw-ui-step-" + c).getBoundingClientRect()); return Math.round(l.top - m.bottom) === 8 && Math.abs(l.left - m.left) < 1; })`);
    check(under, "in a row, below it");
    check((await js(`document.querySelectorAll("#free button").length`)) === 3, "with free every step is a button");
    await viewport(360);
    const narrow = await js(`(() => { const w = (e) => e.getBoundingClientRect().width; return { hidden: [...document.querySelectorAll("#booking .afw-ui-step-text")].every((e) => w(e) <= 1), now: document.querySelector("#booking .afw-ui-stepper-now").innerText, upright: w(document.querySelector("#upright [aria-current] .afw-ui-step-text")) > 60, row: new Set([...document.querySelectorAll("#booking .afw-ui-step-marker")].map((e) => Math.round(e.getBoundingClientRect().y))).size }; })()`);
    check(narrow.hidden && narrow.now.includes("Dates") && narrow.upright && narrow.row === 1, "in a narrow space only the current label shows", narrow);
    await viewport(1100);

    // One-time code: where each character is drawn, against its box.
    const type = (text) => cdp.send("Input.insertText", { text });
    const drift = (id) => js(`(() => {
      const input = document.querySelector("${id}"), s = getComputedStyle(input), c = document.createElement("canvas").getContext("2d");
      c.font = s.fontWeight + " " + s.fontSize + " " + s.fontFamily;
      const ch = c.measureText("0").width, start = input.getBoundingClientRect().left + parseFloat(s.paddingLeft) - input.scrollLeft;
      const boxes = [...input.parentElement.querySelectorAll(".afw-ui-otp-box")].map((b) => b.getBoundingClientRect());
      return Math.max(...boxes.map((b, i) => Math.abs(b.left + b.width / 2 - (start + i * (ch + parseFloat(s.letterSpacing)) + ch / 2))));
    })()`);
    await click(".code");
    for (const key of ["0", "1", "x", "2"]) await type(key);
    check((await said()).split("|")[1] === "012", "a letter is dropped and the zero kept", await said());
    await type("3-4 5");
    check((await said()).split("|").slice(1, 3).join() === "012345,012345", "a pasted dash and space are dropped, and it is complete", await said());
    await type("9");
    check((await said()).split("|").slice(1, 4).join() === "012345,012345,1", "one key too many changes nothing", await said());
    check((await drift(".code")) < 1.5 && (await js(`document.querySelector(".code").scrollLeft`)) === 0, "each digit sits in its box, also when full", await drift(".code"));
    await js(`document.querySelector(".code").setSelectionRange(2, 2)`);
    await press("Backspace");
    await type("-7");
    check((await js(`[document.querySelector(".code").value, document.querySelector(".code").selectionStart].join()`)) === "072345,2", "editing in the middle keeps the caret there", await js(`[document.querySelector(".code").value, document.querySelector(".code").selectionStart].join()`));
    await click("#backup");
    await type("a1-b2");
    check((await js(`document.querySelector("#backup").value`)) === "a1b2", "letters are allowed when asked for");
    const ring = await js(`(() => { const s = getComputedStyle(document.querySelector("#backup").parentElement); return [s.outlineStyle, parseFloat(s.outlineWidth)]; })()`);
    check(ring[0] === "solid" && ring[1] >= 2, "the boxes show the focus", ring);
    check(await js(`!document.querySelector("#code-form").checkValidity() || document.querySelector(".code").value.length === 6`), "a short code is not valid");
    await js(`document.querySelector(".code").select()`);
    await type("12");
    check(await js(`document.querySelector(".code").matches(":invalid")`), "two of six are refused by the browser");
    await viewport(320);
    check((await drift(".code")) < 1.5 && (await js(`document.documentElement.scrollWidth`)) <= 320, "on a small phone the boxes shrink and the digits follow", await drift(".code"));
    await viewport(1100);

    // Context menu
    const menuOf = (id) => `document.querySelector("${id}").closest("afw-context-menu, .cell").querySelector(".afw-ui-menu")`;
    const M = menuOf("#file"), isOpen = `${M}.matches(":popover-open")`;
    const at = async (id) => { await js(`document.querySelector("${id}").scrollIntoView({ block: "center", behavior: "instant" })`); return center(id); };
    const right = async (x, y) => { await mouse("mouseMoved", x, y, "none"); await mouse("mousePressed", x, y, "right"); await mouse("mouseReleased", x, y, "right"); await sleep(200); };
    let p = await at("#file");
    await js(`document.querySelector("#file").focus({ preventScroll: true })`);
    await right(p.x, p.y);
    check(await js(isOpen), "a right click opens it, and letting go keeps it open");
    const near = await js(`(() => { const r = ${M}.getBoundingClientRect(); return [Math.round(r.left - ${p.x}), Math.round(r.top - ${p.y})]; })()`);
    check(Math.abs(near[0]) <= 1 && near[1] >= 0 && near[1] <= 6, "at the pointer", near);
    check(await js(`(() => { const l = ${M}.querySelector("[role=menu]"); return l.getAttribute("aria-label") === "Report.pdf" && document.activeElement === l; })()`), "the menu has its name and the focus");
    await press("ArrowDown");
    check((await active()) === "Open", "an arrow key goes to the first item", await active());
    await press("d");
    check((await active()) === "Delete", "typing finds an item", await active());
    await press("Escape");
    check(!(await js(isOpen)) && (await active()) === "file", "Esc closes it and gives the focus back", await active());
    await right(p.x, p.y);
    await closesInPlace(M, `document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`, "it stays in place while it closes");
    await right(p.x, p.y);
    await right(p.x - 12, p.y - 8);
    const moved = await js(`(() => { const r = ${M}.getBoundingClientRect(); return [${isOpen}, Math.round(r.left - ${p.x} + 12), Math.round(r.top - ${p.y} + 8)]; })()`);
    check(moved[0] && Math.abs(moved[1]) <= 1 && moved[2] >= 0 && moved[2] <= 6, "another right click moves it", moved);
    await click("#outside");
    check(!(await js(isOpen)), "a press outside closes it");
    await right(p.x, p.y);
    await press("ArrowDown");
    await press("ArrowDown");
    await press("ArrowRight");
    await until(`document.activeElement.textContent.trim() === "Name"`);
    check((await active()) === "Name", "a submenu opens", await active());
    await press("Escape");
    check((await js(isOpen)) && (await js(`document.activeElement.textContent.trim()`)) === "Copy as", "Esc closes only the submenu", await active());
    await press("ArrowRight");
    await press("Enter");
    check(!(await js(isOpen)) && (await said()).endsWith("|name"), "a choice in it closes both", await said());
    await js(`document.querySelector("#file").focus()`);
    await press("ContextMenu");
    const keyed = await js(`(() => { const r = ${M}.getBoundingClientRect(), f = document.querySelector("#file").getBoundingClientRect(); return [${isOpen}, document.activeElement.textContent.trim(), Math.round(r.left - f.left)]; })()`);
    check(keyed[0] && keyed[1] === "Open" && Math.abs(keyed[2]) <= 1, "the menu key opens it under the focused thing, on its first item", keyed);
    await press("Tab");
    check(!(await js(isOpen)), "Tab closes it");
    // The browser keeps its own menu in a text field.
    p = await at("#inside");
    await js(`window.__own = null; addEventListener("contextmenu", (e) => { window.__own = !e.defaultPrevented; }, { once: true })`);
    await right(p.x, p.y);
    check((await js(`window.__own`)) === true && !(await js(isOpen)), "a text field keeps the browser's menu");
    // By an edge it turns to the side with room.
    await viewport(1100, 700);
    await js(`document.querySelector("#edge").scrollIntoView({ block: "end", behavior: "instant" })`);
    p = await js(`(() => { const r = document.querySelector("#edge").getBoundingClientRect(); return { x: r.right - 4, y: Math.min(r.bottom, innerHeight) - 4 }; })()`);
    await right(p.x, p.y);
    const fit = await js(`(() => { const m = document.querySelector("#edge").closest(".cell").querySelector(".afw-ui-menu"), r = m.getBoundingClientRect(); return [m.matches(":popover-open"), r.left >= 0, r.top >= 0, r.right <= innerWidth, r.bottom <= innerHeight]; })()`);
    check(fit.every(Boolean), "by a corner of the window all of it shows", fit);
    await press("Escape");
    // In a transformed parent.
    p = await at("#moved");
    await right(p.x, p.y);
    const shifted = await js(`(() => { const r = document.querySelector("#moved").closest(".cell").querySelector(".afw-ui-menu").getBoundingClientRect(); return [Math.round(r.left - ${p.x}), Math.round(r.top - ${p.y})]; })()`);
    check(Math.abs(shifted[0]) <= 1 && shifted[1] >= 0 && shifted[1] <= 6, "and at the pointer in a transformed parent", shifted);
    await press("Escape");
    // A finger, held where the browser has no long press of its own.
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    p = await at("#file");
    const touch = (kind) => js(`document.querySelector("#file").dispatchEvent(new PointerEvent("${kind}", { bubbles: true, pointerType: "touch", isPrimary: true, clientX: ${p.x}, clientY: ${p.y} }))`);
    await touch("pointerdown");
    await sleep(200);
    await touch("pointerup");
    await sleep(600);
    check(!(await js(isOpen)), "a tap does not open it");
    await touch("pointerdown");
    check(await until(isOpen), "a held finger does");
    await touch("pointerup");
    await js(`document.querySelector("#file").click()`);
    check((await js(isOpen)) && !(await said()).includes("pressed"), "lifting it neither closes the menu nor presses what is under it", await said());
    await press("Escape");
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    check((await js(`window.__errors.length`)) === 0, "nothing is logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ tree view");
    const row = (key, tree = "files") => `[...document.querySelectorAll("#${tree} [role=treeitem]")].find((r) => r.dataset.key === "i:${key}")`;
    const shown = (tree = "files") => js(`[...document.querySelectorAll("#${tree} [role=treeitem]")].map((r) => r.dataset.key.slice(2)).join()`);
    const focused = () => js(`document.activeElement.dataset.key ?? document.activeElement.localName`);
    const state = () => js(`document.querySelector("#state").textContent`);
    const pressAt = async (expression) => {
      await js(`${expression}.scrollIntoView({ block: "center", behavior: "instant" })`);
      const p = await js(`(() => { const r = ${expression}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await cdp.send("Input.dispatchMouseEvent", { type, ...p, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
      await sleep(80);
    };
    await viewport(1100);
    await load({ scripts: false, path: "/tree/" });
    check((await shown()) === "src,ui,app,remote,readme", "the open rows are in the HTML", await shown());
    await load({ path: "/tree/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt", await js(`[window.__removed, window.__errors]`));
    check((await js(`[...document.querySelectorAll("#files [tabindex='0']")].map((r) => r.dataset.key).join()`)) === "i:app", "one Tab stop, on the selected row");

    await js(`document.querySelector("#first").focus()`);
    await press("Tab");
    check((await focused()) === "i:app", "Tab enters there", await focused());
    const ring = await js(`(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, parseFloat(s.outlineWidth)]; })()`);
    check(ring[0] === "solid" && ring[1] >= 2, "with a focus ring", ring);
    await press("ArrowUp");
    await press("ArrowRight");
    check((await shown()) === "src,ui,tree,menu,app,remote,readme" && (await focused()) === "i:ui", "right opens a folder", await shown());
    await press("ArrowRight");
    check((await focused()) === "i:tree", "and then goes into it", await focused());
    await press("ArrowLeft");
    check((await focused()) === "i:ui", "left goes to the folder", await focused());
    await press("r");
    check((await focused()) === "i:remote", "typing finds a row", await focused());
    await press("End");
    check((await focused()) === "i:readme", "End goes to the last", await focused());
    const free = await js(`(() => { const e = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return !e.defaultPrevented; })()`);
    check(free, "past the last row the key is the page's, to scroll");
    await press("Enter");
    check((await state()).startsWith("readme|"), "Enter selects", await state());
    await press("Tab");
    check((await focused()) === "button", "Tab leaves the tree", await focused());

    // The pointer: the row selects, the arrow opens.
    await pressAt(row("src"));
    check((await state()).startsWith("src|") && (await shown()).startsWith("src,ui"), "a press on a folder selects it and leaves it open", await state());
    const arrow = await js(`(() => { const r = ${row("ui")}.querySelector(".afw-ui-tree-arrow").getBoundingClientRect(); return [r.width, r.height]; })()`);
    check(arrow[0] >= 24 && arrow[1] >= 24, "the arrow is at least 24 by 24", arrow);
    await pressAt(`${row("ui")}.querySelector(".afw-ui-tree-arrow")`);
    check((await shown()) === "src,ui,app,remote,readme" && (await state()).startsWith("src|"), "a press on its arrow closes it and selects nothing", await shown());

    await js(`window.unselect()`);
    await sleep(60);
    check((await js(`document.querySelectorAll("#files [aria-selected=true]").length`)) === 0, "the app can clear the selection");

    // Changing the data, with the focus on the row that changes.
    await js(`${row("ui")}.click(); ${row("ui")}.querySelector(".afw-ui-tree-arrow").click()`);
    await sleep(60);
    await js(`${row("tree")}.focus(); window.__rows = [...document.querySelectorAll("#files [role=treeitem]")]; window.__drawn = window.__draws`);
    const call = async (name) => { await js(`window.${name}()`); await sleep(80); };
    const kept = () => js(`window.__rows.filter((r) => r.isConnected).length`);
    await call("rename");
    check((await js(`${row("tree")}.textContent.trim()`)) === "Tree.jsx" && (await focused()) === "i:tree" && (await kept()) === 7, "a renamed leaf keeps its row and the focus", [await kept(), await focused()]);
    check((await js(`window.__draws - window.__drawn`)) <= 3, "only it and the folders around it are drawn again", await js(`window.__draws - window.__drawn`));
    await call("add");
    check((await shown()) === "src,ui,tree,menu,tabs,app,remote,readme" && (await focused()) === "i:tree" && (await kept()) === 7, "an added leaf shows, the rest stays", await shown());
    await call("removeLeaf");
    check((await focused()) === "i:menu" && !(await shown()).includes("tree"), "when the focused leaf goes, the next one has the focus", await focused());
    await call("removeRest");
    check((await focused()) === "i:ui" && (await js(`${row("ui")}.getAttribute("aria-expanded")`)) === "true", "with none left its folder has it, still open", await focused());
    await call("closeAll");
    check((await shown()) === "src,remote,readme" && (await focused()) === "i:src", "closed from outside, the closest folder still there has it", await focused());
    // With a deep store, changed in place.
    await call("mutate");
    check((await js(`[...document.querySelectorAll("#store [role=treeitem]")].map((r) => r.textContent.trim()).join()`)) === "a,b2,c", "a reactive() store can be changed in place", await js(`document.querySelector("#store").innerText`));

    // Loading.
    await js(`${row("remote")}.focus()`);
    await press("ArrowRight");
    check(await js(`${row("remote")}.getAttribute("aria-busy") === "true" && !!${row("remote")}.querySelector(".afw-ui-spinner")`), "a folder that loads says so");
    check(await until(`!!document.querySelector("#files [data-failed]")`), "a failure shows as a row");
    await press("ArrowDown");
    await press("Enter");
    check((await focused()) === "i:remote", "trying again moves the focus to the folder", await focused());
    check(await until(`!!${row("far")}`) && !(await js(`!!document.querySelector("#files [data-failed], #files [aria-busy]")`)), "and its children show", await shown());
    await press("ArrowLeft");
    await press("ArrowRight");
    await sleep(80);
    check((await js(`window.__loads`)) === 2 && (await shown()).includes("far"), "opened again they are there, without another request", await js(`window.__loads`));

    // Boxes.
    const boxes = () => js(`[...document.querySelectorAll("#boxes [role=treeitem]")].map((r) => r.dataset.key.slice(2) + ":" + r.getAttribute("aria-checked")).join()`);
    check((await boxes()) === "billing:mixed,see:true,refund:false,plan:false,team:false", "a folder with some ticked is mixed", await boxes());
    await pressAt(row("billing", "boxes"));
    check((await boxes()) === "billing:mixed,see:true,refund:true,plan:false,team:false", "ticking it ticks what is in it, not a disabled one", await boxes());
    await pressAt(row("plan", "boxes"));
    check((await boxes()).includes("plan:false"), "a disabled one stays");
    await js(`${row("billing", "boxes")}.focus()`);
    await press(" ");
    check((await boxes()).startsWith("billing:false,see:false,refund:false"), "Space lifts them all", await boxes());
    await pressAt(row("team", "boxes"));
    check((await state()).endsWith("|invite"), "a closed folder gives the leaves in it", await state());

    await js(`document.documentElement.dir = "rtl"`);
    await js(`${row("src")}.focus()`);
    await press("ArrowLeft");
    check((await shown()).startsWith("src,ui"), "right to left, the left arrow opens", await shown());
    await js(`document.documentElement.dir = ""`);
    check((await js(`window.__errors.length`)) === 0, "nothing is logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ arrows, long breadcrumbs and swiping");
    await viewport(1100);
    await load({ scripts: false, path: "/extras/" });
    check((await js(`document.querySelectorAll("#trail a").length`)) === 5, "the whole trail is in the HTML");
    await load({ path: "/extras/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the page is adopted, not rebuilt", await js(`[window.__removed, window.__errors]`));

    // How far the arrow's middle is from the middle of its trigger, and from the overlay's edge.
    const arrow = (overlay, trigger) => js(`(() => {
      const o = document.querySelector(${JSON.stringify(overlay)}), a = o.querySelector(".afw-ui-arrow"), side = a.dataset.side;
      const r = o.getBoundingClientRect(), t = document.querySelector(${JSON.stringify(trigger)}).getBoundingClientRect(), p = a.getBoundingClientRect();
      const x = p.x + p.width / 2, y = p.y + p.height / 2, upright = side === "top" || side === "bottom";
      return { side, off: Math.abs(upright ? x - (t.x + t.width / 2) : y - (t.y + t.height / 2)), edge: Math.abs({ top: y - r.top, bottom: y - r.bottom, left: x - r.left, right: x - r.right }[side]), seen: getComputedStyle(a).display === "block" && getComputedStyle(o).overflowY === "visible" };
    })()`);
    const good = (a, side) => a.side === side && a.off <= 1 && a.edge <= 1 && a.seen;
    for (const [side, facing] of [["bottom-start", "top"], ["bottom-end", "top"], ["top", "bottom"], ["right", "left"], ["left", "right"]]) {
      await js(`document.querySelector('[data-pop="${side}"]').scrollIntoView({ block: "center", behavior: "instant" })`);
      await js(`window.__first = null; document.querySelector(".pop-${side}").addEventListener("beforetoggle", () => requestAnimationFrame(() => requestAnimationFrame(() => (window.__first ??= document.querySelector(".pop-${side} .afw-ui-arrow").dataset.side))), { once: true })`);
      await click(`[data-pop="${side}"]`);
      await sleep(200);
      const a = await arrow(`.pop-${side}`, `[data-pop="${side}"]`);
      check(good(a, facing), `${side}: the arrow points at the middle of the button`, a);
      check((await js(`window.__first`)) === facing, `${side}: from its first frame`, await js(`window.__first`));
      if (side === "top") {
        // No room above any more: the browser turns it over, and the arrow with it.
        await viewport(1100, 320);
        await js(`document.querySelector('[data-pop="top"]').scrollIntoView({ block: "start", behavior: "instant" })`);
        await sleep(250);
        const over = await arrow(".pop-top", `[data-pop="top"]`);
        check(good(over, "top"), "turned over by scrolling, it points up", over);
        await viewport(1100);
        await sleep(150);
      }
      await closesInPlace(`document.querySelector(".pop-${side}")`, `el.hidePopover()`, `${side}: it closes where it was`);
    }
    await js(`document.querySelector("#hint").scrollIntoView({ block: "center", behavior: "instant" })`);
    const at = await center("#hint");
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
    check(await until(`document.querySelector(".afw-ui-tooltip").matches(":popover-open")`, 3000), "the tooltip opens");
    await sleep(200);
    check(good(await arrow(".afw-ui-tooltip", "#hint"), "bottom"), "a tooltip's arrow points at its button", await arrow(".afw-ui-tooltip", "#hint"));
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    // The same, rendered in the browser: the button comes after its overlay there.
    await js(`window.addLate()`);
    await sleep(60);
    await js(`document.querySelector("#late").scrollIntoView({ block: "center", behavior: "instant" })`);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...(await center("#late")) });
    await js(`[...document.querySelectorAll(".afw-ui-tooltip")].find((t) => t.textContent.includes("browser")).classList.add("tip-late")`);
    await until(`document.querySelector(".tip-late").matches(":popover-open")`, 3000);
    await sleep(200);
    check(good(await arrow(".tip-late", "#late"), "bottom"), "one added later points at its button too", await arrow(".tip-late", "#late"));
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    await click(`[data-pop="late"]`);
    await sleep(200);
    check(good(await arrow(".pop-late", '[data-pop="late"]'), "top"), "and a popover added later", await arrow(".pop-late", '[data-pop="late"]'));
    await press("Escape");
    await click(`[data-pop="tall"]`);
    await sleep(200);
    const tall = await js(`(() => { const b = document.querySelector(".pop-tall .afw-ui-popover-body"), r = b.getBoundingClientRect(); b.scrollTop = 1e5; return { fits: r.height <= innerHeight, scrolls: b.scrollTop > 100 }; })()`);
    check(tall.fits && tall.scrolls, "a tall popover with an arrow scrolls inside", tall);
    await press("Escape");

    // Breadcrumbs
    const trail = (id = "trail") => js(`[...document.querySelectorAll("#${id} .afw-ui-breadcrumbs-item")].map((li) => li.querySelector("button, a").textContent.trim()).join(" / ")`);
    const lines = (id = "trail") => js(`new Set([...document.querySelectorAll("#${id} .afw-ui-breadcrumbs-item")].map((li) => Math.round((li.getBoundingClientRect().top + li.getBoundingClientRect().bottom) / 10))).size`);
    check((await trail()) === "Home / Customers / Northwind Traders / Orders / Order 1042", "a trail that fits is whole", await trail());
    await viewport(320);
    await sleep(250);
    check((await trail()) === "Home / … / Orders / Order 1042" && (await lines()) === 1, "in a narrow window its middle folds into one button", [await trail(), await lines()]);
    check((await trail("same")) === "Home / … / December 2026 / ORD-2041", "items at the same address show once each", await trail("same"));
    check((await js(`document.querySelectorAll("#wraps a").length`)) === 5 && (await lines("wraps")) > 1, "collapse={false} wraps instead");
    check((await js(`[...document.querySelectorAll("#trail [aria-current=page]")].map((a) => a.textContent.trim()).join()`)) === "Order 1042", "the last is still the current page");
    for (const side of ["left", "right"]) {
      await js(`document.querySelector('[data-pop="${side}"]').scrollIntoView({ block: "center", behavior: "instant" })`);
      await js(`document.querySelector('[data-pop="${side}"]').click()`);
      await sleep(220);
      const over = await js(`(() => { const p = document.querySelector(".pop-${side}").getBoundingClientRect(), t = document.querySelector('[data-pop="${side}"]').getBoundingClientRect(); return { covers: p.left < t.right && p.right > t.left && p.top < t.bottom && p.bottom > t.top, inside: p.left >= 0 && p.right <= innerWidth }; })()`);
      const a = await arrow(`.pop-${side}`, `[data-pop="${side}"]`);
      check(!over.covers && over.inside && a.seen && a.off <= 1, `${side}, with no room beside the button: below or above it, still pointing`, [over, a]);
      await js(`document.querySelector(".pop-${side}").hidePopover()`);
    }
    const more = await js(`(() => { const b = document.querySelector("#trail button"), r = b.getBoundingClientRect(); return [b.getAttribute("aria-label"), r.width >= 24 && r.height >= 24]; })()`);
    check(more[0] === "Show hidden pages" && more[1], "the button has a name and is big enough", more);
    await js(`document.querySelector("#trail button").focus()`);
    await press("Enter");
    check(await until(`document.querySelector("#trail .afw-ui-popover").matches(":popover-open")`), "it opens with the keyboard");
    check((await js(`[...document.querySelectorAll("#trail .afw-ui-popover a")].map((a) => a.textContent.trim()).join()`)) === "Customers,Northwind Traders", "with the pages left out, in order");
    await press("Tab");
    check((await active()) === "Customers", "Tab goes into it", await active());
    await closesInPlace(`document.querySelector("#trail .afw-ui-popover")`, `el.hidePopover()`, "it closes where it was");
    await js(`window.shorter()`);
    await sleep(100);
    check((await trail()) === "Home / Customers / Northwind Traders", "a short trail never folds", await trail());
    await js(`window.whole()`);
    await sleep(100);
    check((await trail()).includes("…"), "a new long one does");
    await viewport(1100);
    await sleep(250);
    check(!(await trail()).includes("…"), "with room again it is whole", await trail());
    check((await trail("same")) === "Home / Customers / Northwind Traders / Orders / December 2026 / ORD-2041", "and so is the one with a repeated address", await trail("same"));
    await viewport(320);
    await load({ path: "/extras/" });
    check((await trail()).includes("…") && (await lines()) === 1, "opened narrow, it is folded too", await trail());

    // Swiping, with real touches.
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const finger = async (type, x, y) => { await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }); await sleep(16); };
    const swipe = async ([x, y], [dx, dy], { steps = 12, rest = 0, lift = true } = {}) => {
      await finger("touchStart", x, y);
      for (let i = 1; i <= steps; i++) await finger("touchMove", x + (dx * i) / steps, y + (dy * i) / steps);
      if (rest) { await sleep(rest); await finger("touchMove", x + dx, y + dy + 0.5); }
      if (lift) await finger("touchEnd");
    };
    const D = (side) => `document.querySelector(".d-${side}")`;
    const openIt = async (side) => { await js(`document.querySelector('[data-open="${side}"]').click()`); await until(`${D(side)}.matches(":modal")`); await sleep(280); };
    const boxOf = (side) => js(`(() => { const r = ${D(side)}.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    await viewport(400, 800);
    for (const [side, way] of [["start", [-1, 0]], ["end", [1, 0]], ["top", [0, -1]], ["bottom", [0, 1]]]) {
      await openIt(side);
      const r = await boxOf(side);
      const from = [r.x + r.w / 2 - way[0] * r.w * 0.3, side === "top" ? r.y + r.h - 40 : r.y + 170];
      const size = way[0] ? r.w : r.h;
      const by = (part) => way.map((v) => v * size * part);
      await swipe(from, by(0.25), { rest: 150, lift: false });
      const held = await boxOf(side);
      const went = way[0] ? (held.x - r.x) * way[0] : (held.y - r.y) * way[1];
      check(went > size * 0.12 && went < size * 0.3, `${side}: the drawer follows the finger`, [went, size]);
      check((await js(`Number(getComputedStyle(${D(side)}, "::backdrop").opacity)`)) < 0.95, `${side}: and its backdrop fades`);
      await finger("touchEnd");
      await sleep(300);
      const back = await boxOf(side);
      check((await js(`${D(side)}.open`)) && Math.abs(back.x - r.x) + Math.abs(back.y - r.y) < 1 && !(await js(`${D(side)}.getAttribute("style")`)), `${side}: let go early, it goes back`, back);
      // Far enough: it goes on from under the finger to its edge, never back in between.
      await js(`(() => { const el = ${D(side)}; window.__path = []; const tick = () => { if (getComputedStyle(el).display === "none") return; const r = el.getBoundingClientRect(); window.__path.push(Math.round(${way[0] ? `r.x * ${way[0]}` : `r.y * ${way[1]}`})); requestAnimationFrame(tick); }; tick(); })()`);
      await swipe(from, by(side === "bottom" ? 0.6 : 0.55));
      check(await until(`!${D(side)}.open`), `${side}: a swipe closes it`);
      await sleep(260);
      const path = await js(`window.__path`);
      check(path.every((v, i) => i === 0 || v >= path[i - 1] - 1), `${side}: straight out, with no jump back`, path.filter((v, i) => i && v < path[i - 1] - 1));
      check(await until(`document.querySelector("#state").textContent === "${side} false"`), `${side}: the app hears of it`);
    }
    // What is not a swipe
    await openIt("end");
    const e = await boxOf("end");
    await swipe([e.x + e.w / 2, e.y + 170], [10, 200]);
    check(await js(`${D("end")}.open`), "a finger going down doesn't close a side drawer");
    await swipe([e.x + e.w - 60, e.y + 170], [-200, 0]);
    check(await js(`${D("end")}.open`), "nor one going the other way");
    const wide = await center(".d-end .wide");
    await js(`document.querySelector(".d-end .wide").scrollLeft = 400`);
    await swipe([wide.x - 60, wide.y], [170, 0]);
    await sleep(200);
    check(await js(`${D("end")}.open && document.querySelector(".d-end .wide").scrollLeft < 390`), "something in it that scrolls that way scrolls first", await js(`document.querySelector(".d-end .wide").scrollLeft`));
    await js(`window.refuse(true)`);
    await swipe([e.x + 60, e.y + 170], [e.w * 0.6, 0]);
    await sleep(300);
    check((await js(`${D("end")}.open`)) && Math.abs((await boxOf("end")).x - e.x) < 1, "a guard keeps it open, and it goes back", await boxOf("end"));
    await js(`window.refuse(false); ${D("end")}.close()`);
    await sleep(250);
    await openIt("bottom");
    const b = await boxOf("bottom");
    await js(`${D("bottom")}.scrollTop = 200`);
    await swipe([200, b.y + 300], [0, 150]);
    await sleep(200);
    check(await js(`${D("bottom")}.open && ${D("bottom")}.scrollTop < 200`), "a bottom drawer scrolls back to its top first");
    await js(`${D("bottom")}.close()`);
    await sleep(250);
    await openIt("fixed");
    const f = await boxOf("fixed");
    await swipe([f.x + f.w - 60, f.y + 170], [-f.w * 0.7, 0]); // the other way is the browser's own "back"
    check(await js(`${D("fixed")}.open`), "swipeToClose={false} turns it off");
    await js(`${D("fixed")}.close()`);
    await js(`document.documentElement.dir = "rtl"`);
    await openIt("end");
    const l = await boxOf("end");
    await swipe([l.x + l.w - 60, l.y + 170], [-l.w * 0.6, 0]);
    check(l.x < 1 && (await until(`!${D("end")}.open`)), "right to left, the end is the left edge");
    await js(`document.documentElement.dir = ""`);
    check((await js(`window.__errors.length`)) === 0, "nothing is logged", await js(`window.__errors`));

    await load({ path: "/shell/" });
    await until(`document.querySelector(".afw-ui-shell").dataset.layout === "drawer"`);
    await js(`document.querySelector(".afw-ui-shell-menu-button").click()`);
    await sleep(300);
    const side = `document.querySelector(".afw-ui-shell-sidebar")`;
    check(await js(`${side}.matches(":popover-open")`), "the app's sidebar is open");
    await swipe([220, 400], [-170, 0]);
    check(await until(`!${side}.matches(":popover-open") && document.activeElement.classList.contains("afw-ui-shell-menu-button")`), "a swipe closes it, and the focus goes to the menu button", await js(`document.activeElement.outerHTML.slice(0, 80)`));
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await viewport(1100);
  }

  {
    console.log("\n▶ a sidebar that collapses to icons");
    const SB = `document.querySelector(".afw-ui-shell-sidebar")`;
    const widthOf = () => js(`Math.round(${SB}.getBoundingClientRect().width)`);
    const iconAt = () => js(`Math.round(document.querySelector("#inbox .afw-ui-sidenav-icon").getBoundingClientRect().x)`);
    const hint = () => js(`(() => { const h = ${SB}.querySelector(":scope > .afw-ui-tooltip"); if (!h.matches(":popover-open")) return null; const r = h.getBoundingClientRect(), s = ${SB}.getBoundingClientRect(); return { text: h.textContent, beside: getComputedStyle(h).direction === "rtl" ? r.right <= s.right - 40 : r.left >= s.left + 40 }; })()`);
    const move = (x, y) => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await viewport(1100);
    await load({ scripts: false, path: "/rail/" });
    check((await widthOf()) < 80, "collapsed in the server HTML", await widthOf());
    await load({ path: "/rail/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "hydrates in place, nothing logged", await js(`[window.__removed, window.__errors]`));
    const strip = await js(`(() => {
      const s = ${SB}, sr = s.getBoundingClientRect();
      const rows = [...s.querySelectorAll(".afw-ui-sidenav-item, summary, #collapse")].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
      const letter = document.querySelector("#plain .afw-ui-sidenav-text").getBoundingClientRect(), foot = s.querySelector(".afw-ui-shell-sidebar-footer").getBoundingClientRect();
      return { inside: rows.every((r) => r.left >= sr.left && r.right <= sr.right), min: Math.min(...rows.map((r) => Math.min(r.width, r.height))), sideways: s.scrollWidth - s.clientWidth, letter: letter.width > 0 && letter.height > 8, foot: Math.round(sr.bottom - foot.bottom), scrolls: s.scrollHeight > s.clientHeight, closed: !s.querySelector("details").open };
    })()`);
    check(strip.inside && strip.sideways <= 0 && strip.min >= 24, "every row fits in the strip and is at least 24 by 24", strip);
    check(strip.letter && strip.closed, "no icon: a letter; the group is closed", strip);
    check(strip.scrolls && strip.foot === 0, "the footer is at the bottom while the rest scrolls", strip);
    const names = (await cdp.send("Accessibility.getFullAXTree")).nodes.filter((n) => n.role?.value === "link").map((n) => n.name.value);
    check(["Overview", "Inbox 3", "Zebra"].every((n) => names.includes(n)), "the links keep their names", names.slice(0, 5));

    const at = await center("#inbox");
    await move(at.x, at.y);
    await until(`${SB}.querySelector(":scope > .afw-ui-tooltip").matches(":popover-open")`);
    await sleep(160);
    check((await hint())?.text === "Inbox (3)" && (await hint()).beside, "pointing at a row shows its name beside it", await hint());
    await press("Escape");
    check((await hint()) === null, "Esc closes the name");
    await move(900, 500);
    await js(`document.querySelector("#home").focus()`);
    await press("Tab");
    check((await hint())?.text === "Inbox (3)", "so does the keyboard", await hint());
    await press("Tab");
    check((await hint())?.text === "Zebra", "and it follows the focus", await hint());
    await js(`[...document.querySelectorAll(".afw-ui-sidenav-item")].at(-4).focus()`);
    const covered = [];
    for (let i = 0; i < 3; i++) {
      await press("Tab");
      covered.push(await js(`(() => { const a = document.activeElement.getBoundingClientRect(), f = document.querySelector(".afw-ui-shell-sidebar-footer").getBoundingClientRect(); return a.bottom > f.top + 1; })()`));
    }
    check(covered.every((c) => !c), "the footer never covers the focused row", covered);

    // Expanding, frame by frame: only wider, and the icons stay where they are.
    await js(`scrollTo(0, 0); ${SB}.scrollTop = 0`);
    const icon = await iconAt();
    const film = async (selector) => js(`(async () => {
      const seen = [];
      document.querySelector(${JSON.stringify(selector)}).click();
      const end = performance.now() + 400;
      while (performance.now() < end) { await new Promise(requestAnimationFrame); seen.push([Math.round(${SB}.getBoundingClientRect().width), Math.round(document.querySelector("#inbox .afw-ui-sidenav-icon").getBoundingClientRect().x), Math.round(document.querySelector("#inbox").getBoundingClientRect().y), document.documentElement.scrollWidth - innerWidth]); }
      return seen;
    })()`);
    const wider = await film("#collapse");
    check(wider.every((f, i) => i === 0 || f[0] >= wider[i - 1][0]) && wider.at(-1)[0] === 256, "it widens steadily", wider.map((f) => f[0]).join());
    check(wider.every((f) => f[1] === icon && f[2] === wider[0][2] && f[3] <= 0), "the icons stay where they are", [icon, wider.map((f) => f.slice(1).join("/")).join()]);
    check((await js(`document.querySelector("#log").textContent.trim()`)) === "false" && (await js(`document.querySelector("details").open`)), "the app is told, and the current page's group is open again");
    const narrower = await film("#collapse");
    check(narrower.every((f, i) => i === 0 || f[0] <= narrower[i - 1][0]) && narrower.every((f) => f[1] === icon && f[2] === narrower[0][2]) && narrower.at(-1)[0] < 80, "and collapses the same way", narrower.map((f) => f.slice(0, 2).join("/")).join());
    check(await js(`document.activeElement === document.body || !!document.activeElement.closest(".afw-ui-shell")`), "focus is not lost");
    await click("summary");
    await sleep(260);
    check((await widthOf()) === 256 && (await js(`document.querySelector("#here").checkVisibility()`)), "choosing a group opens the sidebar and the group");

    await js(`document.documentElement.dir = "rtl"`);
    await click("#collapse");
    await sleep(260);
    await js(`${SB}.scrollTop = 0`);
    const rtlAt = await center("#home");
    await move(rtlAt.x, rtlAt.y);
    await sleep(200);
    check((await hint())?.beside && (await js(`Math.round(document.querySelector(".afw-ui-shell").getBoundingClientRect().right - ${SB}.getBoundingClientRect().right)`)) === 0, "right to left: on the right, names to its left", await hint());

    // The drawer comes from the edge lines start at, and is never a strip.
    await viewport(400, 800);
    await sleep(300);
    const button = await js(`document.querySelector("#collapse").hidden`);
    await click(".afw-ui-shell-menu-button");
    await sleep(320);
    const drawer = await js(`(() => { const r = ${SB}.getBoundingClientRect(); return { right: Math.round(innerWidth - r.right), width: Math.round(r.width), foot: ${SB}.querySelector(".afw-ui-shell-sidebar-footer").checkVisibility() }; })()`);
    check(button && drawer.right === 0 && drawer.width === 256 && !drawer.foot, "right to left, the drawer is at the right, full width, without the collapse button or its empty footer", [button, drawer]);
    await closesInPlace(SB, `el.hidePopover()`, "it closes where it was");
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
    await js(`document.documentElement.dir = ""`);
    await viewport(1100);
  }

  {
    console.log("\n▶ navigation bar");
    const move = (x, y) => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    const seen = () => js(`(() => { const vis = (s) => !!document.querySelector(s)?.checkVisibility(); return { layout: document.querySelector(".afw-ui-navbar").dataset.layout ?? null, row: vis("#docs"), button: vis(".afw-ui-navbar-toggle"), over: document.documentElement.scrollWidth - innerWidth, height: document.querySelector(".afw-ui-navbar").offsetHeight }; })()`);
    const subOf = (id) => `document.querySelector("#${id}").nextElementSibling`;
    const LIST = `document.querySelector(".afw-ui-navbar-list")`;
    for (const [width, wide] of [[1100, true], [390, false]]) {
      await viewport(width);
      await load({ scripts: false, path: "/navbar/" });
      const plain = await seen();
      check(plain.layout === null && plain.row === wide && plain.button === !wide && plain.over <= 0, `${width}px, without script: ${wide ? "a row" : "a Menu button"}`, plain);
      await click(wide ? "#products" : ".afw-ui-navbar-toggle");
      check(await js(wide ? `${subOf("products")}.matches(":popover-open")` : `${LIST}.matches(":popover-open") && document.querySelector("#docs").checkVisibility()`), "and its button opens the links", await seen());
    }
    await viewport(1100);
    await load({ path: "/navbar/" });
    const row = await seen();
    check(row.layout === "wide" && row.row && !row.button && row.over <= 0, "wide: a row", row);
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "hydrates in place, nothing logged", await js(`[window.__removed, window.__errors]`));
    check(await js(`document.querySelector("#here").getAttribute("aria-current") === "page" && getComputedStyle(document.querySelector("#company")).fontWeight === "600"`), "the current page is marked, and the button it is behind");

    // Hover shows, a click keeps, moving away closes only what hover opened.
    const p = await center("#products");
    await move(p.x, p.y);
    check(await until(`${subOf("products")}.matches(":popover-open")`), "hover shows the links");
    await sleep(160);
    const place = await js(`(() => { const s = ${subOf("products")}.getBoundingClientRect(), t = document.querySelector("#products").getBoundingClientRect(); return { below: s.top >= t.bottom, start: Math.abs(s.left - t.left) < 1, expanded: document.querySelector("#products").getAttribute("aria-expanded") }; })()`);
    check(place.below && place.start && place.expanded === "true", "below the button, which says so", place);
    const a = await center("#analytics");
    await move(p.x, p.y + 18);
    await move(a.x, a.y);
    await sleep(260);
    check(await js(`${subOf("products")}.matches(":popover-open")`), "the pointer can move into them");
    await move(700, 500);
    check(await until(`!${subOf("products")}.matches(":popover-open")`), "moving away closes them");
    await move(p.x, p.y);
    await until(`${subOf("products")}.matches(":popover-open")`);
    await click("#products");
    await move(700, 500);
    await sleep(300);
    check(await js(`${subOf("products")}.matches(":popover-open")`), "after a click they stay");
    const c = await center("#company");
    await move(c.x, c.y);
    await sleep(300);
    check(await js(`${subOf("company")}.matches(":popover-open") && !${subOf("products")}.matches(":popover-open")`), "one menu at a time");
    await move(700, 500);
    await sleep(300);

    await js(`document.querySelector("#products").focus()`);
    await sleep(150);
    check(!(await js(`${subOf("products")}.matches(":popover-open")`)), "focus alone opens nothing");
    await press("Enter");
    await sleep(200);
    await press("Tab");
    check((await active()) === "analytics", "Enter opens, Tab goes into the links", await active());
    await press("Escape");
    check((await active()) === "products" && !(await js(`${subOf("products")}.matches(":popover-open")`)), "Esc closes and goes back", await active());
    await press("Enter");
    await sleep(200);
    for (let i = 0; i < 3; i++) await press("Tab");
    check((await active()) === "company" && !(await js(`${subOf("products")}.matches(":popover-open")`)), "leaving with Tab closes them", await active());
    await js(`document.querySelector("#products").click()`);
    await sleep(250);
    await closesInPlace(subOf("products"), `el.hidePopover()`, "a menu closes where it was");

    // Narrower and wider: never two lines, never too wide, one switch.
    const widths = [];
    for (let w = 760; w >= 320; w -= 20) { await viewport(w); await sleep(60); widths.push([w, await seen()]); }
    const wides = widths.filter(([, s]) => s.layout === "wide");
    check(widths.every(([, s]) => s.over <= 0 && s.height < 80 && s.row === (s.layout === "wide")) && wides.length > 0 && wides.length < widths.length, "760 to 320px: always one line, without scrolling sideways", widths.map(([w, s]) => `${w}:${s.layout}/${s.height}/${s.over}`).join(" "));
    check(widths.every(([, s], i) => i === 0 || !(widths[i - 1][1].layout === "narrow" && s.layout === "wide")), "it switches once");
    const last = wides.at(-1)[0];
    await viewport(last);
    await sleep(100);
    await js(`window.rename("Pricing for teams and enterprises")`);
    check(await until(`document.querySelector(".afw-ui-navbar").dataset.layout === "narrow"`), "longer words don't fit: the Menu button", await seen());
    await js(`window.rename("Pricing")`);
    check(await until(`document.querySelector(".afw-ui-navbar").dataset.layout === "wide"`), "and back");

    await viewport(360, 700);
    await sleep(120);
    await click(".afw-ui-navbar-toggle");
    await sleep(120);
    const open = await js(`(() => { const l = ${LIST}.getBoundingClientRect(), b = document.querySelector(".afw-ui-navbar").getBoundingClientRect(), t = document.querySelector("#products").getBoundingClientRect(); return { fits: l.left >= 0 && l.right <= innerWidth && l.bottom <= innerHeight, below: l.top >= b.bottom - 12, sub: ${subOf("products")}.checkVisibility(), here: document.querySelector("#here").checkVisibility(), expanded: document.querySelector("#company").getAttribute("aria-expanded"), row: t.height }; })()`);
    check(open.fits && open.below && !open.sub && open.here && open.expanded === "true", "narrow: the list opens below the bar, with the part you are in open", open);
    await click("#products");
    check(await js(`document.querySelector("#analytics").checkVisibility() && ${LIST}.matches(":popover-open") && document.querySelector("#products").getAttribute("aria-expanded") === "true" && !${subOf("products")}.hasAttribute("popover")`), "a menu opens inside the list");
    await click("#products");
    check(!(await js(`document.querySelector("#analytics").checkVisibility()`)), "and closes");
    await js(`document.querySelector("#docs").focus()`);
    await press("Tab");
    check((await active()) === "signin" && !(await js(`${LIST}.matches(":popover-open")`)), "leaving the list with Tab closes it", await active());
    await click(".afw-ui-navbar-toggle");
    await press("Escape");
    check(await js(`!${LIST}.matches(":popover-open") && document.activeElement.classList.contains("afw-ui-navbar-toggle")`), "Esc closes it and goes back to the button");
    await click(".afw-ui-navbar-toggle");
    await viewport(1100);
    await sleep(150);
    const again = await seen();
    check(again.layout === "wide" && again.row && !(await js(`${LIST}.hasAttribute("popover")`)), "made wide while open: the row", again);
    await js(`document.documentElement.dir = "rtl"`);
    await js(`document.querySelector("#products").click()`);
    await sleep(250);
    const rtl = await js(`(() => { const s = ${subOf("products")}.getBoundingClientRect(), t = document.querySelector("#products").getBoundingClientRect(); return Math.abs(s.right - t.right); })()`);
    check(rtl < 1, "right to left: a menu starts at the button's right edge", rtl);
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
    await js(`document.documentElement.dir = ""`);
  }

  {
    console.log("\n▶ resizable panels");
    const PANELS = ["files", "middle", "outline"];
    const sizes = () => js(`[${PANELS.map((p) => `document.querySelector("#${p}").parentElement.getBoundingClientRect().width`)}].map(Math.round)`);
    const heights = () => js(`["code", "terminal"].map((p) => Math.round(document.querySelector("#" + p).parentElement.getBoundingClientRect().height))`);
    const near = (a, b, by = 2) => a.every((v, i) => Math.abs(v - b[i]) <= by);
    let down = false;
    const mouse = (type, x, y) => {
      if (type !== "mouseMoved") down = type === "mousePressed";
      return cdp.send("Input.dispatchMouseEvent", { type, x, y, button: down || type === "mouseReleased" ? "left" : "none", buttons: down ? 1 : 0, clickCount: 1 });
    };
    const drag = async (id, dx, dy, { drop = true } = {}) => {
      const p = await center(id);
      await mouse("mouseMoved", p.x, p.y);
      await mouse("mousePressed", p.x, p.y);
      for (let i = 1; i <= 8; i++) await mouse("mouseMoved", p.x + (dx * i) / 8, p.y + (dy * i) / 8);
      if (drop) await mouse("mouseReleased", p.x + dx, p.y + dy);
      await sleep(60);
    };
    const aria = (id) => js(`(() => { const h = document.querySelector("${id}"); return { name: h.getAttribute("aria-label"), now: +h.getAttribute("aria-valuenow"), min: +h.getAttribute("aria-valuemin"), max: +h.getAttribute("aria-valuemax"), way: h.getAttribute("aria-orientation"), panel: document.getElementById(h.getAttribute("aria-controls"))?.firstElementChild.id }; })()`);
    const log = () => js(`document.querySelector("#log").textContent`);
    await viewport(1100);
    await load({ scripts: false, path: "/panels/" });
    const server = [await sizes(), await heights()];
    await load({ path: "/panels/" });
    const at = await sizes();
    check(near(at, server[0], 0) && near(await heights(), server[1], 0) && near([at[0] / 10, at[2] / 10], [30, 20], 1), "the server renders the sizes, and nothing moves on load", [server, at, await heights()]);
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "hydrates in place, nothing logged", await js(`[window.__removed, window.__errors]`));
    const said = await aria("#h1");
    check(said.name === "Resize Files" && Math.abs(said.now - 30) <= 1 && said.min === 0 && said.max > 45 && said.way === "vertical" && said.panel === "files", "a handle is a named separator with its panel's size", said);
    check((await aria("#h2")).way === "horizontal" && (await aria("#h3")).name === "Resize the outline", "stacked: horizontal; its own label wins");

    check(await js(`document.querySelector("#outline").tabIndex === 0 && !document.querySelector("#files").hasAttribute("tabindex")`), "text that scrolls can be focused, for the arrow keys");
    const grips = await js(`["#h1", "#h2", "#h3"].map((id) => { const h = document.querySelector(id), g = h.querySelector(".afw-ui-panels-grip"); if (!g) return null; const a = h.getBoundingClientRect(), b = g.getBoundingClientRect(); return { w: b.width, h: b.height, inside: b.left >= a.left - 0.5 && b.right <= a.right + 0.5 && b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5, middle: Math.abs(a.x + a.width / 2 - b.x - b.width / 2) < 1 && Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 1, hit: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === g }; })`);
    check(grips[2] === null && grips.slice(0, 2).every((g) => g.inside && g.middle && g.hit) && grips[0].h > grips[0].w && grips[1].w > grips[1].h, "with grip, a handle in the middle of the line, clear of the panels; none without", grips);
    await drag("#h1", 100, 0);
    let now = await sizes();
    check(near(now, [at[0] + 100, at[1] - 100, at[2]]), "dragging moves room between the two panels beside it", [at, now]);
    check((await log()).split(",").map(Number).reduce((a, b) => a + b, 0) >= 99, "the app gets the percentages at the end", await log());
    await drag("#h1", 600, 0);
    now = await sizes();
    check(near(now, [at[0] + at[1] - now[1], Math.round(998 * 0.3), at[2]], 3), "the other panel keeps its minimum", now);
    await drag("#h1", -(now[0] - 170), 0);
    await drag("#h1", -50, 0);
    check((await sizes())[0] === 160, "and so does this one", await sizes());
    const kept = await sizes();
    await drag("#h1", 90, 0, { drop: false });
    const during = await sizes();
    await press("Escape");
    await mouse("mouseReleased", 5, 5);
    await sleep(60);
    check(during[0] === 250 && near(await sizes(), kept, 0), "Esc while dragging puts it back", [during, await sizes()]);
    await drag("#h1", -120, 0);
    check((await sizes())[0] === 0 && (await js(`document.querySelector("#files").parentElement.inert && getComputedStyle(document.querySelector("#in-files")).visibility === "hidden"`)), "far below its minimum it closes, with what is in it out of reach", await sizes());

    await js(`document.querySelector("#h1").focus()`);
    await press("Enter");
    await sleep(60);
    check((await sizes())[0] === 160, "Enter opens it again, as it was", await sizes());
    await press("ArrowRight");
    await sleep(60);
    check((await sizes())[0] === 176, "an arrow key moves the line", await sizes());
    await press("Home");
    await sleep(60);
    check((await sizes())[0] === 160 && (await aria("#h1")).now === 16, "Home is its smallest size", await aria("#h1"));
    await press("End");
    await sleep(60);
    check(Math.abs((await sizes())[1] - 998 * 0.3) <= 1, "End its largest", await sizes());
    await press("Enter");
    await sleep(60);
    check((await sizes())[0] === 0 && (await active()) === "h1", "Enter closes it, and the focus stays");

    const h2 = await heights();
    await drag("#h2", 0, -60);
    check(near(await heights(), [h2[0] - 60, h2[1] + 60]), "stacked panels move up and down", [h2, await heights()]);
    await drag("#h2", 0, -300);
    const tall = await heights();
    check(Math.abs(tall[1] - 398 * 0.6) <= 1.5, "up to the maximum", tall);

    // No drag needed: a click gives buttons.
    const p = await sizes();
    await click("#h3");
    const steps = await js(`[...document.querySelectorAll(".afw-ui-panels-steps button")].map((b) => { const r = b.getBoundingClientRect(); return [b.getAttribute("aria-label"), r.width, r.height]; })`);
    check(steps.length === 2 && steps.every(([n, w, h]) => n && w >= 24 && h >= 24), "a click shows − and + buttons", steps);
    await click(".afw-ui-panels-steps button:last-child");
    await sleep(60);
    check(near(await sizes(), [p[0], p[1] + 32, p[2] - 32]) && (await js(`!!document.querySelector(".afw-ui-panels-steps")`)), "which move the line, and stay", [p, await sizes()]);
    await press("Escape");
    check(!(await js(`!!document.querySelector(".afw-ui-panels-steps")`)), "Esc hides them");
    await js(`document.querySelector("#h1").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`);
    await sleep(80);
    check(near(await sizes(), at, 1), "a double click gives the first sizes back", [at, await sizes()]);

    check((await js(`document.querySelector("#closed").parentElement.getBoundingClientRect().width`)) === 0, "defaultSize 0 starts closed");
    await js(`document.querySelector("#h4").focus()`);
    await press("Enter");
    await sleep(60);
    check(await js(`document.querySelector("#in-closed").checkVisibility({ visibilityProperty: true }) && document.querySelector("#closed").parentElement.offsetWidth > 60`), "and can be opened");

    await drag("#h1", 100, 0);
    const wide = await sizes();
    await viewport(700);
    await sleep(120);
    const small = await sizes();
    check(Math.abs(wide[0] / wide[1] - small[0] / small[1]) < 0.05 && (await js(`document.documentElement.scrollWidth <= innerWidth`)), "a narrower window keeps the proportions", [wide, small]);
    await viewport(1100);
    await js(`document.documentElement.dir = "rtl"`);
    await sleep(60);
    const r0 = await sizes();
    await drag("#h1", -50, 0);
    check(near(await sizes(), [r0[0] + 50, r0[1] - 50, r0[2]]), "right to left: the first panel is on the right, and a drag to the left widens it", [r0, await sizes()]);
    await js(`document.querySelector("#h1").focus()`);
    await press("ArrowRight");
    await sleep(60);
    check((await sizes())[0] === r0[0] + 34, "and the arrow keys follow the screen", await sizes());
    await js(`document.documentElement.dir = ""`);

    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    await sleep(100);
    const t0 = await sizes();
    const c = await center("#h1");
    const touch = async (type, x) => { await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: c.y }] }); await sleep(16); };
    await touch("touchStart", c.x);
    for (let i = 1; i <= 6; i++) await touch("touchMove", c.x - i * 10);
    await touch("touchEnd");
    await sleep(60);
    check(Math.abs((await sizes())[0] - (t0[0] - 60)) <= 2, "a finger can drag it", [t0, await sizes()]);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ virtual list");
    const L = `document.querySelector("#log")`;
    // What is drawn: rows in view without holes or overlaps, and the first one's text and place.
    const view = (sel = "#log") => js(`(() => {
      const l = document.querySelector(${JSON.stringify(sel)}), b = l.getBoundingClientRect();
      const rows = [...l.querySelectorAll(".afw-ui-virtual-row")].map((r) => ({ i: +r.dataset.index, t: r.getBoundingClientRect().top - b.top - 1, h: r.getBoundingClientRect().height, text: r.textContent }));
      const shown = rows.filter((r) => r.t + r.h > 0 && r.t < l.clientHeight);
      const gaps = shown.slice(1).map((r, k) => Math.abs(shown[k].t + shown[k].h - r.t));
      const full = shown.length && shown[0].t <= 0.5 && (shown.at(-1).t + shown.at(-1).h >= l.clientHeight - 0.5 || shown.at(-1).i === +l.querySelector(".afw-ui-virtual-row").ariaSetSize - 1);
      return { drawn: rows.length, first: shown[0], last: shown.at(-1)?.i, whole: !!full && gaps.every((g) => g < 0.6), top: l.scrollTop };
    })()`);
    const settle = () => sleep(120);
    const call = async (code) => { await js(code); await settle(); };
    await viewport(1100);
    await load({ scripts: false, path: "/virtual/" });
    check((await js(`${L}.querySelectorAll(".afw-ui-virtual-row").length`)) === 20, "the server renders the first rows");
    await load({ path: "/virtual/" });
    check((await js(`window.__errors.length`)) === 0 && (await js(`["#log", "#feed"].every((s) => { const l = document.querySelector(s), r = [...l.querySelectorAll(".afw-ui-virtual-row")].filter((r) => r.getBoundingClientRect().top < l.getBoundingClientRect().bottom); return r.length > 3 && r.every((x) => x.__server); })`)), "hydrates in place: the rows in view are the server's, nothing logged", await js(`window.__errors`));
    let v = await view();
    check(v.whole && v.drawn < 60 && v.first.i === 0, "10,000 rows of different heights: a few are drawn, without holes", v);
    check(await js(`(() => { const r = ${L}.querySelector(".afw-ui-virtual-row"); return r.getAttribute("role") === "listitem" && r.getAttribute("aria-posinset") === "1" && r.getAttribute("aria-setsize") === "10000"; })()`), "each says its place in the whole");

    await call(`${L}.scrollTop = 200000`);
    v = await view();
    check(v.whole && v.drawn < 60 && v.first.i > 1000, "far down as well", v);
    // Reading upwards, past rows that were only guessed: what is in view must not jump.
    const jumps = await js(`(async () => {
      const l = ${L}, out = [];
      for (let n = 0; n < 40; n++) {
        const b = l.getBoundingClientRect().top;
        const row = [...l.querySelectorAll(".afw-ui-virtual-row")].find((r) => r.getBoundingClientRect().bottom > b + 60);
        const before = row.getBoundingClientRect().top;
        l.scrollTop -= 60;
        for (let f = 0; f < 3; f++) await new Promise(requestAnimationFrame);
        out.push(row.isConnected ? Math.round(row.getBoundingClientRect().top - before - 60) : "gone");
      }
      return out;
    })()`);
    check(jumps.every((j) => Math.abs(j) <= 1), "scrolling up over unmeasured rows doesn't jump", jumps.join());

    v = await view();
    await call(`window.prepend(50)`);
    let w = await view();
    check(w.first.text === v.first.text && Math.abs(w.first.t - v.first.t) <= 1 && w.first.i === v.first.i + 50, "items added before it don't move what is being read", [v.first, w.first]);
    await call(`window.grow(${w.first.i - 2})`);
    const g = await view();
    check(g.first.text === w.first.text && Math.abs(g.first.t - w.first.t) <= 1, "nor does a row above that grows", [w.first, g.first]);
    await call(`${L}.scrollTop = 0`);
    await call(`window.prepend(3)`);
    check((await view()).first.text.startsWith("New 53") && (await view()).top === 0, "at the top, new items show", await view());

    // The focused row.
    await js(`${L}.querySelector('[data-index="1"] button').focus()`);
    const text = await js(`document.activeElement.textContent`);
    await call(`${L}.scrollTop = 100000`);
    check((await js(`document.activeElement.textContent`)) === text && (await view()).whole, "scrolled far away, the focused row keeps the focus", await js(`document.activeElement.textContent`));
    await js(`document.querySelector("#outside").focus()`);
    await settle();
    check((await js(`${L}.querySelector('[data-index="1"]')`)) === null, "and goes once the focus leaves");
    const kept = await js(`(async () => { const l = ${L}; const r = l.querySelectorAll(".afw-ui-virtual-row")[6], b = r.querySelector("button"); l.scrollTop += 40; await new Promise((d) => setTimeout(d, 100)); return b.isConnected && r.querySelector("button") === b; })()`);
    check(kept, "rows that stay are not drawn again");

    await call(`window.show(5000)`);
    await sleep(200);
    check(await js(`(() => { const l = ${L}.getBoundingClientRect(), r = ${L}.querySelector('[data-index="5000"]').getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; })()`), "showIndex brings a row into view, whole");
    await call(`window.show(10052)`);
    await sleep(200);
    v = await view();
    check(v.last === 10052 && v.whole, "also the last", v);
    await call(`window.keep(5)`);
    v = await view();
    check(v.drawn === 5 && v.first.i === 0, "far fewer items: it shows them", v);
    await call(`window.keep(0)`);
    check((await js(`${L}.querySelectorAll(".afw-ui-virtual-row").length`)) === 0, "and none");

    // Loading more.
    const more = () => js(`({ asked: window.__asked, count: +document.querySelector("#feed .afw-ui-virtual-row").ariaSetSize, busy: !!document.querySelector("#feed [aria-busy]"), spinner: !!document.querySelector("#feed .afw-ui-spinner") })`);
    check((await more()).asked === 0, "nothing is asked for at the top", await more());
    await call(`document.querySelector("#feed").scrollTop = 1e6`);
    const asked = await more();
    check(asked.asked === 1 && asked.busy && asked.spinner, "near the end it asks once, and shows that it is loading", asked);
    check(await until(`+document.querySelector("#feed .afw-ui-virtual-row").ariaSetSize === 60`, 2000), "more arrive");
    await settle();
    check((await view("#feed")).whole, "and follow without a hole", await view("#feed"));

    await viewport(360, 700);
    await settle();
    check((await js(`document.documentElement.scrollWidth <= innerWidth`)) && (await view("#feed")).whole, "on a phone rows wrap and are measured again", await view("#feed"));
    // A wheel, frame by frame: never an empty place.
    await viewport(1100);
    await load({ path: "/virtual/" });
    const c = await center("#log");
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...c });
    let holes = 0;
    for (let i = 0; i < 25; i++) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", ...c, deltaX: 0, deltaY: i < 15 ? 240 : -240 });
      await js(`new Promise(requestAnimationFrame)`);
      if (!(await view()).whole) holes++;
    }
    check(holes === 0, "a turning wheel never shows an empty place", holes);
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ long data table");
    const R = `document.querySelector("#long").parentElement`;
    const view = (id = "long") => js(`(() => {
      const box = document.querySelector("#${id}").parentElement, b = box.getBoundingClientRect(), head = box.querySelector("thead").getBoundingClientRect();
      const rows = [...box.querySelectorAll("tbody tr[aria-rowindex]")].map((r) => { const q = r.getBoundingClientRect(); return { n: +r.ariaRowIndex, t: q.top - head.bottom, h: q.height, id: r.querySelector("th").textContent }; });
      const room = b.top + box.clientTop + box.clientHeight - head.bottom;
      const shown = rows.filter((r) => r.t + r.h > 0.5 && r.t < room - 0.5);
      const holes = shown.slice(1).filter((r, k) => Math.abs(shown[k].t + shown[k].h - r.t) > 1).length;
      const total = +document.querySelector("#${id}").getAttribute("aria-rowcount");
      return { drawn: rows.length, first: shown[0], last: shown.at(-1)?.n, whole: shown.length > 0 && holes === 0 && shown[0].t <= 1 && (shown.at(-1).t + shown.at(-1).h >= room - 1 || shown.at(-1).n === total), top: box.scrollTop };
    })()`);
    const widths = (id = "long") => js(`[...document.querySelectorAll("#${id} thead :is(th, td)")].map((c) => Math.round(c.getBoundingClientRect().width)).join()`);
    const settle = () => sleep(150);
    const call = async (code) => { await js(code); await settle(); };
    const header = (n) => `#long thead th:nth-of-type(${n}) button`;
    await viewport(1100);
    await load({ scripts: false, path: "/longtable/" });
    check((await js(`document.querySelectorAll("#long tbody tr[aria-rowindex]").length`)) === 20, "the server renders the first rows");
    await load({ path: "/longtable/" });
    await settle();
    check((await js(`window.__errors.length`)) === 0 && (await js(`[...document.querySelectorAll("#long tbody tr[aria-rowindex]")].slice(0, 8).every((r) => r.__server)`)), "hydrates in place, nothing logged", await js(`window.__errors`));
    let v = await view();
    check(v.whole && v.drawn < 60 && v.first.id === "R-0", "10,000 rows of different heights: a few are drawn, without holes", v);
    check(await js(`(() => { const t = document.querySelector("#long"); return t.getAttribute("aria-rowcount") === "10001" && t.querySelector("thead tr").ariaRowIndex === "1" && t.querySelector("tbody tr[aria-rowindex]").ariaRowIndex === "2" && [...t.querySelectorAll(".afw-ui-table-gap")].every((g) => g.ariaHidden === "true"); })()`), "the table says how many rows there are, and each row which it is");
    const cols = await widths();
    let moved = 0, holes = 0;
    for (const top of [500, 9000, 120000, 119000, 300000, 1e7]) {
      await call(`${R}.scrollTop = ${top}`);
      v = await view();
      if (!v.whole || v.drawn > 60) holes++;
      if ((await widths()) !== cols) moved++;
    }
    check(holes === 0 && v.last === 10001, "scrolled anywhere, down to the last row, without holes", v);
    check(await js(`[...document.querySelectorAll("#long tbody th")].every((c) => { const r = document.createRange(); r.selectNodeContents(c); return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size === 1; })`), "the longest ids, far down, still fit on one line");
    check(moved === 0, "and no column changes its width", [cols, await widths()]);
    await call(`${R}.scrollTop = 200000`);
    const jumps = await js(`(async () => {
      const box = ${R}, out = [];
      for (let n = 0; n < 40; n++) {
        const edge = box.querySelector("thead").getBoundingClientRect().bottom;
        const row = [...box.querySelectorAll("tbody tr[aria-rowindex]")].find((r) => r.getBoundingClientRect().bottom > edge + 60);
        const before = row.getBoundingClientRect().top;
        box.scrollTop -= 60;
        for (let f = 0; f < 3; f++) await new Promise(requestAnimationFrame);
        out.push(row.isConnected ? Math.round(row.getBoundingClientRect().top - before - 60) : "gone");
      }
      return out;
    })()`);
    check(jumps.every((j) => Math.abs(j) <= 1), "scrolling up over unmeasured rows doesn't jump", jumps.join());
    v = await view();
    await call(`window.prepend(50)`);
    let w = await view();
    check(w.first.id === v.first.id && Math.abs(w.first.t - v.first.t) <= 1.5 && w.first.n === v.first.n + 50, "rows added above don't move what is being read", [v.first, w.first]);

    // Stripes belong to the rows, not to their place among those drawn.
    const stripes = await js(`[...document.querySelectorAll("#long tbody tr[aria-rowindex]")].every((r) => (getComputedStyle(r).backgroundColor === "rgba(0, 0, 0, 0)") === (r.ariaRowIndex % 2 === 0))`);
    check(stripes, "every second row is striped, whichever are drawn");

    // Sorting, from the middle.
    const top = (await view()).top;
    await click(header(3));
    await settle();
    w = await view();
    const amounts = await js(`[...document.querySelectorAll("#long tbody tr[aria-rowindex] td:nth-of-type(3)")].map((c) => +c.textContent)`);
    check(w.whole && amounts.length > 5 && amounts.every((a, i) => !i || a >= amounts[i - 1]), "sorts all the rows, not only those drawn", amounts.slice(0, 6));
    check(Math.abs(w.top - top) < 200, "and stays where it is scrolled", [top, w.top]);
    await call(`${R}.scrollTop = 0`);
    check((await js(`document.querySelector("#long tbody tr[aria-rowindex] td:nth-of-type(3)").textContent`)) === "-1", "the smallest first");

    // Selection and the focused row.
    await click("#long tbody tr[aria-rowindex='4'] input");
    const name = await js(`document.activeElement.getAttribute("aria-label")`);
    await call(`${R}.scrollTop = 150000`);
    check((await js(`document.activeElement.getAttribute("aria-label")`)) === name && (await view()).whole, "scrolled far away, the focused checkbox keeps the focus", [name, await view()]);
    await js(`document.querySelector("#outside").focus({ preventScroll: true })`);
    await settle();
    check((await js(`document.querySelector("#long tr[aria-rowindex='4']")`)) === null && (await view()).whole, "and its row goes once the focus leaves");
    await call(`${R}.scrollTop = 0`);
    check(await js(`document.querySelector("#long tr[aria-rowindex='4'] input").checked && document.querySelector("#picked").textContent === "1"`), "scrolled back, the row is still selected");
    await click("#long thead input");
    await settle();
    check((await js(`new Set([...document.querySelectorAll("#long tbody tr[aria-rowindex]")].map((r) => getComputedStyle(r).backgroundColor)).size`)) === 1, "selected rows look the same, striped or not");
    check((await js(`document.querySelector("#picked").textContent`)) === "10050", "select all takes every row", await js(`document.querySelector("#picked").textContent`));

    // Tab through: the next rows are always there, and never under the header.
    await js(`document.querySelector("#long tbody tr[aria-rowindex='2'] input").focus()`);
    for (let i = 0; i < 25; i++) await press("Tab");
    await settle();
    check((await js(`document.activeElement.closest("tr")?.ariaRowIndex`)) === "27", "Tab goes on past the rows that were drawn", await js(`document.activeElement.closest("tr")?.ariaRowIndex`));
    let under = 0;
    for (let i = 0; i < 15; i++) {
      await press("Tab", { shift: true });
      if (await js(`document.activeElement.getBoundingClientRect().top < ${R}.querySelector("thead").getBoundingClientRect().bottom - 1`)) under++;
    }
    check(under === 0, "backwards, the focus is never under the header", under);

    // Columns: resizing one, hiding one, a narrower page.
    await js(`document.querySelector("#long thead th:nth-of-type(2) .afw-ui-table-resize").focus()`);
    const wide = await widths();
    for (let i = 0; i < 5; i++) await press("ArrowRight");
    await settle();
    const wider = await widths();
    check(Number(wider.split(",")[2]) === Number(wide.split(",")[2]) + 80 && (await view()).whole, "a column resizes, and the rows are measured again", [wide, wider]);
    await call(`window.keep(3)`);
    v = await view();
    check(v.drawn === 3 && v.whole && (await js(`document.querySelectorAll("#long .afw-ui-table-gap").length`)) === 0, "three rows: just those", v);
    await call(`window.keep(0)`);
    check((await js(`document.querySelector("#long .afw-ui-table-empty")?.textContent`)) === "No data", "none: the empty state", await js(`document.querySelector("#long tbody").textContent`));

    // Rows that arrive later: the columns take their widths from them, not the placeholders.
    await call(`window.arrive()`);
    v = await view("late");
    check(v.whole && v.first.id === "R-0", "rows that arrive after loading", v);
    const fits = () => js(`[...document.querySelectorAll("#late tbody tr[aria-rowindex] :is(th, td:nth-of-type(1))")].slice(0, 2).every((c) => c.scrollWidth <= c.clientWidth + 1) && document.querySelector("#late").dataset.fixed === ""`);
    check(await fits(), "with columns that fit them", await widths("late"));
    const lateWide = await widths("late");
    await viewport(700);
    await settle();
    check((await widths("late")) !== lateWide && (await view("late")).whole, "a narrower page fits the columns again", [lateWide, await widths("late")]);
    await viewport(360, 700);
    await settle();
    check((await js(`document.documentElement.scrollWidth <= innerWidth`)) && (await view("late")).whole, "on a phone it scrolls inside its own space", await view("late"));
    check(await js(`(() => { const w = [...document.querySelectorAll("#late thead th")].map((c) => c.getBoundingClientRect().width); return w[3] >= 180 && w[1] >= 159 && [...document.querySelectorAll("#late tbody th")].every((c) => c.getBoundingClientRect().height < 200); })()`), "with columns wide enough to read", await widths("late"));

    // A wheel, frame by frame.
    await viewport(1100);
    await load({ path: "/longtable/" });
    await settle();
    const c = await center("#long tbody tr:nth-child(3) th");
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...c });
    let empty = 0;
    for (let i = 0; i < 25; i++) {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", ...c, deltaX: 0, deltaY: i < 15 ? 240 : -240 });
      await js(`new Promise(requestAnimationFrame)`);
      if (!(await view()).whole) empty++;
    }
    check(empty === 0, "a turning wheel never shows an empty place", empty);
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  {
    const said = () => js(`document.querySelector("#said").textContent`);
    const open = () => js(`[...document.querySelectorAll("#bar .afw-ui-menu:popover-open")].map((m) => m.querySelector("button").textContent).join()`);
    const on = () => js(`document.activeElement.textContent.trim()`);
    const box = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; })()`);
    const move = async (sel) => {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...(await center(sel)) });
      await sleep(80);
    };
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await viewport(1100);

    console.log("\n▶ menu bar");
    await load({ path: "/more/" });
    const hydrated = await js(`({ removed: window.__removed, errors: window.__errors })`);
    check(!hydrated.removed.length && !hydrated.errors.length, "the page is adopted, nothing logged", hydrated);
    check((await js(`[...document.querySelectorAll("#bar .afw-ui-menu-trigger")].map((t) => t.getAttribute("role") + t.tabIndex).join()`)) === "menuitem0,menuitem-1,menuitem-1", "one Tab stop, menu items in a menubar");
    await js(`document.querySelector('[data-name="file"]').focus()`);
    await press("ArrowRight");
    check((await on()) === "Edit" && (await open()) === "", "with none open, right only moves", [await on(), await open()]);
    await press("End");
    check((await on()) === "View", "End goes to the last", await on());
    await press("ArrowRight");
    check((await on()) === "File", "and right goes around", await on());
    await press("ArrowDown");
    check(await until(`document.activeElement.textContent === "New"`), "down opens it on its first item", await on());
    await press("ArrowRight");
    check(await until(`document.activeElement.textContent === "Undo"`) && (await open()) === "Undo", "right in an open menu opens the next one", [await on(), await open()]);
    await press("ArrowLeft");
    check(await until(`document.activeElement.textContent === "New"`) && (await open()) === "New", "and left the one before", [await on(), await open()]);
    await press("ArrowDown");
    await press("ArrowRight");
    check(await until(`document.activeElement.textContent === "PDF"`), "right on a submenu's trigger opens the submenu", await on());
    await press("ArrowRight");
    check(await until(`document.activeElement.textContent === "Undo"`) && (await open()) === "Undo", "right in the submenu goes to the next menu", [await on(), await open()]);
    await press("Enter");
    await sleep(100);
    check((await said()).startsWith("undo|") && (await on()) === "Edit" && (await open()) === "", "a choice runs, closes and goes back to the bar", [await said(), await on()]);
    await press("Tab");
    check(!(await js(`document.querySelector("#bar").contains(document.activeElement)`)), "one Tab leaves the bar");
    await press("Tab", { shift: true });
    check((await on()) === "Edit", "and Shift+Tab comes back to where it was", await on());
    await move('[data-name="view"]');
    check((await open()) === "", "pointing opens nothing while none is open");
    await click('[data-name="file"]');
    check((await open()).startsWith("New"), "a press opens one", await open());
    await move('[data-name="view"]');
    check(await until(`document.querySelectorAll("#bar .afw-ui-menu:popover-open").length === 1`) && (await open()) === "Zoom in", "pointing at another then shows that one", await open());
    await press("Escape");
    check((await open()) === "" && (await on()) === "View", "Esc closes it, on its button", [await open(), await on()]);

    console.log("\n▶ navigation menu, collapsible, action bar");
    await click("#nav button");
    const panel = await js(`(() => { const s = document.querySelector("#nav .afw-ui-navbar-sub"); const a = [...s.querySelectorAll("a")].map((x) => x.getBoundingClientRect()); const side = s.querySelector(".afw-ui-navbar-aside").getBoundingClientRect(); return { open: s.matches(":popover-open"), columns: a[0].top === a[1].top && a[2].top > a[0].top, beside: side.left > a[1].right - 1 }; })()`);
    check(panel.open && panel.columns && panel.beside, "its links in two columns, the rest beside them", panel);
    check((await js(`document.querySelector('#nav [aria-current="page"]')?.textContent`)) === "Reference", "and it marks the current page");
    await press("Escape");
    // Across the window and against both edges: in it, 8px off the edge unless its button is
    // nearer, and under its button: in line with a side of it, or centered on it. `page` and `own` are the directions.
    const sweep = (page, own) => js(`(async () => {
      const nav = document.querySelector("#nav"), button = nav.querySelector("button"), sub = nav.querySelector(".afw-ui-navbar-sub"), root = document.documentElement;
      const was = [nav.style.cssText, nav.dir, root.dir], bad = [];
      root.dir = "${page}"; nav.dir = "${own}";
      const vw = root.clientWidth;
      let stops = 0, shifted = 0;
      sub.style.transition = "none"; // closed at once, so each stop starts afresh
      for (const step of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 9, 6, 3, 0]) {
        nav.style.cssText = "position: fixed; top: 80px; left: 0; width: max-content";
        const at = button.getBoundingClientRect();
        nav.style.left = (vw - at.width) * step / 12 - at.left + "px";
        sub.showPopover({ source: button });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const a = button.getBoundingClientRect(), p = sub.getBoundingClientRect(), near = (x, y) => Math.abs(x - y) <= 1;
        const left = near(p.left, a.left), right = near(p.right, a.right);
        if (!left && !right) shifted++;
        const fits = { left: a.left + p.width <= vw - 8, right: a.right - p.width >= 8 };
        const want = (nav.dir === "rtl" ? ["right", "left"] : ["left", "right"]).find((side) => fits[side]);
        const aligned = want === "left" ? left : want === "right" ? right : true;
        const inside = p.left >= Math.min(8, a.left) - 1 && p.right <= Math.max(vw - 8, a.right) + 1;
        if (!inside || !aligned || p.top < a.bottom || p.right < a.left || p.left > a.right || (!left && !right && !near(p.left, 8) && !near(p.right, vw - 8) && !near(p.left + p.right, a.left + a.right))) bad.push([step, a.left, a.right, p.left, p.right, vw]);
        sub.hidePopover();
        await new Promise(requestAnimationFrame);
        stops++;
      }
      sub.style.transition = "";
      [nav.style.cssText, nav.dir, root.dir] = was;
      return { stops, shifted, bad };
    })()`);
    for (const width of [1100, 700, 390]) {
      await viewport(width, 800);
      for (const [page, own] of [["ltr", "ltr"], ["rtl", "rtl"], ["ltr", "rtl"], ["rtl", "ltr"]]) {
        const swept = await sweep(page, own);
        check(swept.stops === 17 && !swept.bad.length && (width !== 700 || swept.shifted > 0), `its panel stays off the window's edges (${width}px, ${own} in ${page})`, swept);
      }
    }
    await viewport(700, 800);
    await js(`(() => { const nav = document.querySelector("#nav"), b = nav.querySelector("button"); nav.style.cssText = "position: fixed; top: 80px; left: 300px; width: max-content"; nav.querySelector(".afw-ui-navbar-sub").showPopover({ source: b }); })()`);
    const byButton = () => js(`(async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const a = document.querySelector("#nav button").getBoundingClientRect(), p = document.querySelector("#nav .afw-ui-navbar-sub").getBoundingClientRect(); return [p.left <= a.right && p.right >= a.left && p.left >= 7 && p.right <= document.documentElement.clientWidth - 7, a.left, p.left, p.right]; })()`);
    const tight = await byButton();
    await viewport(1600, 800);
    await js(`(document.querySelector("#nav").style.left = "1000px", 1)`);
    const roomy = await byButton();
    check(tight[0] && roomy[0], "and stays with its button when that moves while it is open", [tight, roomy]);
    await js(`(() => { const nav = document.querySelector("#nav"); nav.querySelector(".afw-ui-navbar-sub").hidePopover(); nav.style.cssText = ""; })()`);
    await viewport(1100);
    // Its arrow is the button's `::after`: a press shrinks both and leaves the arrow where it is.
    {
      const details = `[...document.querySelectorAll(".afw-ui-collapsible-trigger")].find((b) => b.textContent === "Details")`;
      const look = () => js(`(() => { const b = ${details}, a = getComputedStyle(b, "::after"), r = b.getBoundingClientRect(); return { width: b.offsetWidth, arrow: [a.position, a.width, a.borderRightWidth].join(" "), x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await js(`${details}.scrollIntoView({ block: "center", behavior: "instant" })`);
      const before = await look();
      const at = { x: before.x, y: before.y, button: "left", clickCount: 1 };
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
      const held = await look();
      const pressed = await js(`${details}.matches(":active")`);
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
      check(pressed && held.width === before.width && held.arrow === before.arrow, "a pressed collapsible keeps its arrow and its width", { before, held, pressed });
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
    }
    const fold = `document.querySelector("#fold .afw-ui-collapsible-content")`;
    check((await js(`${fold}.offsetHeight`)) === 0, "a closed collapsible takes no room", await js(`${fold}.offsetHeight`));
    const heights = await js(`(async () => { const c = ${fold}; const seen = []; document.querySelector("#fold button").click(); for (let i = 0; i < 24; i++) { await new Promise(requestAnimationFrame); seen.push(c.offsetHeight); } return seen; })()`);
    check(heights.at(-1) > 20 && heights.every((h, i) => !i || h >= heights[i - 1]) && new Set(heights).size > 3, "it grows to its height without a jump", heights);
    const shrink = await js(`(async () => { const c = ${fold}; const seen = []; document.querySelector("#fold button").click(); for (let i = 0; i < 24; i++) { await new Promise(requestAnimationFrame); seen.push(c.offsetHeight); } return seen; })()`);
    const spill = (n) => js(`(async () => { const c = ${fold}; const seen = []; document.querySelector("#fold button").click(); for (let i = 0; i < ${n}; i++) { await new Promise(requestAnimationFrame); const inner = c.firstElementChild.getBoundingClientRect().bottom - c.getBoundingClientRect().bottom; seen.push([c.offsetHeight, Math.round(inner), getComputedStyle(c).overflowY]); } return seen; })()`);
    const covered = (seen) => seen.some(([h, over]) => h > 0 && over > 1) && seen.every(([h, over, overflow]) => h === 0 || over <= 1 || overflow === "clip");
    const opening = await spill(24);
    check(covered(opening) && opening.at(-1)[2] === "visible", "while it opens, nothing is drawn over what is below", opening);
    const closing = await spill(24);
    check(covered(closing), "nor while it closes", closing);
    await spill(4);
    const halfway = await spill(24);
    check(covered(halfway) && halfway.at(-1)[0] === 0, "nor when it is closed half open", halfway);
    check(shrink.at(-1) === 0 && shrink.every((h, i) => !i || h <= shrink[i - 1]), "and shrinks back the same way", shrink);
    await js(`document.querySelector("#fold button").focus()`);
    await press("Tab");
    check((await active()) !== "inside-fold", "what is closed is out of the Tab order", await active());
    await js(`window.find("Hidden treasure")`);
    await js(`${fold}.dispatchEvent(new Event("beforematch", { bubbles: true }))`);
    check(await until(`document.querySelector("#fold button").getAttribute("aria-expanded") === "true"`), "the browser's search opens it");
    const bar = await box("#save");
    check(Math.round(900 - bar.bottom) === 12, "the action bar is at the bottom of the window", bar);
    await js(`document.querySelector("#low").focus()`);
    await sleep(100);
    const low = await box("#low");
    check(low.bottom <= (await box("#save")).y, "what gets the focus is above the bar", [low.bottom, (await box("#save")).y]);
    await js(`scrollTo(0, document.documentElement.scrollHeight)`);
    await sleep(100);
    check((await box("#save")).bottom < 900 - 100, "it stays at its place further up the page", await box("#save"));
    check((await js(`getComputedStyle(document.querySelector("#picked")).display`)) === "none", "a closed floating bar is gone");
    await click("#pick");
    await sleep(200);
    const float = await box("#picked");
    check(Math.abs(float.x + float.w / 2 - 550) <= 1 && Math.round(900 - float.bottom) === 12, "open, it is centred at the bottom", float);

    console.log("\n▶ display parts");
    await js(`scrollTo(0, 0)`);
    const looks = await js(`(() => {
      const css = (s, p, e) => getComputedStyle(document.querySelector(s), e)[p];
      const size = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)].join("x"); };
      return { pill: parseFloat(css("#pill", "borderTopLeftRadius")) > 100, round: size("#round"), wide: size("#wide .afw-ui-ratio"), img: size("#wide img"), square: size("#square .afw-ui-surface"), qr: size("#ticket"),
        dark: [css("#dark thead th", "backgroundColor"), css("#dark thead th", "color")].join("/"), own: css("#own thead th", "backgroundColor"),
        ring: document.querySelectorAll("#rings progress")[1].getAttribute("aria-valuetext") + document.querySelectorAll("#rings .afw-ui-ring-middle")[1].textContent + document.querySelectorAll("#rings .afw-ui-ring-middle")[2].textContent,
        skipped: [...document.querySelectorAll("#skipping li")].map((l) => l.dataset.state).join(), lines: css('#lined [aria-level="3"]', "width", "::before"), none: css('#lined [aria-level="1"]', "width", "::before") };
    })()`);
    check(looks.pill && looks.round === "32x32", "round ends, and a round icon button", looks);
    check(looks.wide === "240x135" && looks.img === "240x135" && looks.square === "120x120", "a box keeps its proportions and what is in it fills it", looks);
    check(looks.qr === "160x160", "the code is square", looks.qr);
    check(looks.dark === "rgb(30, 41, 59)/rgb(226, 232, 240)" && looks.own === "rgb(20, 83, 45)", "a dark table header, and one in the app's own colors", looks);
    check(looks.ring === "40%40%82 GB", "a ring says its value, or what the app puts in it", looks.ring);
    check(looks.skipped === "done,skipped,done,current,todo", "a skipped step", looks.skipped);
    check(looks.lines === "40px" && looks.none === "0px", "a tree line for each folder a row is in", looks);
    check((await js(`document.querySelector("#count")?.closest(".afw-ui-avatar-frame").querySelector(".afw-ui-badge").textContent`)) === "99+", "a count on an avatar is a badge");
    const lap = await js(`(() => { const [a, b] = [...document.querySelectorAll("#team .afw-ui-avatar")].map((x) => x.getBoundingClientRect()); const text = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); }; return { over: a.right - b.left, whole: [...document.querySelectorAll(".afw-ui-avatar-group li")].every((li) => !li.nextElementSibling || text(li.querySelector(".afw-ui-avatar")).right <= li.nextElementSibling.getBoundingClientRect().left) }; })()`);
    check(lap.over > 0 && lap.whole, "grouped avatars overlap, their initials whole", lap);
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));

    console.log("\n▶ right to left");
    await js(`(scrollTo(0, 0), document.documentElement.dir = "rtl")`);
    await js(`document.querySelector('[data-name="file"]').focus()`);
    await press("ArrowLeft");
    check((await on()) === "Edit", "in the menu bar, left goes to the next menu", await on());
    await press("ArrowRight");
    await press("ArrowDown");
    await press("ArrowDown");
    await press("ArrowLeft");
    check(await until(`document.activeElement.textContent === "PDF"`), "left opens a submenu", await on());
    const beside = await js(`(() => { const p = document.activeElement.closest("[popover]").getBoundingClientRect(); const t = document.querySelector("#bar .afw-ui-menu-sub-trigger").getBoundingClientRect(); return p.right <= t.left + 8; })()`);
    check(beside, "at the left of its item");
    await press("ArrowRight");
    check(await until(`document.activeElement.textContent.startsWith("Export")`), "and right closes it", await on());
    await press("Escape");
    const turned = await js(`(() => { const x = (s) => document.querySelector(s).getBoundingClientRect(); const line = getComputedStyle(document.querySelector('#lined [aria-level="3"]'), "::before"); return { mark: x("#order .afw-ui-timeline-item > *").right > innerWidth / 2, steps: x("#skipping li").left > x("#skipping li:last-child").left, line: parseFloat(line.right) < parseFloat(line.left), wide: document.documentElement.scrollWidth <= innerWidth }; })()`);
    check(Object.values(turned).every(Boolean), "the timeline, the steps and the tree lines start at the right", turned);
    await load({ path: "/forms/" });
    await js(`document.documentElement.dir = "rtl"`);
    const arrow = await js(`(() => { const c = getComputedStyle(document.querySelector(".afw-ui-accordion-summary"), "::after"); return [c.borderRightWidth, c.borderLeftWidth, c.rotate].join(); })()`);
    check(arrow.startsWith("2px,0px"), "an accordion's arrow points up and down, not sideways", arrow);

    console.log("\n▶ time, rating, mask, listbox");
    await load({ path: "/fields/" });
    const state = async (i) => (await js(`document.querySelector("#state").textContent`)).split("|")[i];
    const list = `document.querySelector(".afw-ui-time-list")`;
    const row = (of) => js(`document.getElementById(${of}.getAttribute("aria-activedescendant"))?.textContent`);
    await click("#form .afw-ui-date-button");
    check(await until(`document.activeElement === ${list}`), "the clock button opens the list, with the focus on it");
    check((await row(list)) === "9:30 AM", "at the next time on it", await row(list));
    const seen = await js(`(() => { const l = ${list}.getBoundingClientRect(); const r = document.getElementById(${list}.getAttribute("aria-activedescendant")).getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom; })()`);
    check(seen, "which is in view");
    await press("End");
    check((await row(list)) === "6:00 PM", "it ends at max", await row(list));
    await press("Home");
    await press("ArrowDown");
    await press("Enter");
    check((await state(0)) === "08:30" && (await js(`document.activeElement.className`)).includes("date-button"), "Enter picks it, closes and goes back to the button", await state(0));
    await click("#form .afw-ui-date-button");
    await closesInPlace(`document.querySelector("#form .afw-ui-date-popup")`, `el.hidePopover()`, "the list fades out in its place");
    await js(`(() => { const i = document.querySelector('[name="time"]'); i.value = "12:00"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await sleep(60);
    check((await js(`document.querySelector('[name="time"]').validationMessage`)) === "This time isn't available", "a typed time that is blocked says so");
    await js(`(() => { const i = document.querySelector('[name="time"]'); i.value = "07:00"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await sleep(60);
    check((await state(0)) === "07:00" && !(await js(`document.querySelector('[name="time"]').checkValidity()`)), "one before min is reported, and refused");

    const star = async (sel, at) => {
      await js(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: "center", behavior: "instant" })`);
      const r = await js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).closest(".afw-ui-rating").getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; })()`);
      const p = { x: r.x + r.w * at, y: r.y };
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...p });
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", ...p, button: "left", clickCount: 1 });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...p, button: "left", clickCount: 1 });
      await sleep(80);
    };
    const given = [];
    for (const at of [0.02, 0.18, 0.22, 0.5, 0.79, 0.98]) {
      await star(".stars", at);
      given.push(await state(1));
    }
    check(given.join() === "1,1,2,3,4,5", "a press gives the star under it, at its edges too", given);
    const halves = [];
    for (const at of [0.05, 0.15, 0.55, 0.65]) {
      await star(".half", at);
      halves.push(await state(2));
    }
    check(halves.join() === "0.5,1,3,3.5", "and the half under it", halves);
    await js(`document.querySelector(".stars").focus()`);
    await press("ArrowLeft");
    check((await state(1)) === "4" && (await js(`document.querySelector(".stars").getAttribute("aria-valuetext")`)) === "4 out of 5", "the arrow keys change it", await state(1));
    await press("Home");
    check((await state(1)) === "0" && (await js(`document.querySelector(".stars").getAttribute("aria-valuetext")`)) === "Not rated", "Home takes it back");
    await star(".rtl-stars", 0.1);
    check((await js(`document.querySelector(".rtl-stars").value`)) === "5", "right to left, the last star is at the left", await js(`document.querySelector(".rtl-stars").value`));

    const phone = `document.querySelector(".phone")`;
    const type = async (text) => {
      for (const c of text) {
        await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: c, text: c });
        await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: c });
      }
      await sleep(60);
    };
    const field = () => js(`${phone}.value + "@" + ${phone}.selectionStart`);
    await js(`${phone}.focus()`);
    await type("4155x5");
    check((await field()) === "(415) 55@8", "the mask is written for you, and a letter is not taken", await field());
    await press("Backspace");
    await press("Backspace");
    check((await field()) === "(415@4", "Backspace takes the mask with the digit", await field());
    await type("5550123");
    check((await field()) === "(415) 555-0123@14" && (await state(4)) === "4155550123" && (await js(`${phone}.checkValidity()`)), "complete, it passes", [await field(), await state(4)]);
    await type("9");
    check((await field()) === "(415) 555-0123@14", "no more fits", await field());
    await js(`${phone}.setSelectionRange(6, 6)`);
    await press("Backspace");
    check((await field()) === "(415) 550-123@3", "Backspace on the mask's own characters", await field());
    await js(`(${phone}.select(), document.execCommand("insertText", false, "415-555-9999"))`);
    await sleep(60);
    check((await field()) === "(415) 555-9999@14", "a number pasted in another form", await field());
    await js(`${phone}.setSelectionRange(2, 2)`);
    await press("Backspace");
    check((await field()) === "(155) 559-999@0", "the caret stays where it was edited", await field());
    check(!(await js(`${phone}.checkValidity()`)), "incomplete, it doesn't pass");
    await js(`setPhone("")`);
    await sleep(60);
    check((await js(`${phone}.value`)) === "", "the app can clear it");
    await js(`document.querySelector(".plate").focus()`);
    await type("ab12");
    check((await js(`document.querySelector(".plate").value`)) === "AB-12", "letters in capitals", await js(`document.querySelector(".plate").value`));

    const team = `document.querySelector(".team")`;
    const teams = `document.querySelector(".teams")`;
    await js(`${team}.focus()`);
    check((await row(team)) === "Finance", "a listbox starts at what is chosen", await row(team));
    await press("ArrowDown");
    check((await row(team)) === "Marketing" && (await state(5)) === "Finance", "arrows pass a disabled option and choose nothing", await row(team));
    await press("z");
    const zoo = await js(`(() => { const l = ${team}.getBoundingClientRect(); const r = document.getElementById(${team}.getAttribute("aria-activedescendant")).getBoundingClientRect(); return r.bottom <= l.bottom; })()`);
    check((await row(team)) === "Zoology" && zoo, "typing a name goes to it, in view", await row(team));
    await press("Enter");
    check((await state(5)) === "Zoology", "Enter chooses", await state(5));
    await js(`${teams}.focus()`);
    await press(" ");
    await press("ArrowDown");
    await press(" ");
    check((await state(6)) === "Engineering+Sales", "Space adds and removes, in the list's order", await state(6));
    check((await js(`new FormData(document.querySelector("#form")).getAll("teams").join()`)) === "Engineering,Sales", "the form gets each of them");
    await click('.teams [role="option"]:nth-child(4)');
    check((await state(6)) === "Engineering+Sales", "a disabled option can't be pressed", await state(6));

    console.log("\n▶ a select in a group, icons on a switch, right to left");
    const group = await js(`(() => { const s = document.querySelector('[name="country"]'); const i = document.querySelector('[name="mobile"]'); const label = i.labels[0]; return { ids: s.id !== i.id && document.querySelectorAll("#" + CSS.escape(i.id)).length === 1, label: label?.textContent, s: s.labels.length, level: Math.abs(s.getBoundingClientRect().height - i.getBoundingClientRect().height) }; })()`);
    check(group.ids && group.label === "Mobile" && group.s === 0 && group.level <= 1, "the label is the input's, not the select's", group);
    const icons = () => js(`[".theme", ".theme-off"].map((s) => [...document.querySelector(s).closest("label").querySelectorAll(".afw-ui-switch-icon")].map((i) => getComputedStyle(i).opacity).join("")).join()`);
    check((await icons()) === "10,01", "a switch shows the icon of its state", await icons());
    const rtl = await js(`(() => {
      const r = (s) => document.querySelector("#rtl " + s).getBoundingClientRect();
      const css = (s, p) => getComputedStyle(document.querySelector("#rtl " + s))[p];
      const price = r(".price"), affix = r(".price .afw-ui-input-affix"), eye = r(".afw-ui-password-toggle"), pass = r('[type="password"]');
      return { name: css(".name", "direction"), affix: affix.left > price.left + price.width / 2, eye: eye.left < pass.left, phone: css(".rtl-phone", "direction") + css(".rtl-phone", "textAlign"), auto: document.querySelector(".auto").matches(":dir(rtl)") };
    })()`);
    check(rtl.name === "rtl" && rtl.affix && rtl.eye && rtl.auto, "fields turn round: text, unit and button", rtl);
    await js(`document.querySelector("#rtl .afw-ui-date-button").scrollIntoView({ block: "center", behavior: "instant" })`);
    await js(`document.querySelector("#rtl .afw-ui-date-button").click()`);
    await sleep(250);
    const edge = await js(`(() => { const p = document.querySelector("#rtl .afw-ui-date-popup:popover-open").getBoundingClientRect(); const f = document.querySelector("#rtl .afw-ui-date").getBoundingClientRect(); return [document.documentElement.dir, p.right - f.right, f.left - p.left]; })()`);
    check(edge[0] !== "rtl" && Math.abs(edge[1]) <= 1 && edge[2] < -1, "in a part of a page that is right to left, a popup starts at the right too", edge);
    await press("Escape");
    check(rtl.phone.startsWith("ltr") && /right|match-parent/.test(rtl.phone), "a mask is written left to right, at the right", rtl.phone);
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ options: icons, second lines, groups");
    const type = (text) => cdp.send("Input.insertText", { text });
    await viewport(1100);
    await load({ path: "/options/" });
    const state = async (i) => (await js(`document.querySelector("#state").textContent`)).split("|")[i];
    const names = (of) => js(`[...document.querySelectorAll('${of} [role="option"] .afw-ui-item-label')].map((e) => e.textContent).join()`);
    const one = "#form > :nth-child(1)", many = "#form > :nth-child(2)", remote = "#form > :nth-child(3)";
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the server's markup is kept, nothing logged", await js(`[window.__removed, window.__errors]`));
    check(await js(`[...document.querySelectorAll(".afw-clear-button")].every((e) => e.childElementCount === 1)`), "each field has one clear button");
    check((await names(one)) === "India,Japan,France,Germany,Italy", "options of a group come together", await names(one));
    const tree = await js(`[...document.querySelectorAll('${one} [role="group"]')].map((g) => document.getElementById(g.getAttribute("aria-labelledby")).textContent + g.querySelectorAll('[role="option"]').length).join()`);
    check(tree === "Asia2,Europe3", "under its name", tree);
    await click(".one");
    for (let i = 0; i < 3; i++) await press("ArrowDown");
    const on = () => js(`document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.querySelector(".afw-ui-item-label").textContent`);
    check((await on()) === "France", "the arrows go in the order shown", await on());
    await press("ArrowDown");
    check((await on()) === "Italy", "past a disabled one", await on());
    await press("Escape");
    await click(`${one} .afw-ui-combobox-clear`);
    check((await state(0)) === "-" && (await js(`document.activeElement.classList.contains("one") && document.activeElement.value === ""`)), "the clear button empties it and keeps the focus", await state(0));
    check(await js(`document.querySelector("${one} .afw-ui-combobox-clear").offsetParent === null`), "and goes");
    await type("+39");
    check(await until(`document.querySelectorAll('${one} [role="option"]').length === 1`) && (await names(one)) === "Italy", "typing finds a second line", await names(one));
    await press("ArrowDown");
    await press("Enter");
    check((await state(0)) === "it", "and chooses", await state(0));

    check((await js(`document.querySelectorAll("${many} .afw-ui-tag svg circle").length`)) === 2, "tags show the icons");
    await click(`${many} .afw-ui-combobox-clear`);
    check((await state(1)) === "" && (await js(`document.activeElement.classList.contains("many")`)), "clearing removes every tag", await state(1));

    await click(".remote");
    await type("l");
    check(await until(`!!document.querySelector("${remote} .afw-ui-spinner") && document.querySelector("${remote} .afw-ui-combobox-empty")?.textContent === "Loading"`), "while loading it says so, not that there are no results", await js(`document.querySelector("${remote}").textContent`));
    await js(`window.finish()`);
    check(await until(`!document.querySelector("${remote} .afw-ui-spinner")`) && (await names(remote)) === "Lyon,Lille", "then shows what came");
    await press("Escape");

    const native = () => js(`(() => { const s = document.querySelector(".native"); return [s.value, s.selectedOptions[0]?.label ?? s.selectedOptions[0]?.textContent, s.querySelector(".afw-ui-select-value .afw-ui-select-label")?.textContent, !!s.querySelector(".afw-ui-select-value circle")].join(); })()`);
    check((await native()) === ",Choose a country,Choose a country,false", "a select starts with its placeholder", await native());
    await js(`document.querySelector(".native").focus()`);
    await click(".native");
    await sleep(200);
    await press("ArrowDown");
    await press("Enter");
    check(await until(`document.querySelector("#state").textContent.split("|")[3] === "jp"`), "arrows and Enter choose in it", await state(3));
    check((await native()).endsWith("Japan,true"), "and its button shows the icon", await native());
    await js(`(() => { const f = document.querySelector(".free"); f.value = "it"; f.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    const free = () => js(`document.querySelector(".free .afw-ui-select-label").textContent`);
    await until(`document.querySelector(".free .afw-ui-select-label").textContent === "Italy"`);
    check((await free()) === "Italy", "the button follows a change", await free());
    await js(`document.querySelector("#form").reset()`);
    check(await until(`document.querySelector(".free .afw-ui-select-label").textContent === "India"`), "and a reset of the form", await free());
    check((await js(`document.querySelector(".plain").value`)) === "Two" && (await js(`!document.querySelector(".plain button")`)), "one with names only stays plain");

    await click('[data-name="file"]');
    await until(`!!document.querySelector(".afw-ui-menu:popover-open")`);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const item = (name) => nodes.find((n) => n.role?.value?.startsWith("menuitem") && n.name?.value === name);
    check(!!item("Save") && !!item("Share Everyone with the link can read it"), "an item is named by its label and second line, not its shortcut", nodes.filter((n) => n.role?.value?.startsWith("menuitem")).map((n) => n.name?.value));
    const left = await js(`[...document.querySelectorAll(".afw-ui-menu:popover-open > * .afw-ui-item-label")].filter((e) => ["Save", "Share", "Print", "Export", "Delete"].includes(e.textContent)).map((e) => Math.round(e.getBoundingClientRect().left))`);
    check(new Set(left).size === 1, "labels line up with or without an icon", left);
    check((await js(`[...document.querySelectorAll("[aria-keyshortcuts]")].map((e) => e.getAttribute("aria-keyshortcuts")).join()`)).startsWith("Control+S"), "a shortcut is told to screen readers");
    await press("b");
    check(await until(`document.activeElement.textContent === "Board"`), "typing finds an item with an icon", await active());
    await press("Enter");
    check(await until(`document.querySelector("#state").textContent.split("|")[5] === "board"`), "and Enter chooses it", await state(5));
    const rtl = await js(`(() => { document.documentElement.dir = "rtl"; const i = document.querySelector("${one} .afw-ui-combobox-end").getBoundingClientRect(); const f = document.querySelector(".one").getBoundingClientRect(); return i.left - f.left < 20; })()`);
    check(rtl, "right to left, the clear button is at the left");
  }

  {
    console.log("\n▶ command palette, button group, split button");
    const type = (text) => cdp.send("Input.insertText", { text });
    const hotkey = async (key, modifiers) => {
      const at = { key, code: `Key${key.toUpperCase()}`, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), modifiers };
      await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...at });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...at });
      await sleep(60);
    };
    const CTRL = 2, SHIFT = 8;
    const isOpen = `!!document.querySelector(".afw-ui-command:modal")`;
    const on = () => js(`document.getElementById(document.querySelector(".afw-ui-command-input").getAttribute("aria-activedescendant"))?.querySelector(".afw-ui-item-label").textContent`);
    const log = () => js(`document.querySelector("#log").textContent`);
    await viewport(1100);
    await load({ path: "/commands/" });
    check((await js(`window.__removed.length`)) === 0, "the server's markup is kept", await js(`window.__removed`));
    await js(`document.querySelector('[data-name="open"]').focus()`);
    await hotkey("k", CTRL | SHIFT);
    check(!(await js(isOpen)), "Ctrl+Shift+K is another shortcut");
    await hotkey("k", CTRL);
    check(await until(isOpen), "Ctrl+K opens it");
    check(await js(`document.activeElement.matches(".afw-ui-command-input")`), "with the focus in the field");
    check((await on()) === "New file", "and the first command marked", await on());
    await press("ArrowDown");
    check((await on()) === "Delete…", "the arrows pass a disabled one", await on());
    await press("ArrowUp");
    await press("ArrowUp");
    check((await on()) === "Theme 20", "and go round", await on());
    check(await js(`(() => { const l = document.querySelector(".afw-ui-command-list").getBoundingClientRect(); const o = document.querySelector(".afw-ui-command-option[data-active]").getBoundingClientRect(); return o.top >= l.top && o.bottom <= l.bottom + 1; })()`), "the marked one is in view");
    await type("folder");
    check((await on()) === "New file" && (await js(`document.querySelectorAll(".afw-ui-command-option").length`)) === 1, "typing finds a second line, and marks the first match", await on());
    await press("Enter");
    check(await until(`!${isOpen}`) && (await log()) === "own new,new", "Enter runs it, for the command and the palette", await log());
    check(await js(`document.activeElement.dataset.name === "open"`), "and the focus is back", await active());
    await hotkey("k", CTRL);
    await until(isOpen);
    check((await js(`document.querySelector(".afw-ui-command-input").value`)) === "" && (await on()) === "New file", "opened again, it starts from the beginning");
    await type("zzz");
    await press("Enter");
    check(await js(isOpen) && (await js(`document.querySelector(".afw-ui-command-empty").textContent`)) === "No results", "Enter with no results does nothing");
    await hotkey("k", CTRL);
    check(await until(`!${isOpen}`), "Ctrl+K closes it");
    await click('[data-name="open"]');
    await until(isOpen);
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 5, y: 700, button: "left", clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 5, y: 700, button: "left", clickCount: 1 });
    check(await until(`!${isOpen}`), "a press outside closes it");
    await hotkey("k", CTRL);
    await until(isOpen);
    await type("delete");
    await press("Enter");
    check(await until(`!!document.querySelector(".ask:modal") && !${isOpen}`), "a command can open a dialog");
    await hotkey("k", CTRL);
    check(!(await js(isOpen)), "over which the palette stays shut");
    await press("Escape");
    await until(`!document.querySelector("dialog:modal")`);

    const joined = await js(`[...document.querySelectorAll(".zoom .afw-ui-button")].map((b) => { const r = b.getBoundingClientRect(), c = getComputedStyle(b); return { l: r.left, r: r.right, start: parseFloat(c.borderStartStartRadius), end: parseFloat(c.borderStartEndRadius) }; })`);
    check(joined[1].l - joined[0].r === -1 && joined[2].l - joined[1].r === -1, "the buttons of a group share an edge", joined);
    check(joined[0].start > 0 && !joined[0].end && !joined[1].start && !joined[1].end && joined[2].end > 0, "with round corners at its ends only", joined);
    await click(".main");
    check((await js(`document.querySelector("#clicks").textContent`)) === "1", "a split button runs its action");
    await click("#splits .afw-ui-split-arrow");
    check(await until(`!!document.querySelector("#splits .afw-ui-menu:popover-open")`), "its arrow opens the menu");
    const gap = await js(`(() => { const m = document.querySelector("#splits .afw-ui-menu:popover-open"); const r = m.getBoundingClientRect(); return [r.width > 100, getComputedStyle(m.querySelector("button")).borderTopLeftRadius !== "0px"]; })()`);
    check(gap.every(Boolean), "whose items keep their own shape", gap);
    await press("ArrowDown");
    await press("Enter");
    check((await until(`document.querySelector("#log").textContent.endsWith("as")`)) && (await js(`document.querySelector("#clicks").textContent`)) === "1", "an item runs, and not the action", await log());
    await js(`document.querySelector(".busy").click()`);
    check((await js(`document.querySelector("#clicks").textContent`)) === "1", "while busy the action waits");
    check(await js(`[...document.querySelector(".off").closest(".afw-ui-split-button").querySelectorAll(":scope button")].filter((b) => !b.closest("[popover]")).every((b) => b.disabled)`), "disabled is for both parts");

    await hotkey("k", CTRL);
    await until(isOpen);
    await type("menus");
    await press("Enter");
    check(await until(`location.pathname.startsWith("/menu")`), "a command with an address goes there", await js(`location.pathname`));
    await hotkey("k", CTRL);
    check(!(await js(isOpen)), "and where there is no palette, the shortcut is free");
  }

  {
    console.log("\n▶ tabs: icons, counts, a column, a row that scrolls");
    await viewport(1100);
    await load({ path: "/tabs/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the server's markup is kept, nothing logged", await js(`[window.__removed, window.__errors]`));
    const focused = () => js(`document.activeElement.textContent.trim()`);
    const names = await js(`[...document.querySelectorAll("#mail [role=tab]")].map((t) => t.textContent.trim()).join()`);
    check(names === "Inbox 12,Drafts 0,Sent", "a count is part of the name, 0 too", names);
    const lefts = () => js(`[...document.querySelectorAll("#mail [role=tab]")].map((t) => t.getBoundingClientRect().left).join()`);
    const before = await lefts();
    await click("#mail [role=tab]:nth-of-type(1)");
    await press("ArrowRight");
    check((await focused()) === "Drafts 0" && (await lefts()) === before, "selecting one moves none of them", [before, await lefts()]);

    const inView = (list) => `(() => { const l = document.querySelector("${list}").getBoundingClientRect(); const t = document.querySelector("${list} [aria-selected=true]").getBoundingClientRect(); return t.left >= l.left - 1 && t.right <= l.right + 1; })()`;
    check(await until(inView("#months")), "a selected tab far along the row starts in view");
    check((await js(`scrollY`)) === 0, "without moving the page", await js(`scrollY`));
    await js(`document.querySelector("#first").click()`);
    check(await until(`document.querySelector("#months").scrollLeft === 0 && ${inView("#months")}`), "and one selected from script comes into view");
    await js(`document.querySelector("#months [role=tab][aria-selected=true]").focus()`);
    await press("End");
    check((await focused()) === "December" && (await until(inView("#months"))), "End goes to the last, in view", await focused());
    const fades = await js(`(() => { const c = getComputedStyle(document.querySelector("#months")); return [c.getPropertyValue("--afw-ui-fade-start"), getComputedStyle(document.querySelector("#mail")).getPropertyValue("--afw-ui-fade-end")]; })()`);
    check(parseFloat(fades[0]) > 0 && parseFloat(fades[1]) === 0, "the edge with more behind it fades, and a row that fits has none", fades);
    await js(`document.querySelectorAll("#months [role=tab]")[4].click()`);
    await until(inView("#months"));
    await viewport(320);
    check(await until(inView("#months")), "a narrower window keeps the selected tab in view");
    await viewport(1100);
    await js(`document.querySelector("#rtl-months [role=tab]").focus()`);
    await press("End");
    check(await until(inView("#rtl-months")), "right to left, the last one comes into view too");

    const grid = await js(`(() => { const l = document.querySelector("#grid [role=tablist]"); return [l.clientWidth, l.scrollWidth]; })()`);
    check(grid[0] === 240 && grid[1] > 240, "in a plain grid, a long row scrolls and leaves the column its width", grid);

    const column = await js(`(() => { const [a, b] = [...document.querySelectorAll("#settings [role=tab]")].map((t) => t.getBoundingClientRect()); const p = document.querySelector("#settings").closest(".afw-ui-tabs").querySelector("[role=tabpanel]:not([hidden])").getBoundingClientRect(); return { below: b.top >= a.bottom, beside: p.left > a.right && p.top < b.top, orientation: document.querySelector("#settings").getAttribute("aria-orientation") }; })()`);
    check(column.below && column.beside && column.orientation === "vertical", "vertical tabs are a column beside their panel", column);
    await js(`document.querySelector("#settings [role=tab]").focus()`);
    await press("ArrowDown");
    check((await focused()).startsWith("People"), "down moves in it", await focused());
    await press("ArrowDown");
    // The browser's own arrows stop on a disabled tab, our fallback's go past it.
    if ((await focused()) === "Billing") {
      check((await js(`document.activeElement.getAttribute("aria-selected")`)) === "false", "a disabled one is not selected");
      await press("ArrowDown");
    }
    check((await focused()) === "Danger zone", "and on to the last", await focused());
    await press("ArrowRight");
    check((await focused()) === "Danger zone", "right does not move", await focused());
    check((await js(`document.querySelector("#rtl [role=tabpanel]").getBoundingClientRect().right < document.querySelector("#rtl [role=tablist]").getBoundingClientRect().left`)), "right to left, the column is at the right");

    console.log("\n▶ date and time");
    const popup = `document.querySelector(".afw-ui-date-popup:popover-open")`;
    const state = async (i) => (await js(`document.querySelector("#state").textContent`)).split("|")[i];
    const time = (label) => js(`(() => { const o = [...${popup}.querySelectorAll('[role="option"]')].find((o) => o.textContent.trim() === "${label}"); return o ? o.getAttribute("aria-disabled") ?? "on" : "none"; })()`);
    await click("#form .afw-ui-date-button");
    check(await until(`document.activeElement.dataset.date === "2026-12-23"`), "it opens on the day it has", await js(`document.activeElement.outerHTML.slice(0, 120)`));
    await sleep(100);
    check(await js(`(() => { const l = ${popup}.querySelector('[role="listbox"]').getBoundingClientRect(); const o = ${popup}.querySelector('[role="option"][aria-selected="true"]')?.getBoundingClientRect(); return !!o && o.top >= l.top && o.bottom <= l.bottom; })()`), "with its time in view");
    check((await time("7:30 AM")) === "none" && (await time("8:00 AM")) === "on" && (await time("12:00 PM")) === "true", "the times run from dayStart, one of them blocked");
    await press("ArrowRight");
    await press("Enter");
    check((await state(0)) === "2026-12-24T14:30", "a new day keeps the time", await state(0));
    check(await js(`!!${popup} && document.activeElement.getAttribute("role") === "listbox"`), "and goes on to the times");
    await press("ArrowDown");
    await press("Enter");
    check((await until(`!${popup}`)) && (await state(0)) === "2026-12-24T15:00", "picking a time closes it", await state(0));
    check(await js(`document.activeElement.matches("#form .afw-ui-date-button")`), "with the focus back on the button");
    await click("#form .afw-ui-date-button");
    await until(`!!${popup}`);
    await click('.afw-ui-date-popup:popover-open [data-date="2026-12-10"]');
    check((await time("9:30 AM")) === "true" && (await time("10:00 AM")) === "on", "on the first day, times before min are off");
    await press("Escape");
    await until(`!${popup}`);

    await click(".fresh");
    await js(`document.querySelector(".fresh").closest(".afw-ui-date").querySelector(".afw-ui-date-button").click()`);
    await until(`!!${popup}`);
    check((await js(`${popup}.querySelector('[role="listbox"]').getAttribute("aria-disabled")`)) === "true", "without a day, the times wait");
    await press("Enter");
    check((await state(1)) === "null" && (await js(`document.activeElement.getAttribute("role")`)) === "listbox", "a day alone reports nothing, and goes on to the times", await state(1));
    await press("Escape");
    await until(`!${popup}`);
    await js(`document.querySelector(".fresh").closest(".afw-ui-date").querySelector(".afw-ui-date-button").click()`);
    await until(`!!${popup}`);
    check(await js(`!${popup}.querySelector('.afw-ui-calendar-day[aria-pressed="true"]')`), "a day left without a time is forgotten");
    await press("Enter");
    await press("Enter");
    check((await until(`!${popup}`)) && /^\d{4}-\d\d-\d\dT00:00$/.test(await state(1)), "a day and a time make a value", await state(1));
    check((await js(`new FormData(document.querySelector("#form")).get("at")`)) === (await state(0)), "a form submits it");
    const set = (v) => js(`(() => { const i = document.querySelector('[name="at"]'); i.value = "${v}"; i.dispatchEvent(new Event("input", { bubbles: true })); return i.validationMessage; })()`);
    check((await set("2026-12-24T12:00")) === "This time isn't available", "a typed time that is blocked says so");
    check((await set("2026-12-25T11:00")) === "This date isn't available", "and a day");
    check((await set("2026-12-10T09:00")) !== "" && (await set("2026-12-24T11:07")) === "", "before min is refused, any other minute is fine");
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ the time in columns, a QR code's logo, switch sizes");
    await viewport(1100);
    await load({ path: "/clock/" });
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the server's markup is kept, nothing logged", await js(`[window.__removed, window.__errors]`));
    const popup = `document.querySelector(".afw-ui-date-popup:popover-open")`;
    const state = async (i) => (await js(`document.querySelector("#state").textContent`)).split("|")[i];
    const open = async (s) => { await js(`(() => { const b = document.querySelector("${s}").closest(".afw-ui-date").querySelector(".afw-ui-date-button"); b.scrollIntoView({ block: "center" }); b.focus(); })()`); await press("Enter"); await until(`!!${popup} && document.activeElement.role === "listbox"`); await sleep(250); };
    const at = () => js(`(() => { const l = document.activeElement; return l.dataset.unit + ":" + (document.getElementById(l.getAttribute("aria-activedescendant"))?.textContent.trim() ?? ""); })()`);
    await open(".alarm");
    check((await at()) === "hour:2", "it opens on the hour it has", await at());
    const middle = await js(`[...${popup}.querySelectorAll('[role="listbox"]')].map((l) => { const a = l.getBoundingClientRect(), o = l.querySelector('[aria-selected="true"]').getBoundingClientRect(); return Math.round(Math.abs((o.top + o.bottom - a.top - a.bottom) / 2)); })`);
    check(middle[1] < 20 && middle.length === 3, "with the minute in the middle of its column", middle);
    clean("the columns pass", await audit());
    await press("ArrowRight");
    await press("ArrowDown");
    await press("Enter");
    check((await state(0)) === "14:38" && (await js(`!!${popup}`)), "right goes to the minutes, any of them can be picked, and it stays open", await state(0));
    await press("ArrowRight");
    await press("Home");
    await press("Enter");
    check((await state(0)) === "02:38", "AM", await state(0));
    await press("ArrowLeft");
    await press("ArrowLeft");
    check((await at()).startsWith("hour:"), "left goes back", await at());
    await click(".afw-ui-date-popup:popover-open .afw-ui-clock-button[data-main]");
    check((await until(`!${popup}`)) && (await js(`document.activeElement.matches(".afw-ui-date-button")`)), "Done closes it, the focus goes back");
    await open(".alarm");
    await js(`${popup}.querySelector(".afw-ui-clock-button").click()`);
    check((await until(`!${popup}`)) && (await js(`(() => { const [h, m] = document.querySelector('[name="alarm"]').value.split(":"); const n = new Date(); return Math.abs(h * 60 + +m - n.getHours() * 60 - n.getMinutes()) <= 1; })()`)), "Now sets the time it is, and closes", await state(0));

    await open(".shift");
    check((await js(`${popup}.querySelectorAll('[data-unit="minute"] [role="option"]').length + "/" + ${popup}.querySelectorAll('[role="listbox"]').length + "/" + ${popup}.querySelectorAll('[data-unit="hour"] [aria-disabled="true"]').length`)) === "12/2/13", "24 hours, a minute every five, and what is outside the limits is off");
    await js(`[...${popup}.querySelectorAll('[data-unit="hour"] [role="option"]')].find((o) => +o.textContent === 18).click()`);
    check((await state(1)) === "null" && (await js(`document.activeElement.dataset.unit`)) === "minute", "an hour alone reports nothing and goes on to the minutes", await state(1));
    await js(`${popup}.querySelector('[data-unit="minute"] [role="option"]').click()`);
    check((await state(1)) === "18:00" && (await js(`${popup}.querySelectorAll('[data-unit="minute"] [aria-disabled="true"]').length`)) === 11, "at the last hour, only its first minute is left", await state(1));
    await press("Escape");
    await until(`!${popup}`);
    await open(".lap");
    check((await js(`[...${popup}.querySelectorAll('[aria-selected="true"]')].map((o) => o.textContent.trim()).join()`)) === "9,41,07,AM", "seconds have a column");
    await press("Escape");
    await until(`!${popup}`);
    await open(".rtl");
    const order = await js(`[...${popup}.querySelectorAll('[role="listbox"]')].sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x).map((l) => l.dataset.unit).join()`);
    check(order === "period,hour,minute", "in Arabic the period is left of the hours, as it is written", order);
    clean("and it passes", await audit());
    await press("Escape");
    await until(`!${popup}`);
    await js(`document.querySelector(".visit").closest(".afw-ui-date").querySelector(".afw-ui-date-button").click()`);
    await until(`!!${popup}`);
    await sleep(250);
    const flush = await js(`(() => { const c = ${popup}.querySelector(".afw-ui-clock").getBoundingClientRect(), p = ${popup}.getBoundingClientRect(); return [c.left > ${popup}.querySelector(".afw-ui-calendar-grid").getBoundingClientRect().right, c.right <= p.right, c.bottom <= p.bottom]; })()`);
    check(flush.every(Boolean), "with a date, the columns are beside the calendar", flush);
    await click('.afw-ui-date-popup:popover-open [data-date="2026-12-24"]');
    check((await state(2)) === "2026-12-24T10:05" && (await js(`document.activeElement.dataset.unit`)) === "hour", "a new day keeps the time and goes on to the hours", await state(2));
    await press("Escape");
    await until(`!${popup}`);
    for (const width of [360, 320]) {
      await viewport(width);
      for (const s of [".alarm", ".lap"]) {
        await open(s);
        const fits = await js(`(() => { const p = ${popup}.getBoundingClientRect(); return [p.left, p.right, document.documentElement.scrollWidth]; })()`);
        check(fits[0] >= 0 && fits[1] <= width && fits[2] <= width, `${s} fits at ${width}px`, fits);
        await press("Escape");
        await until(`!${popup}`);
      }
    }
    await viewport(1100);

    const codes = await js(`(() => { const [a, b] = ["#plain", "#logo"].map((s) => document.querySelector(s)); const i = b.querySelector("image"), r = i.getBoundingClientRect(), q = b.getBoundingClientRect(); return { same: Math.round(a.getBoundingClientRect().width) === Math.round(q.width), share: r.width / q.width, off: Math.abs(r.x + r.width / 2 - q.x - q.width / 2), ns: i.namespaceURI }; })()`);
    check(codes.same && codes.share > 0.12 && codes.share < 0.26 && codes.off < 1 && codes.ns.endsWith("svg"), "a logo is drawn in the middle of its code", codes);
    const sizes = await js(`[...document.querySelectorAll("#switches label")].map((l) => { const t = l.querySelector("input").getBoundingClientRect(); const i = [...l.querySelectorAll(".afw-ui-switch-icon")].find((x) => getComputedStyle(x).display !== "none" && getComputedStyle(x).visibility !== "hidden" && getComputedStyle(x).opacity !== "0")?.getBoundingClientRect(); return [Math.round(t.width), Math.round(t.height), i && i.left >= t.left && i.right <= t.right && Math.abs(i.top + i.bottom - t.top - t.bottom) < 2]; })`);
    check(sizes[0][1] < sizes[1][1] && sizes[2][0] < sizes[1][0] && sizes.every((s) => s[2]), "a large switch, shorter without words, their icon inside", sizes);
    clean("the page passes", await audit());
  }

  {
    console.log("\n▶ form sections, the list of errors, choice cards, date presets, lists and numbers");
    const page = (width = 1100) => viewport(width).then(() => load({ path: "/sections/" }));
    const box = (s) => js(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`);
    const state = () => js(`document.querySelector("#state").textContent`);
    const links = () => js(`[...document.querySelectorAll(".long-errors li")].map((l) => (l.querySelector("a") ? "@" : "") + l.textContent.trim())`);
    const on = () => js(`(() => { const e = document.activeElement; return e.name || e.getAttribute("aria-label") || e.className; })()`);
    await page();
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the server's markup is kept, nothing logged", await js(`[window.__removed, window.__errors]`));

    // Sections
    const [title, about, fields] = [await box(".who h2"), await box(".who .afw-ui-form-section-description"), await box(".who .afw-ui-form-section-fields")];
    check(fields.left > title.right && Math.abs(fields.top - title.top) < 4 && about.top >= title.bottom && about.top - title.bottom < 12, "a section's fields are beside its title, the description under it", [title, about, fields]);
    check((await js(`document.querySelector("fieldset.who").getBoundingClientRect().height`)) < fields.height + 60, "and add no empty rows");

    // The errors
    check((await box(".long-errors")).height === 0, "no list before a submit");
    await click("#save");
    check(await until(`document.activeElement.classList.contains("long-errors")`), "a refused submit puts the focus on the list", await on());
    check(JSON.stringify(await links()) === JSON.stringify(["@Name: Enter a name", "@City: Choose a city", "@First mate's email: Enter an address", "@Days: Choose the first day", "@Plan: Choose a plan"]), "each error with its field's label, in the order of the page", await links());
    clean("the list passes", await audit());
    for (const [n, name] of [[1, "name"], [3, "people.0.email"], [5, "plan"]]) {
      await click(`.long-errors li:nth-child(${n}) a`);
      check((await on()) === name, `its link goes to ${name}`, await on());
    }
    await click(".long-errors li:nth-child(2) a");
    check((await js(`document.activeElement.getAttribute("role")`)) === "combobox", "to a list's input", await on());
    await press("Escape");
    await click(".long-errors li:nth-child(4) a");
    check((await js(`document.activeElement.type`)) === "date", "to the first of two dates", await on());
    await js(`document.querySelector(".long-errors li a").focus()`);
    await press("Enter");
    check((await on()) === "name", "also from the keyboard");
    await cdp.send("Input.insertText", { text: "Ada" });
    check(await until(`document.querySelectorAll(".long-errors li").length === 4 && document.activeElement.name === "name"`), "a fixed one leaves the list, the focus stays", await links());
    await click("#reset");
    check(await until(`document.querySelector(".long-errors").hidden`), "a reset hides it");
    await click(".long .afw-ui-input, [name=name]");
    await press("Tab");
    check((await js(`document.querySelector(".long-errors").hidden`)) && (await js(`!!document.querySelector(".who .afw-ui-field-error")`)), "leaving a field empty shows its error there, not the list");

    // Cards
    const cards = () => js(`[...document.querySelectorAll(".afw-ui-radio[data-variant=card]")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })`);
    await js(`document.activeElement.blur()`); // its error is there before anything is measured
    await sleep(50);
    const row = await cards();
    check(new Set(row.map((r) => r[1])).size === 1 && new Set(row.map((r) => r[2])).size === 1 && new Set(row.map((r) => r[3])).size === 1, "three cards in a row, alike", row);
    const team = await box(".afw-ui-radio:has(.team)");
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: team.right - 6, y: team.bottom - 6, button: "left", clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: team.right - 6, y: team.bottom - 6, button: "left", clickCount: 1 });
    check(await js(`document.querySelector(".team").checked`), "a press in a card's corner chooses it");
    check(JSON.stringify(await cards()) === JSON.stringify(row), "moving nothing", [row, await cards()]);
    await press("ArrowLeft");
    check(await js(`document.querySelector(".free").checked && document.activeElement === document.querySelector(".free")`), "arrow keys go between them");
    await press("ArrowLeft");
    check(await js(`document.querySelector(".team").checked`), "past the one that is off");
    const ax = async (s) => (await cdp.send("Accessibility.getPartialAXTree", { objectId: (await cdp.send("Runtime.evaluate", { expression: `document.querySelector(${JSON.stringify(s)})` })).result.objectId, fetchRelatives: false })).nodes[0];
    const read = await ax(".team");
    check(read.name.value === "Team" && read.description.value === "Up to ten boats, with a berth planner", "the name is short, the description apart", [read.name.value, read.description?.value]);
    clean("the chosen cards pass", await audit());
    await click("#off");
    check(await js(`document.querySelector(".team").matches(":disabled") && document.querySelector(".power").matches(":disabled")`), "a section turns off all of its controls");
    clean("and passes", await audit());
    await click("#off");

    // All right but for the server
    await js(`document.querySelector(".who [name=name]").focus()`);
    await cdp.send("Input.insertText", { text: "Ada" });
    await js(`document.querySelector(".who [role=combobox]").focus()`);
    await cdp.send("Input.insertText", { text: "Oslo" });
    await press("ArrowDown");
    await press("Enter");
    await js(`document.querySelector("[name='people.0.email']").focus()`);
    await cdp.send("Input.insertText", { text: "a@b.c" });
    await click(".what .afw-ui-date-button");
    await until(`!!document.querySelector(".what .afw-ui-date-popup:popover-open")`);
    check((await js(`document.querySelectorAll(".what .afw-ui-date-preset").length`)) === 0, "no presets where none were asked for");
    await press("Enter");
    await press("Enter");
    await click("#save");
    check(await until(`document.querySelectorAll(".long-errors li").length === 1`) && (await links())[0] === "The server is offline", "an error of the whole form is text, not a link", await links());
    check(await until(`document.activeElement.classList.contains("long-errors")`), "and has the focus");

    await click("#send");
    check(await until(`document.activeElement.classList.contains("own-errors")`), "without a form object: the focus after the submit", await on());
    await click(".own-errors a");
    check((await on()) === "boat", "and its link", await on());

    // Presets
    await click(".report .afw-ui-date-button");
    check(await until(`!!document.querySelector(".report .afw-ui-date-popup:popover-open")`), "the calendar opens");
    const [quick, month] = [await box(".report .afw-ui-date-presets"), await box(".report .afw-ui-calendar")];
    check(quick.right <= month.left + 1 && (await js(`document.activeElement.classList.contains("afw-ui-calendar-day")`)), "presets beside it, the focus on a day", [quick, month]);
    clean("with presets it passes", await audit());
    await click(".report .afw-ui-date-preset:nth-child(3)");
    const week = await js(`(() => { const d = (n) => { const t = new Date(); t.setDate(t.getDate() - n); return t.toLocaleDateString("sv"); }; return "|" + d(6) + "|" + d(0); })()`);
    check(await until(`!document.querySelector(".report .afw-ui-date-popup:popover-open")`) && (await state()) === week, "one sets both days and closes", [await state(), week]);
    check((await js(`document.activeElement.classList.contains("afw-ui-date-button")`)), "the focus goes back to the button");
    await click(".report .afw-ui-date-button");
    await until(`!!document.querySelector(".report .afw-ui-date-popup:popover-open")`);
    check((await js(`[...document.querySelectorAll(".report .afw-ui-date-preset")].map((b) => b.getAttribute("aria-pressed")).join()`)) === "false,false,true,false,false,false", "it is marked the next time");
    await press("Escape");
    await click(".season .afw-ui-date-button");
    await until(`!!document.querySelector(".season .afw-ui-date-popup:popover-open")`);
    check((await js(`[...document.querySelectorAll(".season .afw-ui-date-preset")].map((b) => b.disabled).join()`)) === "false,false,true", "one before min is off");
    clean("which passes too", await audit());
    await click(".season .afw-ui-date-preset");
    check(/^\|\d{4}-04-01\|\d{4}-12-31$/.test(await state()), "one that starts before min is cut", await state());

    // List and Stat
    await js(`document.querySelector(".crew").scrollIntoView({ block: "center" })`);
    const [ada, remove] = [await box(".ada"), await box("#remove")];
    await click("#remove");
    check((await state()).startsWith("remove|") && (await js(`location.pathname`)) === "/sections/", "an action in a row is only the action", await state());
    const bo = await box(".bo");
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: bo.left + bo.width / 2, y: bo.bottom - 4, button: "left", clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: bo.left + bo.width / 2, y: bo.bottom - 4, button: "left", clickCount: 1 });
    check((await state()).startsWith("bo|"), "a press anywhere on a row is its title's", await state());
    check(remove.top > ada.top && remove.bottom < ada.bottom && ada.right - remove.right < 24, "actions sit at the end of their row", [ada, remove]);
    const trend = await js(`[".up", ".less"].map((s) => getComputedStyle(document.querySelector(s + " .afw-ui-stat-change")).color)`);
    check(trend[0] === trend[1], "tone makes fewer refunds good", trend);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: bo.left + 40, y: bo.top + 10 });
    clean("a hovered row passes", await audit());
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: ada.left + ada.width / 2, y: ada.bottom - 4, button: "left", clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: ada.left + ada.width / 2, y: ada.bottom - 4, button: "left", clickCount: 1 });
    check(await until(`location.pathname === "/forms/"`), "a row with an address goes there");

    // A phone, and right to left
    await page(320);
    const small = [await box(".who h2"), await box(".who .afw-ui-form-section-fields")];
    check(small[1].top > small[0].bottom && Math.abs(small[1].left - small[0].left) < 1, "on a phone the fields are under the title", small);
    check(new Set((await cards()).map((r) => r[0])).size === 1, "and the cards one under another", await cards());
    await click("#save");
    await until(`!document.querySelector(".long-errors").hidden`);
    clean("the list of errors fits", await audit.reflow());
    await click(".report .afw-ui-date-button");
    await until(`!!document.querySelector(".report .afw-ui-date-popup:popover-open")`);
    const sheet = [await box(".report .afw-ui-date-presets"), await box(".report .afw-ui-calendar"), await box(".report .afw-ui-date-popup")];
    check(sheet[0].bottom <= sheet[1].top + 1 && sheet[2].left >= 0 && sheet[2].right <= 320 && sheet[2].width < 310, "presets are above the calendar, inside the screen", sheet);
    clean("which fits", await audit.reflow());
    clean("and passes", await audit());
    await page();
    await js(`(document.documentElement.dir = "rtl", 0)`);
    const turned = [await box(".who h2"), await box(".who .afw-ui-form-section-fields"), await box(".ada .afw-ui-list-icon"), await box("#remove")];
    check(turned[1].right < turned[0].left && turned[2].left > turned[3].right, "right to left all of it is turned round", turned);
    await js(`(document.documentElement.dir = "", 0)`);
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  console.log("\n▶ accessibility (axe-core: WCAG 2.2 A and AA, light and dark)");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  for (const path of ["/", "/forms/", "/numbers/", "/picker/", "/upload/", "/dates/", "/confirm/", "/toggles/", "/dialogs/", "/details/", "/form/", "/texts/", "/steps/", "/tree/", "/extras/", "/rail/", "/navbar/", "/panels/", "/virtual/", "/longtable/", "/more/", "/fields/", "/essentials/", "/sections/", "/options/", "/commands/", "/tabs/", "/clock/", "/menu/", "/status/", "/data/", "/shell/", "/responsive/"]) {
    await viewport(1100);
    await load({ path });
    clean(`${path} passes`, await audit());
    clean(`${path} fits a 320px screen`, await audit.reflow());
    clean(`${path} passes at 320px`, await audit());
    // Other machines have other fonts: targets must not owe their size to this one's line height.
    await js(`document.head.appendChild(document.createElement("style")).textContent = "body, body :not([class^=afw-ui]):not(button):not(input) { line-height: 1 }"`);
    clean(`${path} has big enough targets in a tight font`, (await audit()).filter((p) => p.includes("target-size")));
  }
  const auditOpen = async (path, width, trigger, open, label) => {
    await viewport(width);
    await load({ path });
    await click(trigger);
    check(await until(open), `${label} opens`);
    clean(`${label} passes`, await audit());
  };
  await auditOpen("/", 1100, ".afw-ui-dialog-trigger", `document.querySelector("dialog.afw-ui-dialog").matches(":modal")`, "the dialog");
  await auditOpen("/dialogs/", 1100, "#form", `document.querySelector(".form").matches(":modal")`, "a form in a dialog");
  await auditOpen("/dialogs/", 320, "#long", `document.querySelector(".long").matches(":modal")`, "a long dialog on a phone");
  await auditOpen("/toggles/", 1100, "#looks .afw-ui-dialog-trigger", `document.querySelector(".edit").matches(":modal")`, "a dialog with styled buttons");
  await auditOpen("/confirm/", 1100, "#danger", askingFor("Delete this project?"), "a question");
  await auditOpen("/confirm/", 320, "#slow", askingFor("Delete this project?"), "a question on a phone");
  await click(".afw-ui-confirm-accept");
  check(await until(`!!document.querySelector(".afw-ui-confirm-error").textContent`), "its action fails");
  clean("its error passes", await audit());
  clean("and fits the phone", await audit.reflow());
  await auditOpen("/", 1100, ".afw-ui-menu-trigger", `document.querySelector(".afw-ui-menu").matches(":popover-open")`, "the menu");
  await auditOpen("/menu/", 1100, ".afw-ui-menu-trigger", rootShown, "the menu with submenus");
  await click(`[data-name="export"]`);
  check(await until(shown("export-menu")), "its submenu opens");
  clean("the submenu passes", await audit());
  await auditOpen("/more/", 1100, '[data-name="file"]', `!!document.querySelector("#bar .afw-ui-menu:popover-open")`, "a menu of the menu bar");
  await auditOpen("/more/", 1100, "#nav button", `!!document.querySelector("#nav .afw-ui-navbar-sub:popover-open")`, "the navigation menu");
  await auditOpen("/more/", 320, "#nav button", `!!document.querySelector("#nav .afw-ui-navbar-sub:popover-open")`, "the navigation menu on a phone");
  clean("it fits the phone", await audit.reflow());
  await auditOpen("/more/", 1100, "#pick", `getComputedStyle(document.querySelector("#picked")).display !== "none"`, "the floating bar");
  await auditOpen("/fields/", 1100, "#form .afw-ui-date-button", `!!document.querySelector(".afw-ui-time-list")`, "the list of times");
  await auditOpen("/options/", 1100, ".one", `!!document.querySelector(".afw-ui-combobox-popup:popover-open")`, "a list with groups and icons");
  await press("ArrowDown");
  clean("its marked option passes", await audit());
  await load({ path: "/options/" });
  await js(`document.querySelector('[data-name="file"]').focus()`);
  await press("Enter");
  await press("ArrowDown");
  check(await until(`!!document.activeElement.querySelector(".afw-ui-item-note")`), "the focus is on an item with a second line");
  clean("which passes", await audit());
  await auditOpen("/options/", 320, '[data-name="file"]', `!!document.querySelector(".afw-ui-menu:popover-open")`, "a menu with icons and shortcuts on a phone");
  clean("it fits the phone", await audit.reflow());
  await auditOpen("/commands/", 1100, '[data-name="open"]', `!!document.querySelector(".afw-ui-command:modal")`, "the command palette");
  await auditOpen("/commands/", 320, '[data-name="open"]', `!!document.querySelector(".afw-ui-command:modal")`, "the command palette on a phone");
  clean("it fits the phone", await audit.reflow());
  await auditOpen("/commands/", 1100, "#splits .afw-ui-split-arrow", `!!document.querySelector("#splits .afw-ui-menu:popover-open")`, "a split button's menu");
  const picking = `!!document.querySelector(".afw-ui-date-popup:popover-open .afw-ui-datetime")`;
  await auditOpen("/tabs/", 1100, "#form .afw-ui-date-button", picking, "the calendar with times");
  await auditOpen("/tabs/", 320, "#form .afw-ui-date-button", picking, "the calendar with times on a phone");
  clean("it fits the phone", await audit.reflow());
  await auditOpen("/extras/", 1100, '[data-pop="bottom-start"]', `document.querySelector(".pop-bottom-start").matches(":popover-open")`, "a popover with an arrow");
  await auditOpen("/extras/", 320, "#trail button", `document.querySelector("#trail .afw-ui-popover").matches(":popover-open")`, "the pages a trail left out");
  await auditOpen("/", 1100, ".afw-ui-popover-trigger", `document.querySelector(".afw-ui-popover").matches(":popover-open")`, "the popover");
  await auditOpen("/", 1100, "#first", `document.querySelector(".afw-ui-toaster")?.matches(":popover-open")`, "a toast");
  await auditOpen("/shell/", 390, ".afw-ui-shell-menu-button", `document.querySelector(".afw-ui-shell-sidebar").matches(":popover-open")`, "the drawer");
  await auditOpen("/data/", 1100, ".afw-ui-table-columns", `!!document.querySelector(".afw-ui-popover:popover-open")`, "the column menu");
  await auditOpen("/data/", 1100, "#own thead th .afw-ui-table-resize", `document.querySelectorAll("#own .afw-ui-table-steps button").length === 2`, "a column's step buttons");
  await auditOpen("/status/", 390, '[data-drawer="end"]', `document.querySelector('.afw-ui-drawer[data-side="end"]').matches(":modal")`, "a side drawer");
  await auditOpen("/picker/", 1100, "#picker .afw-ui-multiselect-input", `!!document.querySelector(".afw-ui-combobox-popup:popover-open")`, "the multi-select list");
  await auditOpen("/dates/", 1100, "#when .afw-ui-date-button", `!!document.querySelector(".afw-ui-date-popup:popover-open")`, "the calendar");
  await auditOpen("/dates/", 1100, "#when [data-range] .afw-ui-date-button", `document.querySelectorAll(".afw-ui-date-popup:popover-open table").length === 2`, "the range calendar");
  await auditOpen("/dates/", 320, "#when [data-range] .afw-ui-date-button", `document.querySelectorAll(".afw-ui-date-popup:popover-open table").length === 1`, "the range calendar on a phone");
  clean("it fits the phone", await audit.reflow());
  await auditOpen("/forms/", 1100, "#fail", `!!document.querySelector(".afw-ui-field-error")`, "a field error");

  {
    console.log("\n▶ search, copy, counts, dialog sizes, toasts that change");
    const state = () => js(`document.querySelector("#state").textContent`);
    const page = () => load({ path: "/essentials/" });
    const box = (s) => js(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`);
    const write = (text) => cdp.send("Input.insertText", { text });
    await viewport(1000);
    await page();
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the server's markup is kept, nothing logged", await js(`[window.__removed, window.__errors]`));

    const plain = await box("input.boats");
    await click("input.boats");
    await write("ma");
    await write("r");
    check((await state()) === "mar||0", "typing is reported at once, the search waits", await state());
    check(await until(`document.querySelector("#state").textContent === "mar|mar|0"`), "and runs once when it stops", await state());
    await js(`window.setBusy(true)`);
    check((await js(`!!document.querySelector(".afw-ui-search .afw-ui-spinner")`)) && (await box("input.boats")).left === plain.left, "the spinner takes the icon's place, moving nothing");
    await js(`window.setBusy(false)`);
    await press("Escape");
    check((await state()) === "|mar+(all)|0", "Esc empties it and searches at once", await state());
    await write("se");
    await press("Enter");
    check((await state()) === "se|mar+(all)+se|0", "so does Enter", await state());
    await click(".afw-ui-search .afw-ui-combobox-clear");
    check((await state()) === "|mar+(all)+se+(all)|0" && (await js(`document.activeElement.classList.contains("boats")`)), "the clear button too, and the focus stays in the field", await state());
    await js(`window.setQuery("Selkie")`);
    check(await until(`document.querySelector("input.boats").value === "Selkie" && !document.querySelector(".afw-ui-search .afw-ui-combobox-clear").hidden`), "a new value from the app shows");

    const count = (of) => js(`document.querySelector(".${of}").parentElement.querySelector(".afw-ui-count")?.firstElementChild.textContent`);
    check((await count("bio")) === "14 / 40" && (await count("sign")) === "0 / 8", "counts say what is written", [await count("bio"), await count("sign")]);
    const [area, tally, hint] = [await box(".bio"), await box("textarea.bio + * .afw-ui-count, .bio ~ * .afw-ui-count"), await js(`(() => { const r = [...document.querySelectorAll(".afw-ui-field-description")].at(-1).getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.bottom }; })()`)];
    check(Math.abs(tally.right - area.right) < 1 && tally.top >= area.bottom && Math.abs(tally.top - hint.top) < 2 && Math.abs(hint.left - area.left) < 1, "under the control's end, level with the description", [area, tally, hint]);
    const inside = await js(`(() => { const g = document.querySelector(".link").closest(".afw-ui-input-group"), a = g.getBoundingClientRect(), b = g.querySelector(".afw-ui-count").getBoundingClientRect(); return { in: b.right <= a.right && b.left > a.left && b.top >= a.top && b.bottom <= a.bottom, tall: a.height }; })()`);
    check(inside.in && inside.tall < 50, "or inside the frame of an input group", inside);
    await click(".sign");
    await write("MRLN2026X");
    check((await js(`document.querySelector(".sign").value`)) === "MRLN2026" && (await count("sign")) === "8 / 8", "maxlength stops the typing", await count("sign"));
    await click(".bio");
    await write(" And comes back with the evening tide.");
    check((await js(`document.querySelector(".bio").getAttribute("aria-describedby").split(" ").length`)) === 2 && (await js(`!!document.querySelector(".afw-ui-count[data-over]")`)), "a number lets people go over, and says so", await count("bio"));
    clean("the page with a field over its limit passes", await audit());
    await click("#reset");
    check(await until(`document.querySelector(".sign").parentElement.querySelector(".afw-ui-count").firstElementChild.textContent === "0 / 8"`), "a form's reset sets them back", await count("sign"));

    await cdp.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"], origin });
    const width = (await box(".copy-words")).width;
    check((await js(`document.querySelector(".copy-icon").getAttribute("aria-label")`)) === "Copy the booking code" && (await box(".copy-icon")).width < 50, "a copy button is an icon with a name");
    for (const [button, text] of [["copy-icon", "AFW-2026"], ["copy-words", "https://example.com/crew"]]) {
      await click(`.${button}`);
      check(await until(`document.querySelector(".${button}").closest(".afw-ui-copy").dataset.state === "copied"`), `${button} copies`);
      check((await js(`navigator.clipboard.readText()`)) === text, "the right text", await js(`navigator.clipboard.readText()`));
      const [tip, at] = await js(`(() => { const c = document.querySelector(".${button}").closest(".afw-ui-copy"); return [c.querySelector(".afw-ui-copy-tip"), c.querySelector("button")].map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: e.textContent }; }); })()`);
      check(tip.text === "Copied" && tip.bottom <= at.top && Math.abs((tip.left + tip.right) / 2 - (at.left + at.right) / 2) < 2, "and says so above the button", [tip, at]);
    }
    check((await box(".copy-words")).width === width, "the button keeps its width");
    clean("the message passes", await audit());
    check(await until(`!document.querySelector(".afw-ui-copy[data-state]") && !document.querySelector(".afw-ui-copy-tip:popover-open")`, 4000), "it goes again");
    await js(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined })`);
    await click(".copy-icon");
    check(await until(`document.querySelector(".afw-ui-copy[data-state=failed] .afw-ui-copy-tip")?.textContent === "Couldn't copy"`), "a browser that refuses is shown too");

    await page();
    await click("#delete");
    check(await until(`!!document.querySelector(".afw-ui-toast-action")`), "a toast with an action");
    clean("passes", await audit());
    await click(".afw-ui-toast-action");
    check((await state()) === "||1" && (await until(`!document.querySelector(".afw-ui-toast:not([data-leaving])")`)), "runs it once and closes", await state());
    await click("#save");
    check(await until(`!!document.querySelector(".afw-ui-toast[data-loading] .afw-ui-spinner")`), "work shows a toast with a spinner");
    await js(`(window.__toast = document.querySelector(".afw-ui-toast[data-loading]"), 0)`);
    clean("passes", await audit());
    await js(`window.settle("resolve", 4)`);
    check(await until(`window.__toast.isConnected && window.__toast.querySelector(".afw-ui-toast-body").textContent === "CrewSaved 4 people." && window.__toast.dataset.tone === "success"`), "which then says how it ended, in its place");
    await click("#save");
    await until(`!!document.querySelector(".afw-ui-toast[data-loading]")`);
    await js(`window.settle("reject", new Error("the harbour is offline"))`);
    check(await until(`[...document.querySelectorAll(".afw-ui-toast[data-tone=danger]")].some((t) => t.textContent.includes("Not saved: the harbour is offline"))`), "or what went wrong");

    for (const [w, h] of [[1000, 800], [320, 600]]) {
      await viewport(w, h);
      await page();
      const sizes = {};
      for (const size of ["sm", "md", "lg", "full"]) {
        await js(`document.querySelector(".open-${size}").click()`);
        await until(`!!document.querySelector(".dialog-${size}[open]")`);
        await sleep(250);
        const r = await box(`.dialog-${size}`);
        sizes[size] = r;
        if (size === "full") check(r.left === 0 && r.top === 0 && r.width === w && r.height === h, `${w}px: full fills the window`, r);
        else check(Math.abs(r.left - (w - r.right)) < 1.5 && r.left >= 15, `${w}px: ${size} is centered, off the edges`, r);
        if (size === "full" || w === 320) clean(`${size} passes`, await audit());
        await press("Escape");
        await until(`!document.querySelector(".dialog-${size}[open]")`);
      }
      if (w === 1000) check(sizes.sm.width < sizes.md.width && sizes.md.width < sizes.lg.width && sizes.lg.width < 1000, "each wider than the one before", sizes);
    }
    clean("the page fits a phone", await audit.reflow());
    await click("#delete");
    await until(`!!document.querySelector(".afw-ui-toast-action")`);
    clean("with a toast too", await audit.reflow());
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));
  }

  {
    console.log("\n▶ without the theme: Tailwind classes only");
    const open = async (width) => {
      await viewport(width);
      await cdp.send("Page.navigate", { url: `${ownOrigin}/` });
      await until("window.__afwDeskReady", 8000);
      await sleep(150);
    };
    const box = (s) => js(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`);
    const style = (s, p) => js(`getComputedStyle(document.querySelector(${JSON.stringify(s)})).getPropertyValue("${p}")`);
    const passes = async (label) => clean(`${label} passes`, await audit({ themes: ["light"] }));
    await open(1100);
    check((await js(`window.__removed.length + window.__errors.length`)) === 0, "the server's markup is kept, nothing logged", await js(`[window.__removed, window.__errors]`));
    check((await js(`[...document.styleSheets].flatMap((s) => [...s.cssRules]).every((r) => !r.cssText.includes("--afw-ui-accent"))`)), "the theme is not there");
    const [tide, desk] = await js(`["#tide", ".afw-ui-menu-trigger"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top }; })`);
    check(tide.top === desk.top && desk.left - tide.right === 12, "components lay out as themselves in a flex row", [tide, desk]);
    await passes("the page");

    await click("[role=combobox]");
    check(await until(`!!document.querySelector(".afw-ui-combobox-popup:popover-open")`), "the list opens");
    const [field, popup] = [await box("[role=combobox]"), await box(".afw-ui-combobox-popup")];
    check(Math.abs(popup.left - field.left) < 1 && popup.top >= field.bottom && Math.abs(popup.width - field.width) < 1, "under its field, as wide", [field, popup]);
    await press("ArrowDown");
    check((await style("[role=option][data-active]", "background-color")) !== (await style("[role=option]:not([data-active])", "background-color")), "a class for data-active marks the row the arrows are on");
    await passes("the list");
    await press("Escape");

    await click(".afw-ui-date-button");
    check(await until(`!!document.querySelector(".afw-ui-date-popup:popover-open")`), "the calendar opens");
    const month = await box(".afw-ui-date-popup");
    check(month.width > 240 && month.width < 340, "at its own size", month);
    await passes("the calendar");
    await press("Escape");

    check((await style("[role=menu]", "display")) !== "none" && (await style(".afw-ui-menu", "display")) === "none", "a closed menu is closed");
    await click(".afw-ui-menu-trigger");
    check(await until(`!!document.querySelector(".afw-ui-menu:popover-open")`), "and opens");
    await passes("the menu");
    await press("Escape");

    check((await style(".afw-ui-dialog", "display")) === "none", "a closed dialog stays closed with a flex class");
    await click(".afw-ui-dialog-trigger");
    check(await until(`!!document.querySelector(".afw-ui-dialog[open]")`), "it opens");
    const modal = await box(".afw-ui-dialog[open]");
    check(Math.abs(modal.left - (1100 - modal.right)) < 2 && Math.abs(modal.top - (900 - modal.bottom)) < 2, "in the middle", modal);
    await passes("the dialog");
    await press("Escape");

    await click("[type=submit]");
    check(await until(`document.querySelector(".afw-ui-field-error")?.textContent === "Enter the name on the hull"`), "a field shows its error");
    await passes("the error");
    await click("form .afw-ui-input");
    await cdp.send("Input.insertText", { text: "Kittiwake" });
    await click("[type=submit]");
    check(await until(`!!document.querySelector(".afw-ui-toast")`), "a toast shows");
    const note = await box(".afw-ui-toast");
    check(1100 - note.right <= 20 && 900 - note.bottom <= 20 && (await style(".afw-ui-toast", "border-inline-start-width")) === "8px", "in its corner, with a class of its own", note);
    await passes("the toast");

    check((await box('[role=tabpanel][hidden]')).height === 0, "a hidden panel's padding leaves no gap", await box('[role=tabpanel][hidden]'));
    await click(".afw-ui-menu-trigger");
    await js(`[...document.querySelectorAll("[role=menuitem]")].at(-1).click()`);
    check(await until(`!!document.querySelector(".afw-ui-confirm[open]")`), "confirm() asks");
    await passes("the question");
    await press("Escape");
    check((await js(`window.__errors.length`)) === 0, "nothing logged", await js(`window.__errors`));

    // The classes of STYLING.md's "Motion".
    const motion = async () => {
      await cdp.send("Page.navigate", { url: `${ownOrigin}/motion/` });
      await until("window.__afwMotionReady", 8000);
      await sleep(150);
    };
    const watch = (press, look, frames = 24) => js(`(async () => { const seen = []; ${press}; for (let i = 0; i < ${frames}; i++) { await new Promise(requestAnimationFrame); seen.push(${look}); } return seen; })()`);
    const button = (name) => `[...document.querySelectorAll("button")].find((b) => b.textContent === "${name}").click()`;
    const fade = (s, pseudo) => `(() => { const e = document.querySelector("${s}"); return e && getComputedStyle(e).display !== "none" ? Number(getComputedStyle(e${pseudo ? `, "${pseudo}"` : ""}).opacity) : null; })()`;
    const height = (e) => `Math.round((${e}).getBoundingClientRect().height)`;
    const between = (seen) => seen.filter((v) => v > 0 && v < 1).length > 2;
    const moves = (seen) => new Set(seen).size > 3;
    const MOVES = [
      ["a menu", button("Menu"), `document.querySelector(".afw-ui-menu").hidePopover()`, fade(".afw-ui-menu"), between, (v) => v === 1, (v) => v === null],
      ["a dialog", button("Dialog"), button("Close"), fade(".afw-ui-dialog"), between, (v) => v === 1, (v) => v === null],
      ["its backdrop", button("Dialog"), button("Close"), fade(".afw-ui-dialog", "::backdrop"), between, (v) => v === 1, (v) => v === null],
      ["an accordion", `document.querySelector("#faq summary").click()`, `document.querySelector("#faq summary").click()`, height(`document.querySelector("#faq details")`), moves, (v) => v > 60, (v) => v < 30],
      ["a collapsible", button("More"), button("More"), height(`document.querySelector("#fold .afw-ui-collapsible-content")`), moves, (v) => v > 60, (v) => v === 0],
      ["a toast", button("Toast"), `document.querySelector(".afw-ui-toast-close").click()`, fade(".afw-ui-toast"), between, (v) => v === 1, (v) => v === null],
    ];
    await motion();
    for (const [name, enter, leave, look, moving, shown, gone] of MOVES) {
      const [opened, closed] = [await watch(enter, look), await watch(leave, look)];
      check(moving(opened) && shown(opened.at(-1)), `classes alone animate ${name} opening`, opened);
      check(moving(closed) && gone(closed.at(-1)), "and closing", closed);
    }
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await motion();
    const still = [];
    for (const [name, enter, leave, look, moving, shown, gone] of MOVES) {
      const [opened, closed] = [await watch(enter, look, 8), await watch(leave, look, 8)];
      if (moving(opened) || moving(closed) || !shown(opened.at(-1)) || !gone(closed.at(-1))) still.push([name, opened, closed]);
    }
    check(!still.length, "nothing moves for people who ask for less motion", still);
    await cdp.send("Emulation.setEmulatedMedia", { features: [] });
    check((await js(`window.__errors?.length ?? 0`)) === 0, "nothing logged there", await js(`window.__errors`));

    await open(320);
    clean("it fits a phone", await audit.reflow());
    await click(".afw-ui-date-button");
    await until(`!!document.querySelector(".afw-ui-date-popup:popover-open")`);
    clean("so does the calendar", await audit.reflow());
  }
} catch (error) {
  failures.push(String(error?.stack ?? error));
  console.log(`    ✗ ${error?.stack ?? error}`);
} finally {
  cdp.close();
  await chrome.kill();
  await server.shutdown?.();
  await ownServer.shutdown?.();
}

console.log(`\n${failures.length ? "✗" : "✓"} afw-ui browser suite: ${passed} passed, ${failures.length} failed`);
exit(failures.length ? 1 : 0);
