// End-to-end hydration test (Phase 2.0 — see docs/HYDRATION.md). Proves the two
// backends compose: the SSG backend's server HTML (with text-hole markers) is *adopted*
// by the Hydrate backend's factory — the very same nodes, no rebuild — and reactivity
// then runs live on them, driven by a real DOM event.
//
// Unlike the rest of the suite (which compiles `.jsx` fixtures through the esdev plugin), this
// drives the afwc binary directly so it can request the ssg/hydrate targets. It is
// skipped when the workspace debug build is absent (AFWC_BIN overrides the path).

import { exists } from "runtime:fs";
import { dirname, fromFileURL, join } from "runtime:path";
import { env, unmask } from "runtime:process";
import { Command } from "runtime:system";

import { describe, expect, test } from "runtime:test";

import { createContext, enterHost, exitHost } from "../core/context.js";
import { computed, effect, signal } from "../core/signals.js";
import {
  attr,
  beginHydrationCollect,
  componentId as ssgComponentId,
  ssgAttrs,
  ssgContext,
  ssgControl,
  ssgSlot,
  defineSSG,
  endHydrationCollect,
  ssgComponent,
  ssgList,
  ssgParagraph,
  ssgChildren,
  ssgHtml,
  ssgText,
} from "../server/ssg-runtime.js";
// Side effect: registers the passthrough SSG renderers (afw-internal-portal, …) into the
// ssg-runtime registry, so `ssgComponent("afw-internal-portal", …)` emits the slot markers.
import "../server/builtins.js";
import {
  __resetHydrationPayload,
  adoptedChildren,
  afterHydration,
  awaitHydrationProps,
  defineComponent,
  hydrationPropSet,
  beginHydration,
  bindAttr,
  bindChild,
  bindList,
  bindText,
  claimElement,
  claimRegionEnd,
  claimRegionStart,
  claimText,
  componentId,
  cursor,
  endHydration,
  handleError,
  HydrationMismatch,
  hydrateChild,
  hydrateHole,
  hydrateList,
  hydrateParagraph,
  hydrateSlot,
  hydratableNode,
  hydrationProps,
  restOr,
  restProps,
  isHydrating,
  runBuild,
  setHandler,
  eventHandler,
  setProp,
  skipNode,
  skipSlot,
  slotChildren,
  bindSpread,
  template,
} from "./index.js";
// Side effect: registers the real <afw-internal-portal> custom element used by the Portal test.
import "./portal.js";
import { onError, reportError, runCleanups } from "../core/errors.js";

