// A navigation that only changes the query: a view that reads it live stays on screen, and
// one that copied it (or the loader data) while building is rebuilt, so it is never stale.
import { afterEach, beforeEach, describe, expect, test } from "runtime:test";
import { mountApp, navigate, routes } from "@opentf/afw";

import * as live from "./fixtures/search/live/page.jsx";
import * as once from "./fixtures/search/once/page.jsx";
import * as onceData from "./fixtures/search/once-data/page.jsx";
import * as onceDerived from "./fixtures/search/once-derived/page.jsx";
import * as onceProp from "./fixtures/search/once-prop/page.jsx";
import * as row from "./fixtures/search/row/page.jsx";
import { search } from "./fixtures/search/search.js";

const realFetch = globalThis.fetch;
let app, scrolls;
const realScroll = window.scrollTo;
const text = () => document.querySelector("#out").textContent;
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

async function open(url, options = {}) {
  window.history.replaceState({}, "", url);
  await mountApp({
    target: app, loaders: ["/data", "/row", "/live-data"],
    pages: {
      "/app/page.jsx": { default: () => document.createElement("div") }, "/app/live/page.jsx": live, "/app/live-data/page.jsx": live,
      "/app/once/page.jsx": once, "/app/data/page.jsx": onceData, "/app/prop/page.jsx": onceProp,
      "/app/derived/page.jsx": onceDerived, "/app/row/page.jsx": row,
    }, ...options,
  });
}

beforeEach(() => {
  Object.assign(routes, { pages: {}, layouts: {}, loading: {}, errors: {}, notFound: null, loaderRoutes: new Set() });
  app = document.body.appendChild(document.createElement("div"));
  scrolls = 0;
  window.scrollTo = () => { scrolls++; };
  globalThis.fetch = async (url) => {
    const n = Number(new URL(url, "http://x").searchParams.get("page") ?? 1);
    if (n === 9) return Response.json({ error: "x" }, { status: 500 });
    return Response.json({ rows: [n] });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  window.scrollTo = realScroll;
  document.body.innerHTML = "";
});

describe("a view that reads the query live", () => {
  test("stays, with its state and focus, and shows the new values", async () => {
    await open("/live?page=2");
    expect(text()).toBe("2|2|2|4|-");
    const section = app.querySelector("section");
    const box = app.querySelector("#box");
    box.value = "draft";
    box.dispatchEvent(new Event("input"));
    box.focus();
    await navigate("/live?page=3&sort=date");
    expect(app.querySelector("section")).toBe(section);
    expect([text(), box.value, document.activeElement === box]).toEqual(["3|3|3|6|-", "draft", true]);
    expect(app.querySelector("i").textContent).toBe("date");
    expect(document.title).toBe("Page 3");
    await navigate("/live");
    expect([text(), app.querySelector("#more"), app.querySelector("section") === section]).toEqual(["-|-|1|2|-", null, true]);
  });

  test("gets the loader data of the new query", async () => {
    await open("/live-data?page=1");
    const section = app.querySelector("section");
    await navigate("/live-data?page=5");
    expect([text(), app.querySelector("section") === section]).toEqual(["5|5|5|10|5", true]);
  });

  test("gives way to error.jsx when the new query's loader fails, and comes back", async () => {
    const errorView = () => Object.assign(document.createElement("p"), { id: "failed" });
    await open("/live-data?page=1");
    routes.errors = { "/": { default: errorView } };
    await navigate("/live-data?page=9");
    expect([!!app.querySelector("#failed"), app.querySelector("#out")]).toEqual([true, null]);
    await navigate("/live-data?page=2");
    expect([app.querySelector("#failed"), text()]).toEqual([null, "2|2|2|4|2"]);
  });

  test("a page that throws while it builds is tried again with the next query", async () => {
    const Fails = ({ query }) => {
      if (query.page === "9") throw new Error("nine");
      return Object.assign(document.createElement("p"), { id: "out", textContent: "fine" });
    };
    for (const errors of [{ "/": { default: () => Object.assign(document.createElement("p"), { id: "failed" }) } }, {}]) {
      await open("/fails?page=9", { pages: { "/app/fails/page.jsx": { default: Fails } } });
      routes.errors = errors;
      await navigate("/fails?page=9");
      expect([app.querySelector("#out"), app.textContent.includes("Failed to load") || !!app.querySelector("#failed")]).toEqual([null, true]);
      await navigate("/fails?page=1");
      expect(text()).toBe("fine");
    }
  });

  test("is rebuilt for another page and for the same URL again", async () => {
    await open("/live?page=2");
    let section = app.querySelector("section");
    await navigate("/live?page=2");
    expect(app.querySelector("section") === section).toBe(false);
    await navigate("/live-data?page=2");
    section = app.querySelector("section");
    expect(text()).toBe("2|2|2|4|2");
    await navigate("/");
    expect(app.querySelector("section")).toBe(null);
  });
});

describe("a view that copied the query or the data is rebuilt", () => {
  for (const [path, first, second] of [["/once", "1", "2"], ["/data", "1", "2"], ["/prop", "10", "20"], ["/derived", "2", "3"], ["/row", "10", "20"]]) {
    test(path, async () => {
      await open(`${path}?page=1`);
      expect(text()).toBe(first);
      await navigate(`${path}?page=2`);
      expect(text()).toBe(second);
      // What one view did says nothing about the next.
      await navigate("/live?page=1");
      const section = app.querySelector("section");
      await navigate("/live?page=2");
      expect(app.querySelector("section")).toBe(section);
    });
  }
});

describe("search.set()", () => {
  test("changes some values, drops defaults, keeps other params and the scroll", async () => {
    await open("/live?utm=x&page=2");
    scrolls = 0;
    const entries = window.history.length;
    await search.set({ sort: "date", tag: ["a", "b"] });
    expect(window.location.search).toBe("?utm=x&page=2&sort=date&tag=a&tag=b");
    expect(search.value).toEqual({ page: 2, sort: "date", tag: ["a", "b"] });
    await search.set({ page: 1, sort: undefined, tag: [] });
    expect(window.location.search).toBe("?utm=x");
    expect(window.history.length).toBe(entries + 2);
    await search.set((now) => ({ page: now.page + 1 }), { replace: true });
    expect([window.location.search, window.history.length, scrolls]).toEqual(["?utm=x&page=2", entries + 2, 0]);
    await search.set({ page: 3 }, { scroll: true });
    expect(scrolls > 0).toBe(true);
  });

  test("quick changes add up, and an unchanged query does nothing", async () => {
    await open("/live-data");
    const all = [search.set({ page: 4 }), search.set({ sort: "date" })];
    await Promise.all(all);
    expect(window.location.search).toBe("?page=4&sort=date");
    expect(text()).toBe("4|4|4|8|4");
    const entries = window.history.length;
    await search.set({ page: 4 });
    expect(window.history.length).toBe(entries);
  });

  test("does nothing while the app is leaving for another page", async () => {
    await open("/live-data?page=2");
    const leaving = navigate("/row?page=3");
    await search.set({ page: 7 });
    await leaving;
    expect(window.location.pathname + window.location.search).toBe("/row?page=3");
  });
});
