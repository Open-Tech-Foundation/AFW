# @opentf/afw-compiler

## [Unreleased]

## [0.35.0] - 2026-12-31

### Changed

- Needs esdev 0.34 or newer. Older ones write `0s` as `0` when they minify CSS, which stops transitions, such as the
  UI kit's `Accordion`. On x86-64, that esdev needs a processor with AVX2 (Intel from 2013, AMD from 2015).

## [0.34.0] - 2026-12-30

### Changed

- An event handler that may return `false` no longer cancels the event. Needs the matching `@opentf/afw`.
- A top-level function with a lowercase name that returns JSX is a helper to call: `{row(item)}`. It stays a
  component if it is the default export, is exported under a capitalized name, or uses `$state` and the like.

### Fixed

- A function that returns JSX inside an object or another function, such as
  `(name) => ({ name, icon: () => <Avatar name={name} /> })`, was compiled to a component and could not be called.
- A file with only such helpers and values, and no component, compiles.

## [0.33.0] - 2026-12-29

### Added

- `_config.js` takes `revalidate`, a number of seconds.

### Changed

- Requires esdev `>=0.30.0`, as the documented setup does. The package said an older one would do.

### Fixed

- A component that a fresh build uses first during hydration no longer doubles the others in the page: compiled
  components register through the runtime. Needs the matching `@opentf/afw`.

## [0.32.0] - 2026-12-26

### Fixed

- The index of a keyed list compiles to a live value, as its item does. A list whose items do not use the
  index, or that has no key, compiles as before. Needs the matching `@opentf/afw`.

## [0.31.0] - 2026-12-25

### Changed

- `...rest` compiles to an object that follows the caller, and a spread knows the attributes written around
  it, so their order holds when a value changes. Needs the matching `@opentf/afw`.

### Fixed

- A prop with a default keeps it in the browser when a wrapper passes the prop on without a value
  (`<Button label={label}/>`, where `label` was not given). The default was replaced with nothing,
  while the server rendered it.

## [0.30.0] - 2026-12-23

### Security

- A JSX value on the server compiles to `ssgHtml(…)`, and `children` read as a value to
  `ssgChildren(…)`, instead of a plain `{ __html }` object that data could imitate. Needs the
  matching `@opentf/afw`.

### Changed

- **May stop a build that used to pass:** a macro or lifecycle hook the compiler cannot collect
  is now an error with its place in the source. These compiled silently, then threw
  `$state is not defined` in the browser or did nothing. The error says what to write instead.
  - `$state`, `$derived`, `$ref` and `$context` anywhere but as a variable's whole initial value
    at the top level of a component: in a helper, at module level, in a condition or destructured.
  - `$effect`, `$expose`, `onMount`, `onCleanup`, `onResize`, `onMediaQuery` and
    `onVisibilityChange` anywhere but as a statement at the top level of a component. For
    `onCleanup` inside `$effect` or `onMount`, return the cleanup.
  - Your own function or prop with a hook's name (an `onResize` prop) is not affected.
- Source maps are about a quarter of the size: copied code maps once per token, not once per
  character.
- A hydrating page carries the markup of a code fence, or of a `<RawHtml>` with a fixed `html`,
  once instead of twice. Needs the matching `@opentf/afw`.

### Fixed

- A module-level function that returns JSX and sits in an object or array, such as
  `const COLUMNS = [{ cell: (row) => <b>{row.name}</b> }]`, hydrates. It threw
  `row is not defined`.
- `$derived({ a: n })` derives the object. It compiled to a function with an empty result, so the
  value was `undefined`, and `$derived({ ...a, b })` stopped the build with a syntax error.
- MDX: an expression ends at its own closing brace, not the first one, so
  `<Tabs tabs={[{ label: "npm" }, { label: "pnpm" }]} />` compiles. An `export` may hold blank lines.
- Markdown: a code block is focusable, so the keyboard can scroll it, and a task-list checkbox is
  labelled "Completed task" or "Incomplete task".
- A hydrating component's `...rest` includes the props the server sent. Needs the matching
  `@opentf/afw`.
- A component that renders `<select>{children}</select>` hydrates the served `<select>` instead of
  building a new one.
- A helper that returns JSX from a condition (`const item = (x) => x ? <a/> : <b/>`) hydrates. It
  was compiled as a JSX value, so calling it failed and the component was rebuilt.
- The `value` of a `<select>` or `<textarea>` is set as a property, after a select's options,
  and rendered on the server with `ssgControl`. Needs the matching `@opentf/afw`.
- A large server-rendered component no longer crashes the build. Its HTML compiled to one long
  `a + b + …` expression, which overflowed the bundler's stack at a few thousand `{value}`s.
- A component's teardown runs every cleanup, through `runCleanups`. Needs the matching
  `@opentf/afw`.
- A component that throws on the server is reported instead of dropped. Needs the matching
  `@opentf/afw`.

## [0.29.0] - 2026-12-22

### Added

- `$id()` macro: `const id = $id();` at the top level of a component lowers to
  `componentId(n)`, numbered in source order, on the CSR, hydrate and server targets. A
  misplaced call (in a handler, effect, condition, loop or the JSX, with `let` or
  arguments, at module scope, or in a page or layout) is a compile error that says where
  it belongs.
- `--target=test` (and the `test` serve target): the hydrate module followed by its server
  renderers, for `hydrate()` in `@opentf/afw-test`.
- `afwc serve` answers a `links` request: a module's internal links with their positions, for
  the build's broken-link check.

### Changed

- A signal (`const Tag = $derived(a ? A : B)`), a destructured component prop
  (`{ icon: Icon }`) or a function declared inside a component, used as `<Tag/>`, is a
  compile error at the tag. It compiled to an `<undefined>` element. A plain local that
  holds a component (`const Icon = item.icon`) still works.

### Fixed

- `children` works as a value in a page or layout: `{show && children}`,
  `show ? children : <p/>`, `const body = children`, `<Box main={children}/>`,
  `const { children } = props` and `return children`. A destructured `children` threw
  "children is not defined", and the server printed the page as escaped text.
- A component that renders `{show && children}` keeps its content working after a
  server-rendered load. The caller's handlers and bindings in it were not connected.
- The server renderer of a component with a `{children}` slot says so, which lets
  `@opentf/afw` build children the component hides at first.
