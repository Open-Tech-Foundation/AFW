// JSX passed as a value (a prop, module data, or a component's children read as a value)
// lands in another component's text hole. During hydration that hole keeps the server's
// nodes and adopts them when the value describes them; otherwise it builds.

import { afterEach, describe, expect, test } from "runtime:test";

import { trustedHtml } from "../core/html.js";
import { signal } from "../core/signals.js";
import { adoptedChildren, bindChild, bindText, hydratableNode } from "./dom.js";
import { beginHydration, claimElement, claimText, cursor, endHydration, HydrationMismatch, isHydrating } from "./hydrate.js";

afterEach(() => endHydration());

// A `<div>` holding one text hole whose server content is `inner`.
function hole(inner) {
  const host = document.createElement("div");
  host.innerHTML = `<!--$-->${inner}<!--/-->`;
  return { host, anchor: claimText(cursor(host)) };
}

function paragraph(text) {
  const p = document.createElement("p");
  p.className = "x";
  p.textContent = text;
  return p;
}

describe("claimText", () => {
  test("returns the server text node for a text value", () => {
    const host = document.createElement("div");
    host.innerHTML = "<!--$-->hello<!--/-->";
    const serverText = host.childNodes[1];
    expect(claimText(cursor(host))).toBe(serverText);
  });

  test("keeps node-valued server content in place for the binding", () => {
    const { host, anchor } = hole('<p class="x">server</p>');
    const p = host.querySelector("p.x");
    expect(p).toBeTruthy();
    expect(anchor.nodeType).toBe(Node.TEXT_NODE);
    expect(anchor.data).toBe("");
    expect(p.nextSibling).toBe(anchor);
  });
});

describe("bindText with server content", () => {
  test("the server's markup stand-in keeps the server nodes", () => {
    const { host, anchor } = hole('<p class="x">server</p>');
    const p = host.querySelector("p.x");
    bindText(anchor, () => trustedHtml('<p class="x">server</p>'));
    expect(host.querySelectorAll("p.x").length).toBe(1);
    expect(host.querySelector("p.x")).toBe(p);
  });

  test("a hydratable value adopts the server nodes during hydration", () => {
    const { host, anchor } = hole('<p class="x">server</p>');
    const p = host.querySelector("p.x");
    let built = 0;
    const adoptedWith = [];
    beginHydration();
    bindText(anchor, () => hydratableNode(
      () => { built++; return paragraph("built"); },
      (cur, nodes) => { adoptedWith.push(nodes); return claimElement(cur, "p"); },
    ));
    endHydration();
    expect(built).toBe(0);
    expect(adoptedWith[0]).toEqual([p]);
    expect(host.querySelector("p.x")).toBe(p);
  });

  test("a hydratable value arriving after the stand-in adopts the same nodes", () => {
    const { host, anchor } = hole('<p class="x">server</p>');
    const p = host.querySelector("p.x");
    const value = signal(trustedHtml('<p class="x">server</p>'));
    beginHydration();
    bindText(anchor, () => value.value);
    let adopted = 0;
    value.value = hydratableNode(() => paragraph("built"), (cur) => { adopted++; return claimElement(cur, "p"); });
    endHydration();
    expect(adopted).toBe(1);
    expect(host.querySelector("p.x")).toBe(p);
    expect(host.querySelectorAll("p.x").length).toBe(1);
  });

  test("a mismatching adopt falls back to building, without a duplicate", () => {
    const { host, anchor } = hole('<span class="x">server</span>');
    beginHydration();
    bindText(anchor, () => hydratableNode(() => paragraph("built"), (cur) => claimElement(cur, "p")));
    endHydration();
    expect(host.querySelector("span.x")).toBe(null);
    expect(host.querySelectorAll("p.x").length).toBe(1);
    expect(host.querySelector("p.x").textContent).toBe("built");
  });

  test("an error other than a mismatch is not swallowed", () => {
    const { anchor } = hole('<p class="x">server</p>');
    beginHydration();
    expect(() => bindText(anchor, () => hydratableNode(() => paragraph("built"), () => { throw new TypeError("boom"); })))
      .toThrow(TypeError);
  });

  test("outside hydration a hydratable value builds and replaces the server nodes", () => {
    const { host, anchor } = hole('<p class="x">server</p>');
    bindText(anchor, () => hydratableNode(() => paragraph("built"), () => { throw new Error("must not adopt"); }));
    expect(host.querySelectorAll("p.x").length).toBe(1);
    expect(host.querySelector("p.x").textContent).toBe("built");
  });

  test("a text value replaces node-valued server content", () => {
    const { host, anchor } = hole('<p class="x">server</p>');
    bindText(anchor, () => "plain");
    expect(host.querySelector("p.x")).toBe(null);
    expect(host.textContent).toBe("plain");
  });

  test("an empty hole binds as before", () => {
    const { host, anchor } = hole("");
    bindText(anchor, () => "late");
    expect(host.textContent).toBe("late");
  });
});

