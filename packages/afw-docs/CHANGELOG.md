# @opentf/afw-docs

## [Unreleased]

## [0.47.2] - 2026-12-31

_Dependency updates._

## [0.47.1] - 2026-12-31

_Dependency updates._

## [0.47.0] - 2026-12-30

_Dependency updates._

## [0.46.0] - 2026-12-29

_Dependency updates._

## [0.45.0] - 2026-12-26

### Changed

- A long code block is at most `30rem` high (less on a low screen) and scrolls; Copy still takes all of it,
  and print shows it in full. Set `--afw-code-block-max-height` for another height, or `none`.
- `llms-full.txt` holds the documentation without the blog, which came first in it. `llms.txt` links the
  posts under "Optional". A site with only a blog keeps its posts in both. A blog in another folder
  (`blog.dir`) is recognized too.
- Each page in `llms-full.txt` has its title once, as the top heading. It was there twice, at two levels.

## [0.44.0] - 2026-12-25

### Changed

- The theme switcher, tooltip, tabs, small-screen menu and search now use `@opentf/afw-ui` for how they
  work, and keep this theme's look. Their names and props are the same. Readers get:
  - Theme switcher: arrow keys, Home, End and typing a letter.
  - Tooltip: Escape closes it, it flips when there is no room, and the pointer can move onto it.
  - Search: a screen reader reads each result as the arrow keys reach it, and hears how many there are.
    A close button. A result opens in a new tab with Ctrl or ⌘.
  - Small-screen menu: a press outside closes it, and it opens before scripts have loaded.
- **If you style these parts:** some class names changed.
  - `.afwd-tooltip-bubble` is `.afwd-tooltip .afw-ui-tooltip`.
  - `.afwd-tab.afwd-active` is `.afwd-tab[aria-selected="true"]`.
  - `.afwd-theme-item.is-active` is `.afwd-theme-item[aria-checked="true"]`.
  - `.afwd-search-result.is-active` is `.afwd-search-result[aria-selected="true"]`.
  - `.afwd-search-panel` is gone: `.afwd-search-modal` is the panel itself.
  - `.afwd-search-empty` is `.afwd-search-status`.
- **If you also use `@opentf/afw-ui-theme`:** import it before `@opentf/afw-docs/theme`. The parts above
  are styled in a new cascade layer, `afw-docs-parts`, which has to come after `afw-ui`.

### Fixed

- Links in "On this page" are at least 24px tall in any font (WCAG 2.5.8). In a fallback font they
  could be 23px.

## [0.43.0] - 2026-12-24

### Changed

- The README links to the API reference at its new address, `/packages/afw-docs/api`.

## [0.42.0] - 2026-12-23

### Changed

- The `@opentf/afw` peer range is a caret (`^`), so a patch release of `afw` no longer conflicts with
  this package. It was one exact version.
- A dev server no longer reads "Last updated" dates from git, so it starts without waiting and
  does not read them again on each save. It keeps the "Edit this page" links. Release builds are
  unchanged.

### Fixed

- "On this page" marks the section a link jumped to in a short window. Headings were offset for
  the navbar twice, so they stopped below the area the outline watches.
- Accessibility, toward WCAG 2.2 AA (checked with axe-core over every page of the AFW site, in
  light, dark and at 320px):
  - The search button has a name on small screens, where only its icon shows.
  - The sidebar is a valid list: a component element sat between each `<ul>` and its `<li>`. The
    `.afwd-sidebar-node` class is now on a `<div>` inside the `<li>`.
  - Code blocks can be focused, so the keyboard can scroll them, and show a focus ring.
  - Colors that were below 4.5:1: a code block's language label, method names and comments in light
    code, the highlighted search result, an author's role, the info callout's icon.
  - Checked task-list boxes have a readable tick, and a post's feed links are underlined.
  - A long name or path wraps, and a wide code block in a post scrolls, instead of widening the
    page on a small screen.

## [0.41.0] - 2026-12-22

### Changed

- The docs layout stays on screen between pages: the sidebar keeps its open groups and
  scroll position, and the breadcrumbs, outline and pagination follow the page. Needs the
  matching `@opentf/afw`.

### Fixed

- Opening the mobile sidebar moves focus to its close button on slow devices too. The panel
  was still `visibility: hidden` when focus moved, so focus was lost while the page behind
  the drawer was inert.

## [0.40.0] - 2026-11-19

### Changed

