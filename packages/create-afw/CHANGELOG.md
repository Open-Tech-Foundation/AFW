# @opentf/create-afw

## [Unreleased]

## [0.14.0] - 2026-12-31

### Changed

- Needs esdev 0.34 or newer. Older ones write `0s` as `0` when they minify CSS, which stops transitions, such as the
  UI kit's `Accordion`. On x86-64, that esdev needs a processor with AVX2 (Intel from 2013, AMD from 2015).

## [0.13.0] - 2026-12-29

### Changed

- The README of an esdev app with a server says how to give the production server access to a database:
  `--allow-net` for its address and its variables in `--allow-env`.

## [0.12.0] - 2026-12-25

### Added

- `--styling ui` (or `--ui`): an app on the UI kit, `@opentf/afw-ui` with its theme. It has a header, a
  sidebar that becomes a drawer on small screens, and its pages use the kit's components. Also a choice
  in `esdev create`.

### Fixed

- The command to enter the new folder is its full path when it is outside the current one, not a row of
  `../`.

## [0.11.0] - 2026-12-23

### Security

- The esdev app with a server builds the browser files into `dist/client`, so `dist/server.js`
  is no longer downloadable. In an existing app, update `@opentf/esdev-plugin-afw`, set the `web`
  target's `outDir` to `dist/client` in `esdev.json`, and `outDir` in `server.js` to
  `new URL("./client/", import.meta.url)`.

### Added

- The esdev app's `server.js` reads `ORIGIN` and `TRUST_PROXY`, for a proxy that ends TLS.
- The esdev app's `server.js` accepts request bodies up to 10 MiB, as the Node server does, and
  `MAX_BODY_BYTES` changes it. Existing apps have ES-Runtime's 128 MiB until they set
  `maxRequestBodySize` in `serve()`.
- An unknown URL gets the built-in 404 page in the esdev app's `server.js`, not the text `Not found`.

### Changed

- Depends on `@opentf/std` 0.21.
- The esdev docs starter and static app have no `ssg.js`, no `site-ssg` target and no
  `@opentf/afw-cli`: the plugin prerenders the site. Needs the matching `@opentf/esdev-plugin-afw`.

## [0.10.0] - 2026-12-22

### Added

- TypeScript projects have typed routes on (`typedRoutes: true`): a link to a page that does
  not exist is a type error once the dev server or a build has written `afw-routes.d.ts`.

## [0.9.0] - 2026-11-19

### Changed

- The esdev starters say what `esdev start` runs under `dev.servers` (ES-Runtime D235).
  An app with a server runs that server on port 3000, where it renders the pages and
  answers `/api`. Any other app, the docs site and the library are served by esdev on
  port 5173. Needs esdev 0.30 or later, which refuses `dev.run` and `dev.app`:
  `engines.esdev` is `>=0.30.0`.

- New projects have an inline icon (`<link rel="icon">` in `index.html`), so their pages
  no longer request `/favicon.ico` and log a 404 on every load. Replace it with your own.
- The static esdev starters build their prerender step to `dist/ssg.js`, which esdev 0.29
  removes once it has run (was `.ssg/ssg.js`, kept out of `dist/` so it was not deployed).
  `.ssg/` is no longer in `.gitignore`.
- The esdev server starters' `app/api/hello` route says API routes run on esrun (it said
  Node, which is the Vite starters').

### Fixed

- The esdev starters write a build target's output directory as `outDir`. esdev 0.29
  refuses `outdir`, so every new project failed its first build.

## [0.8.0] - 2026-11-17

### Changed

- The server starters' README says the server listens on port 3000, and that another
  `PORT` needs the same port in the `start` script's `--allow-listen`: esrun 0.48 grants
  an address, with no wildcards, so `PORT=8080` alone is refused.

## [0.7.0] - 2026-11-13

### Fixed

- The esdev starters, which esdev 0.28 could not use:
  - overlays for several options nest (`_option/server/yes/_option/language/ts/…`) instead
    of joining with `+`, which esdev refuses;
  - their tests load esdev's test API (`@opentf/afw-test/test` now defaults to it);
  - TypeScript projects typecheck: `tsconfig.json` names `@opentf/esdev-plugin-afw/client`
    for `@afw/routes` and `.css` imports;
  - a client-rendered app with a server serves the app shell for every page request
    (it answered `/` with 404 when the request did not ask for HTML);
  - `start` grants `--allow-listen=0.0.0.0:3000` (esrun needs an address), reads only
    `dist/`, and drops `--allow-net`, which the server does not use;
  - the styling question takes CSS when unattended, instead of a default.
- Vite TypeScript projects set `"customConditions": ["vitest"]`, for Vitest's test types.

### Removed

