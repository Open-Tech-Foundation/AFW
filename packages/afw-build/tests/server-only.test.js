import { expect, test } from "runtime:test";

import { SERVER_ONLY_IMPORT, serverOnlyImportError } from "../index.js";

test("server-only specifiers: node:, runtime: and Node's bare names", () => {
  for (const id of ["node:fs", "node:fs/promises", "runtime:db", "fs", "fs/promises", "crypto"]) expect([id, SERVER_ONLY_IMPORT.test(id)]).toEqual([id, true]);
  for (const id of ["./fs", "fs-extra", "crypto-js", "@opentf/afw/runtime", "/node:fs", "pathe", "buffer", "events"]) expect([id, SERVER_ONLY_IMPORT.test(id)]).toEqual([id, false]);
});

test("the error names each module, its files relative to the root, and the way out", () => {
  const message = serverOnlyImportError([{ source: "node:fs", importers: ["/site/b.js", "/site/app/a.js"] }, { source: "runtime:db", importers: [] }], "/site");
  expect(message).toContain('  "node:fs", imported by app/a.js, b.js\n  "runtime:db"\n');
  expect(message).toContain("*.server.js");
});