- "Last updated" dates come from one `git log` over `app/` instead of one per page.
  The website's 79 pages: 473 ms to 46 ms warm, and seconds less on a cold disk, at every
  dev start and build. The dates are the same; a page outside git history still has none.

### Fixed

- Search finds the text of inactive `<Tabs>` panels, Chinese and Japanese text, words
  before punctuation, and acronym parts (`element` in `HTMLElement`), with the matching
  `afwc` (see `@opentf/afw-compiler`).
- Inactive `<Tabs>` panels are `hidden="until-found"`: find-in-page reaches their text and
  opens the tab (`beforematch`). The `afwd-hidden` class with `display: none` is no longer
  set on them.
- The search reader decodes a term's postings only when it is looked up, instead of every
  term of each loaded chunk, and keeps each result's fragment instead of fetching it
  again on every keystroke.

- Docs pages no longer grow with the size of the site. Every page carried the whole
  sidebar: each link rendered, and the nav tree repeated in its hydration payload. At
  1,000 pages that was 786 KB a page and 778 MB of HTML; it is now 51 KB and 51 MB
  (`benchmarks/docs-scale`). The search index builds about ten times faster with it.
  - `Sidebar`, `Breadcrumbs` and `Pagination` read the tree from the cached
    `@opentf/afw-docs/nav` chunk when not given a `nav`, and each sidebar node gets
    only its position. A `nav` prop still works as before.
  - A section with more than 150 links opens only the branch holding the current page;
    the other groups render their links when opened.
  - Sidebar links are plain `<a>`s, routed by one handler on the sidebar, with the same
    intent prefetch.

### Changed

- The current page's sidebar link carries `aria-current="page"`, and the theme styles it
  by that. The `afwd-active` class stays.

## [0.39.0] - 2026-11-17

### Changed

- The search is a modal `<dialog>` (`showModal()`): the page behind it is inert, focus
  stays inside and returns to the trigger, and Escape and other close requests close it.
  It no longer needs a portal.
- The mobile sidebar drawer is a modal dialog while open (`role="dialog"`,
  `aria-modal`, the rest of the page `inert`), with its own close button that takes focus
  and gives it back to the burger on close. Scroll stays in the drawer through
  `overscroll-behavior` instead of locking `body` overflow.


- Search excerpts sort their omitted ranges and highlights with `toSorted()` instead of
  copying the array first.

## [0.38.0] - 2026-11-13

### Removed

- `mode` from the setup examples: a docs site sets `render: "static"` in `app/_config.js`.

## [0.37.0] - 2026-11-13

_Dependency updates._

## [0.36.0] - 2026-11-12

### Added

- A sidebar group whose folder `_meta` lists `index` keeps its heading as a plain
  label and lists the folder's own page as a child entry under that label (for example
  `index: "Overview"`), at the folder's URL. Without `index`, the folder's page is still
  the heading's link.
- Route-group folders (`(guides)/`) are sidebar headings over their pages, labelled from
  `_meta` or the folder name without parentheses. Links, breadcrumbs, last-updated
  dates, blog posts, feeds and `llms.txt` use URLs without the group.

### Fixed

- Code-fence highlighting returns a source map, so esdev 0.27 no longer warns
  `[SOURCEMAP_BROKEN] … a plugin (afw-docs-highlight) … didn't generate a sourcemap`
  for every docs page.
  - The map is exact: positions after a highlighted block on the same line, and on
    every other line, point to their original columns.
  - The Vite plugin returns the same map.

## [0.35.0] - 2026-11-11

### Added

- `afwDocsPlugin` in `@opentf/afw-docs/build`: the whole esdev docs toolchain as one
  `esdev.json` entry. Needs esdev 0.27 or later, which takes a list of plugins from one
  entry.
  - It reads `afw.config` and returns the plugins the config enables: navigation for
    `docs`, the post list for `blog`, and dates for `lastUpdated`. Code-fence
    highlighting is always on.
  - It matches what `afwDocs()` does on Vite.
  - The individual plugins are still exported. `loadDocsConfig(root)` reads the config.

- Code fences are syntax-highlighted with `@opentf/syntax-highlighter`, replacing the
  compiler's syntect highlighting.
  - It runs at build time on each compiled `.md`/`.mdx` page. Prerendered pages and
    pages reached by client-side navigation carry the same colors, and no highlighter
    ships to the browser.
  - esdev: register `codeHighlightPlugin` from `@opentf/afw-docs/build`. It is a `post`
    transform, so its place in the plugin list does not matter. `@opentf/afw-cli`'s
    `loadDocsPlugins` adds it for the prerender.
  - Vite: `afwDocs()` does it with no extra setup.
  - `highlightCodeFences(code)` runs the same pass on one compiled module.
  - An unknown language, or a fence without one, stays plain text.

