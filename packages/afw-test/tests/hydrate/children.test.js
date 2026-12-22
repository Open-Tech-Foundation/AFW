// `children` used as a value in a layout, on the server and adopted in the browser.
import { expect, test } from "@opentf/afw-test/test";
import { hydrate } from "@opentf/afw-test/hydrate";

import Host from "../fixtures/children/Panel.jsx";
import * as and from "../fixtures/children/and/layout.jsx";
import * as props from "../fixtures/children/props/layout.jsx";
import * as ternary from "../fixtures/children/ternary/layout.jsx";
import * as fragment from "../fixtures/children/fragment/layout.jsx";
import * as thunk from "../fixtures/children/thunk/layout.jsx";
import * as array from "../fixtures/children/array/layout.jsx";
import * as inner from "../fixtures/children/inner/layout.jsx";
import * as root from "../fixtures/children/root/layout.jsx";
import * as local from "../fixtures/children/local/layout.jsx";
import * as or from "../fixtures/children/or/layout.jsx";
import * as pass from "../fixtures/children/pass/layout.jsx";
import * as hidden from "../fixtures/children/hidden/layout.jsx";
import * as prop from "../fixtures/children/prop/layout.jsx";
import * as one from "../fixtures/children/one/page.jsx";
import * as many from "../fixtures/children/many/page.jsx";

const views = { and, props, ternary, fragment, thunk, array, inner, root, local, or, pass, prop };
const fixed = ["local", "or", "pass", "prop"];

for (const [name, layout] of Object.entries(views)) {
  for (const [kind, page] of Object.entries({ one, many })) {
    test(`${name}, ${kind} root node(s): served as HTML, adopted, and live`, () => {
      const ui = hydrate(page, {}, { layouts: [layout] });
      const $ = (selector) => ui.container.querySelector(selector);
      expect(ui.serverHTML).toContain('<button id="n">');
      expect(ui.serverHTML.replace(/ data-hp="[^"]*"/g, "")).not.toContain("&lt;");
      const counter = $("#n");
      const text = ui.container.textContent;
      counter.click();
      expect([$("#n").textContent, ui.container.querySelectorAll("u").length]).toEqual(["1", kind === "many" ? 1 : 0]);
      if (fixed.includes(name)) return;
      const toggle = () => (name === "root" ? globalThis.__toggle() : $("#t").click());
      toggle();
      expect($("#n")).toBeNull();
      counter.click(); // while hidden
      toggle();
      expect([$("#n") === counter, ui.container.querySelectorAll("#n").length]).toEqual([true, 1]);
      expect(ui.container.textContent).toBe(text.replace("0", kind === "many" ? "2more" : "2"));
    });
  }
}

test("a layout that hides its page at first says why there is nothing to adopt", () => {
  expect(() => hydrate(one, {}, { layouts: [hidden] })).toThrow("a layout hides its children at first");
});

test("a component shows and hides its children; a fragment branch adopts and swaps", () => {
  const ui = hydrate(Host);
  const $ = (selector) => ui.container.querySelector(selector);
  const italics = () => ui.container.querySelectorAll("i").length;
  $("#n").click();
  expect([$("#n").textContent, italics()]).toEqual(["1", 2]);
  $("#o").click();
  expect(italics()).toBe(0);
  $("#o").click();
  expect(italics()).toBe(2);
  $("#t").click();
  expect([$("#n"), italics()]).toEqual([null, 0]);
  $("#t").click();
  expect([$("#n").textContent, italics()]).toEqual(["1", 2]);
});
