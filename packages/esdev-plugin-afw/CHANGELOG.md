# @opentf/esdev-plugin-afw

## [Unreleased]

## [0.20.0] - 2026-12-31

### Changed

- Needs esdev 0.34 or newer. Older ones write `0s` as `0` when they minify CSS, which stops transitions, such as the
  UI kit's `Accordion`. On x86-64, that esdev needs a processor with AVX2 (Intel from 2013, AMD from 2015).

## [0.19.0] - 2026-12-30

_Dependency updates._

## [0.18.0] - 2026-12-29

### Security

- The `i18n` option, `{ locales, defaultLocale }`, as in the Vite plugin: the generated server's middleware,
  loaders and pages know the locale prefixes. An app that set its locales on the server itself served
  `/fr/admin` without the middleware that guards `/admin`.

### Added

- `revalidate` in a folder's `_config.js`: its pages are kept and refreshed by the server. A build without a server
  target says that it needs one.
- `i18n` also gives the broken-link check its locales, and a static site the pages of each locale. A static
  site without the option still reads `i18n` from `afw.config.js`.
- `emitApiBundle` writes the whole server: `dist/server/api.js` also exports `createHandler`,
  `serverFunctions` and `loaders`, and is written for an app that has only loaders or server functions.
- A build whose browser code calls server functions, but that has no server target, says so.

### Changed

- Requires esdev `>=0.30.0`, as the documented setup does. The package said an older one would do.
- Browser code that imports `node:*` or `runtime:*`, itself or through a package such as a database driver, is an
  error that names the file. The page did not load. `import("node:fs")` behind a check still works.

### Fixed

- `emitApiBundle` left out server functions, so a deployment built with it answered them with `404`. The
  middleware of a route group (`app/(app)/_middleware.js`) covered every page instead of the group's.
- A static site's pages and loaders get params checked by `_params.{js,ts}`, as in the browser and on a
  server. They got the raw strings.

## [0.17.0] - 2026-12-26

_Dependency updates._

## [0.16.0] - 2026-12-25

_Dependency updates._

## [0.15.0] - 2026-12-24

_Dependency updates._

## [0.14.0] - 2026-12-23

### Added

- `esdev build` prerenders a static site itself: pages, loader data, `sitemap.xml`, `robots.txt`,
  `404.html`, and for docs and blog sites the search index, feeds and `llms.txt`. Delete `ssg.js`,
  its `site-ssg` target, the `siteOutputPlugin` entry and `@opentf/afw-cli`. A project that keeps
  them builds as before. `prerender: false` turns it off.

### Changed

- `@opentf/afw` is a peer dependency, at the exact version this plugin's compiler matches. A
  mismatched pair is now reported on install, not by a failing build.
- A static site builds faster and in less memory: one process instead of two, no source maps for
  the bundle that is only rendered, and a link check that no longer holds up compiling.

## [0.13.0] - 2026-12-22

### Added

- `target: "test"`: the hydrating build with its server renderers in the same module, for
  `hydrate()` in `@opentf/afw-test/hydrate`. Needs the matching `@opentf/afw-compiler`.
- `typedRoutes: true` writes `afw-routes.d.ts` beside the app folder and keeps it in step with
  the pages, so TypeScript checks links, `navigate()` and `href()`. Needs the matching
  `@opentf/afw`.
- A build lists internal links that no page or API route answers, with their file and line:
  `href`s, `navigate()` calls and Markdown links. `brokenLinks: "error"` fails the build,
  `"off"` skips the check, and `ignoreLinks` lists paths something else answers. Needs the
  matching `@opentf/afw-compiler`.

## [0.12.0] - 2026-11-19

### Changed

- The README's `esdev.json` example writes a target's output directory as `outDir`, the
  spelling esdev 0.29 reads. The package itself is unchanged.
- The README's server example names its `dev.servers` entry, as esdev 0.30 reads it
  (`dev.run` is refused).

## [0.11.1] - 2026-11-17

_Dependency updates._

## [0.11.0] - 2026-11-13

### Added

- `@opentf/esdev-plugin-afw/client` types: `@afw/routes`, and `.md`, `.mdx` and `.css`
  imports. Add it to `tsconfig.json` `types`, as the starters do.

