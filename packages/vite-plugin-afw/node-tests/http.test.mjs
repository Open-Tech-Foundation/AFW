import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { brotliDecompressSync, createBrotliDecompress, gunzipSync } from "node:zlib";

import { chooseEncoding } from "../http.js";
import { prerenderedPages, staticFallback, staticFiles, withHttpCaching } from "../server.js";

let dir;
const code = `export const x = ${JSON.stringify("compress me ".repeat(500))};`;
const page = `<h1>${"hello ".repeat(400)}</h1>`;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "afw-http-"));
  await mkdir(join(dir, "assets"));
  await writeFile(join(dir, "assets/app.js"), code);
  await writeFile(join(dir, "tiny.txt"), "tiny");
  await writeFile(join(dir, "photo.png"), Buffer.alloc(4000));
  await writeFile(join(dir, "index.html"), page);
});
after(() => rm(dir, { recursive: true, force: true }));

const ask = (path, headers = {}, method = "GET") => new Request(`http://x${path}`, { method, headers });
const bytes = async (res) => Buffer.from(await res.arrayBuffer());

test("chooseEncoding honours the client's weights", () => {
  assert.equal(chooseEncoding("gzip, deflate, br, zstd"), "br");
  assert.equal(chooseEncoding("gzip;q=1.0, br;q=0.5"), "gzip");
  assert.equal(chooseEncoding("br;q=0, gzip"), "gzip");
  assert.equal(chooseEncoding("*"), "br");
  assert.equal(chooseEncoding("identity"), null);
  assert.equal(chooseEncoding(null), null);
});

