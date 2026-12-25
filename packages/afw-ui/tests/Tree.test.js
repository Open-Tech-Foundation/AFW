// TreeView's data side and its markup. Keys, focus and live changes are in the Chrome suite.
import { describe, expect, test } from "runtime:test";
import { render } from "@opentf/afw-test";
import { flatten, ticksOf, toggleTick, updateTreeItem } from "../internal/tree.js";
import { Tree } from "./fixtures/TreeDemo.jsx";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const ITEMS = [
  { id: "a", label: "a", children: [{ id: "b", label: "b", children: [{ id: "c", label: "c" }, { id: "d", label: "d", disabled: true }] }, { id: "e", label: "e" }] },
  { id: "f", label: "f", hasChildren: true },
];

describe("updateTreeItem", () => {
  test("changes one item at any depth, with values or a function, and keeps the rest", () => {
    const next = updateTreeItem(ITEMS, "c", { label: "C" });
    expect(next[0].children[0].children[0]).toEqual({ id: "c", label: "C" });
    expect(ITEMS[0].children[0].children[0].label).toBe("c");
    expect([next[1] === ITEMS[1], next[0].children[1] === ITEMS[0].children[1]]).toEqual([true, true]);
    const more = updateTreeItem(ITEMS, "b", (x) => ({ children: [...x.children, { id: "g" }] }));
    expect(more[0].children[0].children.map((x) => x.id)).toEqual(["c", "d", "g"]);
  });

  test("null removes; an unknown id gives the same list", () => {
    expect(updateTreeItem(ITEMS, "b", null)[0].children.map((x) => x.id)).toEqual(["e"]);
    expect(updateTreeItem(ITEMS, "f", null).map((x) => x.id)).toEqual(["a"]);
    expect(updateTreeItem(ITEMS, "zz", { label: "?" })).toBe(ITEMS);
  });
});

describe("rows and ticks", () => {
  test("only open folders give rows; an unchanged row stays the same object", () => {
    const rows = flatten(ITEMS, new Set(["a"]), {});
    expect(rows.map((r) => [r.id, r.level, r.at, r.of].join())).toEqual(["a,1,1,2", "b,2,1,2", "e,2,2,2", "f,1,2,2"]);
    const again = flatten(updateTreeItem(ITEMS, "e", { label: "E" }), new Set(["a"]), {}, new Map(rows.map((r) => [r.key, r])));
    expect(again.map((r, i) => r === rows[i])).toEqual([false, true, false, true]);
    const failed = flatten(ITEMS, new Set(["f"]), { f: "error" }).at(-1);
    expect([failed.failed, failed.level, failed.parent]).toEqual([true, 2, "f"]);
  });

  test("a folder is ticked, not, or mixed; a press gives leaves and leaves disabled ones", () => {
    const states = (ids) => Object.fromEntries(ticksOf(ITEMS, new Set(ids)));
    expect(states(["c"])).toEqual({ a: "mixed", b: "mixed", c: true, d: false, e: false, f: false });
    expect(states(["a"])).toEqual({ a: true, b: true, c: true, d: true, e: true, f: false });
    expect(toggleTick(ITEMS, new Set(["far"]), ITEMS[0])).toEqual(["far", "c", "e"]);
    // Out of a folder that was given by its own id: the others stay.
    expect(toggleTick(ITEMS, new Set(["a"]), ITEMS[0].children[1])).toEqual(["c", "d"]);
    // All that can be ticked is: the next press lifts it.
    expect(toggleTick(ITEMS, new Set(["c", "e"]), ITEMS[0])).toEqual([]);
    expect(toggleTick(ITEMS, new Set(), ITEMS[1])).toEqual(["f"]);
  });
});

describe("TreeView", () => {
  const row = (view, key) => [...view.container.querySelectorAll('[role="treeitem"]')].find((r) => r.dataset.key === key);

  test("keeps the open folders and the selection itself, and says where each row is", async () => {
    const seen = [];
    const view = render(Tree, { onSelectedChange: (id) => seen.push(id), onExpandedChange: (ids) => seen.push(ids) });
    await tick();
    const tree = view.container.querySelector('[role="tree"]');
    expect(tree.getAttribute("aria-label")).toBe("Things");
    expect([row(view, "i:a").getAttribute("aria-expanded"), row(view, "i:b")]).toEqual(["false", undefined]);
    row(view, "i:a").querySelector(".afw-ui-tree-arrow").click();
    await tick();
    const b = row(view, "i:b");
    expect(["aria-level", "aria-posinset", "aria-setsize", "aria-expanded"].map((a) => b.getAttribute(a))).toEqual(["2", "1", "1", null]);
    b.click();
    await tick();
    expect(b.getAttribute("aria-selected")).toBe("true");
    expect(seen).toEqual([["a"], "b"]);
  });

  test("loads a folder once, and offers to try again", async () => {
    let calls = 0;
    const view = render(Tree, { loadChildren: async () => { if (++calls === 1) throw new Error("offline"); } });
    await tick();
    row(view, "i:c").querySelector(".afw-ui-tree-arrow").click();
    await tick(10);
    const failed = row(view, "e:c");
    expect(failed.textContent).toContain("Try again");
    failed.click();
    await tick(10);
    expect([calls, row(view, "e:c")]).toEqual([2, undefined]); // resolved with nothing: not asked again
  });
});
