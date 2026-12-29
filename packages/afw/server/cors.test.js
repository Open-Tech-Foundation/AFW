import { describe, expect, test } from "runtime:test";

import { createApiHandler } from "./api.js";
import { cors } from "./cors.js";
import { createMiddleware } from "./middleware.js";

const APP = "https://app.test";
const ask = (method, headers = {}, path = "/api/x") => new Request(`http://api.test${path}`, { method, headers });
const preflight = (origin, method = "PUT") => ask("OPTIONS", { origin, "access-control-request-method": method });
const run = (options, request, next = () => new Response("ok")) => cors(options)(request, {}, async () => next());
const h = (res, name) => res.headers.get(name.replace(/^ac-/, "access-control-"));

describe("cors — options", () => {
  test("an origin that could never match, or none, throws when the server starts", () => {
    for (const origin of [undefined, [], "app.test", "https://app.test/", "https://APP.test", "https://app.test/x", "https://*.app.test/", "null", ["*"], [APP, "x"], 5]) {
      expect(() => cors({ origin })).toThrow(/cors: /);
    }
    expect(() => cors()).toThrow(/`origin` is required/);
    expect(() => cors({ origin: "https://app.test/" })).toThrow(/write "https:\/\/app.test"/);
    for (const origin of [APP, "http://localhost:5173", [APP], "*", () => true]) expect(typeof cors({ origin })).toBe("function");
  });

  test('credentials with "*", and a bad maxAge, throw', () => {
    expect(() => cors({ origin: "*", credentials: true })).toThrow(/exact origins/);
    for (const maxAge of [-1, 1.5, "60", NaN]) expect(() => cors({ origin: APP, maxAge })).toThrow(/maxAge/);
  });
});

describe("cors — preflight", () => {
  test("an allowed origin is answered before the route", async () => {
    const never = () => { throw new Error("reached the route"); };
    const res = await run({ origin: [APP], credentials: true, allowHeaders: ["content-type", "x-token"], maxAge: 0 }, preflight(APP), never);
    expect([res.status, h(res, "ac-allow-origin"), h(res, "ac-allow-credentials"), h(res, "ac-allow-headers"), h(res, "ac-max-age"), h(res, "vary")])
      .toEqual([204, APP, "true", "content-type, x-token", "0", "Origin"]);
    expect(h(res, "ac-allow-methods")).toBe("GET, HEAD, POST, PUT, PATCH, DELETE");
  });

  test("another origin is answered with no permission", async () => {
    for (const origin of ["https://evil.test", "null", "http://app.test", "https://app.test.evil.test"]) {
      const res = await run({ origin: APP, credentials: true }, preflight(origin));
      expect([res.status, [...res.headers.keys()]]).toEqual([204, ["vary"]]);
    }
  });

  test("a plain OPTIONS goes on to the route", async () => {
    const res = await run({ origin: APP }, ask("OPTIONS", { origin: APP }), () => new Response(null, { headers: { allow: "GET" } }));
    expect([h(res, "allow"), h(res, "ac-allow-origin")]).toEqual(["GET", APP]);
  });
});