- A fragment inside a condition (`{open && <>…</>}`) hydrates. The page or component around
  it was rebuilt on load, with a compiler warning. Needs the matching `@opentf/afw`.
- Markdown reference links and images (`[text][id]`, `[text][]`, `[text]`, `![alt][id]`) render.
  They were dropped from the page with their text, without a warning.
- A component can be used as a value in the module that declares it: `export default Star;`
  and `export { Star }` after the declaration, a lookup table (`{ star: Star }`), and a
  tag in a module-level statement (`const TABS = [<Star/>]`). Each threw
  `Star is not defined`, on the client and the server.
- `export default Page;` in a route file exports the page, like
  `export default function Page`. A page that is also a named export gets a warning.
- The tests of a `? :` / `&&` region are emitted apart from its branches, so the region
  rebuilds only when a test's result changes. A nested test runs only when its branch is
  reached. Needs the matching `@opentf/afw`.
- A component's `{children}` slot inside a `<p>` (`<p>{children}</p>`, a Text component)
  hydrates in place. It was refused as a reparse hazard: the component rebuilt on every
  page load and the compiler warned in every app that used it. It is now a recoverable
  paragraph region, like a component inside a `<p>`: inline content adopts as served, and a
  block element the caller slots in costs only that paragraph a rebuild, which keeps the
  caller's nodes. A page or layout `{children}` in a `<p>` is still refused. Needs the
  matching `@opentf/afw`.
- Server rendering: a component's slot children render where the component places them,
  not before it runs. A component that wraps its `{children}` in a `<ContextProvider>`
  (`<Tabs>` around its `<Tab>`s) now provides to them on the server; they used to read
  the context default and render different markup than the client. Slotted content also
  renders once: a destructured `children` value no longer renders it a second time.
- `on*` handlers for events with no handler property (`onfocusin`, `onfocusout`, touch
  events on desktop, `onbeforematch`, custom events) are bound with `addEventListener`.
  They used to be assigned as properties that the browser never calls, so the handler
  silently never ran. On a child component, `on*` props it does not declare listen on
  its element (`setHandler`), where bubbling events from its content arrive.