### Removed

- The `mode` option (`spa`, `ssr`, `ssg`), in `esdev.json` and in `createAfwPlugin`. Set
  how pages render in `app/_config.js`; without one, pages render in the browser. Passing
  `mode` is an error that says so.

## [0.10.0] - 2026-11-13

### Added

- Per-route render policies: each folder's `_config.js` decides how its pages render
  (`server`, `static`, `client`); the nearest one wins, then the root `app/_config.js`,
  then `mode`, now a shorthand for that default.
  - The route table marks client entries; `@afw/server` leaves their pages out of the
    server bundle, registers `_config.js` `paths`, and labels page responses with
    `x-afw-render`. Server and static pages are registered whenever the app is not an SPA.
  - Each module's compile target follows the app's shape; a dev build adopts
    server-rendered pages when the app has a server to render them.
  - A release build prints the route table. Configs are part of the generated modules'
    `dependsOn`, so editing one rebuilds them.

### Changed

- `esdev start` with `mode: "ssr"`: pages are rendered with the hydration marker and the
  browser build adopts them (compiler `hydrate-hot` target), as in production. Component,
  page and layout edits still refresh in place and keep their state.

## [0.9.0] - 2026-11-12

### Fixed

- Under `esdev start`, server-rendered pages (`mode: "ssr"`) are no longer marked for
  hydration. The dev browser build is CSR, which cannot adopt server DOM, so it
  rebuilt the page after a failed adoption attempt; it now builds it directly.

## [0.8.0] - 2026-11-11

### Fixed

- A `.tsx` module's compiled output is reported as `ts`, not `js`. afwc lowers the
  JSX and keeps the TypeScript, so calling it `js` made the first type annotation or
  `as` cast in a page a parse error in both browser and server builds; the bundler
  now strips the types.

### Changed

- Compiled modules are no longer marked `moduleSideEffects: true`.
  - Components register on first use (see `@opentf/afw-compiler`), so the bundler's own
    side-effect analysis is correct and unused components are dropped.
  - Safe with an older `@opentf/afw-compiler`: its module-level `customElements.define`
    is itself a side effect the bundler keeps, so nothing is dropped (and nothing
    shrinks) until the compiler is updated too.

## [0.7.1] - 2026-11-05

_Dependency updates._

## [0.7.0] - 2026-11-04

### Added

- Server functions (`query()` / `action()` in `*.server.{js,ts}` under `app/`): browser
  builds load the module as fetch stubs, server builds keep the real module.
  Importing a server-only helper into browser code fails the build.
- A virtual `@afw/server` module for server targets, the same one the Vite plugin
  generates: `createHandler({ files, fallback })` runs the app's middleware around API
  routes, server functions and loader data. Exports `apiRoutes`, `middleware`,
  `loaders` and `serverFunctions` too.
- `createAfwServer` and `lazyCompiler` for custom build drivers; `createAfwPlugin`
  takes `getCompiler` to share one `afwc serve` child.
- With `mode: "ssr"`, `@afw/server` also registers every page and exports
  `createPageRenderer({ shell })`: pass it as `createHandler({ renderPage })` and the
  server renders pages per request, with loader data and server functions in the same
  handler.

## [0.6.0] - 2026-11-03

### Changed

- The compiler client, target rules, compiler resolution and route discovery now come
  from `@opentf/afw-build`, the core shared with the Vite workflow. This package keeps
  its exports and behaviour and supplies the ES-Runtime host (`host.js`). Discovered
  routes are listed in sorted order instead of file-system order.

### Added

- `esdevHost`: the ES-Runtime host for `@opentf/afw-build`, for esdev build steps
  that use the shared core (the `@opentf/afw-cli` prerender does).

## [0.5.0] - 2026-10-30


### Changed

- The development refresh section of the README lists what now refreshes in place
  (metadata, headings, `$expose` methods, components beside helper exports) and what
  still reloads.
- Package metadata: the npm description matches the README, `homepage` points at
  https://afw.opentechf.org/docs/configuration instead of the GitHub README, and the keywords are refreshed.
