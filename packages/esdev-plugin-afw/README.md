<div align="center">

# @opentf/esdev-plugin-afw

***Compile AFW components and serve file-based routes in esdev***

[Docs](https://afw.opentechf.org/docs/getting-started/installation) | [Changelog](https://github.com/Open-Tech-Foundation/afw/blob/main/packages/esdev-plugin-afw/CHANGELOG.md) | [GitHub](https://github.com/Open-Tech-Foundation/afw)

</div>

<div align="right">

*An [Open Tech Foundation](https://opentechf.org/) project*

</div>

> One line in `esdev.json` gives [esdev](https://esrun.opentechf.org/esdev) the
> AFW compiler: `.jsx`, `.tsx`, `.mdx` and `.md` compile on import in
> `esdev start`, `esdev build` and `esdev test`, and `app/` becomes a route map.

```json
{
  "plugins": ["@opentf/esdev-plugin-afw"],
  "build": {
    "targets": {
      "web": { "entry": "index.html", "outDir": "dist" }
    }
  }
}
```

```js
// entry.js, loaded by index.html next to an #app element
import { mountApp } from "@opentf/afw";
import { pages, guard, loaderRoutes } from "@afw/routes";

mountApp({ pages, guard, loaders: loaderRoutes, target: document.getElementById("app") });
```

`@afw/routes` is generated from `app/**/{page,layout,404}.{jsx,tsx,mdx,md}`, so
adding a file adds a route. CSS, Tailwind and assets go through esdev's own pipeline.

> [!NOTE]
> **Alpha.** Options can change between minor versions; see the
> [changelog](https://github.com/Open-Tech-Foundation/afw/blob/main/packages/esdev-plugin-afw/CHANGELOG.md).

## Install

```sh
pnpm add @opentf/afw
pnpm add -D @opentf/esdev-plugin-afw
```

Requires esdev 0.16 or newer (0.17+ for development refresh). The `afwc` compiler
comes from [`@opentf/afw-compiler`](https://www.npmjs.com/package/@opentf/afw-compiler),
installed as a dependency. `esdev create my-app --template=app` generates a project
already configured this way.

## Rendering

Each folder's `_config.js` sets how its pages render (see
[Rendering](https://afw.opentechf.org/docs/routing/rendering)):

```js
// app/_config.js
import { defineRoute } from "@opentf/afw";
export default defineRoute({ render: "server" }); // or "static", "client"
```

- The nearest `_config.js` up a page's folders wins; without any, pages render in the
  browser (`client`).
- Client pages never enter the server bundle; responses carry `x-afw-render`; a release
  build prints the route table.

The plugin chooses a compiler backend per module from the build's context and how the
app renders overall (`server` when any page renders per request, else `static` when any
is built, else `client`):

| Context | `client` app | `static` / `server` app |
| --- | --- | --- |
| Server build, `esdev start`, or a script | `ssg` | `ssg` |
| Browser release build | `csr` | `hydrate` |
| Browser development | `csr` | `hydrate` when the app has a server to render pages first, else `csr` |
| DOM test | `csr` | `csr` |

Server builds import framework helpers from `@opentf/afw/server`, which renders
HTML without browser Custom Elements, so a server target can point straight at
`server.js`.

## Options

| Option | Default | Purpose |
| --- | --- | --- |
| `target` | — | Force one backend: `csr`, `ssg` or `hydrate` |
| `appDir` | `"app"` | Route folder. A bare name is found next to the importing entry; a path such as `"website/app"` resolves from the working directory |
| `exclude` | `[]` | Folder names to leave out of the route map |
| `typedRoutes` | `false` | Write `afw-routes.d.ts` beside `appDir`, so TypeScript checks links against the app's pages |
| `brokenLinks` | `"warn"` | What a build does with internal links no page or API route answers: `"warn"`, `"error"` (fail) or `"off"` |
| `ignoreLinks` | `[]` | Paths the check accepts because something else answers them: `"/shop"`, `"/legacy/*"` |
| `i18n` | — | `{ locales, defaultLocale }`: locale prefixes for the server's middleware, loaders and pages, the link check and a static site's pages |
| `prerender` | `true` | `false` leaves a static site's pages to the browser, or to a prerender step of your own |
| `routes` | `true` | `false` turns off `@afw/routes`, for libraries |
| `failOnError` | `true` | `false` replaces a broken module with a diagnostic stub instead of failing the build |

## Static sites

When the pages are `static` and the build has no server target, `esdev build` prerenders them
into the browser target. No script or extra target is needed.

- It also writes `sitemap.xml`, `robots.txt`, `404.html`, and for docs and blog sites the search
  index, feeds and `llms.txt`.
- A page that fails to render fails the build, and the previous build stays in place.
- `EXCLUDE_ROUTES` takes comma-separated route folders to leave out.
- A project that still runs an `ssg.js` step keeps it: the plugin does not render the pages twice.

## Server

The plugin generates `@afw/server` for a server target: one Fetch handler that runs the
app's middleware around API routes, [server functions](https://afw.opentechf.org/docs/server-functions)
(`*.server.js`) and loader data, then your `files` and `renderPage` steps.

```js
// server.js — a server target, run by `esdev start` with "dev": { "servers": { "server": { "port": 3000 } } }
import { serve } from "runtime:http";
import { createHandler, createPageRenderer } from "@afw/server";

const handle = createHandler({ files: serveStatic, renderPage: createPageRenderer({ shell }), fallback });
serve({ port: 3000 }, handle);
```

- `createPageRenderer({ shell, readStatic })` exists when any page renders on the server
  or at build time: pages render per request, and a static route's prebuilt HTML from
  `readStatic(pathname)` is served instead.
- Browser builds get fetch stubs for `*.server.js` modules; server builds keep them.
- See [Server Setup](https://afw.opentechf.org/docs/deployment/server) for a complete
  entry with static files.

## Development refresh

In `esdev start`, an edited component or page refreshes in place: the host, props
and named `$state` values survive, while effects and lifecycle hooks are disposed
and re-run. Components rendered by the edited page, layout or component keep their
`$state` too, matched by tag and position. A page's `metadata` and headings (`toc`) refresh with it, and an edited
`$expose` method is re-installed on the same host. A compile error keeps the previous
view on screen until the fix is saved.

Changes the refresh cannot apply safely fall back to a reload: renamed components,
changed props or `$state` declarations, a renamed or removed exposed method, and an
edit to a module's other exports (`export const SIZES = …`), whose importers hold the
old value. Editing only the components in such a module still refreshes in place.
Release, server and test output contains no refresh code.

## Source maps

Compiled modules return a version-3 source map that esdev composes into the
bundle. Statements, expressions and event callbacks keep their original JSX/TSX
positions. Markdown maps to its generated JSX for now.

## API

| Export | Purpose |
| --- | --- |
| `default` / `createAfwAppPlugin(options)` | Compiler plus `@afw/routes` and `@afw/server`: the factory `esdev.json` uses |
| `createAfwServer({ appDir, exclude, getCompiler, pages })` | `@afw/server` and the `.server` stubs, for custom pipelines |
| `createAfwPlugin({ target, failOnError })` | Compiler only, for custom pipelines and test configs |
| `createAfwRoutes({ appDir, exclude })` | Route map only |
| `afwPlugin(afwc, { target, failOnError })` | Compiler plugin for a `runtime:build` script |
| `resolveCompiler()` | Find `afwc`: `AFWC_BIN`, then the packaged binary, then a local Cargo checkout |
| `startCompilerServer(afwc, { sourceMap })` | A persistent `afwc serve` child: `{ compile, close }` |
| `closeCompilers()` | Stop every compiler child started in this process |
| `compileError(payload)` | Turn a compiler error reply into an `Error` with `.diag` |

```js
import { build } from "runtime:build";
import { afwPlugin, closeCompilers, resolveCompiler } from "@opentf/esdev-plugin-afw";

const { afwc } = await resolveCompiler();
const bundle = await build({ input: "app/page.jsx", plugins: [afwPlugin(afwc, { target: "csr" })] });
const { output } = await bundle.generate({ format: "esm" });
await bundle.close();
await closeCompilers();
```

All modules compile through one long-lived `afwc serve` process per plugin
instance, so the binary starts once per build.

## Documentation

| Doc | Purpose |
| --- | --- |
| [Installation](https://afw.opentechf.org/docs/getting-started/installation) | Creating and configuring a project |
| [Static generation](https://afw.opentechf.org/docs/deployment/static-generation) | `render: "static"`, what the build writes, upgrading from `ssg.js` |
| [Server rendering](https://afw.opentechf.org/docs/deployment/server) | `render: "server"` with a server target |
| [esdev plugins](https://esrun.opentechf.org/esdev/plugins) | How esdev loads and orders plugins |

## License

MIT — see [LICENSE](https://github.com/Open-Tech-Foundation/afw/blob/main/LICENSE).