describe("cors — responses", () => {
  test("the headers follow the origin, and caches keep the answers apart", async () => {
    const options = { origin: APP, exposeHeaders: ["x-total"] };
    const yes = await run(options, ask("GET", { origin: APP }));
    expect([h(yes, "ac-allow-origin"), h(yes, "ac-expose-headers"), h(yes, "ac-allow-credentials"), h(yes, "vary")]).toEqual([APP, "x-total", null, "Origin"]);
    for (const headers of [{ origin: "https://evil.test" }, {}]) {
      const no = await run(options, ask("GET", headers));
      expect([no.status, h(no, "ac-allow-origin"), h(no, "ac-expose-headers"), h(no, "vary")]).toEqual([200, null, null, "Origin"]);
    }
    const any = await run({ origin: "*" }, ask("GET", { origin: APP }));
    expect([h(any, "ac-allow-origin"), h(any, "vary")]).toEqual(["*", null]);
  });

  test("an existing Vary is kept, and Origin is not added twice", async () => {
    for (const [vary, expected] of [["accept-encoding", "accept-encoding, Origin"], ["Accept, origin", "Accept, origin"], ["*", "*"], ["x-origin", "x-origin, Origin"]]) {
      expect(h(await run({ origin: APP }, ask("GET", { origin: APP }), () => new Response("", { headers: { vary } })), "vary")).toBe(expected);
    }
  });

  test("a function decides, and only by returning true", async () => {
    const seen = [];
    const origin = async (from, request) => (seen.push([from, request.method]), new URL(from).hostname.endsWith(".app.test"));
    expect(h(await run({ origin }, ask("GET", { origin: "https://a.app.test" })), "ac-allow-origin")).toBe("https://a.app.test");
    expect(h(await run({ origin }, ask("GET", { origin: "https://evilapp.test" })), "ac-allow-origin")).toBe(null);
    await run({ origin }, ask("GET")); // no Origin header: not asked
    expect(seen).toEqual([["https://a.app.test", "GET"], ["https://evilapp.test", "GET"]]);
    expect(h(await run({ origin: () => "yes" }, ask("GET", { origin: APP })), "ac-allow-origin")).toBe(null);
  });

  test("a thrown response, a redirect with read-only headers and a plain value are covered", async () => {
    const get = ask("GET", { origin: APP });
    const thrown = await run({ origin: APP }, get, () => { throw new Response("no", { status: 401 }); });
    expect([thrown.status, h(thrown, "ac-allow-origin")]).toEqual([401, APP]);
    const redirect = await run({ origin: APP }, get, () => Response.redirect("http://api.test/y"));
    expect([redirect.status, h(redirect, "location"), h(redirect, "ac-allow-origin")]).toEqual([302, "http://api.test/y", APP]);
    const plain = await run({ origin: APP }, get, () => ({ a: 1 }));
    expect([await plain.json(), h(plain, "ac-allow-origin")]).toEqual([{ a: 1 }, APP]);
    expect(await run({ origin: APP }, get, () => undefined)).toBe(undefined);
    await expect(run({ origin: APP }, get, () => { throw new Error("boom"); })).rejects.toThrow("boom");
  });
});

describe("cors — in the pipeline", () => {
  const routes = createApiHandler({ "/app/api/x/route.js": { GET: () => ({ ok: true }), POST: () => ({ posted: true }) } });
  const runner = createMiddleware({
    "/app/api/_middleware.js": { default: cors({ origin: [APP], credentials: true }) },
    "/app/api/x/_middleware.js": { default: (request, _c, next) => (request.headers.has("cookie") ? next() : new Response("no", { status: 401 })) },
  });
  const send = (request) => runner.run(request, async (r, c) => (await routes(r, c.env, c.ctx, c)) ?? new Response("none", { status: 404 }));

  test("a login guard further in does not see the preflight, and its 401 can be read", async () => {
    expect((await send(preflight(APP))).status).toBe(204);
    const refused = await send(ask("GET", { origin: APP }));
    expect([refused.status, h(refused, "ac-allow-origin")]).toEqual([401, APP]);
    const ok = await send(ask("GET", { origin: APP, cookie: "s=1" }));
    expect([ok.status, await ok.json(), h(ok, "ac-allow-origin")]).toEqual([200, { ok: true }, APP]);
  });

  test("an allowed origin's form post with cookies still needs crossSite", async () => {
    const headers = { origin: APP, cookie: "s=1", "sec-fetch-site": "cross-site" };
    expect((await send(ask("POST", { ...headers, "content-type": "text/plain" }))).status).toBe(403);
    expect((await send(ask("POST", { ...headers, "content-type": "application/json" }))).status).toBe(200);
  });
});
