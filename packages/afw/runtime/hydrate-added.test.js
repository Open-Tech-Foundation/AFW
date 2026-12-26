// What a list or a condition adds while the page still hydrates (from `onMount`, say) is new
// DOM. Its components must build: adopting would look for served content that isn't there.
import { describe, expect, test } from "runtime:test";
import { signal } from "../core/signals.js";
import { bindAttr, hydrateChild, hydrateList } from "./dom.js";
import { beginHydration, claimElement, cursor, endHydration, isHydrating } from "./hydrate.js";

const seen = [];
class Added extends HTMLElement {
  connectedCallback() {
    seen.push(isHydrating());
  }
}
customElements.define("x-added-late", Added);

function page(html) {
  const el = document.createElement("div");
  el.innerHTML = html;
  document.body.append(el);
  return el;
}
const build = () => document.createElement("x-added-late");

describe("added while the page hydrates", () => {
  test("a list item builds, and the page goes on hydrating", () => {
    seen.length = 0;
    const el = page("<!--[--><b>a</b><!--]-->");
    const items = signal(["a"]);
    const flags = [];
    beginHydration();
    try {
      hydrateList(cursor(el), () => items.value, (cur) => claimElement(cur, "b"), () => (flags.push(isHydrating()), build()), (item) => item);
      items.value = ["a", "new"];
      expect(isHydrating()).toBe(true);
    } finally {
      endHydration();
    }
    expect([flags, seen]).toEqual([[false], [false]]);
    expect([...el.children].map((n) => n.localName)).toEqual(["b", "x-added-late"]);
    el.remove();
  });

  test("a list that shrinks drops its adopted rows before their bindings run", () => {
    const el = page("<!--[--><b>a</b><b>b</b><!--]-->");
    const items = signal(["a", "b"]);
    const read = [];
    const adopt = (cur, item, index) => {
      const b = claimElement(cur, "b");
      bindAttr(b, "title", () => (read.push(items.value[index.value]), item.value));
      return b;
    };
    hydrateList(cursor(el), () => items.value, adopt, () => {}, (item) => item, true);
    read.length = 0;
    items.value = ["b"];
    expect(read).toEqual(["b"]);
    expect(el.children[0].title).toBe("b");
    expect(el.children.length).toBe(1);
    el.remove();
  });

  test("so does the other branch of a condition", () => {
    seen.length = 0;
    const el = page("<!--[--><b>a</b><!--]-->");
    const on = signal(true);
    beginHydration();
    try {
      hydrateChild(cursor(el), (cur) => claimElement(cur, "b"), () => (on.value ? document.createElement("b") : build()), () => (on.value ? null : null));
      on.value = false;
      expect(isHydrating()).toBe(true);
    } finally {
      endHydration();
    }
    expect(seen).toEqual([false]);
    expect([...el.children].map((n) => n.localName)).toEqual(["x-added-late"]);
    el.remove();
  });
});
