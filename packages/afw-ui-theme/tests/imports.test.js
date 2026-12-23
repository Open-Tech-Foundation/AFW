// Tailwind inlines `@import "…"` and leaves `@import url(…)` where it is, after other rules,
// where browsers ignore it: the file it names is silently lost.
import { expect, test } from "runtime:test";
import { file } from "runtime:fs";
import { dirname, fromFileURL, join } from "runtime:path";

test("the theme imports its files in the form Tailwind inlines", async () => {
  const css = await file(join(dirname(dirname(fromFileURL(import.meta.url))), "theme.css")).text();
  const imports = [...css.replace(/\/\*[^]*?\*\//g, "").matchAll(/@import\s+([^;]+);/g)].map((m) => m[1]);
  expect(imports).toEqual(['"./tokens.css"']);
});
