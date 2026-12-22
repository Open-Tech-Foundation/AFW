import { test } from "runtime:test";
import { copy, file, makeTempDir, mkdir, readDir, remove, stat, write } from "runtime:fs";
import { dirname, fromFileURL, join } from "runtime:path";
import { Command } from "runtime:system";

import { routeTypes } from "../../afw-build/routes.js";

const packageDir = dirname(dirname(fromFileURL(import.meta.url)));

async function copyPath(source, target) {
  if ((await stat(source)).isDir) {
    await mkdir(target, { recursive: true });
    for (const entry of await readDir(source)) await copyPath(join(source, entry.name), join(target, entry.name));
  } else {
    await mkdir(dirname(target), { recursive: true });
    await copy(source, target);
  }
}

/** `tsc` over `files` in a project with the published framework files; returns its output. */
async function typecheck(files) {
  await mkdir(".cache", { recursive: true });
  const dir = await makeTempDir({ dir: ".cache", prefix: "typed-routes-" });
  try {
    const manifest = JSON.parse(await file(join(packageDir, "package.json")).text());
    for (const path of ["package.json", ...manifest.files.filter((p) => !p.startsWith("!"))]) {
      await copyPath(join(packageDir, path), join(dir, "node_modules/@opentf/afw", path));
    }
    await write(join(dir, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        strict: true, noEmit: true, isolatedModules: true, moduleDetection: "force", module: "ESNext",
        moduleResolution: "bundler", jsx: "preserve", jsxImportSource: "@opentf/afw",
        lib: ["ESNext", "DOM", "DOM.Iterable"], skipLibCheck: false, types: [],
      }, include: ["*.ts", "*.tsx"],
    }));
    for (const [name, text] of Object.entries(files)) await write(join(dir, name), text);
    const out = await new Command("pnpm", { args: ["exec", "tsc", "-p", join(dir, "tsconfig.json")], inheritEnv: true, stdout: "piped", stderr: "piped" }).output();
    return { ok: out.success, text: new TextDecoder().decode(out.stdout) + new TextDecoder().decode(out.stderr) };
  } finally {
    await remove(dir, { recursive: true });
  }
}

const ROUTES = ["/", "/(site)/about", "/users/[id]", "/docs/[...rest]", "/shop/[[...filters]]"];

test("links, navigation, params and href() follow the generated routes", async () => {
  const { ok, text } = await typecheck({
    "afw-routes.d.ts": routeTypes(ROUTES),
    "app.tsx": `
      import { href, Link, navigate, prefetch, router, type PageProps, type Route } from "@opentf/afw";
      import type { Loader } from "@opentf/afw/server";
      declare const id: string;
      declare const cms: string;
      const links = <p>
        <Link href="/about">a</Link><Link href="/about?tab=1">a</Link><Link href="/about#team">a</Link>
        <Link href={\`/users/\${id}\`}>u</Link><Link href={\`/users/\${id}?tab=1\`}>u</Link>
        <Link href={href("/users/[id]", { id })}>u</Link><Link href={\`\${href("/users/[id]", { id: 7 })}?q=\${id}\`}>u</Link>
        <Link href={id ? "/" : "/about"}>c</Link><Link href={cms as Route}>c</Link><Link href="/shop">s</Link><Link href="/shop/a/b">s</Link>
      </p>;
      navigate("/"); prefetch("/about"); router.push(\`/docs/\${id}\`); router.replace("/about");
      href("/about"); href("/docs/[...rest]", { rest: ["a", 1] }); href("/shop/[[...filters]]"); href("/shop/[[...filters]]", { filters: ["a"] });
      const current: string | string[] | undefined = router.params.id;
      export default function User({ params, query }: PageProps<"/users/[id]">) {
        const own: string = params.id; const tab: string = query.tab;
        // @ts-expect-error not a param of this route
        params.slug;
        return <p>{own}{tab}</p>;
      }
      const docs = ({ params }: PageProps<"/docs/[...rest]">) => { const rest: string[] = params.rest; return rest; };
      const shop = ({ params }: PageProps<"/shop/[[...filters]]">) => params.filters?.join("/");
      const load: Loader<"/users/[id]"> = async ({ params }) => { const own: string = params.id; return own; };
      // @ts-expect-error a static page has no params
      const none = ({ params }: PageProps<"/about">) => params.id;
      // @ts-expect-error no such page
      const typo = <Link href="/abuot">x</Link>;
      // @ts-expect-error a plain string is not known to be a page
      const loose = <Link href={cms}>x</Link>;
      // @ts-expect-error no such page
      navigate("/nope");
      // @ts-expect-error no such page
      router.push("/nope");
      // @ts-expect-error no such route
      href("/user/[id]", { id });
      // @ts-expect-error id is missing
      href("/users/[id]", {});
      // @ts-expect-error params are missing
      href("/users/[id]");
      // @ts-expect-error a catch-all takes an array
      href("/docs/[...rest]", { rest: "a" });
      // @ts-expect-error this route has no params
      href("/about", { id });
      // @ts-expect-error no such route
      type Bad = PageProps<"/nope">;
    `,
  });
  if (!ok) throw new Error(text);
});

