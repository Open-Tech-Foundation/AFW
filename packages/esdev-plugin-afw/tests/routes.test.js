import { expect, test } from "runtime:test";
import { exists, file, makeTempDir, mkdir, remove, write } from "runtime:fs";
import { join } from "runtime:path";
import { createAfwAppPlugin } from "../afw.js";
import { createAfwRoutes } from "../routes.js";

test("loader patterns are isolated, watched and exported without server imports", async () => {
  await mkdir(".cache", { recursive: true });
  const scratch = await makeTempDir({ dir: ".cache", prefix: "loader-routes-" });
  try {
    const app = join(scratch, "content");
    for (const route of ["", "posts/[id]", "docs/[...slug]", "ignored"]) {
      await mkdir(join(app, route), { recursive: true });
      await write(join(app, route, "loader.ts"), 'throw new Error("SERVER_ONLY_SECRET");');
    }
    const plugin = createAfwRoutes({ appDir: "content", exclude: ["ignored"] });
    const resolved = await plugin.resolve.handler("@afw/routes", join(scratch, "entry.js"));
    let loaded = await plugin.load.handler(resolved.id);
    expect(loaded.code).toContain('export const loaderRoutes = ["/","/docs/[...slug]","/posts/[id]"];');
    expect(loaded.code).not.toContain("loader.ts");
    expect(loaded.code).not.toContain("SERVER_ONLY_SECRET");
    expect(loaded.dependsOn).toContain(join(app, "posts/[id]/loader.ts"));
    expect(loaded.dependsOn).not.toContain(join(app, "ignored/loader.ts"));
    await remove(join(app, "posts/[id]/loader.ts"));
    loaded = await plugin.load.handler(resolved.id);
    expect(loaded.code).not.toContain("/posts/[id]");
    const other = join(scratch, "other/content");
    await mkdir(other, { recursive: true });
    const second = await plugin.resolve.handler("@afw/routes", join(scratch, "other/entry.js"));
    expect((await plugin.load.handler(second.id)).code).toContain("export const loaderRoutes = [];");
  } finally {
    await remove(scratch, { recursive: true });
  }
});

test("route discovery rejects duplicate JS and TS loaders", async () => {
  await mkdir(".cache", { recursive: true });
  const scratch = await makeTempDir({ dir: ".cache", prefix: "duplicate-loaders-" });
  try {
    await write(join(scratch, "loader.js"), "export default () => 1;");
    await write(join(scratch, "loader.ts"), "export default () => 2;");
    await expect(createAfwRoutes().load.handler(`@afw/routes:${scratch}`)).rejects.toThrow("Conflicting loaders for /");
  } finally {
    await remove(scratch, { recursive: true });
  }
});

test("leaf appDir resolves beside the importing entry and discovers its routes", async () => {
  await mkdir(".cache", { recursive: true });
  const scratch = await makeTempDir({ dir: ".cache", prefix: "routes-" });
  try {
    const site = join(scratch, "site");
    const app = join(site, "app");
    await mkdir(join(app, "docs"), { recursive: true });
    await write(join(app, "page.jsx"), "export default function Home() {}");
    await write(join(app, "docs/page.jsx"), "export default function Docs() {}");
    const plugin = createAfwRoutes();
    const resolved = await plugin.resolve.handler("@afw/routes", join(site, "entry.js"));
    expect(resolved.id).toBe(`@afw/routes:${app}`);
    expect(resolved.virtual).toBe(true);
    const loaded = await plugin.load.handler(resolved.id);
    expect(loaded.code).toContain('["/app/page.jsx"]');
    expect(loaded.code).toContain('["/app/docs/page.jsx"]');
    expect(loaded.dependsOn).toContain(join(app, "page.jsx"));
    expect(loaded.dependsOn).toContain(join(app, "docs/page.jsx"));
  } finally {
    await remove(scratch, { recursive: true });
  }
});

test("route discovery rejects Markdown 404 files but respects excluded directories", async () => {
  await mkdir(".cache", { recursive: true });
  const scratch = await makeTempDir({ dir: ".cache", prefix: "routes-404-" });
  try {
    const app = join(scratch, "app");
    await mkdir(join(app, "ignored"), { recursive: true });
    await write(join(app, "page.mdx"), "# Home");
    await write(join(app, "404.tsx"), "export default function Missing() {}");
    const plugin = createAfwRoutes({ appDir: app, exclude: ["ignored"] });
    for (const extension of ["mdx", "md"]) {
      const path = join(app, `404.${extension}`);
      await write(path, "# Missing");
      await expect(plugin.load.handler(`@afw/routes:${app}`)).rejects.toThrow(
        `Unsupported Markdown 404 route: ${path}. Use 404.jsx or 404.tsx instead.`,
      );
      await remove(path);
      const nested = join(app, "ignored", `404.${extension}`);
      await write(nested, "# Ignored");
    }
    const loaded = await plugin.load.handler(`@afw/routes:${app}`);
    expect(loaded.code).toContain('["/app/page.mdx"]');
    expect(loaded.code).toContain('["/app/404.tsx"]');
    expect(loaded.code).not.toContain("ignored");
  } finally {
    await remove(scratch, { recursive: true });
  }
});

test("draft and scheduled pages are routes under esdev start only", async () => {
  await mkdir(".cache", { recursive: true });
  const scratch = await makeTempDir({ dir: ".cache", prefix: "routes-drafts-" });
  try {
    await write(join(scratch, "page.mdx"), "# Home");
    await mkdir(join(scratch, "wip"), { recursive: true });
    await write(join(scratch, "wip", "page.mdx"), "---\ndraft: true\n---\n# WIP");
    await mkdir(join(scratch, "soon"), { recursive: true });
    await write(join(scratch, "soon", "page.md"), "---\ndate: 2999-01-01\n---\n# Soon");
    const plugin = createAfwRoutes();
    const build = (await plugin.load.handler(`@afw/routes:${scratch}`, { command: "build" })).code;
    expect(build).toContain('["/app/page.mdx"]');
    expect(build.includes("/wip/")).toBe(false);
    expect(build.includes("/soon/")).toBe(false);
    const start = (await plugin.load.handler(`@afw/routes:${scratch}`, { command: "start" })).code;
    expect(start).toContain('["/app/wip/page.mdx"]');
    expect(start).toContain('["/app/soon/page.md"]');
  } finally {
    await remove(scratch, { recursive: true });
  }
});

test("typedRoutes writes the route types beside the app in dev and builds, not in tests", async () => {
  await mkdir(".cache", { recursive: true });
  const scratch = await makeTempDir({ dir: ".cache", prefix: "typed-routes-" });
  try {
    const app = join(scratch, "app");
    await mkdir(join(app, "users/[id]"), { recursive: true });
    await write(join(app, "users/[id]/page.jsx"), "export default function Page() { return <p/>; }");
    const types = join(scratch, "afw-routes.d.ts");
    const id = `@afw/routes:${app}`;
    await createAfwRoutes().load.handler(id, { command: "build" });
    await createAfwRoutes({ typedRoutes: true }).load.handler(id, { command: "test" });
    expect(await exists(types)).toBe(false);
    for (const command of ["build", "start"]) {
      await createAfwRoutes({ typedRoutes: true }).load.handler(id, { command });
      expect(await file(types).text()).toContain('"/users/[id]": { params: { "id": string }');
      await remove(types);
    }
    expect(() => createAfwAppPlugin({ typedRoutes: "yes" })).toThrow("typedRoutes must be a boolean");
  } finally {
    await remove(scratch, { recursive: true });
  }
});
