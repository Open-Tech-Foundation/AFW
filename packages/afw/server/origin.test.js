import { describe, expect, test } from "runtime:test";

import { createFetchHandler } from "./api.js";
import { parseOrigin, publicUrl, withPublicUrl } from "./origin.js";

const URL_IN = "http://app.test/todos?x=1";
const see = (headers, options) => publicUrl(URL_IN, new Headers(headers), options);

describe("publicUrl", () => {
  test("ignores forwarded headers unless told to trust them", () => {
    expect(see({ "x-forwarded-proto": "https", "x-forwarded-host": "evil.test" })).toBe(URL_IN);
  });

  test("uses the configured origin, over the headers", () => {
    expect(see({}, { origin: "https://example.com" })).toBe("https://example.com/todos?x=1");
    expect(see({ "x-forwarded-host": "evil.test" }, { origin: "https://example.com/", trustProxy: true })).toBe("https://example.com/todos?x=1");
  });

  test("with trustProxy, reads the browser's side of the headers", () => {
    expect(see({ "x-forwarded-proto": "https" }, { trustProxy: true })).toBe("https://app.test/todos?x=1");
    expect(see({ "x-forwarded-proto": "https, http", "x-forwarded-host": "example.com, lb.internal" }, { trustProxy: true })).toBe("https://example.com/todos?x=1");
    expect(see({}, { trustProxy: true })).toBe(URL_IN);
  });

  test("a forwarded value that is not a scheme or host is ignored", () => {
    expect(see({ "x-forwarded-proto": "javascript" }, { trustProxy: true })).toBe(URL_IN);
    for (const host of ["a b", "evil.test/path", "user@evil.test"]) {
      expect(see({ "x-forwarded-host": host }, { trustProxy: true })).toBe(URL_IN);
    }
  });

  test("a path that starts with two slashes stays a path", () => {
    expect(publicUrl("http://app.test//evil.test/x", new Headers(), { origin: "https://example.com" })).toBe("https://example.com//evil.test/x");
  });
});

describe("a bad origin setting", () => {
  test("fails when the handler is created", () => {
    for (const origin of ["example.com", "ftp://example.com"]) {
      expect(() => parseOrigin(origin)).toThrow("invalid origin");
      expect(() => createFetchHandler(async () => null, { origin })).toThrow("invalid origin");
    }
  });
});

describe("withPublicUrl", () => {
  test("keeps the method, headers and body; the same request when nothing changes", async () => {
    const request = new Request(URL_IN, { method: "POST", headers: { "x-test": "1" }, body: "hi" });
    expect(withPublicUrl(request, {})).toBe(request);
    const out = withPublicUrl(request, { origin: "https://example.com" });
    expect(out.url).toBe("https://example.com/todos?x=1");
    expect(out.method).toBe("POST");
    expect(out.headers.get("x-test")).toBe("1");
    expect(await out.text()).toBe("hi");
  });
});

describe("createFetchHandler", () => {
  test("every step sees the public URL", async () => {
    const seen = [];
    const handle = createFetchHandler(async (r) => (seen.push(r.url), null), { origin: "https://example.com", fallback: (r) => (seen.push(r.url), new Response("ok")) });
    await handle(new Request(URL_IN));
    expect(seen).toEqual(["https://example.com/todos?x=1", "https://example.com/todos?x=1"]);
  });
});