### Changed

- The `@opentf/afw-docs` barrel is tree-shakable: it no longer imports every component
  for its side effect.
  - A page bundles only the components it renders. A navbar-only page drops from all 37
    components to 14 (about half the bytes); a Callout-only page to 1.
  - The size win needs the updated `@opentf/afw-compiler` and toolchain plugin. With
    older ones every component is still bundled, as before; nothing breaks.

- The theme colors code with GitHub Light and GitHub Dark, following `data-theme`.
  - Code blocks used to be dark in both modes.
  - The block chrome (header, label, copy button) follows the theme too.
  - New variables: `--afw-code-block-*` and `--afw-copy-*` for the chrome, and
    `--sh-*` for token colors.

### Fixed

- Breadcrumb structured data no longer fails Google's "Missing field 'item' (in
  'itemListElement')" check.
  - A sidebar group without its own page (e.g. "Core Concepts") had a ListItem with no
    URL. It is now left out of the BreadcrumbList JSON-LD.
  - Positions count only the listed pages, so they stay 1, 2, 3…
  - The visible trail is unchanged.
- Accent-colored text meets WCAG AA contrast (4.5:1) in the light theme.
  - The brand orange was 2.4:1 as text on white. This covers prose links, the active
    sidebar and "On this page" links, search highlights and tab labels.
  - Text now uses `--afw-accent-text` (`#ad5100` light, the brand orange dark).
  - Borders and fills keep `--afw-accent`.
  - Inline code text is darkened slightly, `#be4f0c` → `#b0480b`, from 4.44:1 to 5.07:1.
- The navbar search button's accessible name is its visible text ("Search Ctrl K"),
  not "Search docs", which failed Lighthouse's "label in name" check.
  - The shortcut is announced with `aria-keyshortcuts`.
  - The icon is hidden from assistive tech.

## [0.34.0] - 2026-11-05

_Dependency updates._

## [0.33.0] - 2026-11-04

### Fixed

- The navbar no longer overflows small screens on pages without a sidebar (a
  marketing home): below 768px the top-level links move into a menu button
  (`NavbarMenu`), as they move into the drawer on pages with a sidebar. The menu closes
  on navigation and on Escape.
- A docs page's "Last updated" / "Edit this page" row and its prev/next links are as
  wide as the article, no longer wider.

## [0.32.0] - 2026-11-03

### Added

- `@opentf/afw-docs/vite`: the docs and blog generators for the Vite + Node workflow.
  Beside `@opentf/vite-plugin-afw` it reads the same afw.config, serves
  `@opentf/afw-docs/nav`, `/posts` and `/updated` (rebuilt when pages are added or
  removed; drafts shown in dev), feeds last-updated times and the site URL into the
  prerender, and afterwards writes the search index, RSS and Atom feeds and
  `llms.txt`.
- `finishSite` and its steps (`runDocsSearchIndex`, `runBlogFeed`, `runLlmsFiles`),
  shared by both workflows.

### Changed

- The build modules (navigation, posts, last-updated, `llms.txt`, feeds, search
  indexing) reach files, processes and paths through a host instead of `runtime:*`
  modules, so the Vite workflow can run them on Node. `@opentf/afw-docs/build`
  installs the ES-Runtime host and keeps every export. `docsNavModule`,
  `blogPostsModule` and `lastUpdatedModule` return each virtual module's source and
  the files it was generated from.

## [0.31.0] - 2026-10-30


### Changed

- **The blog index leads with the newest post** as a full-width hero card; the rest are
  compact rows with a thumbnail beside the text. `<PostList featured={false}>` lists
  them all as rows.
- A post card reads title, excerpt, then the author · date · reading-time row, and its
  title is an `<h2>`, so the index has a heading per post.
- The post banner shows "Updated …" beside the publish date when the frontmatter
  `updated` is a later day. The separate "Last updated" line under the post is gone.
- Package metadata: the npm description matches the README, `homepage` points at
  https://afw.opentechf.org/packages/afw-docs instead of the GitHub README, and the keywords are refreshed.
