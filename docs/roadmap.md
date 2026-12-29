# Framework Roadmap

## Phase 1: MVP (Complete)
* [x] Basic JSX to DOM transformation.
* [x] Web Component wrapping.
* [x] Signal-based reactivity.
* [x] File-based routing.
* [x] Compiler-driven lifecycle hooks (onMount/onCleanup).

## Phase 2: Refinement (In Progress)
* [x] Formalized naming conventions (standard .jsx).
* [x] Compiler enforcement.
* [x] Children/Slot support (Light DOM).
* [x] Tailwind CSS v4 integration.
* [x] Fragment support (<>...</>).

## Phase 3: Advanced Features
* [x] Conditional rendering: `&&` and ternaries in JSX, compiled; no helper needed.
* [x] Keyed list rendering: `items.map(…)` with `key`, compiled; no helper needed.
* [ ] Shadow DOM support for style isolation.
* [x] Server-Side Rendering (SSR) / Static Site Generation (SSG). Streaming is tracked below.

## API Routes — see [docs/API.md](API.md)
* [x] Phase A: file-based `app/api/**` `Request→Response` handlers, method exports, `[param]`/`[...rest]`, nested `_middleware`, runtime handlers and API-bundle emission (`dist/server/api.js`); native esdev fullstack orchestration remains to be verified, Node/Fetch adapters.
* [x] Phase B.1: typed server functions (`query`/`action` in `*.server.{js,ts}`), validated with Standard Schema, under folder middleware, encoded with `@opentf/serialize`; both toolchains, dev and production — see [docs/SERVER_FUNCTIONS.md](SERVER_FUNCTIONS.md).
* [ ] Phase B.2: forms that submit to an action without JavaScript; redirects from actions.
* [x] Phase B.3a: `invalidate(query)` / `invalidate()` refetch live resources and the page's loader data.
* [x] Phase B.3c: client query cache: shared requests, cached remounts (`staleTime`, `gcTime`, `key`), per-input `invalidate(query, input)`.
* [x] Phase B.3b: single-flight updates (`refresh()` in actions), `optimistic()`, `setQueryData()`; query retries on network failure, `timeout`, `revalidateOn`.
* [ ] Phase B.3d: opt-in HTTP caching headers for queries (when a public-data use case appears).
* [ ] Phase B.4: compiler co-location of server functions via the Server IR.

## Data Fetching — see [docs/DATA.md](DATA.md)
* [x] Phase A.5 (runtime/toolchain): route loaders (`loader.{js,ts}` → `router.data`; inline payload + `<path>/__data.json` across dev/serve/SSG/SPA-nav) and the client-side `resource()` primitive.
* [ ] Phase B (compiler): co-located `export loader` stripped by the compiler, queries/actions — same wire format and runtime API.

## Internationalization (i18n) — see [docs/I18N.md](I18N.md)
* [x] Phase 1 (runtime): locale path-prefix routing, ICU messages (`t()`), `Intl` formatters, per-locale SSG/SSR. `@opentf/afw-i18n`.
* [ ] Phase 2 (compiler): `afwc` message extraction, key validation, tree-shaking, per-locale inlining.

## Diagnostics & source maps
* [x] Located compile diagnostics: every compiler failure (syntax, `$state` mutation, callback `ref`, no-component) carries `file:line:column` and a code frame, rendered in the terminal and pushed to the dev overlay as structured fields.
* [x] JSX/TSX source maps from `afwc`: original statements, expressions and callbacks carry mappings; the esdev plugin returns them for bundler composition. Compiler-generated helpers remain unmapped.
* [ ] Original Markdown/MDX source maps: current maps target the generated `?afw-jsx` intermediate. The Markdown front end still needs to supply the preceding mapping.
* [x] Native esdev starters (app, docs, library; every option combination) checked with `tsr verify-templates`. Open upstream issues: [ESDEV_MIGRATION.md](ESDEV_MIGRATION.md).

