import { expect, test } from "@opentf/afw-test/test";
import { cleanup, render, userEvent, waitFor, within } from "@opentf/afw-test";
import { hydrate } from "@opentf/afw-test/hydrate";

import Board from "../fixtures/hydrate/Board.jsx";
import Broken, { Parent } from "../fixtures/hydrate/Broken.jsx";
import Card from "../fixtures/hydrate/Card.jsx";
import Handlers from "../fixtures/hydrate/Handlers.jsx";
import Helpers from "../fixtures/hydrate/Helpers.jsx";
import * as layout from "../fixtures/hydrate/layout.jsx";
import Mismatch, { Nested, reset } from "../fixtures/hydrate/Mismatch.jsx";
import Positions from "../fixtures/hydrate/Positions.jsx";
import * as page from "../fixtures/hydrate/page.jsx";
import Waiting from "../fixtures/hydrate/Waiting.jsx";

const rows = [{ id: 1, name: "ada" }, { id: 2, name: "bob" }];

test("adopts nested components, slots, lists, context and ids, then runs live", async () => {
  const picked = [];
  const ui = hydrate(Board, { rows, theme: "dark", onPick: (row) => picked.push(row) });
  // The server's half: rendered before any browser code ran.
  expect(ui.serverHTML).toContain("static");
  expect(ui.serverHTML).toContain("dark row");
  expect(ui.serverHTML).toContain("<em>new</em>");

  expect(ui.getByText("live")).toBeTruthy();
  expect(ui.getAllByRole("listitem").length).toBe(2);
  expect(ui.getAllByText("dark row").length).toBe(2);
  const ada = ui.getByLabelText("ADA");
  expect(ui.serverHTML).toContain(`id="${ada.id}"`);

  const user = userEvent.setup();
  await user.type(ada, "!");
  await user.click(ui.getByRole("button", { name: "pick bob" }));
  expect(picked).toEqual([rows[1]]);
  expect(ui.container.querySelector("output").textContent).toBe("bob");
  await user.click(ui.getByRole("button", { name: "add" }));
  expect(ui.getByLabelText("ZED")).toBeTruthy();
  expect(ui.getByLabelText("ADA") === ada).toBe(true);
  expect(ada.value).toBe("ada!");
});

test("a keyed row's index follows it, adopted or built", async () => {
  const user = userEvent.setup();
  const failures = [];
  const { error } = console;
  console.error = (...args) => failures.push(args.join(" "));
  try {
    for (const mount of [hydrate, render]) {
      const picked = [];
      const ui = mount(Positions, {
        rows: [{ id: "a", tags: ["x"] }, { id: "b", tags: ["y", "z"] }, { id: "c", tags: [] }],
        onPick: (...args) => picked.push(args.join("")),
      });
      const shown = () => ui.getAllByRole("listitem").map((li) => `${li.dataset.at} ${li.dataset.same} ${li.textContent}`);
      const press = (name) => user.click(ui.getByRole("button", { name }));
      expect(shown()).toEqual(["0 true a#0first0.0x", "1 true b#11.0y1.1z", "2 true c#2"]);
      const [a, , c] = ui.getAllByRole("listitem");

      await press("reverse");
      expect(shown()).toEqual(["0 true c#0first", "1 true b#11.0y1.1z", "2 true a#22.0x"]);
      expect(ui.getAllByRole("listitem")[0] === c).toBe(true);
      await press("a");
      await press("drop first");
      expect(shown()).toEqual(["0 true b#0first0.0y0.1z", "1 true a#11.0x"]);
      await press("prepend");
      expect(shown()).toEqual(["0 true new#0first0.0n", "1 true b#11.0y1.1z", "2 true a#22.0x"]);
      expect(ui.getAllByRole("listitem")[2] === a).toBe(true);
      await press("b");
      expect(picked).toEqual(["2a", "1b"]);
      cleanup();
    }
  } finally {
    console.error = error;
  }
  expect(failures).toEqual([]);
});

test("the same component hydrates again in one file, with other props", () => {
  const first = hydrate(Board, { rows: [], theme: "light" });
  const second = hydrate(Board, { rows, theme: "light" });
  expect(first.queryAllByRole("listitem").length).toBe(0);
  expect(second.getAllByText("light row").length).toBe(2);
  cleanup();
  expect(document.body.contains(first.container)).toBe(false);
  expect(document.body.contains(second.container)).toBe(false);
});

test("rerender updates a hydrated component and keeps its state", async () => {
  const ui = hydrate(Card, { title: "a" });
  await userEvent.setup().click(ui.getByRole("button", { name: "a" }));
  ui.rerender({ title: "b" });
  expect(ui.getByRole("button", { name: "b" })).toBeTruthy();
  expect(ui.container.querySelector("section > div").hidden).toBe(true);
});

test("render() still builds in the browser, after a hydrate() too", () => {
  hydrate(Card, { title: "a" });
  const ui = render(Card, { title: "built" });
  expect(ui.container.innerHTML).not.toContain("<!--$-->");
  expect(ui.getByRole("button", { name: "built" })).toBeTruthy();
});