- Project renamed **OTF Web → AFW — App Framework for the Web**. All package,
  binary and crate names move with it (no compatibility aliases): `@opentf/web*` →
  `@opentf/afw*`, `esdev-plugin-web` → `esdev-plugin-afw`, the `otfw`/`otfwc`
  binaries → `afw`/`afwc` (crate `otfw_cli` → `afw_cli`), `web.opentechf.org` →
  `afw.opentechf.org`, and the repo → `Open-Tech-Foundation/afw`.
- **Theme element classes are now `afwd-*`** (`.afwd-navbar`, `.afwd-sidebar`,
  `.afwd-callout-note`, …). Site CSS that overrides theme elements must use the new
  prefix. `afw-<kebab>` is reserved for the compiler's component host hooks
  (`.afw-navbar` is the `<Navbar>` host) and for compiler-emitted markup (`.afw-code`,
  `.afw-table-wrap`, `.afw-heading-anchor`, `.afw-search-*`). CSS variables stay
  `--afw-*`, and ids and data attributes (`#afw-sidebar`, `data-afw-has-sidebar`) are
  unchanged.
- The theme stylesheet is wrapped in `@layer afw-docs`. Any unlayered site CSS now
  overrides it regardless of selector specificity. Imported after Tailwind, the layer
  still ranks above Tailwind's own layers, so the theme keeps beating preflight and
  utilities as before. The docs website renders identically.
- Added a README: overview, install, configuration, API and links to the guides.
- The published package includes the MIT `LICENSE` file, copied from the repository root by a new `build` script that the release workflow runs before publishing.

### Fixed

- `<Toc>` follows `router.toc`, so a dev refresh that edits a page's headings updates the
  outline, and it replaces the list only when the headings actually differ, so the router
  publishing the same outline at startup never rebuilds the served one.
- `LastUpdated` renders its date with a conditional view instead of an early `return null`,
  which the compiler now rejects and which never updated when `date` changed.
- A post's BlogPosting JSON-LD names the site as `publisher` (`config.title`, with
  `config.logo`) and the post page as `mainEntityOfPage`, as Google's article guidelines ask.
- The navbar logo has `width`/`height`, so the header no longer shifts while it loads.
- Post covers and author avatars have empty `alt` text. The title and author name sit
  right beside them, so screen readers read each one once.
- **Blog posts no longer show a git date as their "Last updated".** A post's updated date
  is its frontmatter `updated` only (`lastUpdatedPlugin`/`loadLastUpdated` take `blogDir`),
  so a rename or reformat commit no longer dates every post to that day.
- **`<Toc>` no longer pops in after load.** It renders the page's outline from
  `router.toc` (the MDX `toc` export), so the list is in the served HTML and adopted at
  hydration, with no layout shift. Pages without a `toc` export (plain JSX) still read
  their headings from the DOM after mount.
- The navbar and sidebar lost their layout after the rename. Hosts and the theme's
  elements both became `afw-<name>`, so host rules such as `display: contents` also
  hit the inner `<header>` and `<aside>`: the sidebar dropped out of the docs grid and
  the navbar lost its sticky bar. Collisions also affected Callout, Tabs, Toc,
  Pagination, Footer, Breadcrumbs and 14 other components. A new test
  (`tests/theme-namespace.test.js`) fails if a component element reuses a host hook
  name.
- Removed the unused `.afw-code-group` host rule (no `CodeGroup` component exists).
- `tests/format.test.js` creates its `.cache` scratch folder before using it, so it
  passes on a fresh checkout such as CI.

- `Tabs` follows later changes to its `tabs` prop. It read the prop once on connect, so
  an update from the parent (including the one hydration delivers) was ignored.
- `Tabs` follows the WAI-ARIA tabs pattern: `tab`/`tabpanel` roles, `aria-selected`,
  tab-to-panel links, one tab stop with roving `tabindex`, and Arrow Left/Right
  (wrapping), Home and End to move and select. Hidden panels use `hidden`, and a new
  optional `label` prop names the tab list.
- `BlogLayout` shows "Last updated" only when a post's update falls on a later
  calendar day (UTC) than its publish date. An update dated before publication, such
  as a stale git timestamp or a backdated post, previously showed as well.
- Date-only values (`YYYY-MM-DD`) passed to the shared date formatter keep their
  calendar day in time zones behind UTC instead of rendering one day earlier.
  Timestamps, epoch milliseconds and `Date` objects still render in the viewer's
  zone, and an impossible date such as `2026-02-30` renders as written.