describe("built files", () => {
  const handle = (request) => withHttpCaching(staticFiles(dir))(request);

  test("text is sent as brotli or gzip, with its length", async () => {
    for (const [accept, decode] of [["br", brotliDecompressSync], ["gzip", gunzipSync], ["br", brotliDecompressSync]]) {
      const res = await handle(ask("/assets/app.js", { "accept-encoding": accept }));
      const body = await bytes(res);
      assert.equal(res.headers.get("content-encoding"), accept);
      assert.equal(res.headers.get("vary"), "accept-encoding");
      assert.equal(Number(res.headers.get("content-length")), body.length);
      assert.ok(body.length < code.length / 5);
      assert.equal(decode(body).toString(), code);
    }
  });

  test("a client without support, an image and a tiny file get the plain body", async () => {
    const plain = await handle(ask("/assets/app.js"));
    assert.deepEqual([plain.headers.get("content-encoding"), plain.headers.get("vary"), await plain.text()], [null, "accept-encoding", code]);
    for (const path of ["/photo.png", "/tiny.txt"]) assert.equal((await handle(ask(path, { "accept-encoding": "br" }))).headers.get("content-encoding"), null);
    assert.equal((await withHttpCaching(staticFiles(dir), { compress: false })(ask("/assets/app.js", { "accept-encoding": "br" }))).headers.get("content-encoding"), null);
  });

  test("an unchanged file is a 304, whatever the encoding", async () => {
    const etag = (await handle(ask("/assets/app.js", { "accept-encoding": "br" }))).headers.get("etag");
    assert.match(etag, /^W\/"afw-/);
    assert.equal((await handle(ask("/assets/app.js", {}, "HEAD"))).headers.get("etag"), etag);
    const res = await handle(ask("/assets/app.js", { "if-none-match": `"other", ${etag}` }));
    assert.deepEqual([res.status, res.body, res.headers.get("content-length"), res.headers.get("etag")], [304, null, null, etag]);
    assert.match(res.headers.get("cache-control"), /immutable/);
    assert.equal((await handle(ask("/assets/app.js", { "if-none-match": '"other"' }))).status, 200);
  });

  test("a Range gets that part of the file", async () => {
    const data = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251));
    await writeFile(join(dir, "clip.mp4"), data);
    const whole = await handle(ask("/clip.mp4"));
    assert.deepEqual([whole.status, whole.headers.get("content-type"), whole.headers.get("accept-ranges")], [200, "video/mp4", "bytes"]);
    await whole.body.cancel();
    for (const [range, start, end] of [["bytes=0-99", 0, 99], ["bytes=900-", 900, 999], ["bytes=-10", 990, 999], ["bytes=990-5000", 990, 999], ["bytes=-5000", 0, 999]]) {
      const res = await handle(ask("/clip.mp4", { range, "accept-encoding": "br" }));
      assert.deepEqual([range, res.status, res.headers.get("content-range"), res.headers.get("content-length")], [range, 206, `bytes ${start}-${end}/1000`, String(end - start + 1)]);
      assert.deepEqual(await bytes(res), data.subarray(start, end + 1));
    }
  });

  test("a Range outside the file is a 416; one that cannot be read, or may be stale, gets the whole file", async () => {
    for (const range of ["bytes=1000-", "bytes=-0"]) {
      const res = await handle(ask("/clip.mp4", { range }));
      assert.deepEqual([range, res.status, res.headers.get("content-range")], [range, 416, "bytes */1000"]);
    }
    for (const headers of [{ range: "bytes=5-1" }, { range: "bytes=0-1,5-6" }, { range: "items=0-1" }, { range: "bytes=-" }, { range: "bytes=0-9", "if-range": 'W/"afw-old"' }]) {
      const res = await handle(ask("/clip.mp4", headers));
      assert.deepEqual([headers.range, res.status, (await bytes(res)).length], [headers.range, 200, 1000]);
    }
    const head = await handle(ask("/clip.mp4", { range: "bytes=0-9" }, "HEAD"));
    assert.deepEqual([head.status, head.headers.get("content-length")], [200, "1000"]);
  });

  test("a part of text is sent plain, and an unchanged one is a 304", async () => {
    const part = await handle(ask("/assets/app.js", { range: "bytes=0-1999", "accept-encoding": "br" }));
    assert.deepEqual([part.status, part.headers.get("content-encoding"), await part.text()], [206, null, code.slice(0, 2000)]);
    const again = await handle(ask("/assets/app.js", { range: "bytes=0-1999", "if-none-match": part.headers.get("etag") }));
    assert.deepEqual([again.status, again.headers.get("content-range")], [304, null]);
    const packed = await handle(ask("/assets/app.js", { "accept-encoding": "br" }));
    assert.equal(packed.headers.get("accept-ranges"), null);
    await packed.body.cancel();
  });

  test("a deploy that keeps a file's size and date still changes the ETag", async () => {
    const one = join(dir, "v1"), two = join(dir, "v2");
    const tags = [];
    for (const [root, text] of [[one, "AAAA"], [two, "BBBB"]]) {
      await mkdir(root);
      await writeFile(join(root, "index.html"), text);
      await utimes(join(root, "index.html"), 1, 1);
      assert.equal((await stat(join(root, "index.html"))).mtimeMs, 1000);
      const res = await staticFiles(root)(ask("/"));
      assert.equal(res.headers.get("cache-control"), "no-cache");
      await res.body.cancel();
      tags.push(res.headers.get("etag"));
    }
    assert.notEqual(tags[0], tags[1]);
  });

  test("a middleware may pass a file on, or rewrite it", async () => {
    const files = staticFiles(dir);
    const passed = withHttpCaching(async (request) => {
      const res = await files(request);
      const out = new Response(res.body, res);
      out.headers.append("set-cookie", "a=1");
      out.headers.append("set-cookie", "b=2");
      return out;
    });
    const first = await passed(ask("/", { "accept-encoding": "br" }));
    assert.equal(brotliDecompressSync(await bytes(first)).toString(), page);
    const again = await passed(ask("/", { "if-none-match": first.headers.get("etag") }));
    assert.equal(again.status, 304);
    assert.deepEqual(again.headers.getSetCookie(), ["a=1", "b=2"]);

    let nonce = 0;
    const rewriting = withHttpCaching(async (request) => {
      const res = await files(request);
      const headers = new Headers(res.headers);
      headers.delete("content-length");
      return new Response(`${await res.text()}<i>${++nonce}</i>`, { headers });
    });
    for (const n of [1, 2]) {
      const res = await rewriting(ask("/", { "accept-encoding": "br", "if-none-match": first.headers.get("etag") }));
      assert.deepEqual([res.status, res.headers.get("etag")], [200, null]);
      assert.equal(brotliDecompressSync(await bytes(res)).toString(), `${page}<i>${n}</i>`);
    }
  });
});

describe("other responses", () => {
  const respond = (make) => (headers) => withHttpCaching(async () => make())(ask("/", { "accept-encoding": "br", ...headers }));
  const long = "x".repeat(5000);

  test("a prebuilt page gets an ETag; a page rendered per request does not", async () => {
    const html = (render) => respond(() => new Response(long, { headers: { "content-type": "text/html", "x-afw-render": render } }));
    const res = await html("static")();
    assert.equal(brotliDecompressSync(await bytes(res)).toString(), long);
    assert.equal((await html("static")({ "if-none-match": res.headers.get("etag") })).status, 304);
    assert.equal((await html("server")()).headers.get("etag"), null);
  });

  test("an app's own ETag works too, and what must not be compressed is left alone", async () => {
    const own = respond(() => Response.json({ long }, { headers: { etag: '"v1"' } }));
    assert.equal((await own({ "if-none-match": 'W/"v1"' })).status, 304);
    for (const headers of [
      { "content-type": "text/event-stream" },
      { "content-type": "text/plain", "cache-control": "no-transform" },
      { "content-type": "text/plain", "content-encoding": "gzip" },
      { "content-type": "video/mp4" },
    ]) {
      const res = await respond(() => new Response(long, { headers }))();
      assert.equal(await res.text(), long);
    }
    const redirect = Response.redirect("http://x/y");
    assert.equal(await respond(() => redirect)(), redirect);
  });

  test("a streamed page still arrives chunk by chunk, and closing it stops the source", async () => {
    let controller, cancelled = false;
    const res = await respond(() => new Response(new ReadableStream({
      start: (c) => { controller = c; },
      cancel: () => { cancelled = true; },
    }), { headers: { "content-type": "text/html" } }))();
    const decoder = createBrotliDecompress();
    const reader = res.body.getReader();
    controller.enqueue(new TextEncoder().encode("first"));
    const text = await new Promise((resolve, reject) => {
      decoder.on("data", (d) => resolve(d.toString()));
      setTimeout(() => reject(new Error("the first chunk was held back")), 2000).unref();
      (async () => { for (;;) { const { value, done } = await reader.read(); if (done) return; decoder.write(value); } })().catch(() => {});
    });
    assert.equal(text, "first");
    await reader.cancel();
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(cancelled, true);
  });
});

