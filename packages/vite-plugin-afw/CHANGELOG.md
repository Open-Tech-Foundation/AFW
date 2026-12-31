# @opentf/vite-plugin-afw

## [Unreleased]

## [0.18.0] - 2026-12-31

### Fixed

- `vite build` printed the table of routes, and its warnings, once per environment: three times for an app with a
  server.

## [0.17.0] - 2026-12-30

_Dependency updates._

## [0.16.0] - 2026-12-29

### Security

- The production server does not serve a file that a symlink in `dist/client` points to outside it. For a
  linked uploads folder, set `FOLLOW_SYMLINKS=1` or `startServer({ followSymlinks: true })`.

### Added

- `revalidate` in a folder's `_config.js`: its pages are kept and refreshed by the server, which a static app then
  ships too. Kept pages have an `ETag`, so an unchanged one is a `304`.

### Changed

- An app file in the browser build that imports `node:*` or `runtime:*` is a build error that names it. Vite put an
  empty stub in its place and shipped the file. Move the code to a `*.server.js` file, or import it with
  `import("node:fs")` behind a check. Packages and polyfills are left alone.

## [0.15.0] - 2026-12-26

_Dependency updates._

## [0.14.0] - 2026-12-25

_Dependency updates._

## [0.13.0] - 2026-12-24

### Fixed

- The dev server loads pages that use an installed `@opentf/afw-ui`. It pre-bundled the kit as React
  code, and the page failed on `react/jsx-runtime`.

## [0.12.0] - 2026-12-23

### Security

- The Node server refuses to map a disguised path (`/%61dmin/`, `//admin/`, `..%2f`) to a file.
  In a static site with a server, such a path reached a page its folder's `_middleware` guards.
- Request bodies are read up to 10 MiB, then answered with `413`. `MAX_BODY_BYTES` or
  `startServer({ maxBodyBytes })` changes the limit.

### Added

- The Node server answers `Range` requests with `206`, so videos can seek and downloads resume.
- Content types for video, audio, PDF, CSV, WebVTT, TrueType and OpenType fonts, and ZIP files. They
  were sent as `application/octet-stream`.
- `ORIGIN` and `TRUST_PROXY=1` (`startServer({ origin, trustProxy })`): the app's public URL
  behind a proxy that ends TLS.
- `_params.{js,ts}` files check route params; adding, editing or deleting one updates the dev server.
- Without an `app/404.jsx`, the server and `vite preview` answer browsers with a built-in 404 page.
- The Node server compresses text with brotli or gzip (`COMPRESS=0` or
  `startServer({ compress: false })` turns it off), and answers `304` for built files and static
  pages the browser already has. `withHttpCaching(handler)` does the same in a custom server.
- The Node server stops cleanly on `SIGTERM` and `SIGINT`: requests in progress finish, for up to
  8 seconds (`SHUTDOWN_TIMEOUT` or `startServer({ shutdownTimeout })`).

### Changed

- `public/` is no longer copied into `dist/server` as well; `dist/client` has it.
- The broken-link check uses a compiler process of its own, so it no longer holds up the build.

## [0.11.0] - 2026-12-22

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

## [0.10.0] - 2026-11-19

_Dependency updates._

## [0.9.0] - 2026-11-17

### Added

- A server-only edit in the dev server (`*.server.*`, `loader.*`, `layout.loader.*`,
  `_middleware.*`, `route.*`) sends `afw:server-update` once Vite has dropped the old
  module, and the page refetches its data in place.

### Fixed

- Editing a `loader.*` no longer reloads the page in the dev server. The browser's
  route table watches loader files for their paths only, and Vite reloaded for them as
  for any module nothing accepted.

- `vite build` prints the route table, and the route-policy warnings, once. Vite resolves
  the config again for each environment it builds, so they appeared three times.

## [0.8.0] - 2026-11-13

### Added