test("defineSearch() types follow the schema", async () => {
  const { ok, text } = await typecheck({
    "afw-routes.d.ts": routeTypes(ROUTES),
    "app.tsx": `
      import { defineSearch, Link } from "@opentf/afw";
      import type { Loader, StandardSchemaV1 } from "@opentf/afw/server";
      declare const schema: StandardSchemaV1<unknown, { page: number; sort: "name" | "date"; tag: string[]; q?: string }>;
      const search = defineSearch(schema, { arrays: ["tag"] });
      const page: number = search.value.page; const q: string | undefined = search.value.q;
      search.set({ page: 2 }); search.set((now) => ({ page: now.page + 1, q: undefined }), { replace: true, scroll: true });
      const link = <Link href={search.href("/about", { sort: "date", tag: ["a"] })}>x</Link>;
      const load: Loader<"/about"> = ({ searchParams }) => search.parse(searchParams).tag.length;
      // @ts-expect-error page is a number
      search.set({ page: "2" });
      // @ts-expect-error not a value of sort
      search.href("/about", { sort: "size" });
      // @ts-expect-error no such param
      search.set({ pag: 2 });
      // @ts-expect-error no such page
      search.href("/abuot", { page: 2 });
      // @ts-expect-error not a param
      defineSearch(schema, { arrays: ["tags"] });
      // @ts-expect-error read-only: use set()
      search.value = { page: 1, sort: "name", tag: [] };
    `,
  });
  if (!ok) throw new Error(text);
});

test("without the generated file, or with no pages, any path is accepted as before", async () => {
  const app = `
    import { href, Link, navigate, router, type PageProps } from "@opentf/afw";
    declare const any: string;
    const link = <Link href={any}>x</Link>;
    navigate(any); navigate(new URL("http://x/")); router.push(any);
    const id: string = router.params.id;
    const path: string = href("/users/[id]", { id: 1 }) + href("/x");
    const page = ({ params }: PageProps) => params.id;
    const other = ({ params }: PageProps<"/users/[id]">) => params.id;
  `;
  const [plain, empty] = await Promise.all([
    typecheck({ "app.tsx": app }), typecheck({ "app.tsx": app, "afw-routes.d.ts": routeTypes([]) }),
  ]);
  if (!plain.ok || !empty.ok) throw new Error(plain.text + empty.text);
});

test("a thousand routes type-check, and a wrong link among them is still found", async () => {
  const routes = Array.from({ length: 1000 }, (_, i) => (i % 2 ? `/section${i}/[id]` : `/section${i}`));
  const links = Array.from({ length: 200 }, (_, i) => `<Link href={\`/section${i * 2 + 1}/\${id}?a=1\`}>x</Link>`).join("");
  const { ok, text } = await typecheck({
    "afw-routes.d.ts": routeTypes(routes),
    "app.tsx": `
      import { Link } from "@opentf/afw";
      declare const id: string;
      const links = <p>${links}</p>;
      // @ts-expect-error no such page
      const typo = <Link href="/sectoin1">x</Link>;
    `,
  });
  if (!ok) throw new Error(text);
});
