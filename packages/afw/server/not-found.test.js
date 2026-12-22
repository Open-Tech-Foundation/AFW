import { describe, expect, test } from "runtime:test";

import { createFetchHandler } from "./api.js";
import { notFoundResponse } from "./not-found.js";

const ask = (accept, method = "GET") => new Request("http://x/nope", { method, headers: accept ? { accept } : {} });

describe("notFoundResponse", () => {
  test("a browser asking for a page gets HTML", async () => {
    const res = notFoundResponse(ask("text/html,application/xhtml+xml,*/*;q=0.8"));
    expect([res.status, res.headers.get("content-type"), res.headers.get("vary")]).toEqual([404, "text/html; charset=utf-8", "accept"]);
    const html = await res.text();
    expect(html).toContain("<h1>Page not found</h1>");
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain("/nope"); // nothing from the request is echoed
  });

  test("anything else gets text, and HEAD no body", async () => {
    for (const request of [ask("*/*"), ask(null), ask("text/html", "POST"), undefined]) {
      const res = notFoundResponse(request);
      expect([res.status, await res.text()]).toEqual([404, "Not Found"]);
      expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    }
    const head = notFoundResponse(ask("text/html", "HEAD"));
    expect([head.status, head.headers.get("content-type"), await head.text()]).toEqual([404, "text/html; charset=utf-8", ""]);
  });

  test("it is createFetchHandler's answer without a fallback", async () => {
    const handle = createFetchHandler(async () => null);
    expect(await (await handle(ask("text/html"))).text()).toContain("Page not found");
    expect(await (await handle(ask("application/json"))).text()).toBe("Not Found");
  });
});