test("a structural mismatch fails, at the root and in a child", () => {
  const before = document.body.children.length;
  for (const Component of [Mismatch, Nested]) {
    reset();
    expect(() => hydrate(Component)).toThrow("could not adopt the server's HTML: expected <i>");
  }
  expect(document.body.children.length).toBe(before);
});

test("a component that throws on the server fails with its name", () => {
  expect(() => hydrate(Broken)).toThrow("Broken failed to render on the server");
  expect(() => hydrate(Parent)).toThrow("Broken failed to render on the server");
  expect(hydrate(Broken, { user: { name: "ada" } }).getByText("ada")).toBeTruthy();
});

test("a resource does not load on the server; its boundary and a lazy component adopt", async () => {
  let loads = 0;
  const ui = hydrate(Waiting, { load: async () => (loads++, "loaded") });
  expect(ui.serverHTML).toContain("loading");
  expect(ui.serverHTML).toContain("none");
  await waitFor(() => expect(ui.getByText("loaded")).toBeTruthy());
  expect(loads).toBe(1);
  await waitFor(() => expect(ui.getByRole("button", { name: "lazy" })).toBeTruthy());
});

test("a page adopts inside its layouts, runs onMount once and cleans up", async () => {
  const calls = [];
  const ui = hydrate(page, { params: { id: "42" }, log: (c) => calls.push(c) }, { layouts: [layout, layout] });
  expect(calls).toEqual(["mount"]);
  expect(ui.getByRole("heading", { name: "42" })).toBeTruthy();
  const user = userEvent.setup();
  await user.click(ui.getByRole("button", { name: "count 0" }));
  expect(ui.getByRole("button", { name: "count 1" })).toBeTruthy();
  const [outer, inner] = ui.getAllByRole("button", { name: "menu" });
  await user.click(inner);
  expect(within(outer).queryByText("close")).toBeNull();
  expect(inner.textContent).toBe("close");
  // Module-level JSX, alone and in an array, renders once each; context reaches the row.
  expect(ui.getAllByText(/^(hello|first|second)$/).length).toBe(3);
  expect(ui.container.textContent).toContain("plain");
  expect(ui.getByText("dark row")).toBeTruthy();
  await user.click(ui.getByRole("button", { name: "pick ada" }));
  expect(calls).toEqual(["mount", "ada"]);
  expect(() => ui.rerender({})).toThrow("reads its props once");
  ui.unmount();
  expect(calls).toEqual(["mount", "ada", "cleanup"]);
});

test("a page's failures name the half that failed", () => {
  expect(() => hydrate(page, { log() {} })).toThrow("the page failed to render on the server");
});

test("wrong targets say what to pass", () => {
  expect(() => hydrate(page.default)).toThrow("import * as page");
  expect(() => hydrate({})).toThrow("expected a component, or a page module");
  expect(() => hydrate({ default: () => null })).toThrow('target: "test"');
  expect(() => hydrate(Card, {}, { layouts: [layout] })).toThrow("wrap a page");
  class Plain extends HTMLElement {
    static tag = "x-plain";
  }
  expect(() => hydrate(Plain)).toThrow('<x-plain> has no server renderer; compile the tests with the AFW plugin option `target: "test"`');
});

test("functions and values holding JSX are helpers, on the server and here", async () => {
  const user = userEvent.setup();
  for (const mount of [hydrate, render]) {
    const ui = mount(Helpers);
    const $ = (selector) => ui.container.querySelector(selector);
    if (mount === hydrate) expect(ui.serverHTML).toContain("Ada");
    expect($(".own .dot").dataset.color).toBe("red");
    expect($(".own").textContent.trim()).toBe("Bob");
    expect($("li .dot").dataset.color).toBe("red");
    expect($("li").textContent).toBe("Ada");
    expect($(".badge .dot").dataset.color).toBe("green");
    expect($(".cell").innerHTML.replace(/<!--.*?-->/g, "")).toBe("<i>3</i>");
    await user.click(ui.getByRole("button", { name: "more" }));
    expect($(".cell").innerHTML.replace(/<!--.*?-->/g, "")).toBe("<b>many</b>");
    cleanup();
  }
});

test("a handler that returns false does not cancel the event; a callback prop keeps its result", async () => {
  for (const mount of [hydrate, render]) {
    const seen = [];
    const ui = mount(Handlers, { seen });
    const cancelled = {};
    const watch = (e) => {
      const link = e.target.closest("a");
      if (link) cancelled[link.getAttribute("href")] = e.defaultPrevented;
      e.preventDefault(); // the test page stays
    };
    window.addEventListener("click", watch);
    for (const link of ui.container.querySelectorAll("a")) link.click();
    window.removeEventListener("click", watch);
    expect(cancelled).toEqual({ "#a": false, "#b": false, "#c": false, "#d": false, "#e": false, "#f": true });
    expect(seen.length).toBe(4);
    expect(ui.container.querySelector("a").textContent).toBe("inline false");
    ui.getByRole("button", { name: "ask" }).click();
    expect(document.title).toBe("false");
    cleanup();
  }
});