async function findUp(name, from) {
  let dir = from;
  while (true) {
    if (await exists(join(dir, name))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
const workspace = await findUp("Cargo.toml", dirname(fromFileURL(import.meta.url)));
const AFWC = unmask(env.AFWC_BIN ?? "") || (workspace ? join(workspace, "target", "debug", "afwc") : "afwc");
const hasBin = await exists(AFWC);

// Compile `source` with afwc for `target` (ssg | hydrate), returning the emitted JS.
// `component` selects the Custom Element backend (the page backend is the default).
async function compile(source, target, component = false) {
  const args = ["build", `--target=${target}`, "--stdin"];
  if (component) args.push("--component");
  args.push(component ? "/app/Panel.tsx" : "/app/page.tsx");
  const proc = await new Command(AFWC, {
    args,
    stdin: new TextEncoder().encode(source),
    stdout: "piped",
    stderr: "piped",
    inheritEnv: true,
  }).output();
  if (!proc.success) throw new Error(`afwc ${target} failed:\n${new TextDecoder().decode(proc.stderr)}`);
  return new TextDecoder().decode(proc.stdout);
}

// Evaluate an emitted *component* module and return the named binding (the element class, or
// the `_ssg` render fn). Unlike `loadModule` this keeps the declaration addressable, so the
// test can construct and connect the element by hand — elements parsed out of `innerHTML`
// upgrade only on connect, so the adopt branch is only reachable by driving it directly.
function loadComponent(code, name, bindings) {
  const body = code
    .split("\n")
    .filter((l) => !l.startsWith("import "))
    .join("\n")
    .replace(/export class /g, "class ")
    .replace(/export function /g, "function ")
    .replace(/^export default \w+;$/gm, "");
  // Helpers every hydrate build may reference, supplied unless a test overrides them.
  // Every component brackets its connect with the host stack (`enterHost`/`exitHost`).
  // A server build renders a component's slot through `ssgSlot`.
  bindings = { hydratableNode, adoptedChildren, enterHost, exitHost, awaitHydrationProps, defineComponent, hydrationPropSet, restOr, restProps, ssgChildren, ssgHtml, ssgSlot, setHandler, eventHandler, runCleanups, ...bindings };
  const names = Object.keys(bindings);
  return new Function(...names, `${body}\n; return ${name};`)(...names.map((n) => bindings[n]));
}

// Evaluate an emitted module, injecting the runtime helpers it imports (the code uses
// bare `@opentf/afw` specifiers; we supply the real bindings), and return its exports.
// The hydrate target is a dual module — `default` (CSR build) + `hydrate` (adopt).
function loadModule(code, bindings) {
  const body = code
    .split("\n")
    .filter((l) => !l.startsWith("import "))
    .join("\n")
    .replace(/export default function\s*\(/g, "function __default(")
    .replace(/export function /g, "function ")
    // A component compiles to `export class NameElement …` (+ a bare `export default
    // NameElement;`); drop the `export` so the class registers via its own `define`.
    .replace(/export class /g, "class ")
    .replace(/^export default \w+;$/gm, "");
  // Helpers every hydrate build may reference, supplied unless a test overrides them.
  bindings = { hydratableNode, adoptedChildren, awaitHydrationProps, defineComponent, hydrationPropSet, ssgChildren, ssgHtml, ssgSlot, setHandler, eventHandler, runCleanups, ...bindings };
  const names = Object.keys(bindings);
  const ret =
    "\n; return {" +
    " default: typeof __default !== 'undefined' ? __default : undefined," +
    " hydrate: typeof hydrate !== 'undefined' ? hydrate : undefined," +
    " hydrateAt: typeof hydrateAt !== 'undefined' ? hydrateAt : undefined };";
  return new Function(...names, body + ret)(...names.map((n) => bindings[n]));
}

describe.skipIf(!hasBin)("hydration e2e (ssg → hydrate)", () => {
  // A counter so reactivity can be driven through a real DOM event on an adopted node.
  const source =
    'export default function P(){ let n=$state(3); return <div class="box"><button onclick={() => n++}>Count {n}</button></div>; }';

  test("the Hydrate factory adopts the SSG-rendered DOM and wires reactivity onto it", async () => {
    // 1. Server render (SSG) → HTML string with text-hole markers.
    const ssgFactory = loadModule(await compile(source, "ssg"), { signal, ssgText }).default;
    const html = ssgFactory();
    expect(html).toContain("<!--$-->3<!--/-->"); // value bracketed by hydration markers
    expect(html).not.toContain("onclick"); // event handler is client-only, never serialized

    // 2. Put it in the DOM as the browser would, and snapshot the server nodes.
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverDiv = container.firstChild;
    const serverButton = serverDiv.firstChild;
    const serverText = serverButton.childNodes[2]; // "Count ", <!--$-->, "3", <!--/-->
    expect(serverText.data).toBe("3");

    // 3. Hydrate over the existing container, using the dual module's `hydrate` export
    //    (its `default` is the CSR build factory used for client-side navigation).
    const mod = loadModule(await compile(source, "hydrate"), {
      signal,
      bindText,
      cursor,
      claimElement,
      claimText,
      skipNode,
    });
    expect(typeof mod.default).toBe("function"); // CSR build factory is present too
    const root = mod.hydrate(container);

    // 4. Adoption — the same server nodes were claimed; nothing was re-created.
    expect(root).toBe(serverDiv);
    expect(serverDiv.firstChild).toBe(serverButton);
    expect(container.querySelectorAll("div").length).toBe(1);
    expect(container.querySelectorAll("button").length).toBe(1);
    expect(serverText.data).toBe("3"); // no flash / reset

    // 5. Reactivity is live on the adopted DOM: clicking the server-rendered button
    //    increments the signal and updates the *same* text node in place.
    serverButton.click();
    expect(serverText.data).toBe("4");
    expect(serverButton.childNodes[2]).toBe(serverText); // identity unchanged after update
  });

  test("select and textarea values are in the server HTML, adopted, and kept as the options change", async () => {
    const view =
      'export default function P(){ let v=$state("b"); let items=$state(["a","b","c"]);' +
      ' return <div><button onclick={() => items = ["c","b","a"]}>r</button><i onclick={() => v = "c"}>set</i>' +
      '<select value={v}>{items.map(x => <option key={x} value={x}>{x}</option>)}</select>' +
      '<select value="y"><option value="x">x</option><option value="y">y</option></select>' +
      '<textarea value={v}></textarea></div>; }';
    const html = loadModule(await compile(view, "ssg"), { signal, attr, ssgText, ssgList, ssgControl }).default();
    expect(html).toContain('<option value="b" selected>');
    expect(html).toContain('<option value="y" selected>');
    expect(html).toContain("<textarea>b</textarea>");

    const container = document.createElement("div");
    container.innerHTML = html;
    const [dynamic, constant] = container.querySelectorAll("select");
    const textarea = container.querySelector("textarea");
    expect([dynamic.value, constant.value, textarea.value]).toEqual(["b", "y", "b"]);
    const mod = loadModule(await compile(view, "hydrate"), {
      signal, bindText, bindAttr, bindList, cursor, claimElement, claimText, skipNode, hydrateList, template,
    });
    mod.hydrate(container);
    expect(container.querySelector("select")).toBe(dynamic);
    expect([dynamic.value, constant.value, textarea.value]).toEqual(["b", "y", "b"]);

    container.querySelector("button").click();
    constant.replaceChildren(...["y", "x"].map((v) => Object.assign(document.createElement("option"), { value: v })).reverse());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect([...dynamic.options].map((o) => o.value)).toEqual(["c", "b", "a"]);
    expect([dynamic.value, constant.value]).toEqual(["b", "y"]);
    container.querySelector("i").click();
    expect([dynamic.value, textarea.value]).toEqual(["c", "c"]);
  });

  // Compiler-driven data hydration: a server-rendered island's props cross to the client
  // through the serialized payload as a *rich* value (an object), not a string attribute.
  // This covers the SSG side (assign `data-h`, serialize the object) and the client reader
  // (resolve a host's rich props by its id). The remaining leg — the component constructor
  // reading it *at upgrade* — is validated in the real-browser e2e, because the unit DOM
  // does not expose attributes in the constructor on upgrade (real browsers do, per the
  // Custom Elements spec), so the constructor path can't be exercised here.
  const islandSource =
    'function Badge({ meta }){ return <span class="badge">{meta.text}</span>; }' +
    ' export default function P(){ return <div><Badge meta={{ text: "hi", n: 7 }}/></div>; }';

  test("SSG serializes a rich island prop into the payload, and the reader resolves it", async () => {
    // 1. Server render, collecting the island payload as renderRoute does.
    const ssg = loadModule(await compile(islandSource, "ssg"), { signal, ssgText, ssgComponent, defineSSG });
    beginHydrationCollect();
    const html = ssg.default();
    const payload = endHydrationCollect();
    expect(html).toMatch(/<afw-badge[^>]*\bdata-h="0"/); // the host carries a hydration id
    expect(html).not.toMatch(/<afw-badge[^>]*\bmeta=/); // …but NOT the rich prop as an attribute
    expect(html).toContain("<!--$-->hi<!--/-->"); // rendered from the object's field
    // The whole object (incl. the unused `n`) is serialized — a real value, not a string.
    expect(JSON.parse(payload)).toEqual([{ meta: { text: "hi", n: 7 } }]);

    // 2. Inject the payload as the shell does, then the client reader resolves a host's
    //    rich props by its `data-h` id — the value the constructor reads at upgrade.
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const payloadScript = document.createElement("script");
    payloadScript.type = "application/json";
    payloadScript.id = "__afw_h";
    payloadScript.textContent = payload;
    document.body.appendChild(payloadScript);
    __resetHydrationPayload(); // fresh document → re-read the script

    try {
      const host = container.querySelector("[data-h]");
      expect(hydrationProps(host)).toEqual({ meta: { text: "hi", n: 7 } });
      // A host with no id (a client-created element on SPA nav) resolves to null → the
      // component falls back to attributes/defaults, as a plain CSR build does.
      expect(hydrationProps(document.createElement("afw-badge"))).toBe(null);
    } finally {
      container.remove();
      payloadScript.remove();
      __resetHydrationPayload();
    }
  });

  // Phase 2.1: a keyed list region hydrates. The server brackets it with `<!--[-->…<!--]-->`;
  // the Hydrate factory adopts each item's server node (no rebuild), then a reactive change
  // reconciles from that adopted state — kept items keep their identity, new items build.
  const listSource =
    "export default function P(){ let items=$state([1,2,3]);" +
    " return <div><button onclick={() => items = [...items, items.length+1]}>add</button>" +
    "<ul>{items.map(x => <li>item {x}</li>)}</ul></div>; }";

  test("the Hydrate factory adopts a server list region and reconciles from it with no flash", async () => {
    // 1. Server render (SSG) → the list is bracketed by region markers.
    const ssgFactory = loadModule(await compile(listSource, "ssg"), { signal, ssgText, ssgList }).default;
    const html = ssgFactory();
    expect(html).toContain("<!--[-->"); // list region opens
    expect(html).toContain("<!--]-->"); // …and closes
    expect(html).toMatch(/<li>item <!--\$-->1<!--\/--><\/li>/); // one root node per item

    // 2. Put it in the DOM and snapshot the three server <li> nodes.
    const container = document.createElement("div");
    container.innerHTML = html;
    const ul = container.querySelector("ul");
    const serverItems = Array.from(ul.querySelectorAll("li"));
    expect(serverItems.map((li) => li.textContent)).toEqual(["item 1", "item 2", "item 3"]);

    // 3. Hydrate over the existing container.
    const mod = loadModule(await compile(listSource, "hydrate"), {
      signal,
      bindText,
      bindList,
      hydrateList,
      cursor,
      claimElement,
      claimText,
      skipNode,
    });
    mod.hydrate(container);

    // 4. Adoption — the three <li> were claimed, not re-created (same identities, no flash).
    const afterHydrate = Array.from(ul.querySelectorAll("li"));
    expect(afterHydrate.length).toBe(3);
    for (let i = 0; i < 3; i++) expect(afterHydrate[i]).toBe(serverItems[i]);

    // 5. Reactivity reconciles from the adopted state: clicking "add" appends a fourth
    //    item (built via the CSR item fn), and the three adopted nodes keep their identity.
    container.querySelector("button").click();
    const afterAdd = Array.from(ul.querySelectorAll("li"));
    expect(afterAdd.length).toBe(4);
    for (let i = 0; i < 3; i++) expect(afterAdd[i]).toBe(serverItems[i]); // kept, not rebuilt
    expect(afterAdd[3].textContent).toBe("item 4"); // newly built, in order before the anchor
  });

  // A list whose item is a conditional (`x => x % 2 ? <li.odd/> : <li.even/>`) lowers each
  // item to a fragment: the server brackets it with its own region markers, the adopt walk
  // claims them, and the list then tracks the item as the range between them.
  const condListSource =
    "export default function P(){ let items=$state([1,2,3]);" +
    " return <div><button onclick={() => items = [4, 2]}>change</button>" +
    '<ul>{items.map(x => x % 2 ? <li class="odd">{x}</li> : <li class="even">{x}</li>)}</ul></div>; }';

  test("a list of conditional items adopts every server item and keeps them whole on update", async () => {
    const html = loadModule(await compile(condListSource, "ssg"), { signal, ssgText, ssgList }).default();
    const container = document.createElement("div");
    container.innerHTML = html;
    const ul = container.querySelector("ul");
    const server = [...ul.querySelectorAll("li")];
    expect(server.map((li) => li.className + li.textContent)).toEqual(["odd1", "even2", "odd3"]);

    const code = await compile(condListSource, "hydrate");
    expect(code).toContain("claimRegionStart(__ic)"); // the item's own markers are claimed
    const mod = loadModule(code, {
      signal, bindText, bindList, bindChild, hydrateList, hydrateChild, template,
      cursor, claimElement, claimText, claimRegionStart, claimRegionEnd, skipNode,
    });
    expect(typeof mod.hydrate).toBe("function"); // no fallback to a client rebuild
    mod.hydrate(container);
    const adopted = [...ul.querySelectorAll("li")];
    for (let i = 0; i < 3; i++) expect(adopted[i]).toBe(server[i]); // the server nodes, kept

    // [1, 2, 3] → [4, 2]: item 0 swaps odd → even, item 1 stays, item 2 goes — with the
    // swapped branch's new node inside the item, nothing is left behind.
    container.querySelector("button").click();
    expect([...ul.querySelectorAll("li")].map((li) => li.className + li.textContent)).toEqual(["even4", "even2"]);
    expect(ul.querySelectorAll("li")[1]).toBe(server[1]);
  });

  // Phase 2.1b: a conditional / dynamic-node region hydrates. The server brackets the
  // rendered branch with `<!--[-->…<!--]-->`; the Hydrate factory adopts that branch's
  // node (no rebuild), then a reactive change swaps to the freshly-built other branch.
  const condSource =
    "export default function P(){ let open=$state(true);" +
    " return <div><button onclick={() => open = !open}>t</button>" +
    '{open ? <p class="yes">YES</p> : <span class="no">NO</span>}</div>; }';

  test("the Hydrate factory adopts the rendered conditional branch and swaps on change", async () => {
    // 1. Server render (SSG) → the rendered branch bracketed by region markers.
    const ssgFactory = loadModule(await compile(condSource, "ssg"), { signal, ssgText }).default;
    const html = ssgFactory();
    expect(html).toContain("<!--[-->"); // region opens
    expect(html).toMatch(/<p class="yes">YES<\/p>/); // the `true` branch was rendered
    expect(html).not.toContain("NO"); // …not the other branch

    // 2. Put it in the DOM and snapshot the server <p>.
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverP = container.querySelector("p.yes");
    expect(serverP.textContent).toBe("YES");

    // 3. Hydrate over the existing container.
    const mod = loadModule(await compile(condSource, "hydrate"), {
      signal,
      bindChild,
      hydrateChild,
      template,
      cursor,
      claimElement,
      claimText,
      skipNode,
    });
    mod.hydrate(container);

    // 4. Adoption — the server <p> was claimed, not re-created (same identity, no flash).
    expect(container.querySelector("p.yes")).toBe(serverP);

    // 5. Clicking toggles the condition → the region swaps to the other branch, built via
    //    the CSR branch fn; the adopted <p> is removed and a <span> takes its place.
    container.querySelector("button").click();
    expect(container.querySelector("p.yes")).toBe(null);
    expect(container.querySelector("span.no")?.textContent).toBe("NO");

    // …and toggling back renders the first branch again (freshly built now, not adopted).
    container.querySelector("button").click();
    expect(container.querySelector("span.no")).toBe(null);
    expect(container.querySelector("p.yes")?.textContent).toBe("YES");
  });

  // Phase 2.1c: a layout chain hydrates. The compiled layout's `hydrateAt` claims its own
  // structure and hands its cursor to the page's `hydrateAt` at the `{children}` slot — one
  // cursor threading both modules, exactly as the router does. Proves the *emitted* contract.
  const layoutSource =
    'export default function Layout({ children }){ return <div class="layout"><header>H</header>{children}</div>; }';
  const innerPageSource =
    'export default function P(){ let n=$state(5); return <main><button onclick={() => n++}>c {n}</button></main>; }';

  test("a compiled layout adopts its chain — layout + page thread one cursor at the slot", async () => {
    const helpers = { signal, ssgText };
    // 1. Server-compose exactly like renderRoute: render the page, wrap in the layout.
    const pageSsg = loadModule(await compile(innerPageSource, "ssg"), helpers).default;
    const layoutSsg = loadModule(await compile(layoutSource, "ssg"), helpers).default;
    const html = layoutSsg({ children: pageSsg({}) });
    expect(html).toMatch(/<div class="layout"><header>H<\/header><!--\[-->/); // slot region opens
    expect(html).toContain("<main><button>c <!--$-->5<!--/--></button></main>"); // page inside

    // 2. Put it in the DOM; snapshot the layout + nested page server nodes.
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverLayout = container.querySelector(".layout");
    const serverMain = container.querySelector("main");
    const serverBtn = container.querySelector("button");

    // 3. Compile both to the hydrate target and thread one cursor, as the router's
    //    `hydrateRouteNode` does: the layout adopts at the container and hands its cursor to
    //    the page thunk at the slot.
    const claimBindings = {
      signal,
      bindText,
      cursor,
      claimElement,
      claimText,
      skipNode,
      claimRegionStart,
      claimRegionEnd,
    };
    const layoutMod = loadModule(await compile(layoutSource, "hydrate"), claimBindings);
    const pageMod = loadModule(await compile(innerPageSource, "hydrate"), claimBindings);
    const rootNode = layoutMod.hydrateAt(cursor(container), {
      children: (c) => pageMod.hydrateAt(c, {}),
    });

    // 4. Adoption — both layers claimed their server nodes, nothing rebuilt.
    expect(rootNode).toBe(serverLayout);
    expect(container.querySelector(".layout")).toBe(serverLayout);
    expect(container.querySelector("main")).toBe(serverMain); // nested page adopted at the slot
    expect(container.querySelectorAll("main, button").length).toBe(2); // no duplication
    expect(serverBtn.textContent).toBe("c 5");

    // 5. Reactivity is live on the adopted nested-page node.
    serverBtn.click();
    expect(serverBtn.textContent).toBe("c 6");
    expect(container.querySelector("main")).toBe(serverMain); // identity unchanged
  });

  // Phase 2.1d: a component's light-DOM `{children}` slot. The slotted content is the
  // *parent's* JSX (server-rendered inside the host at the `<!--c[-->…<!--c]-->` slot), so the
  // parent owns its reactivity: its adopt walk locates the slot via `hydrateSlot` and wires the
  // slotted node in place — order-independent of whether the component has upgraded. (The
  // component's own `skipSlot` walk is a Custom Element upgrade, validated in the browser e2e.)
  const slotSource =
    'function Card({ children }){ return <div class="card"><b>C</b>{children}</div>; }' +
    ' export default function P(){ let n=$state(0);' +
    ' return <main><Card><button class="inner" onclick={() => n++}>c {n}</button></Card></main>; }';

  test("hydrateSlot still finds an unlabeled slot marker (older-compiler skew)", async () => {
    // The markers carry the owning host's tag, but `@opentf/afw-cli` pins a compiler version,
    // so this runtime can run against server HTML built by a compiler one release behind that
    // emits bare `<!--c[-->`. A strict label comparison would make `hydrateSlot` a silent
    // no-op — every slot's reactivity dead on first paint, nothing logged. Unlabeled markers
    // must still resolve via the positional heuristic.
    const host = document.createElement("afw-card-1234abcd");
    host.innerHTML = '<div class="card"><b>C</b><!--c[--><button class="inner">hi</button><!--c]--></div>';
    let claimed = null;
    hydrateSlot(host, (cur) => {
      claimed = claimElement(cur, "button");
    });
    expect(claimed).toBe(host.querySelector("button.inner"));

    // A labeled marker for a *different* host is still ignored (no false positive).
    const other = document.createElement("afw-card-1234abcd");
    other.innerHTML = '<afw-link><a><!--c[afw-link--><span>x</span><!--c]afw-link--></a></afw-link>';
    let ran = false;
    hydrateSlot(other, () => {
      ran = true;
    });
    expect(ran).toBe(false);
  });

  test("a parent adopts a component's slotted children's reactivity (2.1d)", async () => {
    // 1. Server render: the slot is bracketed by the distinct <!--c[-->…<!--c]--> markers,
    //    with the parent's <button class="inner"> rendered inside the host.
    const ssg = loadModule(await compile(slotSource, "ssg"), {
      signal,
      ssgText,
      ssgComponent,
      defineSSG,
    }).default;
    const html = ssg({});
    expect(html).toContain("<!--c[afw-card"); // component slot opens, labeled with its tag
    expect(html).toMatch(/<button class="inner">c <!--\$-->0<!--\/--><\/button>/); // parent JSX inside

    // 2. Put it in a DETACHED container so the Card custom element does NOT upgrade — proving
    //    the parent's slot adoption stands on its own (it scans for the marker, not the class).
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverInner = container.querySelector("button.inner");
    expect(serverInner.textContent).toBe("c 0");

    // 3. Run the page's adopt walk; it claims the host and adopts the slotted button via
    //    hydrateSlot (wiring the parent's `n` onto it).
    const mod = loadModule(await compile(slotSource, "hydrate"), {
      signal,
      bindText,
      handleError,
      isHydrating,
      HydrationMismatch,
      reportError,
      cursor,
      claimElement,
      claimText,
      skipNode,
      skipSlot,
      hydrateSlot,
    });
    mod.hydrate(container);

    // 4. The slotted button was adopted in place (same node), and the parent's reactivity is
    //    live on it — clicking increments `n`, updating the same adopted text node.
    expect(container.querySelector("button.inner")).toBe(serverInner);
    serverInner.click();
    expect(serverInner.textContent).toBe("c 1");
    expect(container.querySelector("button.inner")).toBe(serverInner); // no rebuild
  });

  // Regression (esrun landing CodeTabs): a text hole `{expr}` whose value is a *JSX node*
  // stored in a data array — `{EXAMPLES.find(...).body}`. The compiler can't tell node from
  // text statically, so it emits the text path; SSG renders the node's markup inline in the
  // hole, and the client's `bindText` node arm *rebuilds* it. If hydration leaves the server
  // node in the hole, the rebuilt copy lands beside it and the example renders twice
  // ("AAAAAA"). claimText must strip the server node content so exactly one copy survives.
  const nodeHoleSource =
    'const EXAMPLES = [' +
    ' { id: "a", body: <code class="ex"><span>AAA</span></code> },' +
    ' { id: "b", body: <code class="ex"><span>BBB</span></code> } ];' +
    " export default function P(){ let sel=$state(\"a\");" +
    " return <div><div>{EXAMPLES.map((ex) => <button class=\"tab\" onclick={() => sel = ex.id}>{ex.id}</button>)}</div>" +
    " <pre>{EXAMPLES.find((ex) => ex.id === sel).body}</pre></div>; }";

  test("a node-valued text hole hydrates without duplicating the server-rendered node", async () => {
    // 1. Server render — the <pre> hole carries the selected example's node markup inline.
    const ssg = loadModule(await compile(nodeHoleSource, "ssg"), { signal, ssgText, ssgList }).default;
    const html = ssg();
    expect(html).toContain('<pre><!--$--><code class="ex"><span>AAA</span></code><!--/--></pre>');
    expect(html).not.toContain("BBB"); // only the selected example is server-rendered

    // 2. Put it in the DOM — exactly one code node before hydration.
    const container = document.createElement("div");
    container.innerHTML = html;
    const pre = container.querySelector("pre");
    expect(pre.querySelectorAll("code.ex").length).toBe(1);

    // 3. Hydrate.
    const mod = loadModule(await compile(nodeHoleSource, "hydrate"), {
      signal,
      bindText,
      bindList,
      hydrateList,
      template,
      cursor,
      claimElement,
      claimText,
      skipNode,
    });
    mod.hydrate(container);

    // 4. Regression: still exactly one <code>, showing its text once (was two → "AAAAAA").
    expect(pre.querySelectorAll("code.ex").length).toBe(1);
    expect(pre.textContent).toBe("AAA");

    // 5. Reactivity still swaps the node in place when the selection changes.
    container.querySelectorAll("button.tab")[1].click();
    expect(pre.querySelectorAll("code.ex").length).toBe(1);
    expect(pre.textContent).toBe("BBB");
  });

  // Regression (afw-docs navbar search on first paint): reactive content wrapped in
  // <Portal> was dead on first-paint hydration. Two coupled bugs: (1) the passthrough
  // built-ins' SSG omitted the <!--c[-->…<!--c]--> slot markers the compiled `hydrateSlot`
  // needs to find the children, and (2) the Portal relocated its children to <body> on
  // connect — *before* the owning component's adopt walk ran — tearing the slot out from
  // under `hydrateSlot`, so the portaled content's bindings were never wired (they only came
  // alive after a later CSR rebuild, e.g. an SPA navigation). The fix: emit the markers, and
  // defer the Portal's move until `endHydration` (afterHydration). This proves both: the
  // slotted button is adopted *in place* with live reactivity, then relocates exactly once.
  const portalSource =
    "export default function P(){ let n=$state(0);" +
    ' return <main><Portal><button class="m" onclick={() => n++}>c {n}</button></Portal></main>; }';

  test("a <Portal>'s slotted content hydrates in place before it relocates (Task 2)", async () => {
    // 1. SSG: the portal's children are bracketed by the <!--c[-->…<!--c]--> slot markers
    //    (server/builtins.js) so the compiled `hydrateSlot` walk can locate and adopt them.
    const ssg = loadModule(await compile(portalSource, "ssg"), {
      signal,
      ssgText,
      ssgComponent,
      defineSSG,
    }).default;
    const html = ssg();
    expect(html).toContain("<afw-internal-portal><!--c[afw-internal-portal-->"); // slot opens inside the host
    expect(html).toContain("<!--c]afw-internal-portal--></afw-internal-portal>"); // …and closes inside it

    // 2. Enter the first-paint pass, then connect the server DOM. The <afw-internal-portal>
    //    upgrades on connect and would relocate now — but `_hydrating` is set, so it *defers*.
    beginHydration();
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverButton = container.querySelector("button.m");
    document.body.appendChild(container); // connect → portal defers its move
    expect(serverButton.closest("afw-internal-portal")).not.toBeNull(); // still in the host

    // 3. Run the page's adopt walk while the slot is still in place; `hydrateSlot` finds the
    //    marker and wires the parent's `n` onto the server button (no rebuild).
    const mod = loadModule(await compile(portalSource, "hydrate"), {
      signal,
      bindText,
      cursor,
      claimElement,
      claimText,
      skipNode,
      hydrateSlot,
    });
    mod.hydrate(container);
    expect(container.querySelector("button.m")).toBe(serverButton); // adopted in place

    // 4. End the pass → the deferred relocation flushes: the now-live button moves to <body>,
    //    exactly once (no duplicate), carrying its wired binding.
    endHydration();
    expect(serverButton.parentNode).toBe(document.body); // relocated to the default target
    expect(document.querySelectorAll("button.m").length).toBe(1); // moved, not copied

    // 5. Reactivity is live on the adopted-then-relocated node — the search-open click works.
    serverButton.click();
    expect(serverButton.textContent).toBe("c 1");

    // Cleanup: keep the shared document clean for sibling tests.
    serverButton.remove();
    container.remove();
  });

  // Guard the deferral primitive directly: `afterHydration` queues during a pass and flushes
  // (in order) at `endHydration`; outside a pass it runs synchronously.
  test("afterHydration defers during a pass and runs synchronously outside one", async () => {
    const order = [];
    afterHydration(() => order.push("sync")); // not hydrating → immediate
    expect(order).toEqual(["sync"]);

    beginHydration();
    afterHydration(() => order.push("a"));
    afterHydration(() => order.push("b"));
    expect(order).toEqual(["sync"]); // still queued mid-pass
    endHydration();
    expect(order).toEqual(["sync", "a", "b"]); // flushed in FIFO order
  });
});

// ── Hydration construct matrix ────────────────────────────────────────────────
// Hydration correctness is combinatorial: every JSX construct emits a distinct SSG shape
// (its own markers) that the compiled adopt walk must round-trip exactly. The bugs we keep
// hitting live at *this seam* — SSG emits X, the walk expects Y — and the hand-written-HTML
// unit tests can't catch them, because they never run the real compiler for both halves.
//
// This table drives one source per construct through the real afwc for *both* targets and
// asserts the three invariants that define correct first-paint hydration:
//   (1) SSG emits the expected marker shape,
//   (2) the adopt walk rebuilds NOTHING — every server element keeps its identity and the
//       element count is unchanged (no duplication, no re-creation), and
//   (3) a reactive change *after* adopt runs live on those same adopted nodes.
//
// To grow coverage, add a row. When a hydration bug is reported, the first step is to add the
// row that reproduces it (it should go red), then fix the runtime/compiler until it goes green.
describe.skipIf(!hasBin)("hydration construct matrix (ssg → hydrate, no rebuild)", () => {
  // One binding bag covering every helper any compiled construct imports; extra params are
  // harmless (loadModule injects by name, unused ones are just ignored).
  const ALL = {
    signal,
    template,
    bindText,
    bindAttr,
    bindChild,
    bindList,
    hydrateList,
    hydrateChild,
    hydrateSlot,
    cursor,
    claimElement,
    claimText,
    claimRegionStart,
    claimRegionEnd,
    skipNode,
    skipSlot,
    ssgText,
    ssgList,
    ssgComponent,
    defineSSG,
    attr,
  };

  const elementsIn = (root) => Array.from(root.querySelectorAll("*"));

  // SSG-render `source`, mount the server HTML, snapshot every server element, then adopt.
  async function roundTrip(source) {
    const ssg = loadModule(await compile(source, "ssg"), ALL).default;
    const html = ssg();
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverEls = elementsIn(container); // detached → child components don't upgrade
    const mod = loadModule(await compile(source, "hydrate"), ALL);
    mod.hydrate(container);
    return { html, container, serverEls };
  }

  // The no-rebuild invariant: every server element still lives under the container (same node
  // object), and the adopt walk added no elements beside them (adopt reuses, never duplicates).
  function expectNoRebuild(serverEls, container) {
    for (const el of serverEls) expect(container.contains(el)).toBe(true);
    expect(elementsIn(container).length).toBe(serverEls.length);
  }

  // Each row: a source with a `.act` button whose click mutates state, then `check` asserts the
  // reactive result landed on the adopted DOM. `ssg` fragments assert the marker shape.
  const MATRIX = [
    {
      name: "text hole — updates the adopted text node in place",
      source:
        "export default function P(){ let n=$state(0);" +
        ' return <div><button class="act" onclick={() => n++}>+</button>' +
        ' <b class="probe">Count {n}</b></div>; }',
      ssg: ['<b class="probe">Count <!--$-->0<!--/--></b>'],
      check: (c) => {
        c.querySelector(".act").click();
        expect(c.querySelector(".probe").textContent).toBe("Count 1");
      },
    },
    {
      name: "two text holes in one element — both update independently",
      source:
        "export default function P(){ let a=$state(1), b=$state(2);" +
        ' return <div><button class="act" onclick={() => { a++; b++; }}>+</button>' +
        ' <p class="probe">{a} and {b}</p></div>; }',
      ssg: ['<p class="probe"><!--$-->1<!--/--> and <!--$-->2<!--/--></p>'],
      check: (c) => {
        c.querySelector(".act").click();
        expect(c.querySelector(".probe").textContent).toBe("2 and 3");
      },
    },
    {
      name: "reactive class binding — the Portal-search failure class, on the adopted element",
      source:
        "export default function P(){ let n=$state(0);" +
        ' return <div><button class="act" onclick={() => n++}>+</button>' +
        ' <b class={n > 0 ? "probe on" : "probe off"}>x</b></div>; }',
      check: (c) => {
        const probe = c.querySelector(".probe");
        expect(probe.classList.contains("off")).toBe(true); // server value adopted
        c.querySelector(".act").click();
        expect(probe.classList.contains("on")).toBe(true); // binding live on the same node
      },
    },
    {
      name: "list region — adopts server items, reconciles keeping their identity",
      source:
        "export default function P(){ let a=$state([1, 2, 3]);" +
        ' return <div><button class="act" onclick={() => a = [...a, 4]}>+</button>' +
        ' <ul class="probe">{a.map((x) => <li>{x}</li>)}</ul></div>; }',
      ssg: ["<!--[-->"], // region markers present
      check: (c) => {
        const before = Array.from(c.querySelectorAll("li"));
        expect(before.length).toBe(3);
        c.querySelector(".act").click();
        const after = Array.from(c.querySelectorAll("li"));
        expect(after.length).toBe(4); // reconciled, not rebuilt
        expect(after.slice(0, 3)).toEqual(before); // the three adopted nodes kept identity
        expect(after[3].textContent).toBe("4");
      },
    },
    {
      name: "conditional region — adopts the rendered branch, swaps on change",
      source:
        "export default function P(){ let f=$state(true);" +
        ' return <div><button class="act" onclick={() => f = !f}>t</button>' +
        ' <div class="probe">{f ? <p>Y</p> : <span>N</span>}</div></div>; }',
      ssg: ["<p>Y</p>"],
      checkHtml: (html) => expect(html).not.toContain("<span>N</span>"), // only active branch
      check: (c) => {
        const probe = c.querySelector(".probe");
        expect(probe.querySelector("p").textContent).toBe("Y");
        c.querySelector(".act").click();
        expect(probe.querySelector("p")).toBeNull();
        expect(probe.querySelector("span").textContent).toBe("N");
      },
    },
    {
      name: "component children slot — parent adopts the slotted content's reactivity",
      source:
        'function Card({ children }){ return <section class="card"><h1>C</h1>{children}</section>; }' +
        " export default function P(){ let n=$state(0);" +
        ' return <div><button class="act" onclick={() => n++}>+</button>' +
        ' <Card><b class="probe">v {n}</b></Card></div>; }',
      ssg: ["<!--c[afw-card"], // component slot markers, labeled with the owning tag
      check: (c) => {
        c.querySelector(".act").click();
        expect(c.querySelector(".probe").textContent).toBe("v 1");
      },
    },
    {
      name: "passthrough built-in (ContextProvider) slot — the built-in-marker regression",
      source:
        'import { ContextProvider } from "@opentf/afw";' +
        " export default function P(){ let n=$state(0);" +
        ' return <div><button class="act" onclick={() => n++}>+</button>' +
        ' <ContextProvider><b class="probe">c {n}</b></ContextProvider></div>; }',
      ssg: ["<afw-internal-context-provider><!--c[afw-internal-context-provider-->"], // built-in emits labeled slot markers now
      check: (c) => {
        c.querySelector(".act").click();
        expect(c.querySelector(".probe").textContent).toBe("c 1");
      },
    },
    {
      name: "nested component slots — inner slot's reactivity survives two adopt hops",
      source:
        'function Outer({ children }){ return <div class="outer">{children}</div>; }' +
        ' function Inner({ children }){ return <div class="inner">{children}</div>; }' +
        " export default function P(){ let n=$state(0);" +
        ' return <div><button class="act" onclick={() => n++}>+</button>' +
        ' <Outer><Inner><b class="probe">n {n}</b></Inner></Outer></div>; }',
      ssg: ["<!--c[afw-outer", "<!--c[afw-inner"],
      check: (c) => {
        c.querySelector(".act").click();
        expect(c.querySelector(".probe").textContent).toBe("n 1");
      },
    },
  ];

  for (const kase of MATRIX) {
    test(`construct: ${kase.name}`, async () => {
      const { html, container, serverEls } = await roundTrip(kase.source);
      for (const frag of kase.ssg || []) expect(html).toContain(frag);
      if (kase.checkHtml) kase.checkHtml(html);
      expectNoRebuild(serverEls, container);
      kase.check(container);
    });
  }

  // The DocsLayout shape that took down the docs site: a *component* whose view is a JSX-value
  // local containing a `{children}` slot, rendered through a `frame ? <shell>{body}</shell> :
  // body` dynamic node and used with `frame={false}` — so the bare `body.build()` branch is
  // the one `hydrateChild` evaluates.
  //
  // Two defects met here, both in the component's *adopt* branch (which the MATRIX above can't
  // reach — it keeps the container detached so component classes never upgrade):
  //   1. The value local's build fn re-slots the children local, but only the sibling `__build`
  //      closure declared it → `ReferenceError: __children is not defined`, killing the render.
  //   2. Declaring it isn't enough: `hydrateChild` evaluates the build template once purely to
  //      subscribe to its deps and discards the result, so a real rebuild there `appendChild`s
  //      the *live* slotted nodes into a throwaway tree — silently emptying the slot.
  const slotValueLocalSource =
    "export default function Panel(props){ const frame = props.frame === true;" +
    ' const body = <div class="b"><article class="slot">{props.children}</article></div>;' +
    ' return frame ? <div class="shell">{body}</div> : body; }';

  test("component adopt: a value local's `{children}` slot survives the subscribe-only build", async () => {
    // 1. Server-render the component body with real slotted content, then wrap it in its host
    //    tag exactly as a parent's `ssgComponent` would.
    const ssgFn = loadComponent(await compile(slotValueLocalSource, "ssg", true), "Panel_ssg", {
      signal,
      ssgText,
      defineSSG,
    });
    const inner = ssgFn({ frame: false }, '<b class="probe">HI</b>');
    expect(inner).toContain("<!--c[afw-panel"); // the slot markers the adopt walk steps over
    expect(inner).toContain('<b class="probe">HI</b>');
    expect(inner).not.toContain('class="shell"'); // unframed: the bare `body` branch

    // 2. Build the host element from the compiled class and give it the server DOM.
    const Panel = loadComponent(await compile(slotValueLocalSource, "hydrate", true), "PanelElement", {
      signal,
      bindText,
      bindChild,
      cursor,
      claimElement,
      claimText,
      skipNode,
      skipSlot,
      hydrateChild,
      hydrateHole,
      hydrationProps,
      isHydrating,
      runBuild,
      HydrationMismatch,
      reportError,
      handleError,
    });
    // Created through its tag: reading `Panel.tag` registers the element (components
    // register on first use), and only a registered element can be constructed.
    const host = document.createElement(Panel.tag);
    host.innerHTML = inner;
    const probe = host.querySelector(".probe");
    const serverBody = host.querySelector(".b");

    // 3. Connect inside the first-paint pass. The flag must be set *before* attaching: appending
    //    a defined custom element connects it synchronously, and connectedCallback is what picks
    //    adopt over build.
    const errors = [];
    const onError = (e) => errors.push(e.detail);
    window.addEventListener("afw:error", onError);
    beginHydration();
    try {
      document.body.appendChild(host);
      if (!host._mounted) host.connectedCallback();
    } finally {
      endHydration();
      window.removeEventListener("afw:error", onError);
    }

    try {
      // 4. The render completed — no `ReferenceError` swallowed by the component's error boundary.
      expect(errors).toEqual([]);
      // 5. It adopted rather than rebuilt: the server nodes kept their identity…
      expect(host.querySelector(".b")).toBe(serverBody);
      expect(host.querySelectorAll(".b").length).toBe(1);
      // …and the slotted content is still in the slot, not stolen into a discarded tree.
      expect(host.contains(probe)).toBe(true);
      expect(probe.parentNode).toBe(host.querySelector(".slot"));
    } finally {
      host.remove();
    }
  });
});

// A component that wraps its own `{children}` slot in a `<ContextProvider>` (`<Tabs>` →
// `<Tab>`) must provide to those children on the server too. The call site's children used
// to render before the component ran, outside its provider, so they read the default.
describe.skipIf(!hasBin)("server context through a component's slot", () => {
  const source =
    "const Ctx = createContext(\"default\");" +
    " function Group({ children }) { return <ContextProvider context={Ctx} value=\"provided\"><div class=\"g\">{children}</div></ContextProvider>; }" +
    " function Item() { const v = $context(Ctx); return <i>{v}</i>; }" +
    " export default function P() { return <section><Item/><Group><Item/><b>{[1, 2].length}</b></Group></section>; }";

  test("a slotted child reads the provider its parent wraps the slot in, rendering once", async () => {
    const code = (await compile(source, "ssg")).replace(/^const Ctx = createContext/m, "const Ctx = __createContext");
    let renders = 0;
    const counting = (tag, props, children) => {
      if (String(tag).startsWith("afw-item")) renders++;
      return ssgComponent(tag, props, children);
    };
    const html = loadModule(code, {
      __createContext: createContext,
      ssgComponent: counting,
      ssgContext,
      ssgSlot,
      ssgText,
      defineSSG,
    }).default();
    // Outside the group: the default. Inside its slot: the group's value.
    expect(html).toMatch(/<section><afw-item[^>]*><i><!--\$-->default<!--\/--><\/i><\/afw-item-/);
    expect(html).toMatch(/<div class="g"><!--c\[afw-group[^>]*><afw-item[^>]*><i><!--\$-->provided<!--\/-->/);
    expect(html).toContain("<b><!--$-->2<!--/--></b>"); // plain slotted markup still renders
    expect(renders).toBe(2); // each child renders once, where it is placed
  });
});

// `...rest` on the server: a headless component forwards the attributes it does not name
// (`aria-label`, `data-*`, `name`) to the element it renders. The server build used to
// skip rest props and fail soft to an empty component; the client takes the host's
// attributes, never the framework's own host markers.
describe.skipIf(!hasBin)("rest props across ssg → hydrate", () => {
  const source =
    "export default function Btn({ variant = \"plain\", children, ...rest }) {" +
    " const id = $id(); return <button id={id} data-variant={variant} {...rest}>{children}</button>; }";

  test("the server forwards unnamed props, and adoption keeps them without host markers", async () => {
    const ssgFn = loadComponent(await compile(source, "ssg", true), "Btn_ssg", {
      ssgAttrs,
      defineSSG,
      componentId: ssgComponentId,
    });
    const html = ssgComponent(
      ssgFn.tag,
      { variant: "primary", "aria-label": "Close", "data-track": "x", onclick: () => {} },
      () => "×",
    );
    expect(html).toMatch(/<button[^>]* data-variant="primary" aria-label="Close" data-track="x"><!--c\[afw-btn[^>]*-->×/);
    expect(html.match(/<button[^>]*>/)[0]).not.toContain("onclick"); // handlers stay client-only
    expect(html.match(/data-afw-uid/g).length).toBe(1); // on the host only

    const Btn = loadComponent(await compile(source, "hydrate", true), "BtnElement", {
      signal,
      bindAttr,
      bindSpread,
      effect,
      cursor,
      claimElement,
      skipNode,
      skipSlot,
      hydrationProps,
      isHydrating,
      runBuild,
      HydrationMismatch,
      reportError,
      handleError,
      componentId,
      slotChildren,
    });
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverButton = container.querySelector("button");
    const errors = [];
    const onError = (e) => errors.push(e.detail);
    window.addEventListener("afw:error", onError);
    beginHydration();
    try {
      document.body.appendChild(container);
      const host = container.querySelector(Btn.tag);
      if (!host._mounted) host.connectedCallback();
    } finally {
      endHydration();
      window.removeEventListener("afw:error", onError);
    }
    try {
      expect(errors).toEqual([]);
      const button = container.querySelector("button");
      expect(button).toBe(serverButton); // adopted
      expect(button.getAttribute("aria-label")).toBe("Close");
      expect(button.hasAttribute("data-afw-uid")).toBe(false);
      expect(button.hasAttribute("data-h")).toBe(false);
      expect(button.hasAttribute("class")).toBe(false); // the host hook stays on the host

      // A client build: the consumer's own class forwards, the host hook does not.
      const fresh = document.createElement(Btn.tag);
      fresh.setAttribute("class", "mine extra");
      fresh.setAttribute("aria-label", "Open");
      document.body.appendChild(fresh);
      try {
        const inner = fresh.querySelector("button");
        expect(inner.getAttribute("class")).toBe("mine extra");
        expect(inner.getAttribute("aria-label")).toBe("Open");
        // Moved, not copied: the host keeps only its hook.
        expect(fresh.getAttribute("class")).toBe("afw-btn");
        expect(fresh.hasAttribute("aria-label")).toBe(false);
      } finally {
        fresh.remove();
      }
    } finally {
      container.remove();
    }
  });
});

// The server keeps `...rest` props in the payload, not on the host. A component that reads
// one (`rest.id`) or rebuilds the element it spreads onto has to find them there.
describe.skipIf(!hasBin)("rest props a hydrating component reads", () => {
  let count = 0; // each compile is a component of its own: a tag is defined once
  async function hydrated(code, props, during = () => {}, children) {
    const name = `Rest${count++}`;
    const source = code.replace("function T(", `function ${name}(`);
    const ssgFn = loadComponent(await compile(source, "ssg", true), `${name}_ssg`, { attr, defineSSG, ssgAttrs, ssgControl, ssgText });
    beginHydrationCollect();
    const html = ssgComponent(ssgFn.tag, props, children);
    const payload = endHydrationCollect();
    const T = loadComponent(await compile(source, "hydrate", true), `${name}Element`, {
      signal, bindAttr, bindText, bindSpread, effect, cursor, claimElement, claimText, hydrationProps, isHydrating,
      runBuild, HydrationMismatch, reportError, handleError, slotChildren, skipSlot,
    });
    const container = document.createElement("div");
    const script = document.createElement("script");
    script.type = "application/json";
    script.id = "__afw_h";
    script.textContent = payload;
    document.body.appendChild(script);
    __resetHydrationPayload();
    container.innerHTML = html;
    const served = container.querySelector("input, select, a, b");
    const errors = [];
    const off = onError((error) => errors.push(error));
    const host = container.querySelector(T.tag);
    beginHydration();
    try {
      document.body.appendChild(container);
      if (!host._mounted) host.connectedCallback();
      during(host);
    } finally {
      endHydration();
      off?.();
      script.remove();
      __resetHydrationPayload();
    }
    return { container, host, served, errors };
  }
  const control = "export default function T({ kind, ...rest }) { return <input {...rest} id={rest.id} aria-label={rest.title} type={kind} />; }";

  test("rest.id keeps the served id, and values are the strings a client build has", async () => {
    const { container, served, errors } = await hydrated(control, { kind: "text", id: "email", name: "email", title: "Email", required: true, tabindex: 0, hidden: false });
    try {
      expect(errors).toEqual([]);
      const input = container.querySelector("input");
      expect(input).toBe(served);
      expect(input.id).toBe("email");
      expect(input.getAttribute("name")).toBe("email");
      expect(input.getAttribute("aria-label")).toBe("Email");
      expect(input.getAttribute("required")).toBe("");
      expect(input.getAttribute("tabindex")).toBe("0");
      expect(input.hasAttribute("hidden")).toBe(false);
    } finally {
      container.remove();
    }
  });

  test("a prop passed on without a value keeps the default, as on the server", async () => {
    const code = "export default function T({ label = 'Close' }) { return <b title={label}></b>; }";
    const { container, host, served, errors } = await hydrated(code, { label: null }, (el) => setProp(el, "label", null));
    try {
      expect(errors).toEqual([]);
      const b = container.querySelector("b");
      expect(b).toBe(served);
      const titles = [b.title];
      for (const value of ["Open", undefined, "", null]) {
        setProp(host, "label", value);
        titles.push(b.getAttribute("title"));
      }
      expect(titles).toEqual(["Close", "Open", "Close", "", "Close"]);
    } finally {
      container.remove();
    }
  });

  test("the parent's walk does not repeat the prop on the host", async () => {
    const { container, host } = await hydrated(control, { kind: "text", id: "nick", role: "searchbox" }, (el) => {
      setProp(el, "id", "nick");
      setProp(el, "role", "searchbox");
      setProp(el, "lang", "ta"); // not sent: the parent's all the same
    });
    try {
      expect(container.querySelectorAll("#nick").length).toBe(1);
      expect(host.hasAttribute("role")).toBe(false);
      expect(host.hasAttribute("lang")).toBe(false);
      expect(container.querySelector("#nick").lang).toBe("ta");
    } finally {
      container.remove();
    }
  });

  test("a later value reaches the served element, in its written order", async () => {
    const code = "export default function T({ kind, ...rest }) { return <a rel='own' data-kind={kind} {...rest} class={['a', rest.class]}>{rest.title}</a>; }";
    const { container, host, served, errors } = await hydrated(code, { kind: "k", title: "One", rel: "sent", class: "x", "data-kind": "sent", hidden: true });
    try {
      expect(errors).toEqual([]);
      const seen = () => [served.title, served.textContent, served.rel, served.className, served.dataset.kind, served.hidden];
      expect(seen()).toEqual(["One", "One", "sent", "a x", "sent", true]);
      setProp(host, "title", "Two");
      setProp(host, "class", ["y", { z: true }]);
      setProp(host, "hidden", false);
      setProp(host, "kind", "later");
      expect(seen()).toEqual(["Two", "Two", "sent", "a y z", "sent", false]);
      setProp(host, "rel", undefined);
      setProp(host, "data-kind", null);
      expect(seen()).toEqual(["Two", "Two", "own", "a y z", "later", false]);
      expect(container.querySelector("a")).toBe(served);
      expect(host.getAttributeNames().filter((name) => !name.startsWith("data-"))).toEqual(["class"]);
    } finally {
      container.remove();
    }
  });

  test("a select around the caller's options is adopted with its name", async () => {
    const source = "export default function T({ children, ...rest }) { return <select {...rest}>{children}</select>; }";
    const { container, served, errors } = await hydrated(source, { name: "size" }, undefined, () => '<option value="s">S</option><option value="m" selected>M</option>');
    try {
      expect(errors).toEqual([]);
      const select = container.querySelector("select");
      expect(select).toBe(served);
      expect(select.name).toBe("size");
      expect([...select.options].map((o) => o.value)).toEqual(["s", "m"]);
      expect(select.value).toBe("m");
    } finally {
      container.remove();
    }
  });

  test("JSX from a helper adopts in place", async () => {
    const source = "export default function T({ on }) { const item = (x) => x ? <a>yes</a> : <b>no</b>; return <p>{item(on)}</p>; }";
    const { container, served, errors } = await hydrated(source, { on: true });
    try {
      expect(errors).toEqual([]);
      expect(container.querySelector("a")).toBe(served);
      expect(container.querySelector("p").textContent).toBe("yes");
    } finally {
      container.remove();
    }
  });
});

test("a branch whose value is JSX from a helper claims the region's served nodes", () => {
  const region = document.createElement("div");
  region.innerHTML = "<!--[--><!--[--><b>served</b><!--]--><!--]--><i>after</i>";
  const served = region.querySelector("b");
  const show = signal(true);
  const cur = cursor(region);
  let handed;
  beginHydration();
  try {
    hydrateChild(
      cur,
      (_c, m) => (m[0] ? hydratableNode(() => document.createElement("u"), (_cur, nodes) => (handed = nodes)) : null),
      (m) => (m[0] ? hydratableNode(() => document.createElement("u"), () => []) : null),
      (m) => (m[0] ? null : null),
      [() => show.value],
    );
  } finally {
    endHydration();
  }
  expect(handed.length).toBe(3); // a nested region's markers do not end this one
  expect(region.querySelector("b")).toBe(served);
  expect(cur.node.localName).toBe("i");
  show.value = false;
  expect(region.querySelector("b")).toBe(null);
  show.value = true;
  expect(region.querySelector("u")).toBeTruthy();
});

// `$id()` (SPEC §3.6): the server stamps each host's id base as `data-afw-uid`, and the
// adopting component reads it back, so ARIA links survive hydration unchanged; a host the
// client builds later gets its own `c` base that cannot collide with a server one.
describe.skipIf(!hasBin)("$id() across ssg → hydrate → client build", () => {
  const fieldSource =
    "export default function Field({ label }) {" +
    " const inputId = $id(); const hintId = $id();" +
    " return <div><label htmlFor={inputId}>{label}</label>" +
    "<input id={inputId} aria-describedby={hintId} /><p id={hintId}>hint</p></div>; }";

  // The three ids one host links together: label→input and input→hint must agree.
  function linked(host) {
    const label = host.querySelector("label");
    const input = host.querySelector("input");
    const hint = host.querySelector("p");
    expect(label.getAttribute("for")).toBe(input.id);
    expect(input.getAttribute("aria-describedby")).toBe(hint.id);
    expect(input.id).not.toBe(hint.id);
    return { input, hint };
  }

  // Named `Field` (not the suite's usual `Panel`): the tag is per name + module, and an
  // earlier test already registered `Panel` from the same module path.
  test("server ids are stamped per host, adopted unchanged, and client builds never collide", async () => {
    // 1. Server-render two instances through `ssgComponent`, as a parent page would.
    const ssgFn = loadComponent(await compile(fieldSource, "ssg", true), "Field_ssg", {
      attr,
      ssgText,
      defineSSG,
      componentId: ssgComponentId,
    });
    const html = ssgComponent(ssgFn.tag, { label: "Name" }, "") + ssgComponent(ssgFn.tag, { label: "Email" }, "");
    const bases = [...html.matchAll(/data-afw-uid="([a-z]\d+)"/g)].map((m) => m[1]);
    expect(bases.length).toBe(2);
    expect(bases[0]).not.toBe(bases[1]); // one base per instance
    expect(html).toContain(`id="afw-${bases[0]}-0"`);
    expect(html).toContain(`id="afw-${bases[1]}-1"`);

    // 2. Adopt both during the first-paint pass. Reading `.tag` defines the element, which
    //    upgrades the connected server hosts — each takes the adopt arm.
    const Field = loadComponent(await compile(fieldSource, "hydrate", true), "FieldElement", {
      signal,
      bindText,
      bindAttr,
      cursor,
      claimElement,
      claimText,
      skipNode,
      hydrationProps,
      isHydrating,
      runBuild,
      HydrationMismatch,
      reportError,
      handleError,
      componentId,
    });
    const container = document.createElement("div");
    container.innerHTML = html;
    const serverInputs = [...container.querySelectorAll("input")];
    const serverIds = serverInputs.map((i) => i.id);
    const errors = [];
    const onError = (e) => errors.push(e.detail);
    window.addEventListener("afw:error", onError);
    beginHydration();
    try {
      document.body.appendChild(container);
      const tag = Field.tag;
      for (const host of container.querySelectorAll(tag)) if (!host._mounted) host.connectedCallback();
    } finally {
      endHydration();
      window.removeEventListener("afw:error", onError);
    }

    try {
      expect(errors).toEqual([]);
      const hosts = [...container.querySelectorAll(Field.tag)];
      expect(hosts.length).toBe(2);
      hosts.forEach((host, i) => {
        expect(host._mounted).toBe(true);
        const { input } = linked(host);
        expect(input).toBe(serverInputs[i]); // adopted, not rebuilt
        expect(input.id).toBe(serverIds[i]); // the bound id is the server's
      });

      // 3. Client builds (an SPA navigation) take fresh `c` bases.
      const fresh = [document.createElement(Field.tag), document.createElement(Field.tag)];
      for (const host of fresh) document.body.appendChild(host);
      try {
        const freshIds = fresh.map((host) => linked(host).input.id);
        for (const id of freshIds) expect(id).toMatch(/^afw-c\d+-0$/);
        expect(freshIds[0]).not.toBe(freshIds[1]);
        for (const id of freshIds) expect(serverIds).not.toContain(id);
      } finally {
        for (const host of fresh) host.remove();
      }
    } finally {
      container.remove();
    }
  });
});

// Regression (feedback): JSX returned by a callback reads the callback's parameters.
// The SSG build wrote `(item) => { __html: … }` (a block with a label, so it returned
// undefined and the server rendered nothing), and the hydrate build hoisted the JSX's
// build/adopt functions above the statement, where `item` / `error` / `reset` are
// undefined. ErrorBoundary also dropped any fallback that was not a plain DOM node.
describe.skipIf(!hasBin)("JSX returned by callbacks (ssg → hydrate)", () => {
  const tick = () => new Promise((resolve) => queueMicrotask(resolve));

  test("a local render helper server-renders its rows, and hydration adopts them", async () => {
    const source =
      "export default function P(){ const row = (item) => <li>{item.name}</li>;" +
      ' const items = [{ name: "Ada" }, { name: "Grace" }]; return <ul>{items.map(row)}</ul>; }';
    const html = loadModule(await compile(source, "ssg"), { ssgText }).default();
    expect(html).toContain("<li><!--$-->Ada<!--/--></li>");
    expect(html).toContain("<li><!--$-->Grace<!--/--></li>");

    const container = document.createElement("div");
    container.innerHTML = html;
    const serverRows = [...container.querySelectorAll("li")];
    const mod = loadModule(await compile(source, "hydrate"), { bindText, cursor, claimElement, claimText, skipNode });
    mod.hydrate(container);
    expect([...container.querySelectorAll("li")]).toEqual(serverRows); // adopted, not rebuilt
    expect(container.textContent).toBe("AdaGrace");

    // The client build (navigation) renders the rows too.
    const built = document.createElement("div");
    built.append(mod.default());
    expect([...built.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Ada", "Grace"]);
  });

  test("an ErrorBoundary's JSX fallback renders on a hydrated page, with error and reset", async () => {
    const source =
      'import { ErrorBoundary } from "@opentf/afw";\n' +
      "export default function P(){ return <main><ErrorBoundary fallback={(error, reset) =>" +
      ' <div class="fb">Oops {error.message}<button onclick={reset}>Retry</button></div>}><p>ok</p></ErrorBoundary></main>; }';
    const html = loadModule(await compile(source, "ssg"), { ssgText, ssgComponent }).default();
    expect(html).toContain("<p>ok</p>");

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    try {
      const mod = loadModule(await compile(source, "hydrate"), {
        effect, bindText, setProp, cursor, claimElement, claimText, skipNode, hydrateSlot,
      });
      mod.hydrate(container);
      const boundary = container.querySelector("afw-internal-error-boundary");
      boundary.catch(new Error("boom"));
      await tick();
      expect(boundary.querySelector("[data-afw-fallback]")).toBe(null); // not the built-in alert
      expect(boundary.querySelector(".fb").textContent).toBe("Oops boomRetry");
      let reset = 0;
      boundary.reset = () => reset++;
      boundary.querySelector(".fb button").click();
      expect(reset).toBe(1);
    } finally {
      container.remove();
    }
  });
});

// Regression (sweep): a server-rendered component upgrades and adopts as soon as its
// module loads, before the parent's hydrate pass sets its props. Functions cannot travel in
// the payload, so a callback was bound as `undefined` (the button did nothing) and a render
// prop threw mid-adoption. The payload now names them and the child waits for its parent.
describe.skipIf(!hasBin)("function props on a server-rendered component (ssg → hydrate)", () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const source =
    "function Btn({ onPress, label }) { return <button class=\"press\" onclick={onPress}>{label}</button>; }\n" +
    "function List({ items, render }) { return <div class=\"list\">{items.map((x) => render(x))}</div>; }\n" +
    "export default function P(){ let n = $state(0);" +
    ' return <main><Btn label="press" onPress={() => n++} /><p class="count">{n}</p><List items={["a", "b"]} render={(x) => <b>{x}</b>} /></main>; }';

  test("a list with functions inside is waited for, so its cells are adopted as served", async () => {
    const table =
      "function Table({ columns, row }) { return <ul>{columns.map((c) => <li>{c.cell ? c.cell(row) : row[c.key]}</li>)}</ul>; }\n" +
      "const COLUMNS = [{ key: \"name\" }, { key: \"size\", cell: (row) => `${row.size / 1000} KB` }];\n" +
      'export default function P(){ return <main><Table columns={COLUMNS} row={{ name: "a.zip", size: 88000 }} /></main>; }';
    const ssg = loadModule(await compile(table, "ssg"), { signal, ssgText, ssgComponent, ssgList, defineSSG });
    beginHydrationCollect();
    const html = ssg.default();
    const payload = endHydrationCollect();

    const container = document.createElement("div");
    const script = document.createElement("script");
    script.type = "application/json";
    script.id = "__afw_h";
    script.textContent = payload;
    document.body.append(script);
    __resetHydrationPayload();
    beginHydration();
    try {
      container.innerHTML = html;
      document.body.append(container);
      const cells = [...container.querySelectorAll("li")];
      expect(cells.map((c) => c.textContent)).toEqual(["a.zip", "88 KB"]);
      const replaced = [];
      const note = (records) => replaced.push(...records.map((r) => r.oldValue));
      const watch = new MutationObserver(note);
      watch.observe(container, { subtree: true, characterData: true, characterDataOldValue: true });
      const mod = loadModule(await compile(table, "hydrate"), {
        effect, signal, bindText, bindChild, bindList, hydrateList, setProp, cursor, claimElement, claimText, claimRegionStart, claimRegionEnd,
        skipNode, hydrateSlot, hydrateChild, isHydrating, runBuild, HydrationMismatch, reportError, handleError, hydrationProps, template, enterHost, exitHost,
      });
      mod.hydrate(container);
      endHydration();
      await tick();
      expect([...container.querySelectorAll("li")]).toEqual(cells);
      expect(cells.map((c) => c.textContent)).toEqual(["a.zip", "88 KB"]);
      note(watch.takeRecords());
      expect(replaced.filter((text) => text !== "a.zip" && text !== "88 KB")).toEqual([]); // no raw 88000
      watch.disconnect();
    } finally {
      endHydration();
      container.remove();
      script.remove();
      __resetHydrationPayload();
    }
  });

  test("a callback prop works after hydration, and a render prop renders without errors", async () => {
    const ssg = loadModule(await compile(source, "ssg"), { signal, ssgText, ssgComponent, ssgList, defineSSG });
    beginHydrationCollect();
    const html = ssg.default();
    const payload = endHydrationCollect();
    expect(JSON.parse(payload).some((p) => p.__afwFn?.includes("onPress"))).toBe(true);
    expect(html).toContain("<b><!--$-->a<!--/--></b>");

    const errors = [];
    const off = onError((e) => errors.push(e.message));
    const container = document.createElement("div");
    const script = document.createElement("script");
    script.type = "application/json";
    script.id = "__afw_h";
    script.textContent = payload;
    document.body.append(script);
    __resetHydrationPayload();
    beginHydration();
    try {
      container.innerHTML = html;
      document.body.append(container);
      const mod = loadModule(await compile(source, "hydrate"), {
        effect, signal, bindText, bindChild, setProp, cursor, claimElement, claimText, skipNode, hydrateSlot,
        isHydrating, runBuild, HydrationMismatch, reportError, handleError, hydrationProps, template, enterHost, exitHost,
      });
      const button = container.querySelector(".press");
      mod.hydrate(container);
      endHydration();
      await tick();
      expect(container.querySelector(".press")).toBe(button); // adopted, not rebuilt
      button.click();
      await tick();
      expect(container.querySelector(".count").textContent).toBe("1");
      expect(container.querySelector(".list").textContent).toBe("ab");
      expect(errors).toEqual([]);
    } finally {
      off();
      endHydration();
      container.remove();
      script.remove();
      __resetHydrationPayload();
    }
  });
});

describe("awaitHydrationProps", () => {
  // A hand-written host shaped like a compiled hydratable component.
  function host(payloadProps, declared) {
    const el = document.createElement("div");
    el.setAttribute("data-hp", JSON.stringify(payloadProps));
    hydrationProps(el); // as a compiled constructor does, before it has props
    el._props = Object.fromEntries(declared.map((name) => [name, { value: null }]));
    for (const name of declared) {
      Object.defineProperty(el, name, {
        get() { return this._props[name].value; },
        set(v) { this._props[name].value = v; if (this.__afwAwait) hydrationPropSet(this, name); },
      });
    }
    el.connects = 0;
    el.connectedCallback = function () {
      if (awaitHydrationProps(this)) return;
      this.connects++;
      this.mode = isHydrating() ? "adopt" : "build";
    };
    document.body.append(el);
    return el;
  }

  test("waits for every declared function prop, then adopts inside the pass", () => {
    beginHydration();
    try {
      const el = host({ label: "x", __afwFn: ["onSave", "onCancel"] }, ["label", "onSave", "onCancel"]);
      el.connectedCallback();
      expect(el.connects).toBe(0);
      el.onSave = () => {};
      expect(el.connects).toBe(0); // one still missing
      el.onCancel = () => {};
      expect([el.connects, el.mode]).toEqual([1, "adopt"]);
      el.remove();
    } finally {
      endHydration();
    }
  });

  test("then for its other objects, which the parent sets anew, but not for plain values", () => {
    beginHydration();
    try {
      const el = host({ rows: [1], label: "x", __afwFn: ["columns"] }, ["columns", "rows", "label"]);
      el.connectedCallback();
      el.columns = [];
      expect(el.connects).toBe(0);
      el.rows = [1];
      expect([el.connects, el.mode]).toEqual([1, "adopt"]);
      el.remove();
    } finally {
      endHydration();
    }
  });

  test("a default is not mistaken for the parent's value", () => {
    beginHydration();
    try {
      const el = host({ __afwFn: ["format"] }, ["format"]);
      el._props.format.value = () => "default";
      el.connectedCallback();
      expect(el.connects).toBe(0);
      el.format = () => "given";
      expect([el.connects, el.mode, el.format()]).toEqual([1, "adopt", "given"]);
      el.connectedCallback(); // moved within the pass: nothing to wait for again
      expect(el.connects).toBe(2);
      el.remove();
    } finally {
      endHydration();
    }
  });

  test("props set before it connects are not waited for", () => {
    beginHydration();
    try {
      const el = host({ rows: [1], __afwFn: ["onSave"] }, ["rows", "onSave"]);
      Object.assign(el, { rows: [1], onSave: () => {} });
      el.connectedCallback();
      expect([el.connects, el.mode]).toEqual([1, "adopt"]);
      el.remove();
    } finally {
      endHydration();
    }
  });

  test("constructed without its attributes, it goes by which props are still empty", () => {
    beginHydration();
    try {
      const el = host({ __afwFn: ["onSave", "onCancel"] }, ["onSave", "onCancel"]);
      delete el.__afwAwait; // its constructor saw no payload
      el.onSave = () => {};
      el.connectedCallback();
      expect(el.connects).toBe(0);
      el.onCancel = () => {};
      expect([el.connects, el.mode]).toEqual([1, "adopt"]);
      el.remove();
    } finally {
      endHydration();
    }
  });

  test("ignores undeclared function props, and a host without any adopts at once", () => {
    beginHydration();
    try {
      const el = host({ __afwFn: ["onUndeclared"] }, ["label"]);
      el.connectedCallback();
      expect([el.connects, el.mode]).toEqual([1, "adopt"]);
      el.remove();
    } finally {
      endHydration();
    }
  });

  test("a prop the parent never sets: the host builds once the pass ends", () => {
    beginHydration();
    let el;
    try {
      el = host({ __afwFn: ["onSave"] }, ["onSave"]);
      el.textContent = "server";
      el.connectedCallback();
      expect(el.connects).toBe(0);
    } finally {
      endHydration();
    }
    expect([el.connects, el.mode, el.textContent]).toEqual([1, "build", ""]); // server nodes cleared first
    el.remove();
  });

  test("outside hydration it never waits", () => {
    const el = host({ __afwFn: ["onSave"] }, ["onSave"]);
    el.connectedCallback();
    expect([el.connects, el.mode]).toEqual([1, "build"]);
    el.remove();
  });
});

// Regressions (sweep): the client build of patterns that threw or rendered nothing.
describe.skipIf(!hasBin)("client builds of JSX inside callbacks and lists", () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const render = async (source) => {
    const mod = loadModule(await compile(source, "csr"), { signal, bindText, bindAttr, bindChild, bindList, template });
    const host = document.createElement("div");
    host.append(mod.default());
    document.body.append(host);
    return host;
  };

  test("JSX returned by flatMap, Array.from, reduce and an IIFE renders", async () => {
    const host = await render(
      "export default function P(){ const xs = [1, 2]; return <div>" +
        "{xs.flatMap((x) => [<a>{x}</a>])}" +
        "{Array.from({ length: 2 }, (_, i) => <b>{i}</b>)}" +
        "{xs.reduce((acc, x) => [...acc, <i>{x * 10}</i>], [])}" +
        "{(() => { const y = 7; return <u>{y}</u>; })()}" +
        "{xs.map((x) => (x > 1 ? <s>{x}</s> : null)).filter(Boolean)}" +
        "</div>; }",
    );
    expect(host.textContent).toBe("1201102072");
    host.remove();
  });

  test("a map with a destructured item renders, and follows a keyed update", async () => {
    const host = await render(
      "export default function P(){ let xs = $state([{ id: 1, done: false }]);" +
        ' return <div><button onclick={() => (xs = [{ id: 1, done: true }, { id: 2, done: false }])}>t</button>' +
        '<ul>{xs.map(({ id, done }) => <li key={id} class={done ? "y" : "n"}>{id}:{done ? "done" : "todo"}</li>)}</ul></div>; }',
    );
    const first = host.querySelector("li");
    expect(host.querySelector("ul").textContent).toBe("1:todo");
    host.querySelector("button").click();
    await tick();
    expect(host.querySelector("ul").textContent).toBe("1:done2:todo");
    expect(host.querySelector("li")).toBe(first); // same key, same element, updated in place
    expect(first.className).toBe("y");
    host.remove();
  });

  test("a list of fragments renders, reorders and shrinks", async () => {
    const host = await render(
      'export default function P(){ let xs = $state(["a", "b", "c"]);' +
        " return <div><button onclick={() => (xs = xs.length === 3 ? [\"c\", \"a\"] : xs)}>r</button>" +
        "<dl>{xs.map((x) => <><dt>{x}</dt><dd>{x}!</dd></>)}</dl></div>; }",
    );
    const dl = host.querySelector("dl");
    expect([...dl.children].map((n) => n.textContent).join(" ")).toBe("a a! b b! c c!");
    host.querySelector("button").click();
    await tick();
    expect([...dl.children].map((n) => n.textContent).join(" ")).toBe("c c! a a!");
    host.remove();
  });
});

// `<p>{children}</p>` — a Text component (SPEC §4.5). The slot is a recoverable paragraph
// region: inline content adopts as served; a block element the caller slots in makes the
// parser split the <p>, and only that paragraph is rebuilt — around the caller's own nodes,
// markers included, so nothing the caller wired is lost.
describe.skipIf(!hasBin)("a component's slot inside a paragraph", () => {
  const source = "export default function Txt({ children }) { return <p class=\"t\">{children}</p>; }";

  async function serve(children) {
    const ssgFn = loadComponent(await compile(source, "ssg", true), "Txt_ssg", { ssgParagraph, defineSSG });
    return { html: ssgComponent(ssgFn.tag, {}, () => children), tag: ssgFn.tag };
  }

  async function hydrateHtml(html) {
    const Txt = loadComponent(await compile(source, "hydrate", true), "TxtElement", {
      cursor, claimElement, skipNode, skipSlot, hydrateParagraph, hydrationProps, isHydrating, runBuild,
      HydrationMismatch, reportError, handleError, slotChildren,
    });
    const container = document.createElement("div");
    container.innerHTML = html;
    const before = { p: container.querySelector("p"), b: container.querySelector("b, div") };
    const errors = [];
    const onErr = (e) => errors.push(e.detail);
    window.addEventListener("afw:error", onErr);
    beginHydration();
    try {
      document.body.appendChild(container);
      const host = container.querySelector(Txt.tag);
      if (!host._mounted) host.connectedCallback();
    } finally {
      endHydration();
      window.removeEventListener("afw:error", onErr);
    }
    return { container, before, errors, Txt };
  }

  test("the compiler makes it a region in a component, with no reparse warning", async () => {
    const code = await compile(source, "hydrate", true);
    expect(code).toMatch(/hydrateParagraph\(__c\d+, \(el\d+\) => \{/);
    expect(code).toMatch(/\(__slot\) => \{ if \(__slot\) children = __slot; return \w+_para0\(\); \}, "afw-txt-[0-9a-f]+"\)/);
    const { html } = await serve("hi");
    expect(html).toMatch(/^<afw-txt-[^>]+><p class="t"><!--c\[afw-txt-[0-9a-f]+-->hi<!--c\]afw-txt-[0-9a-f]+--><\/p><!--p\]--><\/afw-txt/);
  });

  test("inline content adopts as served", async () => {
    const { html } = await serve("a <b>bold</b> c");
    const { container, before, errors } = await hydrateHtml(html);
    try {
      expect(errors).toEqual([]);
      expect(container.querySelector("p")).toBe(before.p);
      expect(container.querySelector("b")).toBe(before.b);
      expect(container.querySelector("p").textContent).toBe("a bold c");
    } finally {
      container.remove();
    }
  });

  test("a slotted block splits the paragraph: one rebuild that keeps the caller's nodes", async () => {
    const { html, tag } = await serve("a <div class=\"blk\">x</div> c");
    // What an HTML5 parser builds from it (this realm's parser is strict, so the tree is
    // written out): the <div> closes the <p>, the rest follows as siblings, and the
    // orphaned </p> becomes an empty <p> before the region marker. (Chrome itself parses
    // it in the afw-ui browser suite.)
    const parsed = html
      .replace('a <div class="blk">', 'a </p><div class="blk">')
      .replace(`<!--c]${tag}--></p><!--p]-->`, `<!--c]${tag}--><p></p><!--p]-->`);
    expect(parsed).not.toBe(html);
    const { container, before, errors } = await hydrateHtml(parsed);
    try {
      expect(errors).toEqual([]);
      const host = container.querySelector(tag);
      const ps = host.querySelectorAll("p");
      expect(ps.length).toBe(1); // the parser's stray empty <p> went with the region
      expect(ps[0]).not.toBe(before.p); // rebuilt…
      expect(ps[0].querySelector(".blk")).toBe(before.b); // …around the served nodes
      expect(ps[0].textContent).toBe("a x c");
      // The slot markers moved with them, so the caller's hydrateSlot still finds its content.
      const comments = [...ps[0].childNodes].filter((n) => n.nodeType === 8).map((n) => n.data);
      expect(comments).toEqual([`c[${tag}`, `c]${tag}`]);
      expect(host.lastChild.nodeType === 8 && host.lastChild.data).toBe("p]");
    } finally {
      container.remove();
    }
  });
});

// `{keys.length ? keys.map(…) : children}` — a Kbd: the served branch is a list region, so
// its adopt returns no node. The region still owns everything it claimed (and what the list
// adds later), so a swap removes the served items instead of leaving them beside the new.
describe.skipIf(!hasBin)("a conditional whose served branch is a list", () => {
  const source =
    "export default function K({ keys, children }) { const combo = $derived(Array.isArray(keys) && keys.length > 0);" +
    " return <kbd>{combo ? keys.map((k) => <b key={k}>{k}</b>) : children}</kbd>; }";

  test("adopts the served items, grows, and swaps out cleanly", async () => {
    const ssgFn = loadComponent(await compile(source, "ssg", true), "K_ssg", { computed, ssgList, ssgText, defineSSG });
    const html = ssgComponent(ssgFn.tag, { keys: ["Ctrl", "K"] }, () => "none");
    const K = loadComponent(await compile(source, "hydrate", true), "KElement", {
      signal, computed, effect, cursor, claimElement, claimText, bindText, bindList, bindChild, hydrateList, hydrateChild,
      skipNode, skipSlot, hydrationProps, isHydrating, runBuild, HydrationMismatch, reportError, handleError, slotChildren,
    });
    const container = document.createElement("div");
    container.innerHTML = html;
    const served = [...container.querySelectorAll("b")];
    beginHydration();
    try {
      document.body.appendChild(container);
      const host = container.querySelector(K.tag);
      if (!host._mounted) host.connectedCallback();
    } finally {
      endHydration();
    }
    const host = container.querySelector(K.tag);
    try {
      expect([...container.querySelectorAll("b")]).toEqual(served); // adopted
      host.keys = ["Ctrl", "K", "Shift"];
      expect([...container.querySelectorAll("b")].map((b) => b.textContent)).toEqual(["Ctrl", "K", "Shift"]);
      host.keys = [];
      expect(container.querySelectorAll("b").length).toBe(0); // nothing served or added is left
    } finally {
      container.remove();
    }
  });
});

describe.skipIf(!hasBin)("a served conditional whose condition's result holds", () => {
  const source =
    "export default function U({ user }) { return <p>{!user ? <i>out</i> : user.name === \"\" ? <u>anon</u> : <b>{user.name}</b>}</p>; }";

  test("keeps the adopted branch, then swaps without reading the lost value", async () => {
    const ssgFn = loadComponent(await compile(source, "ssg", true), "U_ssg", { computed, ssgList, ssgText, defineSSG });
    const html = ssgComponent(ssgFn.tag, { user: { name: "Ada" } }, () => "");
    const U = loadComponent(await compile(source, "hydrate", true), "UElement", {
      signal, computed, effect, cursor, claimElement, claimText, bindText, bindList, bindChild, hydrateList, hydrateChild,
      skipNode, skipSlot, hydrationProps, isHydrating, runBuild, HydrationMismatch, reportError, handleError, slotChildren,
    });
    const container = document.createElement("div");
    container.innerHTML = html;
    const served = container.querySelector("b");
    const errors = [];
    const original = console.error;
    console.error = (...args) => errors.push(args.join(" "));
    beginHydration();
    try {
      document.body.appendChild(container);
      const host = container.querySelector(U.tag);
      if (!host._mounted) host.connectedCallback();
    } finally {
      endHydration();
    }
    const host = container.querySelector(U.tag);
    try {
      expect(container.querySelector("b")).toBe(served); // adopted
      host.user = { name: "Grace" };
      expect(container.querySelector("b")).toBe(served); // same result: kept, text updated
      expect(served.textContent).toBe("Grace");
      host.user = null;
      expect(container.querySelector("p").textContent).toBe("out");
      host.user = { name: "" };
      expect(container.querySelector("p").textContent).toBe("anon");
      expect(errors).toEqual([]);
    } finally {
      console.error = original;
      container.remove();
    }
  });
});

describe.skipIf(!hasBin)("a component a build uses first, while the page hydrates", () => {
  const source = 'export default function Mark(){ return <button type="button">x</button>; }';

  test("its served hosts adopt, and the built one builds", async () => {
    const ssgFn = loadComponent(await compile(source, "ssg", true), "Mark_ssg", { defineSSG });
    const Mark = loadComponent(await compile(source, "hydrate", true), "MarkElement", {
      signal, template, cursor, claimElement, skipNode, hydrationProps, isHydrating, runBuild, HydrationMismatch, reportError, handleError,
    });
    const container = document.createElement("div");
    container.innerHTML = ssgComponent(ssgFn.tag, {}, () => "");
    document.body.appendChild(container);
    const served = container.querySelector("button");
    let built;
    beginHydration();
    try {
      runBuild(() => {
        built = document.createElement(Mark.tag); // the first read of the tag registers it
        document.body.appendChild(built);
        expect(isHydrating()).toBe(false);
      });
      expect(isHydrating()).toBe(true);
    } finally {
      endHydration();
    }
    expect([...container.querySelectorAll("button")]).toEqual([served]);
    expect(built.querySelectorAll("button").length).toBe(1);
    container.remove();
    built.remove();
  });
});
