// Navigating between two pages keeps the layouts they share, and swaps only what is inside.
import { beforeEach, describe, expect, test } from "runtime:test";
import { mountApp, navigate, routes } from "@opentf/afw";

import * as bare from "./fixtures/layouts/bare/layout.jsx";
import * as bounded from "./fixtures/layouts/bounded/layout.jsx";
import * as copy from "./fixtures/layouts/copy/layout.jsx";
import * as frag from "./fixtures/layouts/frag/page.jsx";
import * as page from "./fixtures/layouts/plain/page.jsx";
import * as risky from "./fixtures/layouts/risky/page.jsx";
import * as root from "./fixtures/layouts/root/layout.jsx";
import * as toggled from "./fixtures/layouts/toggled/layout.jsx";
import * as user from "./fixtures/layouts/user/layout.jsx";
import * as userCopy from "./fixtures/layouts/userCopy/layout.jsx";

let app;
const $ = (selector) => app.querySelector(selector);
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

async function open(url, files) {
  window.history.replaceState({}, "", url);
  await mountApp({ target: app, pages: Object.fromEntries(Object.entries(files).map(([path, mod]) => [`/app/${path}.jsx`, mod])) });
}

beforeEach(() => {
  Object.assign(routes, { pages: {}, layouts: {}, loading: {}, errors: {}, notFound: null, loaderRoutes: new Set() });
  document.body.innerHTML = "";
  app = document.body.appendChild(document.createElement("div"));
  globalThis.__log = [];
  globalThis.__broken = false;
});

const site = { layout: root, "a/page": page, "b/page": page, "c/page": frag, "d/page": frag };

describe("a shared layout stays", () => {
  test("with its state and mount; the page inside is new, and its links follow the path", async () => {
    await open("/a", site);
    const [layout, first, frame] = [$("#root"), $("#page"), $(".frame")];
    $("#count").click();
    expect($("a").className).toBe("on");
    await navigate("/b");
    expect([$("#root") === layout, $(".frame") === frame, $("#page") === first]).toEqual([true, true, false]);
    expect([$("#count").textContent, $("#page").textContent, app.querySelectorAll("#page").length]).toEqual(["1", "/b  /b", 1]);
    expect(globalThis.__log).toEqual(["page mount", "root mount", "page cleanup", "page mount"]);
    const [a, other] = app.querySelectorAll("a");
    expect([a.className, other.getAttribute("href")]).toEqual(["off", "/a"]);
    other.click();
    await tick();
    expect([$("#page").textContent, $("#root") === layout]).toEqual(["/a  /a", true]);
  });

  test("around pages with several root nodes, some of which came later", async () => {
    await open("/c", site);
    const layout = $("#root");
    $("h1").click();
    expect(app.querySelectorAll(".more").length).toBe(2);
    await navigate("/d");
    expect([$("article").textContent, $("#root") === layout]).toEqual(["/d", true]);
    await navigate("/a");
    await navigate("/c");
    expect([$("article").textContent, $("#root") === layout]).toEqual(["/c", true]);
  });

  test("through a layout with no element of its own, and into and out of a nested one", async () => {
    await open("/x/a", { layout: root, "x/layout": bare, "x/a/page": page, "x/b/page": frag, "a/page": page });
    const layout = $("#root");
    for (const [path, text] of [["/x/b", "/x/b"], ["/x/a", "/x/a  /x/a"], ["/a", "/a  /a"], ["/x/b", "/x/b"]]) {
      await navigate(path);
      expect([$("article").textContent, $("#root") === layout]).toEqual([text, true]);
    }
  });

  test("on the 404 page and back, and for the same URL again", async () => {
    await open("/a", { ...site, 404: { default: () => Object.assign(document.createElement("p"), { id: "none" }) } });
    const layout = $("#root");
    await navigate("/nope");
    expect([!!$("#none"), !!$("#page"), $("#root") === layout]).toEqual([true, false, true]);
    await navigate("/a");
    const shown = $("#page");
    await navigate("/a");
    expect([$("#page") === shown, $("#root") === layout, app.querySelectorAll("#page").length]).toEqual([false, true, 1]);
  });

  test("while loading.jsx shows", async () => {
    let release;
    const slow = () => new Promise((r) => { release = () => r(page); });
    await open("/a", { ...site, "s/page": slow, "s/loading": { default: () => Object.assign(document.createElement("p"), { id: "wait" }) } });
    const layout = $("#root");
    $("#count").click();
    const going = navigate("/s");
    await tick(350);
    expect([!!$("#wait"), !!$("#page"), $("#root") === layout]).toEqual([true, false, true]);
    release();
    await going;
    await tick();
    // The page's own <Pending> holds the loading view, hidden, for a later refetch.
    expect(app.querySelectorAll("#wait").length === 1 && !!$("#wait").closest('[slot="fallback"]')).toBe(true);
    expect([$("#page").textContent, $("#root") === layout, $("#count").textContent]).toEqual(["/s  /s", true, "1"]);
  });

  test("when a slower navigation is overtaken by another", async () => {
    let release;
    await open("/a", { ...site, "s/page": () => new Promise((r) => { release = () => r(page); }), "k/layout": copy, "k/x/page": page });
    const layout = $("#root");
    const slow = navigate("/s");
    await tick();
    await navigate("/b");
    release();
    await slow;
    expect([$("#page").textContent, app.querySelectorAll("#page").length, $("#root") === layout]).toEqual(["/b  /b", 1, true]);
  });
});

