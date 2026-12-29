import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { startVitest } from "vitest/node";

import afw from "@opentf/vite-plugin-afw";
import { copyFixture } from "./helpers.mjs";

async function runVitest(dir) {
  // Each run keeps its own Vitest module cache: Vitest 5 shares one in the workspace root's
  // node_modules, and these files run concurrently (`node --test`), so one run clearing it
  // while another wrote failed with ENOTEMPTY.
  const vitest = await startVitest("test", [], { root: dir, run: true, watch: false, reporters: [], fsModuleCachePath: join(dir, "node_modules", ".vitest-cache") });
  try {
    const files = vitest.state.getFiles();
    const tests = files.flatMap((f) => f.tasks);
    return {
      files: files.length,
      passed: tests.filter((t) => t.result?.state === "pass").map((t) => t.name),
      failed: tests.filter((t) => t.result?.state === "fail").map((t) => t.name),
      // Unhandled ones too: a worker that never started leaves no file to hold its error.
      errors: [...files.flatMap((f) => f.result?.errors ?? []), ...vitest.state.getUnhandledErrors()].map((e) => e.message),
    };
  } finally {
    await vitest.close();
  }
}

test("@opentf/afw-test runs AFW component and page tests under Vitest", async () => {
  const { dir, cleanup } = await copyFixture("vitest");
  try {
    const result = await runVitest(dir);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.failed, []);
    assert.equal(result.files, 2);
    assert.deepEqual(result.passed.sort(), [
      "a TypeScript page mounts, runs onMount and reacts to typing",
      "each test starts from a clean document",
      "increments on click and derives a value",
    ]);
  } finally {
    await cleanup();
  }
});

test("Vitest compiles AFW packages from node_modules, as installed apps have them", async () => {
  // In this repository @opentf/* resolve through workspace symlinks, outside
  // node_modules, so Vitest would compile them regardless; an installed app does not.
  const config = await afw().config.call({ meta: {} }, {}, { mode: "test", command: "serve" });
  const inline = config.test.server.deps.inline;
  const matches = (id) => inline.some((rule) => (typeof rule === "string" ? id.includes(rule) : rule.test(id)));
  assert.ok(matches("/home/me/app/node_modules/@opentf/afw/components/Link.jsx"));
  assert.ok(matches("C:\\app\\node_modules\\@opentf\\afw-docs\\components\\Tabs.jsx"));
  assert.ok(matches("@opentf/afw"));
  assert.ok(!matches("/home/me/app/node_modules/react/index.js"));
});

test("the same tests pass under the jsdom environment", async () => {
  const { dir, cleanup } = await copyFixture("vitest");
  try {
    const config = join(dir, "vite.config.js");
    await writeFile(config, (await readFile(config, "utf8")).replace('environment: "happy-dom"', 'environment: "jsdom"'));
    const result = await runVitest(dir);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.failed, []);
    assert.equal(result.passed.length, 3);
  } finally {
    await cleanup();
  }
});

test("hydrate() renders on the server and adopts, with target: \"test\"", async () => {
  const { dir, cleanup } = await copyFixture("vitest");
  try {
    const config = join(dir, "vite.config.js");
    await writeFile(config, (await readFile(config, "utf8")).replace("afw()", 'afw({ target: "test" })'));
    await writeFile(join(dir, "tests", "hydrate.test.js"), `
      import { expect, test } from "@opentf/afw-test/test";
      import { userEvent } from "@opentf/afw-test";
      import { hydrate } from "@opentf/afw-test/hydrate";
      import Counter from "../app/Counter.jsx";
      import * as page from "../app/greet/page.tsx";

      test("a component adopts", async () => {
        const ui = hydrate(Counter, { start: 2 });
        expect(ui.serverHTML).toContain("<button");
        const button = ui.getByRole("button", { name: "Count: 2" });
        await userEvent.setup().click(button);
        expect(button.textContent).toBe("Count: 3");
      });
      test("a TypeScript page adopts", () => {
        expect(hydrate(page, { params: {} }).container.children.length).toBe(1);
      });
    `);
    const result = await runVitest(dir);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.failed, []);
    assert.equal(result.passed.length, 5);
  } finally {
    await cleanup();
  }
});

test("a failing assertion and a compile error are reported, not swallowed", async () => {
  const { dir, cleanup } = await copyFixture("vitest");
  try {
    await writeFile(join(dir, "tests", "fail.test.js"), 'import { expect, test } from "vitest";\ntest("fails", () => expect(1).toBe(2));\n');
    await writeFile(join(dir, "app", "Broken.jsx"), "export default function Broken() { return <p>; }\n");
    await writeFile(join(dir, "tests", "broken.test.js"), 'import Broken from "../app/Broken.jsx";\nimport { test } from "vitest";\ntest("never runs", () => Broken);\n');
    process.exitCode = undefined;
    const result = await runVitest(dir);
    process.exitCode = 0;
    assert.deepEqual(result.failed, ["fails"]);
    assert.ok(result.errors.some((m) => /Unexpected token/.test(m)), JSON.stringify(result.errors));
  } finally {
    await cleanup();
  }
});