- A component whose queued `connectedCallback` runs while it is detached (a parent
  moving its slot children into a provider, or a hot build's `replaceChildren`) waits
  until it is connected again. It used to build right away, resolve `$context` against
  no provider and keep the default for good — compound components such as a dialog's
  trigger lost their context in Chrome.
- Server rendering supports rest props (`function Button({ variant, ...rest })`) and
  nested prop destructures (`{ user: { name } }`). Both used to emit a warning and render
  the component as empty HTML until the client rebuilt it.
- A rest-prop snapshot moves the forwarded attributes off the host instead of copying
  them, so a forwarded `role`, `id` or `aria-*` is no longer on both the host and the
  inner element. It no longer forwards the host's styling hook (`afw-<name>`) or the
  framework's host markers (`data-h`, `data-hp`, `data-afw-uid`). The consumer's own
  classes still forward.

## [0.28.0] - 2026-11-19

### Changed

- `afwc docs index` is linear in each page's size and indexes pages in parallel. It used
  to scan every text span for each word and every earlier character for each heading, and
  kept every page parsed in memory at once: a 1.3 MB page took 4.6 s and now takes 0.18 s,
  and 1,013 docs pages take 0.28 s instead of 1.5 s. The output is unchanged in form, and
  the same on any number of cores.
- Search tokens: punctuation around a word is no longer part of it (`routing.`, `--dom`),
  which removed 17% of the terms of this repository's site index (5,769 → 4,765); acronyms split
  (`HTMLElement` → `html`, `element`); terms over 64 bytes are dropped; Chinese and
  Japanese text is indexed as overlapping character pairs.

### Fixed

- The text of inactive tab panels (`role="tabpanel"` with `hidden`) and of
  `hidden="until-found"` content is indexed. It was skipped as hidden.
- A page title taken from its `h1` is counted once, not twice.
- `afwc docs inspect --term` normalizes the term the way indexing does.
- A `.map()` whose item is a fragment or a conditional hydrates. The server brackets each
  such item with region markers and the hydrate target claims them; the hydrate target
  used to report "fragment / multi-node root is not supported", so a page had no `hydrate`
  export and a component rebuilt its server DOM.

## [0.27.0] - 2026-11-17

### Fixed

- JSX returned by a callback inside a hole (`flatMap`, `Array.from`, `reduce`, an inline
  function) builds where it is written, on the client and hydrate targets. It was hoisted
  out of the callback and threw `ReferenceError` for the callback's parameters.
- `xs.map(…).filter(Boolean)` (a `.map` whose result the expression keeps using) is a
  plain array. It was lowered as a list region, and the next method call threw on it.


- `.map` callbacks that destructure their item (`({ id, done }) =>`, `([key, value]) =>`)
  compile to lists. They compiled to an empty fragment, so the list rendered nothing.
  Destructured names follow keyed item updates.
- Hydratable components wait for function props (callbacks, render props) before they
  adopt (`awaitHydrationProps`), and their property setters resume them.
- `$context` on the server reads the enclosing `<ContextProvider>` (`ssgContext`), not the
  context default.


- The `ssg` target exports a component declared with a named export
  (`export function Badge()`) under its name. A page importing `{ Badge }` got
  `undefined`, and every server render of that page threw reading `Badge.tag`.
- `<math>` and its descendants are created in the MathML namespace on the client and
  hydrate targets (an `<svg>` inside one is SVG). They were HTML elements, so the browser
  did not render the formula.

- JSX returned by a callback reads the callback's parameters in server-rendered builds:
  `const row = (item) => <li>{item.name}</li>`, or
  `fallback={(error, reset) => <p onclick={reset}>{error.message}</p>}`.
  - The `ssg` target wrote the arrow's body as `{ __html: … }`, a block, so it returned
    `undefined` and the server rendered nothing. The marker is now parenthesized.
  - The `hydrate` target defined the JSX's build and adopt functions above the
    statement, outside the callback, so `build()` threw a `ReferenceError` for `item`,
    `error` or `reset`. They are now defined where the JSX is written.

## [0.26.0] - 2026-11-13

### Added

- `route-config` (`afwc serve`): reads a folder's `_config.{js,ts}` render policy without
  running it. `render` (`server`, `static`, `client`) and `data` (`server`, `client`) must be
  string literals, since they decide what each bundle contains; `paths` may be any expression
  and is reported as present. Unknown keys, spreads, computed keys and the caching keys of a
  later phase (`revalidate`, `cache`) are errors pointing at the offending code.
- `hydrate-hot` target (`afwc serve`; `afwc build --hot --target=hydrate`): the hydrate
  target with development refresh, for dev servers that render pages first.
  - Components adopt server DOM on first paint and register for refresh; `$state` lives in
    the refresh slots on both the adopt and build paths, so an edit after hydration keeps it.
  - A component that cannot adopt rebuilds as before, with refresh.
  - A default-export page's `hydrateAt` is wrapped by `registerHotHydrate`, so the route
    refresh finds the adopted view.

## [0.25.0] - 2026-11-12

### Added

- `transition`, `in` and `out` expression props on HTML elements compile to
  `setTransition` on the client and hydrate targets, and are left out of the server
  HTML. On components they stay ordinary props; SVG filter primitives keep `in` as an
  attribute.
- A string-valued transition prop on an HTML element (`transition="fade"`) fails with a
  located error that shows the expression form.
- A module-level `const Name = () => import("./x.jsx")` (optionally `.then((m) => m.X)`,
  optionally exported) is rewritten to `lazyComponent(<loader>, "afw-lazy-…")`. The
  `import()` stays in place, so bundlers still split the chunk, and the tag is derived
  from the module and binding, the same in every target. Other shapes are left alone.
- `<Pending>` compiles to the `afw-internal-pending` built-in. The build and the
  hydration adoption of its children are bracketed by `enterPending`/`exitPending`, so
  a resource read there makes the boundary wait on it.

## [0.24.0] - 2026-11-11

### Changed

- **Breaking:** a compiled component registers its Custom Element the first time its
  `tag` is read, not when its module loads.
  - The class gets a `static get tag()` that calls `customElements.define` once. There
    is no longer a module-level `customElements.define(...)`.
  - Every place that creates, claims (hydration) or server-renders a component reads its
    `.tag` first, so rendering and hydration work as before.
  - The module has no import-time side effect, so bundlers drop components that nothing
    uses. Importing one component from a library barrel no longer bundles the whole
    library.
  - Exceptions that keep a plain `static tag`:
    - framework built-ins (`<Link>`, addressed by its literal `afw-link` tag, still
      registers on import);
    - hot (dev) builds, where the refresh runtime defines the element.
  - Migration: a component used only in plain HTML (never rendered from JSX) must be
    registered by reading its tag once (`Badge.tag`). Create instances with
    `document.createElement(Badge.tag)`: `new Badge()` before the tag has been read
    throws `Illegal constructor`.

- **Breaking:** MDX code fences are no longer syntax-highlighted by the compiler.
  `syntect` is removed.
  - A fence is now plain, escaped code:
    `<pre class="afw-code-pre"><code class="language-…">…</code></pre>`. The language is
    lowercased, and there is no class without one.
  - The `.afw-code` header and copy button are unchanged.
  - Docs sites get highlighting from `@opentf/afw-docs`.
  - Any other app can color fences with a highlighter that reads `language-*` classes.

## [0.23.0] - 2026-11-04

### Added

- `afwc serve` answers a `server-exports` request: the exports of a `*.server` module
  and which are server functions (`query()` / `action()` from `@opentf/afw/server`,
  under any local name), without running the module. `export * from`, re-exports and
  destructured exports are errors with their position, so a server function is never
  missed or exposed by accident.

## [0.22.0] - 2026-11-03

### Added

- `@opentf/afw-compiler/node`: `afwcPath()` for Node, for the Vite workflow. Same
  binaries, `AFWC_BIN` override and decompress-on-first-use as the ES-Runtime resolver.

### Fixed

- Every component (not pages) brackets its connect with `enterHost`/`exitHost`, as
  `getCurrentInstance()` documents. Only `$context` consumers did, so other components
  saw no instance, or a `$context` parent's when nested inside its connect. Libraries
  that scope state per instance, such as `createForm`, got the wrong one.

## [0.21.0] - 2026-10-30


### Changed

- Package metadata: the npm description matches the README, `homepage` points at
  https://afw.opentechf.org/docs instead of the GitHub README, and the keywords are refreshed.
- **Heading ids follow github-slugger**, the convention GitHub, rehype-slug, Docusaurus
  and VitePress use: punctuation is dropped rather than turned into `-`, and each space
  becomes `-` (`mongodb+srv` → `#mongodbsrv`, `FsFile — the file(path) handle` →
  `#fsfile--the-filepath-handle`). Repeated headings now get unique ids (`usage`,
  `usage-1`, …) instead of sharing one. Deep links to headings with punctuation in
  their text change; update any links that point at the old ids.
- Project renamed **OTF Web → AFW — App Framework for the Web**. All package,
  binary and crate names move with it (no compatibility aliases): `@opentf/web*` →
  `@opentf/afw*`, `esdev-plugin-web` → `esdev-plugin-afw`, the `otfw`/`otfwc`
  binaries → `afw`/`afwc` (crate `otfw_cli` → `afw_cli`), `web.opentechf.org` →
  `afw.opentechf.org`, and the repo → `Open-Tech-Foundation/afw`.
- Rewrote the README: overview, install, configuration, API tables and links to the guides.
- The published package includes the MIT `LICENSE` file, copied from the repository root by a new `build` script that the release workflow runs before publishing.

### Added

- Development (`--hot`) page/layout output keeps `$state` in the route view's
  refresh slots (`hotRouteState`) and passes the state shape to `registerHotRoute`,
  so a refresh keeps values while the declarations match. Requires the matching
  `@opentf/web` runtime. Release and server output are unchanged.

### Fixed

- **Dev refresh no longer reloads every MDX page, page with `metadata`, `$expose`
  component or module with a helper export.** Any other `export` in a module, and any
  `$expose`, made the whole module a reload boundary, and MDX pages always export
  `metadata` and `toc`. The refresh now compares the source of those exports and the
  exposed method names: an edit to the view or the component code refreshes in place, and
  only a change to the exports (which importers hold) or to the exposed API reloads. A
  page's own `metadata`/`toc` are handed to the refresh and applied without a reload.
- **A component inside a paragraph no longer rebuilds the whole page.** MDX wraps
  `text <Badge /> text` in a `<p>`, and any such paragraph made its page or component
  rebuild on load. The paragraph is now adopted as served when the component renders
  inline markup (the usual case), and when one renders a block element (`<div>`), which the
  browser moves out of the `<p>`, only that paragraph is rebuilt. The build warns about the
  latter, naming the component and the page. A `{children}` slot inside a `<p>` still
  rebuilds its component.
- **An early `return` in a component is a compile error** ("returns before its view"),
  reported at that `return`. Only a component's final `return` is its view; an earlier one
  (`if (props.inline) return <p/>;`, or a `return null` guard) compiled into setup code
  whose result was discarded, so the component silently rendered its other branch. Write
  the choice into the view: `return cond ? <A /> : <B />;`. Nested functions are unaffected.
- A `<>…</>` nested inside an element or a slot no longer makes its component rebuild on
  hydration ("fragment / multi-node root is not supported yet"). Its children are adopted
  inline off the parent's cursor, the way the server writes them.
- Components with spread props (`<div {...rest}/>`, `<Card {...props}/>`) now adopt
  their server HTML on hydration instead of rebuilding it on first paint (a visible
  flash). The spread is re-applied reactively, wiring any handlers it carries, and an
  attribute written after it is set again behind it, so it still wins as in a client build.
- The "can't be adopted" hydration warning names the component it means
  (`component <Card> inside <p>`) instead of "a component", so an MDX page that puts a
  component inline in a paragraph points straight at it.
- SSG renders spread props (`<div {...rest}/>`, `<Card {...props}/>`) instead of dropping
  the element's attributes or the whole component from the served HTML. An element with a
  spread merges all its attributes at runtime in source order, so a later attribute
  overrides the spread and the spread overrides an earlier one, as on the client.
- Extracting the `otfwc` binary on first use is atomic: it is unpacked into a
  temporary file and renamed into place, and concurrent first uses in one process
  share the extraction. Two compilers starting together on a fresh install (parallel
  test files, a CI run) could spawn the half-written binary and fail with
  "Text file busy".
- Hydrate builds adopt JSX passed as data instead of rebuilding the component: a JSX
  prop value (`tabs={[{ content: <CodeBlock/> }]}`), JSX inside module-level or
  component-local data, and children read as a value. Each becomes
  `hydratableNode(build, adopt)`, and the "JSX-valued props" / "JSX-as-value is not
  supported yet" warnings are gone. Client builds are unchanged. Requires the matching
  `@opentf/web` runtime.
- A component reading its children as a value, such as
  `<Tabs tabs={[{ content: props.children }]} />`, threw `props is not defined` on
  the client and rendered nothing on the server. The client `props` alias now
  exposes the captured children, and server output passes them as trusted HTML for
  both `props.children` and a destructured `children`. `{children}` slots are
  unchanged.

## [0.20.0] - 2026-10-06

### Changed

- Requires esdev `>=0.16.0`.

### Fixed

- Emit framework imports through the server entry for SSG/SSR, including aliases and namespace imports. Preserve other import names and source-map locations. Requires rebuilding the otfwc archives and matching runtime/plugin releases.

## [0.19.0] - 2026-10-03

### Added

- Development CSR output with component compatibility metadata, named state slots
  and route refresh registrations (`csr-hot` service target, `build --hot`). Requires
  the matching updated runtime and esdev plugin; rebuild the existing `otfwc` archives.

### Fixed

- Preserve quoted MDX frontmatter scalars as JavaScript strings. Numeric-looking
  titles such as `"001"` no longer emit invalid octal literals, and quotes inside
  the value are retained. Requires rebuilding the `otfwc` archives.

- Resolve the installed compiler package before locating its binary archive.
  Bundling the resolver into a prerender entry no longer makes it look for
  `bin/` beside the generated SSG bundle. Resolve transitive compiler dependencies
  from the installed plugin or CLI using esdev 0.15's `runtime:build.resolve`.

### Changed

- Require esdev `>=0.15.0`.

## [0.18.0] - 2026-10-01

### Changed

- Ship one native toolchain executable per platform. `otfwc docs index`,
  `otfwc docs inspect` and `otfwc docs query` now share the compiler binary.
  Remove the separate search executable, `otfSearchPath` export and
  `OTF_SEARCH_BIN` override; use `otfwcPath` and `OTFWC_BIN` for both features.

### Added

- `otfwc build --sourcemap` emits an inline version-3 source map. Copied
  statements, initializers, JSX expressions, and event/lifecycle callbacks retain
  source positions through CSR, hydration, and SSG codegen. Generated helpers
  remain unmapped; Unicode columns use UTF-16 and source content is included.
- `otfwc serve --sourcemap` opts into `MAP <len>\n{code,map}` success frames.
  Requests and the default `serve` behavior remain unchanged. Markdown maps to
  its generated JSX intermediate (`?otfw-jsx`), pending front-end provenance.

## [0.17.0] - 2026-08-12

### Added

- **Every compile diagnostic now says where** (`crates/otfw_cli/src/diagnostic.rs`). A failure
  used to be a bare sentence — `parse error: Unexpected token` — leaving the developer to find
  the spot by reading. Each diagnostic now carries the byte offset the compiler already knew
  about, rendered as `path:line:column` plus a code frame with a caret under the offending
  span: syntax errors (from the parser's own label), the `$state` in-place mutation rejection,
  the callback-`ref` rejection, and the "contains JSX but never returns it" near-miss. `otfwc
  build` prints that; `otfwc serve` replies with the same diagnostic as JSON
  (`{ file, message, line, column, frame, note }`) so the toolchain can put the position in its
  error overlay instead of re-parsing prose. A `.mdx`/`.md` module compiles through generated
  JSX, so its positions are labelled as such rather than pointed at the wrong Markdown line.

### Changed

- **The `serve` protocol's `ERR` frame carries JSON, not a prose message.** Only `@opentf/web-cli`
  speaks this protocol, and it pins an exact compiler version, so the two release together;
  a newer CLI still accepts the old plain-string payload (it simply has no position to show).

### Fixed

- **Static props on framework built-ins are no longer dropped by the hydrate walk**
  (`codegen/hydrate.rs`). The adopt walk deliberately skips re-applying a static component
  prop, because a compiled component recovers it in its generated constructor from the
  serialized island payload. Hand-written built-ins (`web-internal-*`, `web-link`) have no
  such constructor, so for them the prop was not deferred — it was lost. The visible case
  was `<ContextProvider context={Ctx} value="high-contrast">`, which published `undefined`
  to its entire subtree on every server-rendered page, silently disabling nested context
  overrides. Statics are now re-applied on built-in hosts; compiled components are
  unchanged.

## [0.16.0] - 2026-07-31

### Fixed

- **Server HTML now re-parses into the tree the hydrate walk was generated against.** The claim
  walk addresses nodes positionally, so it assumes what the SSG backend serialized is what the
  browser's parser hands back. Where it isn't, the walk threw a `HydrationMismatch` about a
  symptom (`expected <tr>, found <tbody>`) at whatever claim happened to land on the difference,
  and the route's server DOM was discarded and rebuilt. Two of these were wrong in the *served
  HTML* too, before any hydration:

  - **Raw text carries no markers.** `<textarea>`, `<title>`, `<style>` and `<script>` are
    RCDATA/raw text, so a `<!--$-->` written in them was served as those literal characters.
    Their content is emitted bare and escaped the way the tokenizer expects — escapable raw text
    escaped, `<script>`/`<style>` verbatim, so `a > b` in a stylesheet stays `a > b` — and the
    hole binds the element's own text node (`claimRawText`). Markup inside a raw-text element is
    now a compile error.
  - **The implied `<tbody>` is inserted in lowering.** A bare `<tr>` under `<table>` is wrapped in
    the section the parser would imply, in the shared lowering, so SSG, CSR and the claim walk all
    describe the same tree — a pure CSR build produced no `tbody` at all, leaving `table > tr`
    selectors matching on one path and not the other.
  - **Anything else the parser reshapes is refused up front.** `<p><div>`, an island inside a
    `<p>` (whose own view may open with a block element), `<a><a>`, `<form><form>`, a dynamic
    region directly inside `<table>`: `codegen::static_tree` already modelled these rules for the
    CSR template-clone path, and the hydrate backend now asks the same model
    (`reparse_hazard`). The view falls back to a clean client build and the compiler says which
    shape and why. The refusal is deliberately narrow — an `<a>` is closed only by another `<a>`,
    an `<li>` only by another `<li>`, so `<a>{children}</a>` (the `Link` component, and with it
    every nav) still adopts; only `<p>`, which any block-level tag ends, makes content the view
    cannot see through hazardous.

- **`otfwc serve` prints its non-fatal warnings.** The reply frame carries only the emitted code,
  so every diagnostic raised while compiling through the long-lived server process was dropped —
  which is why the known non-adoptable shapes (spread props, JSX-as-value) read as silent
  rebuilds. They go to stderr, which the toolchain inherits.

## [0.15.0] - 2026-07-31

### Fixed

- **MDX GFM tables now emit the `.otfw-table-wrap` scroll container** instead of a bare `<table>`.
  A table whose columns do not fit the prose width used to overflow the content column and run
  under the "On this page" TOC; it now scrolls inside its own box. The wrapper is `tabindex="0"`
  so the scroll area is keyboard reachable.

## [0.14.0] - 2026-07-30

### Performance

- **The CSR build path stamps static subtrees from a hoisted `<template>`** instead of emitting a
  `document.createElement` + `setAttribute` + `appendChild` for every node. This was the last
  large item in the generated module: the hydrate target carries the build path as its
  SPA-navigation/rebuild fallback, so a docs page paid for the whole document twice — once as the
  adopt walk, once as a per-node rebuild.

  For the 2.3 MB MDX page in [the SSG build benchmark](../../benchmarks/ssg-build/README.md) the
  emitted module drops from **19.8 MB to 5.1 MB** (343,286 → 33,773 lines), the shipped client
  chunk from **2.02 MB to 608 KB**, and `otfw build --ssg` from **5.0 s to 2.9 s** with peak
  memory down from 1245 MB to 712 MB. Rendered HTML is unchanged — `dist/` is byte-identical
  apart from content hashes.

  Cloning a template is only a legal rewrite where the HTML parser leaves markup alone, and it
  often does not: `template.innerHTML` re-parses, so `<p><div/></p>` becomes two siblings, a bare
  `<tr>` grows a `<tbody>`, and non-table content inside a table is foster-parented out in front
  of it — none of which `createElement` does. `codegen::static_tree::template_html` serializes a
  subtree only after proving the parser is a no-op on it, and anything else keeps the per-node
  build. `packages/web-cli/tests/e2e/template-parity.mjs` compiles each fixture *both* ways and
  requires the two DOM trees to be indistinguishable in headless Chromium; `OTFWC_NO_TEMPLATES=1`
  is the escape hatch if that analysis is ever wrong for some app's markup.

  **Requires `@opentf/web` ≥ 0.26.0**, which exports the `template` helper the emitted modules now
  import. A compiled module names it in its import header, so an app on this compiler with an
  older runtime fails at module load, not at render — these two must be released together.

- **MDX parsing is linear in page length again.** `mdx_to_jsx` was superlinear — a docs page cost
  ~3× more per doubling rather than 2× — and the cause was not in this crate: `markdown-rs`
  1.0.0's `EditMap::add` scans its pending-edit list on every call, and that list grows with the
  document. Parsing 8,000 GFM table rows took 13.7 s. `crates/otfw_markdown` is a fork of the
  crate carrying the one-function fix (see its `FORK.md`); the same parse now takes 213 ms, and
  `mdx_to_jsx` over a 74 KB → 2.4 MB ladder holds a flat 2× per doubling. Emitted JSX is
  byte-identical across the repo's 78 `.md`/`.mdx` files.

  Combined with the template change, the 2.3 MB page builds in **2.9 s instead of 16.1 s**.

### Fixed

- **The hydrate backend no longer walks into fully static subtrees.** Adopting a page emitted a
  `cursor` plus a `claimElement`/`skipNode` per node, all the way down — even through markup
  that cannot change. Claiming an element already advances the cursor past its whole subtree
  (the same reason a child component isn't walked into) and static attributes are already
  serialized in the server HTML, so for a static subtree the walk did a great deal of work to
  arrive back where it started. A static subtree now costs one `claimElement`.

  This is what made a large docs page's client module enormous. For a 2.3 MB MDX page the
  adopt path collapsed from ~72,000 emitted lines to ~2,950, cutting the module from 29.8 MB
  to 19.8 MB — and because the bundler's cost grows faster than linearly with input, the whole
  `otfw build --ssg` went from **53.9 s to 15.2 s** with peak memory down from 1461 MB to
  1170 MB. Rendered HTML is unchanged (byte-identical `dist/` apart from content hashes).

## [0.13.0] - 2026-07-30

### Fixed

- **SSG codegen folds adjacent static markup into single string literals**, instead of emitting
  one `+` term per fragment (`"<div" + ">" + "<h2" + ">"` → `"<div><h2>"`). A fully static
  subtree now collapses to one literal. Previously a page's whole view was one expression
  carrying a `+` per fragment — ~11k of them for a 1000-section docs page, ~16.5k for 1500 —
  and the deeply left-nested tree that produced is what the bundler choked on:

  - **`otfw build --ssg` crashed with SIGSEGV** on large pages, past roughly 13k terms
    (~90KB of markdown in one page), when the bundler's parser overflowed its stack. It
    could not be worked around with `ulimit -s`, since that parse runs off the main thread.
    A 468KB single-page build now completes in 573MB.
  - **Peak build memory grew ~quadratically with page size**, which made whole-site builds
    run out of memory: 40 docs pages totalling ~1MB of markdown peaked at **6.0GB**, now
    **700MB**. A single 1100-section page went from 1348MB to 312MB.

  Emitted SSG output is ~48% smaller for static-heavy pages. Rendered HTML is unchanged —
  byte-identical `dist/` output across a real 12-route, 62-file docs site.

## [0.12.0] - 2026-07-25

### Fixed

- **MDX no longer wraps block-level content in a `<p>`.** markdown-rs puts stacked JSX elements
  (four `<Callout/>` lines in a row) and raw HTML blocks into a single paragraph, and the `<p>`
  emitted around them is markup the browser **re-parses differently** — a `<p>` is closed by any
  block-level start tag, so the content gets hoisted out of it. The hydration walk then claimed
  the `<p>` and looked inside for children the parser had moved elsewhere
  (`HydrationMismatch: expected <h1>, found nothing`), which bails the **whole route** to a
  client-side rebuild — two docs pages rebuilt ~85% of their nodes, layout, navbar and sidebar
  included. A paragraph whose entire content is raw HTML and/or JSX elements now emits those
  blocks directly; a paragraph mixing prose with an inline element keeps its `<p>`.
- **A component's `{children}` slot markers now carry the owning host's tag** —
  `<!--c[web-card-8e61e2ff-->…<!--c]web-card-8e61e2ff-->` instead of bare `<!--c[-->`. Slot
  regions nest: a component that forwards `{children}` into another
  (`<Card>` → `<Link>{children}</Link>`) emits its markers *inside* that component's, and a
  forwarding parent adds a third pair at the same spot. Unlabeled, neither the component's own
  walk nor the composing parent could tell which pair was its own — the walk stopped at the
  first close it met and overran (`expected <span>, found comment <!--c]-->`), and the parent
  adopted its children against another component's region and lost them
  (`expected a children-slot marker, found <span>`). **Requires `@opentf/web` ≥ 0.23.0**, which
  reads the labels.
- **`const body = cond ? <a/> : <b/>` is now adoptable.** JSX-value-local support previously
  accepted only the bare `const NAME = <jsx>` shape, so the common layout idiom — including
  `@opentf/web-docs`' own `BlogLayout` — stayed on the rebuild fallback and discarded the server
  DOM (with the page content slotted into it) on first paint. A right-hand side that puts every
  JSX node in a *node position* (a bare node, `cond ? X : Y` with either branch nullish, or
  `cond && X`) is now emitted as a dual `{ build, adopt }` object whose templates keep the
  condition, so adoption selects the branch the server rendered. Non-positional shapes
  (`{ a: <A/> }`, `[<A/>, <B/>]`) still fall back.
- **A conditional region no longer steals the component's slotted children on first paint.** The
  region effect ran the *build* template once just to subscribe to the condition's dependencies
  and threw the result away — but when a branch re-slots `{children}`, `appendChild` **moves**
  those live server nodes into the discarded tree, silently emptying the slot. The generated code
  now passes a separate dependency-only closure (the same expression with every branch replaced
  by `null`), so the subscribe run touches no DOM.
- **A component that can't be adopted keeps the content slotted into it.** The rebuild fallback
  and the per-component mismatch recovery cleared the host and *then* captured `this.childNodes`
  as the call-site children — but on a server-rendered host those are the rendered view, so the
  capture came back empty and the parent's slotted content was destroyed rather than re-slotted.
  Both paths now recover the slot nodes from their markers first. A non-adoptable component
  still flashes, but nothing disappears.

## [0.11.0] - 2026-07-24

### Fixed

- **A JSX-value local containing a `{children}` slot no longer crashes hydration
  (`ReferenceError: __children is not defined`).** Phase 2.1e made
  `const body = <jsx>{children}</jsx>` adoptable, but the value local's CSR `build` fallback is
  emitted *inside* the component's adopt branch while the light-DOM children capture lived only
  in the sibling `__build` closure — so in the adopt scope the children local was a free
  variable. Any component whose value local slots its children (the real `DocsLayout`:
  `<article class="otfw-prose">{props.children}</article>`) threw out of `connectedCallback` on
  first paint, killing the render and leaving the rest of the page to mismatch. The adopt branch
  now declares the children local itself and seeds it from `skipSlot`'s return value.

  Seeding alone would have traded the crash for silent content loss: `hydrateChild` evaluates the
  build template once purely to subscribe to the branch expression's reactive deps and throws the
  result away, and a real rebuild there `appendChild`s the *live* slotted nodes into that
  discarded tree — emptying the slot. So the adopt walk now memoizes its root and the first
  `build()` after an adopt returns that node untouched; only a genuine later swap builds fresh.
  (Requires `@opentf/web` ≥ 0.21.0, where `skipSlot` returns the slotted nodes.)

## [0.10.0] - 2026-07-18

### Fixed

- **JSX-value locals now hydrate in place instead of forcing a rebuild (Phase 2.1e).** The
  `otfwc` hydrate backend could not adopt a layout/component that binds JSX to a local and
  renders it — `const body = <div/>; return frame ? <shell>{body}</shell> : body` (the
  `DocsLayout` idiom) — so the whole view fell to `RebuildIfServerChildren`, discarding the
  server DOM on first paint (a content flash) and cascading `HydrationMismatch`es through
  nested islands. It now emits such a local as a dual `{ build, adopt }` object: a `{body}`
  hole adopts the server subtree in place (via `@opentf/web`'s new `hydrateHole`) and a
  bare-identifier dynamic-node branch adopts off the region cursor. Only the bare
  `const NAME = <jsx>` shape is adopted; a JSX value inside an object/array/ternary stays on
  the safe rebuild fallback. (Requires `@opentf/web` ≥ 0.19.0 for the `hydrateHole` runtime
  helper.)

## [0.9.0] - 2026-07-08

### Fixed

- **JSX written inside a loop or callback body captures that scope's locals.** JSX
  embedded in a plain statement (`groups.push(<Child group={group}/>)` inside a `for`
  body, a JSX-valued prop or list source with an embedded callback) compiled to a
  builder function hoisted to the component body, so its generated effects and handlers
  referenced loop locals that didn't exist there — throwing
  `ReferenceError: group is not defined` at runtime. The generated builder is now
  emitted inline at the exact spot the JSX was written, so it evaluates in the scope
  the developer wrote it in. Dev-written statements and variables are unchanged.
- **JSX inside a `$effect` callback compiles.** A `$effect` body embedding JSX (e.g. a
  `for` loop pushing `<Child/>` nodes, then `container.replaceChildren(...nodes)`) was
  never probed for JSX, so the raw JSX leaked verbatim into the compiled module and
  broke the build. Effect callbacks are now templated like any other statement, with
  embedded elements built inline and the callback's locals captured correctly.
- **JSX inside `$expose` and the lifecycle hooks compiles.** The same gap existed in
  `onMount`, `onCleanup`, `onResize`, `onVisibilityChange`, `onMediaQuery`, and the
  `$expose` object — all now share the `$effect` treatment, including pulling in the
  runtime helpers (`setProp`/`effect`) their generated builders need.

## [0.8.0] - 2026-07-07

### Fixed

- **A list `key={index}` reads the real index binding instead of `undefined`.** For
  `arr.map((item, index) => <li key={index}>…)`, the generated key function bound a
  synthetic `_index` parameter while the key expression still referenced `index`, so keyed
  reconciliation evaluated the key against an undefined variable. The key function now binds
  the callback's actual item/index names across the CSR and hydrate backends.
- **JSX in a list's data expression compiles to a real node instead of falling through to
  a host `jsx-runtime`.** A JSX value inside the array a list maps over
  (`[{ icon: <b/> }].map(t => <li>{t.icon}</li>)`) was emitted verbatim, so `<b/>` became a
  `jsx-runtime` element object that the item's text hole stringified to `[object Object]`.
  The list source is now templated like a JSX-valued prop — each embedded element builds a
  real DOM node (CSR / hydrate) or an `{ __html }` marker (SSG). Previously only hoisting the
  array to a `const` worked; inline data now compiles correctly across all backends.

## [0.7.0] - 2026-07-07

### Fixed

- **Valueless boolean props on components pass `true`, not `""`.** A valueless prop on a
  component (`<Toggle disabled/>`) was lowered to an empty-string static, so the component
  read a falsy `""` instead of the expected boolean. It now crosses as the JS boolean `true`
  across all backends (CSR `setProp(el, "disabled", true)`, SSG payload `{ disabled: true }`,
  and hydration reads it from that payload). DOM elements are unchanged — a valueless
  attribute (`<input disabled/>`) stays the empty-string presence attribute.

## [0.6.0] - 2026-07-06

### Added

- **DOM lifecycle hooks**: `onResize(cb)`, `onVisibilityChange(cb)`, and
  `onMediaQuery(query, cb)` compile like `onMount`/`onCleanup` — the compiler wires a
  `ResizeObserver` / `IntersectionObserver` on the component's host element (a page's
  root element) or a `matchMedia` listener, with automatic teardown on
  disconnect/navigation. `onMediaQuery` delivers the initial match state synchronously at
  mount. In a page/layout, `onResize`/`onVisibilityChange` require a single element root.

## [0.5.0] - 2026-07-05

### Fixed

- **`.map()` callback locals are preserved.** A local declared before the returned JSX in a
  block-body callback (`items.map((x) => { const h = …; return <li style={…}/>; })`) no longer
  throws `ReferenceError` at runtime — it is re-emitted inside the generated item builder.
- **Function-expression `.map()` callbacks** (`items.map(function (item, i) { return <…/>; })`)
  compile like arrow callbacks, with `item`/`i` in scope, instead of dropping them.
- **Object-literal shorthand of a signal** compiles correctly: `{ count }` → `{ count: count.value }`
  instead of the invalid `{ count.value }` (previously a build-time parse error).
- **Named component exports from a `.jsx` module** resolve. A utility module can export several
  components (`export function Icon…`) and a consumer's `import { Icon }` / `<Icon/>` now works
  (previously `MISSING_EXPORT`).

### Changed

- **Function-valued (callback) refs are rejected with an actionable error.** `ref` takes a
  `$ref` signal; a `ref={(el) => …}` used to miscompile to invalid code. It now fails the build
  with guidance toward `$ref` + `$effect`/`onMount`/`onCleanup` (or `$expose`).
- A component that builds JSX imperatively and returns a non-JSX value (`parts.push(<li/>)` in a
  loop, `return parts`) now gets a clear diagnostic pointing at `.map()`/fragments instead of the
  cryptic "no component found".

## [0.4.0] - 2026-07-05

### Fixed

- A component that **builds during the hydration pass no longer cascades
  `HydrationMismatch`es through its child islands.** A view the hydrate backend can't adopt
  (`RebuildIfServerChildren` — e.g. one binding JSX to a local, `const body = <div/>`) tears
  down its server DOM and rebuilds via CSR on first paint. But that build ran while the
  global `isHydrating()` flag was still set, so every child Custom Element it `createElement`d
  — which upgrades *synchronously* on `appendChild` — took the *adopt* arm, trying to claim
  server markers in DOM the parent had just built from scratch. The first mismatch recovered
  by rebuilding, whose fresh children mismatched in turn: a rebuild cascade down every nested
  island (a single non-adoptable layout spammed dozens of `expected <a>, found <span>` errors
  and flashed the whole docs-site nav + sidebar, self-healing to correct DOM). Codegen now
  brackets every build path — `RebuildIfServerChildren`, and the dual `Adopt` view's `__build`
  recovery closure — in the new runtime `runBuild(() => …)`, which clears `isHydrating()` for
  the synchronous span of the build. The fresh subtree's islands build (matching the DOM
  they're handed) instead of adopting a phantom; on client navigation the flag is already
  clear, so it's a no-op. The build/adopt boundary is now correct regardless of which views
  are adoptable — a non-adoptable component degrades to a clean local rebuild, never a
  page-wide cascade (docs/HYDRATION.md §3.5).

- A hydrating component with a **`class` prop** no longer loses that prop to the host's
  styling-hook class. The prop shares the host's `class` attribute with the `web-<name>`
  hook, so a server-rendered host carries `class="web-<name>"`; on upgrade the Custom
  Elements spec fires `attributeChangedCallback("class", …)` for that pre-existing
  attribute *after* the constructor, overwriting the signal just initialized from the rich
  payload (e.g. a `<Link class="nav-link">` rendered its `<a class="web-link">`). The
  hydrate-target constructor now latches the same `_stampingHostClass` guard the runtime
  stamp uses, so the upgrade-time callback is ignored and the payload value stands.
- A component whose **root is a conditional** (e.g. `cond ? <a/> : <Link/>`) — or any
  multi-node/fragment root — now *adopts* its server DOM on hydration instead of falling
  back to a destroy-and-rebuild. Such a root lowers to a `Fragment`, which the adopt walk
  didn't handle ("fragment / multi-node root not supported"), so the component discarded
  its server subtree and rebuilt via CSR during first paint. That wiped the server DOM of
  any child islands nested in the branches (e.g. a `<Link>` → `<web-link>`), racing with
  their own adopt and emitting per-component `HydrationMismatch`es (a visible flash). The
  walk now flattens a fragment root, adopting each child off the host cursor — so a
  conditional root claims its rendered branch via `hydrateChild`. Fixes the navbar-link
  hydration flash on every page of the docs site.

## [0.3.0] - 2026-07-05

### Fixed

- `onMount` no longer crashes pre-rendered (`--ssg`) pages on hydration. The hydrate
  target factors a component's setup — and thus its local bindings — into a `__build`
  closure and re-emits it inside the adopt branch, two separate scopes. The `onMount`
  callbacks close over those locals, but were hoisted to the `connectedCallback` top
  level, after the build/adopt switch, where the locals don't exist — a runtime
  `ReferenceError` (e.g. `ready is not defined`) that broke every SSG page using
  `onMount`. The mount blocks are now emitted inside each scoped path (end of `__build`
  and end of the adopt try-block), preserving exactly-once semantics across the
  navigation, successful-adopt, and mismatch-recovery paths. CSR/`Build` output is
  unchanged (setup and mounts already share one scope).

## [0.2.0] - 2026-07-01

### Fixed

- Multiple components in one file no longer crash on first paint of a pre-rendered
  (SSR/SSG) page. Each component's `customElements.define` was emitted inline, right
  after its class, in source order — so a component declared before a sibling it renders
  (e.g. a `ThemeToggle` that composes a local `MonitorIcon` defined lower in the file)
  registered first. Defining a tag synchronously upgrades any matching server-rendered
  element and runs its `connectedCallback`, which reaches the sibling by `Sibling.tag`
  while that sibling's class is still in its temporal dead zone — a runtime `Cannot read
  properties of undefined (reading 'tag')`. A module now emits **every** component class
  first and **all** the `customElements.define` calls last, so any class is fully
  declared before a registration can upgrade an element that references it.
- `cond ? items.map((i) => <X/>) : <y/>` — a `.map` nested inside a conditional now
  lowers to a keyed `bindList` (like a top-level `.map`) instead of hoisting the item
  JSX out of the callback, which dropped the map parameter and produced a runtime
  `ReferenceError: i is not defined`. The item builder again keeps its parameter in
  scope.

### Changed

- MDX fenced code blocks now compile to the `CodeFence` built-in
  (`web-internal-code-block`) instead of an inert `RawHtml`, so the copy button carries
  its own behavior and works in any layout.

### Added

- Module graph (ARCHITECTURE.md §5.2): a crawl of the app's modules — nodes =
  resolved files, edges = static and dynamic (`import()`) dependencies — with a
  content fingerprint per node. It answers a route's transitive dependency subgraph
  (the unit to compile on demand, stopping at lazy `import()` boundaries) and a
  changed file's transitive dependents (the precise rebuild set). Exposed as
  `otfwc graph [--web=<path>] <entry...>`, which prints it as JSON for the
  orchestrator to consume. Foundation for lazy route compilation and precise HMR;
  not yet wired into the dev server.
- `otfwc serve`: a long-lived compiler mode. It reads framed requests on stdin
  (`<id_len> <source_len> <component> <ssg>\n` + id bytes + source bytes) and writes
  `OK <len>\n<code>` / `ERR <len>\n<message>` replies on stdout, staying up across
  requests (and across compile errors). Lets the toolchain compile every module
  through one process instead of spawning `otfwc build` per file.

### Fixed

- Component DOM no longer accumulates on client-side re-navigation. A component's
  `disconnectedCallback` teardown disposed effects and reset `_mounted` but left the
  previously-built subtree in place; when the same element instance was re-inserted
  across client navigations — e.g. module-level JSX held in a `const`, such as a
  `<CodeBlock>` inside an MDX-exported `Tabs` config — `connectedCallback` rebuilt and
  appended over the stale subtree, duplicating the content once per visit. Teardown now
  clears the host (`this.replaceChildren()`) after the `_pendingTeardown` guard, so a
  reused instance remounts clean; a same-task DOM move still short-circuits (`_mounted`
  stays set) and never clears.

## 0.1.0

### Minor Changes

- bb1c71b: Upgrade to new architecuture.