- The rendering names of earlier releases (`--render spa|ssr|ssg`) and the template
  names `spa`, `fullstack`, `ssr` and `ssg`. Use `--template app` with
  `--render client|server|static|mixed`, plus `--server` for a client or static app with
  a server.

## [0.6.0] - 2026-11-13

### Added

- The AFW starters for `esdev create` (`app`, `docs`, `library`) ship in this package,
  under `esdev/templates`, in esdev's template format. They are generated from the same
  source as the Vite templates (`scripts/write-esdev-templates.mjs`, run by `build`), so
  both workflows ask the same questions and write the same `app/` and `tests/`; only the
  toolchain's own files differ. `package.json` points esdev at them; they need esdev 0.28
  or later.
- The app template asks "How should pages render by default?": **Client**, **Server**,
  **Static** or **Mixed** (server by default, with a prebuilt `/about` and a client
  `/dashboard` to copy). The answer is written to `app/_config.js`, which any folder
  can override with its own. `--render client|server|static|mixed`; `spa`, `ssr` and
  `ssg` still work and mean client, server and static.
- Apps with a server get a server test (`tests/server/api.test.*`) beside the component
  tests, which move to `tests/ui/`.

### Changed

- Tests import their test API from `@opentf/afw-test/test`, so the same files run under
  Vitest and esdev.
- The library template's peer dependency on `@opentf/afw` is a caret range.
- Requires Node 24 or later (was 22).
- The scaffolder's own test suite builds the variants in parallel.

## [0.5.0] - 2026-11-11

### Changed

- The `docs` template no longer includes a blog by default.
  - You're asked "Add a blog?" (default no).
  - `--blog` / `--no-blog` set it from the command line.
  - `--no-interactive` leaves it out.
  - Without a blog, the site has no `app/blog/`, no `blog` config, no Blog nav link and
    no feeds.

## [0.4.0] - 2026-11-05

### Internal

- A test runs the website's tutorial as written: it scaffolds the app with the
  tutorial's `npm create` command, writes every code block labelled with a file path
  (including `[param]` folders), then runs the app's tests, builds it and checks the
  running server — the notes page, a note's page and its 404, and the server functions.
  A tutorial that drifts from the framework now fails here. No change to the published
  package.

## [0.3.0] - 2026-11-04

### Added

- `docs` template: an `@opentf/afw-docs` site on Vite — MDX docs and a blog, prerendered,
  with search, feeds, `sitemap.xml` and `llms.txt`.
- `library` template: components published as JSX source, `@opentf/afw` as a peer
  dependency, a preview app (`npm run dev`) and a Vitest test.
- Tailwind CSS: a styling choice for apps and libraries (`--styling tailwind`, or
  `--tailwind`), set up with `@tailwindcss/vite`.
- Apps with a server include server functions: `app/todos/todos.server.js`, called by
  the todos page and directly by its loader; after adding a todo the page calls
  `invalidate()` to reload its data.

### Changed

- An app's rendering and its server are separate choices: `--render spa|ssr|ssg` and
  `--server` / `--no-server` (SSR always has a server), so every combination is
  available — a prerendered site with API routes, say. The prompts ask for a template
  (`app`, `docs`, `library`), then only what it needs. The old template names
  (`spa`, `fullstack`, `ssr`, `ssg`) still work as shorthands for `app`.

- The scaffolder never starts the dev server. The "Install with … and start now?"
  prompt and `--immediate` are gone: it installs the dependencies with the package
  manager that ran it, then shows the command to start the dev server and exits.
  `--no-install` skips the install; a failed install warns and lists the install step.

## [0.2.0] - 2026-11-04

### Changed

- Interactive prompts like `create-vite`'s: arrow-key selection with descriptions, a
  project-name prompt, a package-name prompt when the folder name cannot be one, a
  choice for a non-empty target (cancel, remove its files, or ignore them), and an
  offer to install dependencies and start the dev server. Ctrl+C cancels cleanly.
- Flags: `--template fullstack-ts` style names, `--overwrite`, `--immediate` and
  `--no-interactive`; `-t` and `-l` short forms. Runs without prompts when there is
  no terminal.

### Fixed

- Scaffolding no longer fails when installed from npm. 0.1.0 looked for the sibling
  workspace packages when its build-time `versions.json` was missing and crashed with
  ENOENT. AFW versions now come from `versions.json`, the workspace, or the npm
  registry, and fall back to `latest` instead of failing.

## [0.1.0] - 2026-11-03

### Added

- New package: `npm create @opentf/afw` scaffolds an AFW app on Vite and Node, the
  workflow for server code that needs the Node ecosystem. Templates: `spa`,
  `fullstack`, `ssr` and `ssg`, each in TypeScript or JavaScript, with Vitest tests
  and dev, build, test and start/preview scripts. Projects depend on the AFW versions
  released with the scaffolder. Every template is tested end to end: scaffolded,
  tested, typechecked, built with `vite build` and run.