## Toolchains — esdev + ES-Runtime and Vite + Node
Both workflows compile the same `app/` through `@opentf/afw-build` (ARCHITECTURE.md §8).
* [x] Shared core: compiler client, targets, routes, `@afw/server`, HTML document, prerender.
* [x] Vite: dev with in-place refresh, SPA/SSR/SSG builds, server routes on Node in dev and `dist/server`.
* [x] Vitest support (`@opentf/afw-test/vitest`, happy-dom and jsdom).
* [x] `npm create @opentf/afw` starters (app, docs, library; TS or JS).
* [x] A UI kit option in the app starters (`--ui`).
* [x] `@opentf/afw-docs/vite`: navigation, posts, last-updated, search index, feeds, `llms.txt`.
* [x] Vite's Node server: compression, `ETag`/`304`, graceful shutdown, request body limit, `ORIGIN`/`TRUST_PROXY`.
* [ ] The same compression and `304`s in the esdev starter's server.
* [x] Built-in 404 page for browsers when an app has no `404.jsx`.
* [x] Native addons in server routes (tested with `sharp` in dev and production).
* [ ] Vite prerender: `<link rel="modulepreload">` hints per route (esdev's prerender emits them).
* [x] Server-rendered pages in the dev server in both workflows: the client adopts them (compiler `hydrate-hot` target) and component/page/layout refresh keeps working on adopted views.
* [x] Per-route render policies: a folder's `_config.js` (`defineRoute({ render, paths, data })`) picks server, static or client; route table, `routes.json` (Vite), `x-afw-render`; both workflows and their dev servers.
* [ ] esdev: prebuild the static pages of an app with a server (today rendered per request) and write `routes.json`.
* [x] Page cache: `revalidate` in `_config.js` (server and static routes) and `revalidatePath()`; in memory, per process (`packages/afw/server/page-cache.js`).
* [ ] A shared store for the page cache (several servers, Workers): a `get`/`set`/`delete` hook, when an app needs it. Data caching is left to apps.
* [ ] Cache headers per route (`cache`; refused by `_config.js` until then).
* [x] Vite dev server renders static pages on request. Left: a fully static esdev site in development (no dev server to render; needs dev-only targets in esdev).
* [ ] `@opentf/afw-docs/vite` finishing steps for a docs site with server pages (today: fully static only).
* [x] `afw-cli`'s server and loader bundles (`emitApiBundle`, `emitLoaderBundle`) on `afw-build`'s `serverModule`.
* [ ] The esdev prerender's page bundle (`serverEntrySource`) on it too.

## Streaming (for future review)
* [ ] Streamed SSR. Today `renderRoute()` returns one complete HTML string and loaders block rendering.
* [ ] Evaluate [Declarative Partial Updates](https://github.com/WICG/declarative-partial-updates/blob/main/patching-explainer.md) (`<?start>`/`<?marker>` placeholders filled by `<template for>`) for out-of-order streaming. A WICG proposal shipping in one browser so far; the hydration walk would need to adopt content the parser moves into place.

## UI kit — `@opentf/afw-ui` + `@opentf/afw-ui-theme`
* [x] Framework groundwork: `$id()`; slot children render inside their component on the server (context reaches compound parts); server rest props; rest moves attributes off the host; listeners for events without handler properties; detached connects wait.
* [x] Phase 1: Button, VisuallyHidden, Dialog, Popover, Tooltip, Menu, Tabs, Accordion, Field, TextField, Textarea, Checkbox, Switch, RadioGroup, Select, Toast; own fallbacks for invokers, anchor positioning, focusgroup, interest/hint, closedby, switch, ariaNotify. Theme (macOS-blue accent): tokens, light/dark, densities, forced colors.
* [x] Real-browser suite (`tsr test-e2e-afw-ui`): a prerendered page adopted by the client, then driven with trusted input — no-script invokers, adoption without replacement, native focusgroup/interest/positioning; form controls, Accordion and Pagination keep values, ids and focus.
* [x] Menu submenus (safe triangle) and typeahead.
* [x] Phase 1 follow-ups: Popover/Tooltip arrows.
* [x] Phase 2: Combobox (list autocomplete).
* [x] Layout: Stack, Inline, Grid, Card, Divider; AppShell (sidebar ↔ drawer), SideNav, PageHeader, Breadcrumbs, Pagination.
* [x] Typography: Heading, Text (truncate, line clamp), TextLink, Code, Kbd, CodeBlock; a component's `{children}` in a `<p>` hydrates in place.
* [x] Responsive system: breakpoints, responsive props on Stack/Inline/Grid (container queries), Container, `viewport`, 44px touch targets, fluid large headings.
* [x] Layout follow-ups: swipe-to-close drawer, long-trail breadcrumb collapse.
* [x] Essentials: Spinner, Progress, Meter, Skeleton, Badge, Alert, EmptyState, Table, CheckboxGroup, a link that looks like a button; a `variant` × `tone` system for Button, Badge and Alert, and variants for Card, Tabs, Accordion and the text fields.
* Component tiers, by how many of the top kits (MUI, Ant Design, Chakra, Mantine, shadcn/ui) and apps need them. Build in this order:
  * Tier 1, almost every app:
    * [x] IconButton, InputGroup (prefix/suffix), PasswordField, Avatar, drawer (`DrawerContent`).
    * [x] `confirm()` with `Confirmer`; a vertical `Divider`.
    * [x] DataTable (sort, selection, column resize, column menu, bulk actions, loading, empty and error states, on top of Table).
    * [ ] DataTable follow-ups, when asked for: filters, multi-column sort, column reorder, editable cells, expandable rows.
  * Tier 2, common in business apps:
    * [x] NumberField, Slider, RangeSlider, MultiSelect (tags), FileUpload, Calendar, DatePicker, DateRangePicker.
    * [x] Presets ("Last 7 days") for the date range picker.
    * [x] ToggleGroup, Chip and ChipGroup; Button's `variant`/`tone`/`size` on the buttons that open and close things.
    * [x] DescriptionList; a close button on Dialog and Drawer.
    * [x] The kit's own texts in the app's language: `connectTexts(t)`.
    * [ ] Ready-made translations of them, each checked by a native speaker.
    * [x] Stepper, OtpField (one-time code), ContextMenu.
    * [x] TreeView and `updateTreeItem()`.
    * [ ] TreeView follow-ups, when asked for: dragging, renaming in place, thousands of visible rows.
  * Tier 3, specialised, built when asked for:
    * [x] Timeline, Rating, CircularProgress, QRCode, AvatarGroup, Surface, AspectRatio.
    * [x] TimePicker, Listbox, MaskField, Collapsible, Menubar, NavigationMenu, ActionBar.
    * [ ] Display: Carousel, HoverCard, image viewer, guided tour.
    * [x] Lists and menus: icons, descriptions, groups, shortcuts, clearable and loading.
    * [x] CommandPalette, ButtonGroup, SplitButton.
    * [x] Your own look with Tailwind alone: `classes` for every part, `layout.css`, STYLING.md and an app that proves it.
    * [x] SearchField, CopyButton, character counts, dialog sizes, and toasts with an action or that follow some work.
    * [x] FormSection, FormErrors, radio and checkbox cards, List, Stat.
    * [x] DateTimePicker; tabs with icons and counts, vertical, or scrolling.
    * [ ] Input and layout: ColorPicker, transfer list, mentions, Toolbar, virtualized grid.
    * [x] NavBar; a sidebar that collapses to icons; ResizablePanels; VirtualList.
    * [x] `virtual` on DataTable, for thousands of rows.
    * [ ] The same for TreeView.
    * Outside the core kit: charts, rich text editor, full calendar, Kanban board.
* [x] WCAG 2.2 AA pass over the docs theme and the kit with axe-core (every site page: light, dark, 320px, open search and drawer).
* [x] Keep it passing: axe-core runs in CI inside the two browser suites (`test-e2e-afw-ui`, `test-e2e-docs-vite`; `scripts/axe.mjs`), over the kit fixture and a docs fixture.
* [ ] A manual screen reader pass (NVDA, VoiceOver): axe can't judge how a page reads.
* [x] afw-docs' Tabs, Tooltip, Search, ThemeToggle and small-screen menu run on afw-ui, in the docs theme's own look.

## Everyday gaps — tracked on the site at /docs/roadmap
Features React, Vue, Svelte and Solid developers expect, built in or from their ecosystems (surveyed 2026-11).
* [x] Enter/exit transitions for conditionals and lists (`transition`/`in`/`out`, `@opentf/afw/transition`).
* [ ] List reorder animation (`flip`) and an out-in mode.
* [x] Async pending boundaries over `resource()`: `<Pending>` (fallback, `refreshing`, `refetch`, `delay`; first-load failures to `<ErrorBoundary>`).
* [ ] `resource.data` typed as present inside `<Pending>`.
* [x] Lazy components: `const Chart = () => import("./Chart.jsx")` (compiler-recognized, `<Pending>`-aware, browser-only render).
* [ ] Deferred hydration: server HTML with the component's JavaScript loaded later (after hydration, visible, idle).
* [x] Per-route `loading.jsx` / `error.jsx` (nearest file; navigation delay; loader, page and unhandled errors; SSR status 500) and `<Pending error>` for sections.
* [x] Layout errors: a broken layout shows the `error.jsx` above it (build, unhandled component errors, failed layout loader; SSR status 500).
* [x] Layout loaders: `layout.loader.{js,ts}`, merged into `router.data` (layouts first, page on top), run in parallel, one `__data.json`.
* [x] Route groups `(name)/` (layouts, middleware scoped to the group, loaders, error files; URL collisions are build errors) and optional segments `[[param]]` / `[[...rest]]`.
* [ ] Layout loaders that rerun only when their params change; root-layout errors.
* [x] Typed routes: `<Link href>`, `navigate()`, `href()` and page and loader `params`, from a generated `afw-routes.d.ts` (`typedRoutes: true`).
* [x] Broken-link check in every build: `href`s, navigation calls and Markdown links (`brokenLinks`, `ignoreLinks`).
* [x] Schema-validated search params: `defineSearch(schema)`; a query-only navigation keeps the page.
* [x] Shared layouts stay mounted when navigating between two different pages.
* [x] Scroll restoration saved per history entry, applied after async page data loads (retries while the page grows).
* [x] View transitions on client navigation (`mountApp({ viewTransitions: true })`).
* [x] `PUBLIC_*` env vars: `import.meta.env.PUBLIC_*` works in both toolchains' dev, builds, server rendering, `afw-cli` static generation and tests, with types (esdev 0.28, `@opentf/esrun-types` 0.23).
* [x] Checked route params: a folder's `_params.{js,ts}` schema; a refused URL is a 404 for the page, its data and client navigation.
* [x] Misplaced macros and lifecycle hooks are build errors.
* [ ] ESLint plugin for the same in the editor; editor tooling; devtools; image optimization.
* [ ] Ecosystem bridges: signals adapters for TanStack Query/Table/Virtual; guides for web-component UI kits, Auth.js/Better Auth, realtime (WebSocket/SSE), Storybook, PWA; persisted/cross-tab state helper.

## Known issues
Open items carried over from the 2026-10 site and HMR audits.
* [x] SSG omits spread attributes and multi-node (fragment) roots. Both now render on the server.
* [x] Hydration: views with spread props adopt the server DOM instead of rebuilding on the client.
* [x] `@opentf/afw-docs` `Tabs`: add tab/tabpanel roles, selection state and arrow-key navigation.
* [x] `@opentf/afw-docs` `BlogLayout`: show "Last updated" only when the update is later than publication, not merely different.
* [x] Portal guide's custom overlay demo lacks modal semantics, focus containment, Escape handling and focus restoration.
* [x] Homepage render-pipeline tour pauses while hovered.
* [x] Component refresh: page/layout edits keep route-tree state and leave unaffected layers and children in place.
* [x] Component refresh: modules with other exports, `$expose` components and pages with `metadata`/`toc` (every MDX page) refresh in place; only an edit to those exports or the exposed names reloads.