- `lastUpdatedPlugin` resolves a relative `appDir` (such as `"app"`) against the
  project directory. Git ran from each page's folder with a relative page path, so
  the browser build's `@opentf/web-docs/updated` map was empty while the prerender,
  which passes an absolute path, had dates. Every page showing "Last updated" failed
  hydration and was rebuilt on the client.

### Added

- **Feed subscribe links.** `BlogLayout` shows RSS and Atom links at the top of the blog
  index and a "Subscribe: RSS · Atom" line under each post; `feeds={false}` turns them off.
  The `FeedLinks` component (`variant="icons"` or `"inline"`) is exported for custom layouts.
- **Drafts and scheduled posts.** A page with `draft: true`, or a `date` later than now,
  is left out of the post list, the feeds and the docs nav except under `esdev start`,
  where posts are marked **Draft**. `blogPostsPlugin`/`docsNavPlugin` take a `drafts`
  option to override; `loadPosts` excludes them by default. `isUnpublished` is exported.
- Post records carry `updated` (frontmatter `updated` or `lastUpdated`) and, in the dev
  server, `draft`. Feed renderers accept a post `content` and `postContentHtml(pageHtml,
  baseUrl, cover)` builds it from a prerendered page; `channel.language` sets RSS `<language>`.

## [0.30.0] - 2026-10-07

_Dependency updates._

## [0.29.0] - 2026-10-06

### Added

- Publish TypeScript declarations for docs and blog components, configuration,
  navigation, posts, last-updated maps and the browser search client. Strict
  TypeScript docs starters can resolve these package entries without ambient shims.

## [0.28.0] - 2026-10-03

### Added

- Search returns distinct cards for matching sections on the same page, with
  section-specific excerpts, highlights and anchor links. Show each page's best
  result before additional sections, with a default maximum of three cards per
  page (`maxSectionsPerPage`). `limit` bounds cards and `total` counts pages.

### Fixed

- Preserve quoted frontmatter values as strings, including numeric-looking titles
  and boolean-looking descriptions. Strip only one matching outer quote pair.

- RSS/Atom feed timestamps use the newest valid post date independently of pinned
  display order. Skip invalid or missing dates and use generation time when no
  valid dates exist, while retaining individual publication dates and item order.

- Exclude parameterized post folders from automatic blog cards and RSS/Atom
  feed input, preventing links to unresolved `[slug]` and catch-all paths.

- Omit parameterized folder branches from automatic navigation so sidebars,
  breadcrumbs and previous/next links never point to literal route placeholders.
  Keep static sibling pages and landing pages, and remove empty generated groups.

- Keep section locations from all matching prefix and identifier alternatives
  instead of discarding locations from lower-scoring alternatives.

## [0.27.0] - 2026-10-01

### Changed

- Generate static search indexes with `otfwc docs index` from the unified
  toolchain. Reject older compiler binaries that only print help instead of
  producing an index. Requires the matching `@opentf/web-compiler` release.

### Added

- **Collapse-all button in the docs sidebar** (`Sidebar.jsx`, `SidebarNode.jsx`, new
  `sidebar-collapse.js`, theme). A small icon button above the nav tree closes every group at
  once; pressing it again expands the whole tree, nested groups included. It renders only when
  the tree has groups, and its icon/label flip between "Collapse all sections" and "Expand all
  sections".

  A press collapses *everything*, the branch you are reading in included — otherwise, on a page
  inside the only open branch, the press would visibly change nothing. Navigating under a
  standing collapse-all is the other case: the tree stays collapsed, but the branch holding the
  new route opens, exactly as it does with the button untouched.

  The button lives in `<Sidebar>` while the open state lives in each recursive `<SidebarNode>`,
  so the two are coupled through a module-scope signal rather than prop-drilling — the same
  decoupling the mobile drawer uses for the navbar burger. State is per-session; a reload
  starts from the derived default.

### Fixed

- **`llms.txt` describes your site, not this framework** (`build/llms.js`, `config.js`). The
  summary line under the title fell back to a hardcoded "Documentation, API reference, and blog
  content for the OTF Web framework." — and nothing ever filled the `docs.description` it read
  first (the key was undocumented, absent from `DocsConfig` and from the `create-web` template),
  so *every* generated `llms.txt`, on every site built with the toolchain, advertised OTF Web to
  the models reading it.

  The line now resolves the site's own description, first hit wins: `docs.description` from
  `otfw.config.js`, the site-wide description the app already resolves for
  `<meta name="description">` (passed in by `otfw build` — see the CLI changelog), the home
  page's frontmatter `description`, `blog.description`, and finally a plain
  `Documentation for <docs.title>.` — a sentence built from your title rather than a blurb about
  ours. `docs.description` is documented in the `DocsConfig` typedef for the sites that want to
  write the line themselves.

