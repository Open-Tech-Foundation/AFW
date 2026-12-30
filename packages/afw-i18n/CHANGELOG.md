# @opentf/afw-i18n

## [Unreleased]

## [1.43.0] - 2026-12-30

_Dependency updates._

## [1.42.0] - 2026-12-29

_Dependency updates._

## [1.41.0] - 2026-12-26

_Dependency updates._

## [1.40.0] - 2026-12-25

_Dependency updates._

## [1.39.0] - 2026-12-24

### Changed

- The README links to the API reference at its new address, `/packages/afw-i18n/api`.

## [1.38.0] - 2026-12-23

### Changed

- The `@opentf/afw` peer range is a caret (`^`), so a patch release of `afw` no longer conflicts with
  this package. It was one exact version.

## [1.37.0] - 2026-12-22

_Dependency updates._

## [1.36.0] - 2026-11-19

_Dependency updates._

## [1.35.0] - 2026-11-17

### Fixed

- `<T>` showed the raw key on first paint in Vite dev with server rendering, until the
  locale changed. It bound `t(id)` while `@opentf/afw-i18n` was still being imported,
  before the app's `createI18n` call. `t()` now re-runs when the catalogs change
  (`createI18n`, `setCatalog`, a finished `loadLocale`), so a translation bound early
  updates once its catalog arrives.

### Added

- TypeScript declarations (`index.d.ts`) for `createI18n`, `t`, `getLocale`,
  `loadLocale`, `locales`, `setCatalog`, `fmt` and `<T>`, with the `Catalog` and
  `I18nOptions` types.

## [1.34.0] - 2026-11-13

_Dependency updates._

## [1.33.0] - 2026-11-12

_Dependency updates._

## [1.32.0] - 2026-11-11

### Changed

- `T` is a plain re-export (no bare side-effect import). It registers on first use like
  every compiled component (or, with an older `@opentf/afw-compiler`, at import as before).

## [1.31.0] - 2026-11-05

_Dependency updates._

## [1.30.0] - 2026-11-04

_Dependency updates._

## [1.29.0] - 2026-11-03

### Fixed

- `t()` picks up catalog changes. `setCatalog()` and `loadLocale()` replaced a catalog
  but kept the messages already compiled from it, so a lazily loaded locale kept showing
  the default-locale fallback it had compiled before loading, and an updated catalog
  kept its old text.

## [1.28.0] - 2026-10-30


### Changed

- Package metadata: the npm description matches the README, `homepage` points at
  https://afw.opentechf.org/packages/afw-i18n instead of the GitHub README, and the keywords are refreshed.
- Project renamed **OTF Web → AFW — App Framework for the Web**. All package,
  binary and crate names move with it (no compatibility aliases): `@opentf/web*` →
  `@opentf/afw*`, `esdev-plugin-web` → `esdev-plugin-afw`, the `otfw`/`otfwc`
  binaries → `afw`/`afwc` (crate `otfw_cli` → `afw_cli`), `web.opentechf.org` →
  `afw.opentechf.org`, and the repo → `Open-Tech-Foundation/afw`.
- Added a README: overview, install, configuration, API and links to the guides.
- `package.json` declares its MIT license, repository, homepage and issue tracker.
- The published package includes the MIT `LICENSE` file, copied from the repository root by a new `build` script that the release workflow runs before publishing.

## [1.27.0] - 2026-10-07

_Dependency updates._

## [1.26.0] - 2026-10-06

_Dependency updates._

## [1.25.0] - 2026-10-03

_Dependency updates._

## [1.24.0] - 2026-10-01

### Fixed

- Keep `<html lang>` synchronized with the active locale, including locale changes
  during SPA navigation, so assistive technology uses the page's current language.
  Server rendering continues to use the static HTML shell's language attribute.

### Changed

- Track the workspace framework peer dependency and migrate tests to esdev's
  `runtime:test`.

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

_Dependency updates._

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

- **New Package:** Introduced `@opentf/web-i18n` featuring reactive ICU `t()` translations and `Intl` formatters.
- **Router Integration:** `fmt` and `getLocale` now automatically follow `router.locale` without requiring `createI18n`.
