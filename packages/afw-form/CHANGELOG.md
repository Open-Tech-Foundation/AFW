# @opentf/afw-form

## [Unreleased]

## [1.43.0] - 2026-12-30

_Dependency updates._

## [1.42.0] - 2026-12-29

_Dependency updates._

## [1.41.0] - 2026-12-26

### Added

- `createForm({ schema })` validates with any Standard Schema library (Zod, Valibot, ArkType…), sync or
  async. The submit handler gets the schema's output, and the types come from the schema.
- `form.setErrors(errors)` replaces all errors, with a server function's `issues` or an errors object.
- `form.formError` is the error of the form as a whole: a schema issue without a path, the key `""` of an
  errors object, or `setError("", message)`.
- `form.list(path)` adds, inserts, removes and moves the rows of a list. Errors and touched flags move
  with their rows; with `splice` on the values they stay at the old index.
- `validate` and `validator` get a second argument: `signal`, aborted once the result is no longer needed,
  and `path`, the field being checked (`""` for the whole form).
- `debounce: 300` checks after typing only once it paused for 300 ms. Leaving a field and submitting
  still check at once.
- TypeScript checks the paths of `register`, `list` and `setError` against the form's values.

### Changed

- A path held in a plain `string` needs a cast to `FieldPath<T>` when the form's values are typed.
- The submit handler gets the values that were checked. An edit during an async validation was passed on
  unchecked.
- `isSubmitted` stays as it was when the submit handler sets an error. It became `true`.
- A schema passed as `validate` or `validator` throws an error that names the `schema` option.

### Fixed

- A form without a validator can be submitted again after `setError`. The error stayed and blocked every
  later submit; now editing the field or submitting again clears it.
- With an async validator, leaving a second field no longer discards the first field's result, and
  `reset()` discards the ones still running. Editing a field discards the check of its old value.
- An errors object may use dotted paths (`"user.name"`), as the documentation showed. They made the form
  invalid without an error on the field.
- A list's own error is no longer read as an error of its items.
- A field that has no value yet is marked as touched when the submit handler sets its error.

## [1.40.0] - 2026-12-25

### Added

- `register()` also returns `onValueChange(value)`, for components whose value is not text: a number, a
  list, a date range, files. Every field of `@opentf/afw-ui` uses it.

### Changed

- A refused submit moves the focus to the first field with an error, also when the submit handler calls
  `setError` for a refusal by the server. `focusError: false` turns it off.

### Fixed

- A refused submit marks every field with an error as touched, also one that has no value yet and an
  empty list. Errors shown only for touched fields stayed hidden.
- With an async validator, editing during a submit no longer lets an invalid form through.
- `register().isTouched` of a list or an object is `false` until a part of it is touched. It was a
  truthy object.
- `reset()` restores a list that got longer. Its extra items stayed as empty ones.

## [1.39.0] - 2026-12-24

### Changed

- The README links to the API reference at its new address, `/packages/afw-form/api`.

## [1.38.0] - 2026-12-23

### Changed

- The `@opentf/afw` peer range is a caret (`^`), so a patch release of `afw` no longer conflicts with
  this package. It was one exact version.
- Depends on `@opentf/std` 0.21, the version `@opentf/afw-ui` uses, so an app with both loads it once.

## [1.37.0] - 2026-12-22

_Dependency updates._

## [1.36.0] - 2026-11-19

_Dependency updates._

## [1.35.0] - 2026-11-17

### Added

- TypeScript declarations (`index.d.ts`): `createForm<T>` types `values`, `reset` and the
  `handleSubmit` callback from the form's value shape, plus the options, the `register`
  binding, the status flags and `FormErrors`.

## [1.34.0] - 2026-11-13

_Dependency updates._

## [1.33.0] - 2026-11-12

_Dependency updates._

## [1.32.0] - 2026-11-11

_Dependency updates._

## [1.31.0] - 2026-11-05

### Added

- `form.setError(path, message)` sets a field's error from outside the validator, such
  as a server function refusing the submit; an empty message clears it. The next
  validation of the field, or `reset()`, replaces it.

### Changed

- Depends on `@opentf/std` 0.20 (its `isEql` is now `isEqual`). An app whose server
  bundle resolved `@opentf/std` 0.20 failed to start with "does not provide an export
  named 'isEql'".

## [1.30.0] - 2026-11-04

_Dependency updates._

## [1.29.0] - 2026-11-03

### Fixed

- `handleSubmit` resets `isSubmitting` when the validator throws or rejects (a failed
  network check, a broken schema). The form used to stay in the submitting state, so a
  submit button disabled on `isSubmitting` never came back.
- Two `createForm` calls in one component no longer return the same form. Without a
  `key`, forms were cached by their `initialValues`, so a second form with equal (or no)
  initial values got the first one back and its own validator was ignored. Unkeyed forms
  are now identified by call order in the component body, and a remounted component
  still gets its forms back. Needs `@opentf/afw-compiler` with the host-stack fix, which
  makes `getCurrentInstance()` name every component.
- A registered field with no initial value starts empty. `register(path)` passed
  `value: undefined`, which an input displays as the text "undefined".

## [1.28.0] - 2026-10-30


### Changed

- Package metadata: the npm description matches the README, `homepage` points at
  https://afw.opentechf.org/packages/afw-form instead of the GitHub README, and the keywords are refreshed.
- Project renamed **OTF Web → AFW — App Framework for the Web**. All package,
  binary and crate names move with it (no compatibility aliases): `@opentf/web*` →
  `@opentf/afw*`, `esdev-plugin-web` → `esdev-plugin-afw`, the `otfw`/`otfwc`
  binaries → `afw`/`afwc` (crate `otfw_cli` → `afw_cli`), `web.opentechf.org` →
  `afw.opentechf.org`, and the repo → `Open-Tech-Foundation/afw`.
- Test suite titles say "AFW Forms Library" instead of "Web App Framework".
- Rewrote the README: overview, install, configuration, API tables and links to the guides.
- `package.json` declares its MIT license, repository, homepage, issue tracker and keywords, and limits the published files to `index.js`; the test suite no longer ships in the package.
- The published package includes the MIT `LICENSE` file, copied from the repository root by a new `build` script that the release workflow runs before publishing.

## [1.27.0] - 2026-10-07

_Dependency updates._

## [1.26.0] - 2026-10-06

_Dependency updates._

## [1.25.0] - 2026-10-03

_Dependency updates._

## [1.24.0] - 2026-10-01

### Changed

- Use stable `@opentf/std` `^0.19.0` instead of `^1.0.0-beta.2`.
- Track the workspace framework peer dependency and migrate form and component
  tests to esdev, replacing the Bun and happy-dom configuration.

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

- **Engine Rebuild:** Rebuilt the form engine on the `reactive()` store primitive.
- **Dependency Fix:** Normalized the peer dependency range for `@opentf/web` to `*` to improve compatibility.
- **Documentation:** Updated the forms documentation to reflect the new `reactive()` engine, including working examples.
- **Testing:** Restructured the test suite to adopt a fixture-per-component convention.


## 1.0.0

### Patch Changes

- Updated dependencies [bb1c71b]
  - @opentf/web@0.5.0
