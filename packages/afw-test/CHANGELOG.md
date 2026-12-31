# @opentf/afw-test

## [Unreleased]

## [1.45.0] - 2026-12-31

### Changed

- Needs esdev 0.34 or newer. Older ones write `0s` as `0` when they minify CSS, which stops transitions, such as the
  UI kit's `Accordion`. On x86-64, that esdev needs a processor with AVX2 (Intel from 2013, AMD from 2015).

## [1.44.0] - 2026-12-30

_Dependency updates._

## [1.43.0] - 2026-12-29

### Changed

- Requires esdev `>=0.30.0`, as the documented setup does. The package said an older one would do.

## [1.42.0] - 2026-12-26

_Dependency updates._

## [1.41.0] - 2026-12-25

### Fixed

- `render()`, `rerender()` and `hydrate()` set props as a parent's JSX does: `rerender({ title })` reaches a
  component that passes `...rest` on, and `"data-*"` props are no longer lost.

## [1.40.0] - 2026-12-24

### Changed

- The README links to the API reference at its new address, `/packages/afw-test/api`.

## [1.39.0] - 2026-12-23

### Changed

- The `@opentf/afw` peer range is a caret (`^`), so a patch release of `afw` no longer conflicts with
  this package. It was one exact version.

## [1.38.0] - 2026-12-22

### Added

- `rerender(props)` on the `render()` result: sets new props on the mounted component in
  one update, keeping its state. A page or layout reads its props once, so it throws there.
- `screen`, `within`, `waitFor`, `waitForElementToBeRemoved` and `fireEvent`, re-exported
  from `@testing-library/dom`.
- `hydrate(Component, props)` from `@opentf/afw-test/hydrate`: renders on the server, lets
  the browser half adopt that HTML, and returns what `render()` does plus `serverHTML`. It
  throws when the server render fails or the HTML could not be adopted. A page is passed as
  its module, with `{ layouts }` around it; a page with content that starts hidden is
  built in the browser, as in an app. Needs the plugin option `target: "test"` and
  the matching `@opentf/afw` and `@opentf/afw-compiler`.

## [1.37.0] - 2026-11-19

_Dependency updates._

## [1.36.0] - 2026-11-17

_Dependency updates._

## [1.35.0] - 2026-11-13

### Changed

- `@opentf/afw-test/test` resolves to esdev's `runtime:test` by default, and to Vitest
  under the `vitest` export condition, which `@opentf/vite-plugin-afw` sets for test runs.
  Before, esdev needed a condition of its own and loaded Vitest without it. TypeScript in
  a Vite project: `"customConditions": ["vitest"]` (the Vite starters set it).

## [1.34.0] - 2026-11-13

### Added

- `@opentf/afw-test/test`: the test API (`test`, `it`, `describe`, `expect` and the
  lifecycle hooks) from one import in both workflows: `runtime:test` under the `esdev`
  export condition, Vitest otherwise. The AFW starters' tests use it, so the same test
  files run under `esdev test` and `vitest`.

## [1.33.0] - 2026-11-12

_Dependency updates._

## [1.32.0] - 2026-11-11

_Dependency updates._

## [1.31.0] - 2026-11-05

_Dependency updates._

## [1.30.0] - 2026-11-04

_Dependency updates._

## [1.29.0] - 2026-11-03

### Added

- `@opentf/afw-test/vitest`: a Vitest setup file that registers `cleanup` after each
  test, for the Vite + Node workflow. `render`, the queries and `userEvent` work
  unchanged under Vitest's `happy-dom` or `jsdom` environment.

### Changed

- `render()` without a DOM names both ways to get one: esdev's `--dom`/`--browser`, or
  a Vitest DOM environment.

## [1.28.0] - 2026-10-30


### Changed

- Package metadata: the npm description matches the README, `homepage` points at
  https://afw.opentechf.org/packages/afw-test instead of the GitHub README, and the keywords are refreshed.
- Project renamed **OTF Web → AFW — App Framework for the Web**. All package,
  binary and crate names move with it (no compatibility aliases): `@opentf/web*` →
  `@opentf/afw*`, `esdev-plugin-web` → `esdev-plugin-afw`, the `otfw`/`otfwc`
  binaries → `afw`/`afwc` (crate `otfw_cli` → `afw_cli`), `web.opentechf.org` →
  `afw.opentechf.org`, and the repo → `Open-Tech-Foundation/afw`.