## [0.26.0] - 2026-08-12

### Fixed

- **A `_meta.js` edit reaches the sidebar under `otfw dev`** (`build/docs-nav-plugin.js`). The
  nav generator imported each folder's `_meta` with a `?t=<now>` query to defeat the module
  cache; Bun keys ESM by path and ignores the query, so the first version read after the server
  started was the one every rebuild saw — reordering or relabelling a section did nothing until
  the server was restarted (a `_meta.json` was fine: it is read, not imported). The toolchain now
  passes an `importModule` loader that can genuinely re-evaluate the file, and the plugin uses it
  when present. Its `addWatchFile` declarations are also documented for what they are: the only
  link between the generated sidebar and the page frontmatter it was built from.

  The loader comes from `@opentf/web-cli`, so this needs the release of it that passes one;
  with an older CLI the plugin falls back to the plain import it used before, and a build (which
  reads every file once) is unaffected either way.

## [0.25.0] - 2026-07-31

_Dependency updates._

## [0.24.0] - 2026-07-31

### Fixed

- **Wide tables scroll instead of running under the TOC.** The theme drops the table's own block
  margin when it sits in a `.otfw-table-wrap` (the compiler now emits that wrapper for MDX tables,
  so the two no longer stack) and gives the wrapper a focus ring for its keyboard-reachable
  scroll area. `<Table>` is focusable for the same reason.

## [0.23.0] - 2026-07-30

_Dependency updates._

## [0.22.0] - 2026-07-29

_Dependency updates._

## [0.21.0] - 2026-07-25

_Dependency updates._

## [0.20.0] - 2026-07-25

### Fixed

- **`<Toc>` no longer builds its outline twice on first paint.** Effects run at construction,
  before `onMount`, so the route-change effect scheduled a second build of the same headings a
  frame after `onMount` had already built them — the outline was torn down and rebuilt on every
  docs page (59 discarded `.otfw-toc-inner` across the site). The effect now skips its initial
  run and leaves the first build to `onMount`.

### Tests

- The hydration e2e's `known`-failure list is empty: `<Tooltip>`, `<Card>`, `<Cards> > <Card>`
  and both `<BlogLayout>` cases now adopt (or, for a rebuild, keep their slotted content) after
  the slot-marker, `hydrateChild` and conditional-value-local fixes in `@opentf/web` /
  `otfw_compiler`. 126 checks pass across all 12 cases, up from 103 with 23 known failures.

## [0.19.0] - 2026-07-25

### Tests

- **New browser hydration e2e (`tests/e2e/hydration.mjs`) — the gap that let the docs shell ship
  broken twice.** Every other test in this package mounts components through the CSR path, so a
  layout could hydrate-crash in production with the suite fully green. This compiles the real
  `<DocsLayout>` twice with otfwc (`--target=ssg` for the server HTML, `--target=hydrate` for the
  client), serves the pair with the island props payload, and has headless Chromium adopt one
  with the other — asserting, for both `frame={false}` (the docs-site call site) and the default
  framed chrome, that no error is logged, no server node is torn out, and the slotted children
  stay in the prose slot exactly once. It caught the `hydrateSlot` nested-marker bug fixed in
  `@opentf/web`.

## [0.18.0] - 2026-07-24

_Dependency updates._

## [0.17.0] - 2026-07-18

_Dependency updates._

## [0.16.0] - 2026-07-18

_Dependency updates._

## [0.15.0] - 2026-07-08

### Added

- Collapsible sidebar nav groups. A section with children now renders a chevron toggle
  instead of always showing its child list. The branch containing the active route stays
  open and top-level groups start expanded; open/closed state is per-session (no
  persistence). `aria-controls` ids come from a deterministic position path, so they're
  collision-free and hydration-safe.

### Fixed

- The active sidebar item is scrolled into view after navigation. A fresh `<Sidebar>`
  mounts scrolled to the top on each navigation, so in a long nav tree the active link
  landed off-screen; it's now brought into the sidebar's own scroll viewport when out of
  view, adjusting only the sidebar's scroll (never the page's).
- The collapse chevron now left-aligns for every group. Sections that are also their own
  page (e.g. Deployment) previously showed the chevron on the right while label-only
  sections showed it on the left; all chevrons now share one left column.

