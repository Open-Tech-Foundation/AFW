// `children` used as a value in a layout: `{show && children}` and friends.
import { beforeEach, describe, expect, test } from "runtime:test";
import { mountApp, navigate, routes } from "@opentf/afw";

import * as and from "./fixtures/children/and/layout.jsx";
import * as props from "./fixtures/children/props/layout.jsx";
import * as ternary from "./fixtures/children/ternary/layout.jsx";
import * as fragment from "./fixtures/children/fragment/layout.jsx";
import * as thunk from "./fixtures/children/thunk/layout.jsx";
import * as array from "./fixtures/children/array/layout.jsx";
import * as inner from "./fixtures/children/inner/layout.jsx";
import * as root from "./fixtures/children/root/layout.jsx";
import * as local from "./fixtures/children/local/layout.jsx";
import * as or from "./fixtures/children/or/layout.jsx";
import * as pass from "./fixtures/children/pass/layout.jsx";
import * as hidden from "./fixtures/children/hidden/layout.jsx";
import * as prop from "./fixtures/children/prop/layout.jsx";
import * as one from "./fixtures/children/one/page.jsx";
import * as many from "./fixtures/children/many/page.jsx";

let app;
const $ = (selector) => app.querySelector(selector);

async function open(files) {
  window.history.replaceState({}, "", "/");
  await mountApp({ target: app, pages: Object.fromEntries(Object.entries(files).map(([path, mod]) => [`/app/${path}.jsx`, mod])) });
}

beforeEach(() => {
  Object.assign(routes, { pages: {}, layouts: {}, loading: {}, errors: {}, notFound: null, loaderRoutes: new Set() });
  document.body.innerHTML = "";
  app = document.body.appendChild(document.createElement("div"));
});

const toggled = { and, props, ternary, fragment, thunk, array, inner, root };

describe("a layout that shows and hides its page", () => {
  for (const [name, layout] of Object.entries(toggled)) {
    for (const [kind, page] of Object.entries({ one, many })) {
      test(`${name}, ${kind} root node(s): the page keeps its state`, async () => {
        await open({ layout, page });
        const toggle = () => (name === "root" ? globalThis.__toggle() : $("#t").click());
        const shown = app.textContent;
        const counter = $("#n");
        toggle();
        expect($("#n")).toBeNull();
        toggle();
        expect([app.textContent, $("#n") === counter]).toEqual([shown, true]);
        counter.click();
        toggle();
        counter.click(); // while hidden
        toggle();
        expect([$("#n").textContent, app.querySelectorAll("#n").length, app.querySelectorAll("u").length]).toEqual(["2", 1, kind === "many" ? 1 : 0]);
      });
    }
  }

  test("hidden at first, then shown", async () => {
    await open({ layout: hidden, page: many });
    expect($("#n")).toBeNull();
    $("#t").click();
    expect($("#n").textContent).toBe("0");
  });

  test("a navigation while it is hidden shows the new page", async () => {
    await open({ layout: and, page: one, "b/page": many });
    $("#t").click();
    await navigate("/b");
    expect([!!$("#page"), $("#n")?.textContent, app.querySelectorAll("#n").length]).toEqual([false, "0", 1]);
  });
});

test("a layout can hold children in a variable, test it, pass it on or return it", async () => {
  for (const layout of [local, or, prop, pass]) {
    await open({ layout, page: many });
    $("#n").click();
    expect(app.textContent).toBe("1more");
    if (layout === local) expect($("div").title).toBe("full");
  }
});