- Test runs resolve the `vitest` export condition (beside Vite's defaults), so
  `@opentf/afw-test/test` gives Vitest's test API.

### Removed

- The `mode` option (`spa`, `ssr`, `ssg`). Set how pages render in `app/_config.js`
  (`export default defineRoute({ render: "server" })`); without one, pages render in the
  browser. Passing `mode` is an error that says so. `startServer({ mode })` is now
  `startServer({ render })`, taking `client`, `static` or `server`.

## [0.7.0] - 2026-11-13

### Added

- Per-route render policies: each folder's `_config.js` (`defineRoute({ render })`)
  decides how its pages render, `server`, `static` or `client`; the nearest one wins,
  then the root `app/_config.js`, then `mode`, now a shorthand for that default.
  - The app's overall shape follows from the routes: a server ships when any route renders
    per request; a fully static app prerenders everything as before.
  - A server app prebuilds its static routes (with `_config.js` `paths` for dynamic
    ones) and serves them inside the middleware chain; unlisted pages render on request.
  - Client routes never enter the server bundle: the server sends their layouts, an empty
    region and their loader data, and the browser builds the page.
  - Page responses carry `x-afw-render`, the build prints a route table and writes
    `routes.json` beside the client build, and the dev server renders each route as
    production does, static pages included. A config edit applies after a reload (a
    restart when the app's shape changes).
- `prerenderedPages(clientDir)` (`@opentf/vite-plugin-afw/server`): the `readStatic` a
  custom server passes to `createPageRenderer`.
- The dev server renders pages on the server with `mode: "ssr"`, into `index.html` as Vite
  serves it, and the client adopts them as in production. Component, page and layout edits
  still refresh in place and keep their state. Only requests that accept HTML are
  rendered; `spa` and `ssg` dev servers render on the client as before.
- `PUBLIC_*` environment variables reach components as `import.meta.env.PUBLIC_*`,
  the same names as the esdev workflow.
  - The plugin sets Vite's `envPrefix` to `PUBLIC_`, so `VITE_*` variables are no
    longer exposed. An app that sets `envPrefix` itself keeps its own value.
  - The server render (SSG/SSR) and the client bundle get the same values, so
    hydration matches; every other variable stays out of both.

### Fixed

- In the dev server, editing a server file now rebuilds `@afw/server` when it registers
  the app's pages (its `?pages` variant was never invalidated).

## [0.6.0] - 2026-11-12

### Added

- Edits to `loading.jsx` and `error.jsx` files regenerate the route modules, like
  pages and layouts.

## [0.5.0] - 2026-11-11

### Changed

- Compiled modules are no longer marked `moduleSideEffects: true`.
  - Components register on first use (see `@opentf/afw-compiler`), so Vite's own
    side-effect analysis is correct and unused components are dropped.
  - Safe with an older `@opentf/afw-compiler` (its module-level define keeps its modules);
    the size win needs both updated.

## [0.4.0] - 2026-11-05

_Dependency updates._

## [0.3.0] - 2026-11-04

### Added

- Server functions (`query()` / `action()` in `*.server.{js,ts}` under `app/`): browser
  code gets fetch stubs in place of the module, the server gets the real module, and
  the dev server and the built Node server answer `<folder>/__fn/<id>` inside that
  folder's middleware. Importing a server-only helper into browser code fails the
  build; so does calling a server function from a build with no server
  (`server: false`). An app with only server functions ships a server under
  `server: "auto"`. Editing a `.server` module updates its endpoints without a restart.
- Component libraries that publish JSX source work from `node_modules`: any
  dependency that declares `@opentf/afw` (as a peer or dependency) is compiled like
  AFW's own packages — kept out of dev pre-bundling, bundled into server and
  prerender builds, and inlined for Vitest. `afwSourcePackages(root)` lists them.

## [0.2.0] - 2026-11-04

### Fixed

- Vitest compiles AFW's packages in installed apps. The test-mode inline rule matched
  `@opentf/*` package names only, but Vitest checks resolved paths under
  `node_modules`, so a test importing `@opentf/afw` failed with "Unknown file
  extension .jsx". (Inside the AFW repository the packages are workspace symlinks
  outside `node_modules`, which hid it.)

## [0.1.0] - 2026-11-03

### Added

- New package: AFW for Vite, the Node half of AFW's two official workflows. Compiles
  components, pages and Markdown through the shared `@opentf/afw-build` core, generates
  `@afw/routes` (reloaded when route files are added or removed), refreshes components,
  pages and layouts in place during development, reports compile errors through Vite's
  overlay, and leaves drafts and refresh code out of release builds.
- Server routes on Node. In development, API routes, `_middleware` and loaders run
  inside Vite's dev server and pick up edits and new files without a restart; module
  and asset requests never reach the app's middleware. `vite build` on an app with
  server files also emits `dist/server/index.js`, a Node server (`node
  dist/server/index.js`, `PORT`/`HOST`) that serves `dist/client` behind the app's
  middleware, and `dist/server/app.js` for custom servers. The `server` option
  (`"auto"`, `true`, `false`) controls the server build.
- Rendering modes. `mode: "ssr"` builds a hydrating client and a Node server that
  renders each page request (loaders run with the request and middleware `locals`;
  unknown pages render the 404 page with status 404). `mode: "ssg"` prerenders every
  route at build time: a static site in `dist/`, or `dist/client` beside the Node
  server when the app has server routes. A failed page fails the build. `baseUrl`
  feeds canonical links and `sitemap.xml`. The dev server renders pages on the client
  in every mode, as esdev's does.
- SSG builds let other plugins take part through their `api`: `afwPrerenderData()`
  supplies the site URL and per-page last-updated times, `afwFinish()` post-processes
  the prerendered site (used by `@opentf/afw-docs/vite`).
- `vite preview` of an `ssg` build serves each prerendered page at its clean URL
  (`/docs/intro`, not only `/docs/intro/`) and `404.html` with status 404 for unknown
  pages. Vite's preview served the home page's HTML for both, which the client then
  rebuilt over.
- Vitest support. In Vitest (mode `test`), modules compile for the test's DOM
  environment: client rendering, no refresh code, framework imports unchanged, and
  AFW packages inlined so the JSX they ship is compiled. Pair it with
  `@opentf/afw-test/vitest`.
- Type declarations: the plugin's options (`index.d.ts`), the Node server runtime
  (`server.d.ts`), and `@opentf/vite-plugin-afw/client` for app code, which types the
  `@afw/routes` module and Markdown page imports (add it to `compilerOptions.types`).
- The generated server modules resolve the plugin's own dependencies
  (`@opentf/afw-build`) from the plugin. Under a strict layout such as pnpm's, an app
  could not resolve them and SSG and SSR builds failed.
- `.tsx` modules have their TypeScript types stripped after compiling. They were
  left in the output, so a typed `.tsx` component failed to parse.
