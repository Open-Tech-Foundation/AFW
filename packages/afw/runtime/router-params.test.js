// `_params` files in the browser router: loaded with the route, before anything commits.
import { afterEach, beforeEach, describe, expect, test } from "runtime:test";

import { onError } from "../core/errors.js";
import { matchRoute, mountApp, navigate, router, routes } from "./router.js";

const text = (label) => () => Object.assign(document.createElement("div"), { textContent: label() });
const module = {
  default: { "~standard": { validate: ({ id }) => (/^\d+$/.test(id) ? { value: { id: Number(id) } } : { issues: [{ message: "no" }] }) } },
};
const realFetch = globalThis.fetch;
let app, loads;

beforeEach(async () => {
  Object.assign(routes, { pages: {}, layouts: {}, params: {}, notFound: null, loaderRoutes: new Set() });
  loads = 0;
  app = document.body.appendChild(document.createElement("div"));
  window.history.replaceState({}, "", "/");
  await mountApp({
    target: app,
    loaders: ["/data/[id]"],
    pages: {
      "/app/page.jsx": { default: text(() => "home") },
      "/app/404.jsx": { default: text(() => "missing") },
      "/app/p/[id]/page.jsx": { default: text(() => `p ${typeof router.params.id} ${router.params.id}`) },
      "/app/p/[id]/edit/page.jsx": { default: text(() => `edit ${router.params.id + 1}`) },
      "/app/p/[id]/_params.js": async () => (loads++, module),
      "/app/p/[...rest]/page.jsx": { default: text(() => "rest") },
      "/app/data/[id]/page.jsx": { default: text(() => "data") },
      "/app/data/[id]/_params.ts": async () => module,
      "/app/broken/[id]/page.jsx": { default: text(() => "broken") },
      "/app/broken/[id]/_params.js": async () => ({ default: "nope" }),
    },
  });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  document.body.innerHTML = "";
  routes.params = {};
});

describe("navigate with _params", () => {
  test("a page gets checked params, and a refused URL shows the 404 page", async () => {
    expect(loads).toBe(0);
    await navigate("/p/7");
    expect(app.textContent).toBe("p number 7");
    await navigate("/p/7/edit");
    expect(app.textContent).toBe("edit 8");
    await navigate("/p/abc");
    expect(app.textContent).toBe("missing"); // not the less specific /p/[...rest]
    expect(router.pathname).toBe("/p/abc");
    expect(router.params).toEqual({});
    expect(loads).toBe(1);
    expect(matchRoute("/p/abc")).toBe(null);
    expect(matchRoute("/p/8").params).toEqual({ id: 8 });
  });

  test("a refused URL does not ask the server for data", async () => {
    const asked = [];
    globalThis.fetch = async (url) => (asked.push(String(url)), Response.json({}));
    await navigate("/data/abc");
    expect(app.textContent).toBe("missing");
    expect(asked).toEqual([]);
    await navigate("/data/7");
    expect(asked).toEqual(["/data/7/__data.json"]);
  });

  test("a file that exports no schema is reported, not ignored", async () => {
    const errors = [];
    const off = onError((e) => errors.push(e.message));
    await navigate("/broken/1");
    off?.();
    expect(errors.join()).toContain("must export default a schema");
    expect(app.textContent).toContain("Failed to load /broken/1");
  });
});