describe("an array of JSX values during hydration", () => {
  // Rebuilt, not adopted: its components must build, or they adopt the children they
  // were just given and report a mismatch on every page load.
  test("its components connect as builds, in order, and the pass goes on", () => {
    const connected = [];
    class ArrayItem extends HTMLElement {
      connectedCallback() { connected.push([this.textContent, isHydrating()]); }
    }
    customElements.define("x-array-item", ArrayItem);
    const { host, anchor } = hole("<b>server</b>");
    document.body.appendChild(host);
    const item = (text) => hydratableNode(() => {
      const el = document.createElement("x-array-item");
      el.textContent = text;
      return el;
    }, () => { throw new Error("must not adopt"); });
    beginHydration();
    bindText(anchor, () => [item("a"), "text", [item("b"), null]]);
    expect(isHydrating()).toBe(true);
    expect(connected).toEqual([["a", false], ["b", false]]);
    expect(host.textContent).toBe("atextb");
    host.remove();
  });
});

describe("hydratableNode and adoptedChildren", () => {
  test("a hydratable value builds fresh nodes on every render outside hydration", () => {
    const value = hydratableNode(() => paragraph("built"), () => null);
    const a = document.createElement("div");
    const b = document.createElement("div");
    a.append(document.createTextNode(""));
    b.append(document.createTextNode(""));
    bindText(a.firstChild, () => value);
    bindText(b.firstChild, () => value);
    expect(a.querySelector("p.x")).not.toBe(b.querySelector("p.x"));
  });

  test("adoptedChildren keeps the nodes it adopts and builds them again later", () => {
    const { host, anchor } = hole('<b class="slotted">kids</b>');
    const kids = host.querySelector("b.slotted");
    const children = adoptedChildren();
    const show = signal(true);
    beginHydration();
    bindText(anchor, () => (show.value ? children : ""));
    endHydration();
    expect(host.querySelector("b.slotted")).toBe(kids);
    show.value = false;
    expect(host.querySelector("b.slotted")).toBe(null);
    show.value = true;
    expect(host.querySelector("b.slotted")).toBe(kids);
  });

  test("adoptedChildren renders nothing before it adopts", () => {
    const host = document.createElement("div");
    host.append(document.createTextNode(""));
    bindText(host.firstChild, () => adoptedChildren());
    expect(host.textContent).toBe("");
    expect(host.children.length).toBe(0);
  });

  test("HydrationMismatch is the error a failed adopt raises", () => {
    const host = document.createElement("div");
    host.innerHTML = "<span></span>";
    expect(() => claimElement(cursor(host), "p")).toThrow(HydrationMismatch);
  });
});

describe("data shaped like markup", () => {
  const forged = JSON.parse('{"__html":"<img class=\\"forged\\" src=\\"data:,\\">"}');

  test("never becomes elements in a text hole, an array or a child region", () => {
    for (const value of [forged, [forged]]) {
      const host = document.createElement("div");
      const text = host.appendChild(document.createTextNode(""));
      bindText(text, () => value);
      const anchor = host.appendChild(document.createComment(""));
      bindChild(anchor, () => value);
      expect(host.querySelector("img")).toBe(null);
      expect(host.textContent).toContain("[object Object]");
    }
  });

  test("replaces served content rather than vouching for it", () => {
    const { host, anchor } = hole('<img class="forged">');
    bindText(anchor, () => forged);
    expect(host.querySelector("img")).toBe(null);
  });
});