- Rewrote the README: overview, install, configuration, API tables and links to the guides.
- `package.json` declares its MIT license, repository, homepage, issue tracker and keywords, and sets `publishConfig.access` to `public` so the scoped package publishes publicly.
- The published package includes the MIT `LICENSE` file, copied from the repository root by a new `build` script that the release workflow runs before publishing.

## [1.27.0] - 2026-10-07

### Changed

- Requires esdev `>=0.17.0`, whose native DOM realm supports the APIs `userEvent`
  needs (an extensible `navigator` for the clipboard stub, text selection and
  `Selection`). `userEvent.setup()` workflows now run under `--dom` as well as
  `--browser`.

## [1.26.0] - 2026-10-06

### Added

- Publish TypeScript declarations for `render`, `RenderResult` (bound Testing
  Library queries plus `container` and `unmount`), `cleanup`, `userEvent` and the
  `./setup` entry. Strict TypeScript tests in esdev's SPA and library starters
  now typecheck.

### Changed

- Requires esdev `>=0.16.0`.

## [1.25.0] - 2026-10-03

_Dependency updates._

## [1.24.0] - 2026-10-01

### Changed

- Run setup through esdev's `runtime:test` with its native DOM or browser mode.
  Remove the Bun JSX plugin and happy-dom dependency; configure JSX compilation
  through `@opentf/esdev-plugin-web` instead. Requires esdev `>=0.14.0`.
- Export the setup and browser runner explicitly and limit published files to the
  supported test helpers.

### Fixed

- `render()` mounts compiled custom elements using their registered `.tag` and
  assigns props before connection. Page factories use the framework's mount scope
  and lifecycle.
- `unmount()` and automatic cleanup dispose factory lifecycle and reactive scopes,
  remove mounted containers, and safely handle repeated calls.
- Failed renders remove their temporary container, and setup reports a clear error
  when neither DOM nor browser mode is enabled.

## [1.23.0] - 2026-08-12

_Dependency updates._

## [1.22.0] - 2026-07-31

_Dependency updates._

## [1.21.0] - 2026-07-30

_Dependency updates._

## [1.20.0] - 2026-07-29

_Dependency updates._

## [1.19.0] - 2026-07-25

_Dependency updates._

## [1.18.0] - 2026-07-25

_Dependency updates._

## [1.17.0] - 2026-07-25

_Dependency updates._

## [1.16.0] - 2026-07-24

_Dependency updates._

## [1.15.0] - 2026-07-18

_Dependency updates._

## [1.14.0] - 2026-07-18

_Dependency updates._

## [1.13.0] - 2026-07-08

_Dependency updates._

## [1.12.0] - 2026-07-08

_Dependency updates._

## [1.11.0] - 2026-07-07

_Dependency updates._

## [1.10.0] - 2026-07-07

_Dependency updates._

## [1.9.0] - 2026-07-07

### Added

- `browser-runner.js` — a `bun:test`-compatible `describe`/`test`/`expect` shim
  (`toBe`/`toEqual`/`toContain`/`toBeNull`/`toThrow`/`toBeDefined` + `.not`) that collects
  tests in-page and runs them via `window.__run()`, so the hi-fi runtime suites can run
  unchanged inside a real headless browser.

## [1.8.0] - 2026-07-07

_Dependency updates._

## [1.7.0] - 2026-07-06

_Dependency updates._

## [1.6.0] - 2026-07-06

_Dependency updates._

## [1.5.0] - 2026-07-05

_Dependency updates._

## [1.4.0] - 2026-07-05

_Dependency updates._

## [1.3.0] - 2026-07-05

_Dependency updates._

## [1.2.0] - 2026-07-03

_Dependency updates._

## [1.1.0] - 2026-07-01

_Dependency updates._

## 1.0.0

### Minor Changes

- bb1c71b: Upgrade to new architecuture.

### Patch Changes

- Updated dependencies [bb1c71b]
  - @opentf/web@0.5.0