- Project renamed **OTF Web → AFW — App Framework for the Web**. All package,
  binary and crate names move with it (no compatibility aliases): `@opentf/web*` →
  `@opentf/afw*`, `esdev-plugin-web` → `esdev-plugin-afw`, the `otfw`/`otfwc`
  binaries → `afw`/`afwc` (crate `otfw_cli` → `afw_cli`), `web.opentechf.org` →
  `afw.opentechf.org`, and the repo → `Open-Tech-Foundation/afw`.
- Rewrote the README: overview, install, configuration, API tables and links to the guides.
- The published package includes the MIT `LICENSE` file, copied from the repository root by a new `build` script that the release workflow runs before publishing.

### Changed

- Development refresh of a page or layout keeps its `$state` and leaves outer
  layouts and the inner page in place (with the matching `@opentf/web` and
  `@opentf/web-compiler`). The README describes the new behavior.

### Added

- Draft and scheduled Markdown pages (frontmatter `draft: true`, or a `date` later than
  now) are left out of the route table in production builds, so their text reaches no
  bundle. `esdev start` keeps them. `isUnpublishedPage(path)` exposes the rule.

### Fixed

- In a server build, a plain JS module that imports `@opentf/afw` resolves to the
  DOM-free `@opentf/afw/server` entry again. The resolver still matched the pre-rename
  `@opentf/web` name, so such modules got the browser runtime.

## [0.4.0] - 2026-10-06

### Changed

- Requires esdev `>=0.16.0`, which fixes production route chunks importing an
  unhashed `entry.js`.

### Fixed

- Resolve framework imports in shared JavaScript/TypeScript modules to the DOM-free server entry for server targets; browser and explicit CSR/hydration targets keep the browser entry.

## [0.3.0] - 2026-10-03

### Added

- Export discovered loader route patterns as `loaderRoutes` from `@otfw/routes`, without bundling server loader modules in the browser.

- Request component/page refresh output for hot browser CSR builds through esdev's
  existing HMR API. Release, server and test output stays free of refresh code.
- Local-package Chromium regressions cover compatible state, cleanup, refs,
  slotted/co-located children, route refresh and reload fallbacks.

### Changed

- Require esdev `>=0.15.0` for the compiler package resolver used by bundled
  prerender entries and isolated package installations.

### Fixed

- Route discovery rejects unsupported Markdown/MDX 404 files with a clear error
  instead of registering them as homepage routes.

## [0.2.0] - 2026-10-01

### Added

- Compiler transforms now return source maps to esdev for original JSX/TSX
  expressions, statements, and callbacks. Esdev handles final bundle composition.
- Optional mapped compiler-service responses, preserving plain JavaScript service
  callers and compatibility with binaries that predate source-map output.
- Source-map tests cover CSR/SSG/hydrate, Unicode columns, inline CLI maps, and
  esdev remapping an error in a dynamically imported bundle to the original JSX.

- Default `createWebPlugin` factory combines JSX compilation and `@otfw/routes`
  for native esdev starter configs without an explicit export name.
- `mode: "spa" | "ssg" | "ssr"` chooses CSR, server rendering, or hydration
  using esdev's command/platform hook context. Explicit compiler targets remain
  supported. The default starter factory fails on compiler errors.
- Standalone starter integration verifies published package files, browser and
  server build targets, and execution of a stateful server-rendered route.

- Initial release: OTF Web plugins for esdev's `runtime:build` bundler.
- **`otfwPlugin` / `createOtfwPlugin`** — compile `.jsx`/`.tsx` (and
  `.mdx`/`.md`) through the `otfwc` IR compiler (csr/ssg/hydrate targets,
  diagnostic stubs unless `failOnError`, per-module `onResult` reporting).
  The project-plugin factory resolves the compiler lazily. In esdev 0.14+,
  top-level project plugins also compile unbundled test and script imports;
  JSX tests need no precompile step.
- **Compiler service** — `resolveCompiler` (OTFWC_BIN, packaged prebuilt,
  Cargo workspace fallback; fully injectable), one persistent `otfwc serve`
  child per plugin instance (`startCompilerServer`, `closeCompilers`), and
  structured diagnostics (`compileError`).
- **`createOtfwRoutes`** — Next.js-style file conventions as a virtual
  `@otfw/routes` module (`{ pages, guard }`) crawled from `app/` with the
  runtime `Glob`.
