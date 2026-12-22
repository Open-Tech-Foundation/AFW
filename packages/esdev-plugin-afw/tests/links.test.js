// The broken-link check through the real compiler, by the hooks `esdev build` calls:
// every module's `transform` (once per target), then `finish`.
import { afterAll, expect, test } from "runtime:test";
import { makeTempDir, mkdir, remove, write } from "runtime:fs";
import { dirname, join, resolve } from "runtime:path";
import { cwd } from "runtime:process";

import { closeCompilers, createAfwAppPlugin } from "../index.js";

afterAll(() => closeCompilers());

const PAGE = `import { Link, navigate } from "@opentf/afw";
export default function Home() {
  return <main><Link href="/about">ok</Link><Link href="/abuot">typo</Link><button onClick={() => navigate("/gone")}>x</button></main>;
}
`;

test("esdev build reports links no page answers, once for all targets", async () => {
  await mkdir(".cache", { recursive: true });
  const dir = resolve(cwd(), await makeTempDir({ dir: ".cache", prefix: "links-" }));
  const files = { "app/page.jsx": PAGE, "app/about/page.mdx": "# About\n\n[docs](/docs)\n" };
  try {
    for (const [name, source] of Object.entries(files)) {
      await mkdir(dirname(join(dir, name)), { recursive: true });
      await write(join(dir, name), source);
    }
    const run = async (options, command = "build") => {
      const plugin = createAfwAppPlugin(options);
      const warnings = [];
      const ctx = { command, warn: (m) => warnings.push(m), error: (m) => { throw new Error(m); } };
      for (const platform of ["browser", "server"]) {
        for (const [name, source] of Object.entries(files)) await plugin.transform.handler(source, join(dir, name), { ...ctx, platform });
      }
      await plugin.finish.handler({}, ctx);
      return warnings;
    };
    expect(await run()).toEqual([
      "3 broken links (no page or API route answers):\n" +
      "  app/about/page.mdx:3:1  /docs\n  app/page.jsx:3:56       /abuot\n  app/page.jsx:3:108      /gone",
    ]);
    await expect(run({ brokenLinks: "error" })).rejects.toThrow("3 broken links");
    expect(await run({ brokenLinks: "off" })).toEqual([]);
    expect(await run({}, "start")).toEqual([]);
    expect(await run({ ignoreLinks: ["/docs/*", "/abuot", "/gone"] })).toEqual([]);
  } finally {
    await remove(dir, { recursive: true });
  }
});