### Tests

- New browser e2e (`tests/e2e/sidebar-collapse.mjs`) driving headless Chromium over the
  collapsible groups — chevron rotation, child-list layout on expand, reduced-motion
  transition guard, active-branch auto-expand, and active-item scroll-into-view.

## [0.14.0] - 2026-07-08

_Dependency updates._

## [0.13.0] - 2026-07-08

_Dependency updates._

## [0.12.0] - 2026-07-07

_Dependency updates._

## [0.11.0] - 2026-07-07

_Dependency updates._

## [0.10.0] - 2026-07-07

### Tests

- The mobile-drawer browser e2e (`tests/e2e/mobile-drawer.mjs`) replaced fixed settle
  `sleep()`s with a geometry/style probe polled to the drawer's open/close transition
  end-state and the desktop media-query layout — no longer flakes on a slow CI runner.

## [0.9.0] - 2026-07-07

_Dependency updates._

## [0.8.0] - 2026-07-06

_Dependency updates._

## [0.7.0] - 2026-07-06

_Dependency updates._

## [0.6.0] - 2026-07-05

_Dependency updates._

## [0.5.0] - 2026-07-05

_Dependency updates._

## [0.4.0] - 2026-07-05

_Dependency updates._

## [0.3.0] - 2026-07-03

### Added

- `renderLlmsTxt` and `renderLlmsFullTxt` build helpers for generating `/llms.txt`
  and `/llms-full.txt` from filesystem routes.
- Atom 1.0 blog feed rendering via `renderAtomFeed`, alongside the existing RSS
  renderer.

### Changed

- Config docs now mark `site.url` as required for production docs/blog builds unless
  `--base-url` is passed.

### Fixed

- `@opentf/web-docs/updated` now exports an empty `editPaths` fallback when
  last-updated tracking is disabled, so `DocsLayout` builds without the
  last-updated plugin.

## [0.2.0] - 2026-07-01

### Added

- **Mobile navigation drawer + responsive navbar.** Below 768px the sidebar is now
  reachable: it becomes an off-canvas drawer opened by a hamburger button in the navbar
  (shown only on small screens, and only on pages that actually have a sidebar). The
  drawer slides in over a backdrop, locks body scroll while open, and closes on
  navigation, Escape, a backdrop tap, or a resize up to the desktop breakpoint;
  `prefers-reduced-motion` disables the slide. On desktop the same element is the sticky
  column as before. The new `SidebarToggle` (the burger) is decoupled from `Sidebar` the
  way `SearchTrigger` is from `Search` — a global toggle plus an `otfw:sidebar` event
  keep `aria-expanded` in sync — so it works even when the navbar and sidebar live in
  different layouts. To declutter the bar on phones, the navbar collapses to a single
  flex row (brand · compact actions) and its top-level links move **into** the drawer
  (above the section tree) on pages that have one, so the whole nav stays reachable. The
  `data-otfw-has-sidebar` flag is reference-counted, so the burger no longer disappears
  when one section's sidebar replaces another's during SPA navigation.
- Multiple doc sections with **zero config**. Any top-level folder under `app/` that has
  a layout rendering `DocsLayout` is its own section (e.g. `app/api` → `/api`) with its
  own generated sidebar, breadcrumbs, prev/next, search, and `lastUpdated`/edit links —
  the same traits as the main docs. `DocsLayout` now imports the generated nav itself
  (`@opentf/web-docs/nav`, a `{ "/<dir>": tree }` map auto-built per top-level folder) and
  scopes it to the current route, so a section's layout is just
  `<DocsLayout config={config.docs}>{children}</DocsLayout>` — no `nav` prop, no sections
  list. The last-updated/edit map covers every route from the single `lastUpdated` switch.
- `Tooltip` component — a small hover/focus bubble; used on the theme switcher.
- Search trigger shows the open shortcut (`⌘K` on Apple, `Ctrl K` elsewhere); search
  results now lead with the page/post **title** and show the matched section heading
  beneath it, so hits from different pages (or blog posts) are distinguishable.
- Theme switcher is now a subtle dropdown (Light / Dark / System) instead of a 2-state
  toggle. The chosen mode persists; System follows the OS and live-updates. In System
  mode the trigger shows the monitor icon plus a small badge of the resolved icon
  (sun/moon). The trigger is a ghost icon button matching the GitHub action, so the
  navbar's right cluster reads as one aligned row.