describe("stopping", { skip: process.platform === "win32" && "no signals" }, () => {
  async function start(env = {}, extra = "") {
    const entry = join(dir, `server-${Math.random()}.mjs`);
    await writeFile(entry, `
      import { startServer } from ${JSON.stringify(new URL("../server.js", import.meta.url).href)};
      ${extra}
      await startServer({ clientDir: ${JSON.stringify(dir)}, port: 0, host: "127.0.0.1", createHandler: () => async (request) => {
        const ms = Number(new URL(request.url).searchParams.get("ms"));
        await new Promise((r) => setTimeout(r, ms));
        return new Response("done");
      } });`);
    const child = spawn(process.execPath, [entry], { env: { ...process.env, ...env } });
    let out = "";
    const url = await new Promise((resolve, reject) => {
      child.stdout.on("data", (c) => { out += c; const m = out.match(/listening on (http:\/\/\S+)/); if (m) resolve(m[1]); });
      child.once("exit", () => reject(new Error(out)));
    });
    const exit = new Promise((resolve) => child.once("exit", (status, signal) => resolve({ status, signal, out })));
    const ask = (ms) => new Promise((resolve, reject) => get(`${url}/?ms=${ms}`, (res) => { let s = ""; res.on("data", (c) => { s += c; }).on("end", () => resolve(s)).on("error", reject); }).on("error", reject));
    return { child, exit, ask };
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  test("SIGTERM finishes the request in progress, then exits 0", async () => {
    const { child, exit, ask } = await start();
    const slow = ask(600);
    await wait(200);
    child.kill("SIGTERM");
    assert.equal(await slow, "done");
    assert.deepEqual([(await exit).status, (await exit).signal], [0, null]);
  });

  test("a request that takes too long is cut off", async () => {
    const { child, exit, ask } = await start({ SHUTDOWN_TIMEOUT: "200" });
    const slow = ask(60_000).then(() => "done", () => "cut");
    await wait(200);
    const from = Date.now();
    child.kill("SIGINT");
    assert.equal(await slow, "cut");
    assert.equal((await exit).status, 0);
    assert.ok(Date.now() - from < 5000);
  });

  test("the app's own signal handler decides when to exit", async () => {
    const { child, exit } = await start({}, `process.on("SIGTERM", () => setTimeout(() => { console.log("db closed"); process.exit(3); }, 300));`);
    child.kill("SIGTERM");
    const { status, out } = await exit;
    assert.equal(status, 3);
    assert.match(out, /db closed/);
  });
});

test("a link that leaves the client folder is served only with followSymlinks", async () => {
  const base = await mkdtemp(join(tmpdir(), "afw-links-"));
  try {
    const release = join(base, "release");
    await mkdir(join(release, "sub"), { recursive: true });
    await mkdir(join(base, "outside"));
    await writeFile(join(base, "outside/index.html"), "outside");
    await writeFile(join(base, "outside/a.txt"), "outside");
    await writeFile(join(release, "in.txt"), "inside");
    await symlink(join(base, "outside/a.txt"), join(release, "link.txt"));
    await symlink(join(base, "outside"), join(release, "dir"));
    await symlink("../in.txt", join(release, "sub/link.txt"));
    await symlink(release, join(base, "current")); // a deployment's `current` link

    const text = async (files, path) => (await files(ask(path)))?.text() ?? null;
    const files = staticFiles(join(base, "current"));
    assert.equal(await text(files, "/in.txt"), "inside");
    assert.equal(await text(files, "/sub/link.txt"), "inside");
    for (const path of ["/link.txt", "/dir/a.txt", "/dir", "/missing.txt"]) assert.equal(await text(files, path), null, path);
    assert.equal(await prerenderedPages(release)("/dir"), null);
    assert.equal((await staticFallback(release)(ask("/link.txt"))).status, 404);

    const follow = { followSymlinks: true };
    assert.equal(await text(staticFiles(release, follow), "/link.txt"), "outside");
    assert.equal(await text(staticFallback(release, follow), "/dir/a.txt"), "outside");
    assert.equal(await prerenderedPages(release, follow)("/dir"), "outside");
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