describe("params and query of a layout", () => {
  const files = (layout) => ({ "u/[id]/layout": layout, "u/[id]/page": page, "u/[id]/posts/[post]/page": page });

  test("update in a layout that reads them in its view", async () => {
    await open("/u/1", files(user));
    const layout = $("#user");
    $("i").click();
    await navigate("/u/1/posts/5?tab=x");
    expect([$("i").textContent, $("#user") === layout]).toEqual(["1:x:1", true]);
    await navigate("/u/2/posts/6");
    expect([$("i").textContent, $("#page").textContent, $("#user") === layout]).toEqual(["2:-:1", "/u/2/posts/6 2 6/u/2/posts/6", true]);
  });

  test("a layout that copied a param stays until that param changes", async () => {
    await open("/u/1", files(userCopy));
    const layout = $("#user");
    await navigate("/u/1/posts/5");
    expect($("#user") === layout).toBe(true);
    await navigate("/u/2/posts/5");
    expect([$("i").textContent, $("#user") === layout]).toEqual(["2:-:0", false]);
  });
});

describe("a layout is rebuilt", () => {
  test("when it copied the path, with everything inside it; the layout above stays", async () => {
    await open("/k/x", { layout: root, "k/layout": copy, "k/x/page": page, "k/y/page": page });
    const layout = $("#root");
    await navigate("/k/y");
    expect([$("#copy i").textContent, $("#root") === layout, app.querySelectorAll("#copy").length]).toEqual(["/k/y", true, 1]);
  });

  test("when the copy was made before a navigation that never finished", async () => {
    const releases = [];
    await open("/k/x", { "k/layout": copy, "k/x/page": page, "k/y/page": () => new Promise((r) => releases.push(() => r(page))) });
    const lost = navigate("/k/y");
    await tick();
    const again = navigate("/k/y"); // the state already says /k/y
    await tick();
    for (const release of releases) release();
    await Promise.all([lost, again]);
    expect([$("#copy i").textContent, $("#page").textContent]).toEqual(["/k/y", "/k/y  /k/y"]);
  });

  test("when a region could put the old page back", async () => {
    await open("/a", { ...site, layout: toggled });
    await navigate("/b");
    expect($("#page").textContent).toBe("/b  /b");
    $("#toggle").click();
    expect($("#page")).toBe(null);
    $("#toggle").click();
    await tick();
    expect($("#page").textContent.startsWith("/b")).toBe(true);
    $("#toggle").click();
    await navigate("/a");
    expect($("#page").textContent).toBe("/a  /a");
  });
});

test("an error boundary in a kept layout retries the page it shows now", async () => {
  await open("/a", { layout: bounded, "a/page": page, "r/page": risky });
  $("#n").click();
  globalThis.__broken = true;
  await navigate("/r");
  await tick();
  expect([$("#retry").textContent, $("#n").textContent]).toEqual(["risky", "1"]);
  globalThis.__broken = false;
  $("#retry").click();
  await tick();
  expect([$("#risky").textContent, app.querySelectorAll("#page").length]).toEqual(["fine", 1]);
  globalThis.__broken = true;
  await navigate("/a");
  await navigate("/r");
  await tick();
  await navigate("/a"); // from the fallback
  expect([$("#page").textContent, $("#retry")]).toEqual(["/a  /a", null]);
});