- `Cards` / `Card` components — a responsive grid of link tiles for index pages.
- "Edit this page" link on docs pages. When `docs.repoUrl` is set, `lastUpdatedPlugin`
  also emits an `editPaths` map (route → repo-relative file), and `DocsLayout` renders a
  GitHub edit link beside the "Last updated" line.
- Search modal shows a keyboard-shortcut hint (↑↓ navigate · ↵ select · esc close)
  under the input, and blog posts now carry a `breadcrumb` search-meta so a blog result
  reads the same as a docs result.
- "Last updated" per-page timestamps. A new `lastUpdatedPlugin` resolves
  `@opentf/web-docs/updated` to a build-time `{ [routePath]: ISO }` map, sourced from
  each file's **last git commit** (or a `lastUpdated` frontmatter override; `false`
  hides a page) — no file-mtime fallback, so the time always reflects a real content
  change. Opt in with `docs.lastUpdated` / `blog.lastUpdated`. New `<LastUpdated>`
  component; `DocsLayout` renders it under the article, and a blog post shows it only
  when edited after its publish date. `loadLastUpdated` (the callable scan) is exported
  from `@opentf/web-docs/build` for the SSG `article:modified_time` tag. The shared
  `formatDate` helper moved to `components/format.js`.
- Blog RSS feed. `loadPosts({ appDir, contentDir })` (the `blogPostsPlugin`'s scan,
  exposed as a callable) and `renderBlogFeed({ posts, baseUrl, channel })` (a pure RSS
  2.0 renderer) are exported from `@opentf/web-docs/build`. `otfw build` writes
  `<dir>/rss.xml` when `site.url` and a `blog` block are set — posts newest-first with
  absolute links, `<pubDate>` (RFC-822 from `date`), `<dc:creator>` (from `author`), and
  a `<category>` per tag. New `blog.title` / `blog.description` config fields set the
  channel metadata; a `public/<dir>/rss.xml` override is honored.
- Blog support, the marketing-blog counterpart of the docs generator. A `blog` block
  in `defineDocsConfig` turns on a build-time `blogPostsPlugin` that scans
  `app/<dir>/<slug>/page.mdx`, reads each post's frontmatter, computes a reading-time
  estimate, and resolves the virtual module `@opentf/web-docs/posts` to the ordered
  post list (newest-first; a numeric `order` overrides). Frontmatter supported:
  `title`, `description`, `date`, `author`, `author_avatar`, `author_role`, `cover`,
  `tags`, `order`. New components: `BlogLayout` (post banner + prose + reused TOC on a
  post, the listing on the index), `PostList` / `PostCard` (with optional cover
  thumbnails), `PostBanner` (cover image + title + meta), `PostMeta` (date · author
  with avatar · reading time), and `ReadingTime`. Posts are picked up by Pagefind
  search automatically (the post article carries `data-pagefind-body`). New package
  exports `@opentf/web-docs/posts` and `blogPostsPlugin` (from
  `@opentf/web-docs/build`), plus blog theme styles.

### Fixed

- Navbar action icons are now vertically centered. Icons compile to inline custom-
  element hosts that inherited the 1.5 line-height and baseline-aligned the SVG ~3.5px
  high; the icon buttons now zero the line box so flex centering is exact. The version
  badge and the theme menu rows are likewise corrected (badge uses inline-flex centering;
  menu items are full-width so the whole row is clickable). The System-mode trigger gets
  breathing room between the monitor and the resolved sun/moon icon.
- A `null`-returning component is no longer instantiated by the layout — `LastUpdated`
  renders only when there's a date, so SSG never serializes the literal string "null"
  into an otherwise-empty page-meta slot.
- Blog post TOC now stays pinned while scrolling. The TOC column is a `<web-toc>`
  custom-element host, and the blog post grid set `align-items: start`, so the host
  shrank to its content height and its inner `position: sticky` nav had no travel room
  — it scrolled away with the page. Dropping `align-items: start` lets the host stretch
  to the row height (as in the docs grid), so the TOC sticks.
- Code-block copy buttons now work in any layout, not just the docs shell. `CodeBlock`
  wires its own `onclick` (and MDX fences use the self-wiring `web-internal-code-block`
  built-in), so the delegated copy listener that lived in `DocsLayout` — and silently
  did nothing outside it — is gone.

### Changed

- Navbar version badge now uses neutral surface / muted-text / border styling instead
  of the theme accent color, so it reads as metadata rather than a call to action.
