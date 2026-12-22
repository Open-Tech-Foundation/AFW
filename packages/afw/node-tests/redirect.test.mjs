// The redirect helper against Node's own fetch classes, whose `Response.redirect()` is
// read-only.
import assert from "node:assert/strict";
import { test } from "node:test";

import { setCookie } from "../server/cookies.js";
import { redirect } from "../server/redirect.js";

test("setCookie works on redirect() and explains itself on Response.redirect()", () => {
  const res = redirect("/home", 303);
  setCookie(res, "session", "tok");
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/home");
  assert.deepEqual(res.headers.getSetCookie(), ["session=tok; Path=/"]);
  assert.throws(() => setCookie(Response.redirect("https://x.test/"), "a", "1"), /redirect\(\) from "@opentf\/afw\/server"/);
});
