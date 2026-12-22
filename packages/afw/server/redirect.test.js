import { describe, expect, test } from "runtime:test";

import { deleteCookie, setCookie } from "./cookies.js";
import { redirect } from "./redirect.js";

describe("redirect", () => {
  test("a 302 to a path by default, which accepts cookies", () => {
    const res = redirect("/dashboard?tab=1#top");
    setCookie(res, "session", "tok", { httpOnly: true });
    setCookie(res, "csrf", "x");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/dashboard?tab=1#top");
    expect(res.headers.getSetCookie()).toEqual(["session=tok; Path=/; HttpOnly", "csrf=x; Path=/"]);
  });

  test("takes a URL, a status, and headers", () => {
    expect(redirect(new URL("https://x.test/a b")).headers.get("location")).toBe("https://x.test/a%20b");
    expect(redirect("/x", 308).status).toBe(308);
    const res = redirect("/x", { status: 303, headers: { "x-a": "1", location: "/ignored" } });
    expect([res.status, res.headers.get("x-a"), res.headers.get("location")]).toEqual([303, "1", "/x"]);
  });

  test("encodes what a header cannot hold, leaving escapes alone", () => {
    expect(redirect("/café/a%20b c").headers.get("location")).toBe("/caf%C3%A9/a%20b%20c");
  });

  test("refuses other statuses, an empty URL and line breaks", () => {
    expect(() => redirect("/x", 200)).toThrow(RangeError);
    expect(() => redirect("")).toThrow("invalid URL");
    expect(() => redirect("/x\r\nset-cookie: a=1")).toThrow("invalid URL");
  });

  // Node's `Response.redirect()` is read-only, as the Fetch standard says; ES-Runtime's is
  // not, so a stand-in here and the real one in node-tests/redirect.test.mjs.
  test("setCookie on a read-only response says what to use", () => {
    const headers = { append() { throw new TypeError("immutable"); } };
    expect(() => setCookie({ headers }, "a", "1")).toThrow('redirect() from "@opentf/afw/server"');
    expect(() => deleteCookie({ headers }, "a")).toThrow('cannot set the cookie "a"');
  });
});
