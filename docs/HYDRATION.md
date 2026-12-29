# Hydration (Phase 2)

> **Status:** Design — decided. This document is the authoritative design for the
> Hydrate backend and the client hydration runtime. It refines `ARCHITECTURE.md §6`
> ("Hydrate" / "SSR") and §4.8 (structural addressing). Where this document and code
> disagree, this document is the source of truth until amended.
>
> Sections marked _(decided)_ are settled; _(open)_ are pending sub-design.

---

## 0. The decided architecture (read this first)

Two render axes, settled:

- **Render mode** — *when* the HTML is produced: **CSR** (client, at runtime), **SSG**
  (build time), **SSR** (server, per request).
- **Navigation mode** — *how* the next route loads: **SPA** (a client router swaps the
  view without a full reload) or **MPA** (the browser does a full navigation).

**MPA is the substrate, not a mode you opt out of.** Every SSG/SSR route is independently
server-rendered and hydrates its own first paint, so direct entry, refresh, open-in-new-tab,
crawlers, and no-JS all get a complete page **regardless of the client router**. SPA is a
progressive enhancement layered on top; remove it and the app degrades cleanly to full MPA.

**Default: SSG/SSR apps take over as SPA for smooth navigation.** First paint *adopts* the
server DOM; a subsequent `<Link>` click *builds* the next route on the client. A component
therefore needs **both** behaviors — and that dual requirement comes from **SPA navigation,
not from the CSR backend.**

**Where build-vs-adopt lives:** in **`hydrate.rs`**, which owns the *dual component* (build
+ adopt). The discriminator is **`isHydrating() && this.firstChild`** — the global
first-paint flag (§3.3) gated by a cheap structural sanity check. Adopt during the one-shot
first-paint pass over server DOM; build on every client navigation.

> **Superseded decision (was: `this.firstChild` alone).** The original design used only the
> per-instance structural test, on the reasoning that "server-rendered ⇒ has children ⇒
> adopt; client-`createElement`'d ⇒ empty ⇒ build," with no global flag to sequence. That is
> **wrong in two cases the structural test cannot distinguish**: (a) a component created on a
> client navigation and handed **call-site children** (`<Card><p/></Card>`) also has a
> `firstChild`, so it would mis-adopt and throw a mismatch; (b) a not-yet-adoptable
> `{children}` component can't tell its server-rendered *wrapper* from its call-site slot
> children, so it either loses children (clear-first) or double-wraps (capture-first). Both
> are only resolvable by knowing *whether this is the first-paint pass* — which is exactly
> what the flag encodes. The flag was always in `runtime/hydrate.js`; it is now the
> discriminator.

`csr.rs` still emits only *build* logic and the adopt body `hydrate.rs` hands it; it now also
splices the `isHydrating()` switch and the mismatch-recovery scaffold (§3.5) around that body.
A **pure-CSR app never references any hydration helper** — the flag/`HydrationMismatch`/
`reportError` imports appear only when `hydrate.rs` supplies an `Adopt`/`RebuildIfServerChildren`
view. So CSR stays clean in practice; it is no longer *by construction* hydration-blind.

This is the SolidStart shape (fine-grained adopt, one artifact branches per instance),
expressed on Custom Elements. See §7 for the `nav` config that lets an app choose MPA, in
which case components only ever adopt (the build arm is dead and can later be dropped).

> **Implemented so far (2.0–2.1e):** leaf pages, standalone components, components *used* in
> a page, **keyed lists** (`{items.map(...)}`), **conditionals / dynamic-node regions**
> (`{cond ? <A/> : <B/>}`, `{cond && <X/>}`), **layout-chain routes** (a layout's `{children}`
> slot is a region whose content is the nested route; one cursor threads the chain via
> `hydrateAt`), a **component's light-DOM `{children}` slot** (the component steps over its
> slot; the composing parent adopts the slotted content's reactivity, since that content is the
> parent's JSX), **fragment / multi-node roots** (each top-level node adopts in sequence off the
> shared cursor — pages via a `DocumentFragment` lifecycle carrier), and **JSX-value locals**
> (`const body = <jsx>`, `const body = cond ? <a/> : <b/>`, `cond && <a/>` — rendered at a
> `{body}` hole or a bare dynamic-node branch, the layout idiom — adopting the server subtree in
> place via `hydrateHole`) all hydrate, as do **JSX values passed as data** — a JSX prop value,
> JSX inside module-level or component-local data (`const tabs = [{ content: <A/> }]`), and a
> component's children read as a value — which adopt wherever they are rendered (2.1f).
> Spread props adopt too: the server serializes the merged attributes, and the adopt walk
> re-applies the spread in an effect, then any attribute written after it.

| Mode | Nav | First paint | Subsequent nav | Components |
|---|---|---|---|---|
| CSR | SPA | client build (empty `#app`) | client build | pure build (`csr.rs`) |
| SSG | SPA *(default)* / MPA | static HTML + adopt | SPA: build · MPA: full load | dual (`hydrate.rs`) |
| SSR | SPA *(default)* / MPA | per-request HTML + adopt | SPA: build · MPA: full load | dual (`hydrate.rs`) |

---

## 1. What hydration is, and why it's the keystone

AFW can produce a route's HTML at build time (SSG) or per request (SSR). But
**today the client throws that HTML away**: on first paint the router does
`rootEl.replaceChildren()` and rebuilds the page from scratch via CSR. So server
HTML is first-paint + SEO only; the three render modes (SSG / SSR / CSR) differ
*only in when the HTML is produced*, not in how the client behaves.

**Hydration** is the missing client behavior that makes them differ: instead of
rebuilding, the client **adopts** the existing server DOM — claims the nodes,
wires reactivity (signals, effects, events) onto them, and never re-creates what
the server already sent. No flash, no double work, server state preserved.

Until hydration exists, "SSG vs SSR" is cosmetic on the client. After it, SSG/SSR
become genuinely cheaper-to-interactive than CSR.

---

## 2. The strategy landscape (why we choose what we choose)

A spectrum of "how much JS runs on the client at load":

| Framework | Strategy | Client work at load |
|---|---|---|
| React / Next (classic) | `hydrateRoot` walks the whole VDOM tree, reconciles against the DOM | **O(app size)** — every component re-runs |
| Next App Router (RSC) | Server Components serialize to a flight payload (never hydrate); only `"use client"` components hydrate; streaming Suspense boundaries hydrate progressively | O(interactive parts) |
| Astro | Islands — zero JS by default; opt-in `client:load/idle/visible/media/only`; each island isolated | O(islands requested) |
| Solid / SolidStart | Fine-grained: no VDOM/diff; re-runs setup to rebuild the signal graph, **adopts** existing nodes via hydration keys, wires only dynamic bindings | O(dynamic bindings) — very low |
| Svelte / SvelteKit (5) | Compiler emits code that **claims** existing nodes; comment markers delimit `{#if}`/`{#each}`; signals internally | O(component count) |
| TanStack (Router/Start) | **Data** hydration: isomorphic loaders + dehydrate/rehydrate loader/query results into HTML; DOM hydration delegated to the host renderer | O(host renderer) |
| Qwik (contrast pole) | **Resumability** — no hydration; serialize listeners + state into HTML, resume lazily on interaction | ≈O(0) |

Two structural facts decide our approach:

1. **VDOM frameworks pay a "re-run the tree" tax; signal/compiler frameworks don't.**
   AFW is zero-VDOM with fine-grained signals and a compiler — it is already in
   the **Solid / Svelte 5 camp**: adopt nodes, wire only what's reactive, no diff.
2. **Every AFW component compiles to a native Custom Element.** A custom element
   self-upgrades and has its own lifecycle, so **each component is already an
   independently-hydrating island** — Astro's model, for free, on web standards.

**Our position:** _Solid-grade fine-grained hydration with Astro-grade island opt-in,
built on Custom Elements._

We explicitly **do not** adopt VDOM tree reconcile (we have no VDOM) or Qwik-style
resumability (a much larger serialization commitment — a possible future, not now).

Data hydration (TanStack) is **orthogonal** to DOM hydration and belongs to Phase 3
(SSR loaders), not here.

---

## 3. Design _(decided)_

Five pieces. Each maps to an implementation area.

### 3.1 Hydration markers — comment-delimited anchors, only where structure is variable

Static structure is adopted by **structural path** from the component root
(`ARCHITECTURE.md §4.8`) and needs **no markers**. Markers are needed only for
*variable* structure, where path-walking alone is ambiguous:

- **Text holes** — `<p>Count {n}</p>` server-renders to one text node `"Count 5"`;
  the client cannot tell where the static text ends and the dynamic hole begins.
- **Lists** — `{items.map(...)}` renders N items; the client must find the region
  boundary to reconcile from N.
- **Conditionals** — `{cond ? <A/> : <B/>}` renders one branch; the client must know
  which region the branch occupies to swap it.
- **Multi-node list items** — an item that is a fragment, or a conditional (which lowers to
  one), is bracketed by its own `<!--[-->…<!--]-->`. The list tracks such an item as the
  range between its markers, so a branch that swaps inside it moves and leaves with it; the
  adopt walk claims the markers and hands `hydrateList` the `{ start, end }` range. Before,
  such an item had no adopt path: a page lost its `hydrate` export and a component tore its
  server DOM out and rebuilt it.

**Decision:** emit **comment anchors** (`<!--[-->` … `<!--]-->`, and a single
`<!--$-->` for a one-node text hole) around variable regions only; static subtrees
stay marker-free and adopt by path. This mirrors Solid/Svelte 5 and honors §6's
"emit markers only where structure is variable."

Markers are part of the **shared server output** (`ssg.rs`) because SSG and SSR both
render through it (`ARCHITECTURE.md §6` — "SSR shares the SSG path"). The byte cost is
small (comments around dynamic regions only) and is the price of zero-flash adoption.

**Concrete scheme _(decided, implemented in `runtime/hydrate.js`)_:** a dynamic text
hole is emitted as `<!--$-->value<!--/-->`. The `$`/`/` comment pair survives the HTML
parser's text-node merging, so the hole is findable even when `value` is empty
(`<!--$--><!--/-->` → the client synthesizes an empty text anchor) or adjacent to
static text. **List, conditional, and layout `{children}` regions** are bracketed by
`<!--[-->…<!--]-->` (Phase 2.1, _implemented_): the client claims the rendered content off
the shared cursor and the closing `<!--]-->` becomes the reconcile/swap anchor. A list holds
one item root per item; a conditional holds the one rendered branch (or nothing, for a falsy
`&&` — an empty region, like an empty list); a layout's `{children}` slot holds the nested
route's DOM, which the layout adopts by handing its cursor to a children thunk. A **component's**
light-DOM `{children}` slot uses **distinct, labeled** markers `<!--c[<tag>-->…<!--c]<tag>-->`
(2.1d) so the composing parent can locate that slot inside the host — by scanning for the marker
labeled with the host's own tag, independent of when the component upgrades — and adopt the
slotted content (whose reactivity it owns), while the component itself steps over the slot.

> **Why the slot markers carry a label.** Slot regions *nest*: a component that forwards
> `{children}` into another (`Card` → `<Link>{children}</Link>`) emits its markers inside that
> component's, and a forwarding parent adds a third pair at the same position. Unlabeled, neither
> side could identify its own pair — `skipSlot` stopped at the first close it met (a nested one)
> and overran its walk, and `hydrateSlot` had to guess by tree order and adopted against another
> component's region, losing the children. Position heuristics were tried twice and failed twice;
> the label makes both lookups exact, and `skipSlot` depth-matches same-label pairs.

> **Hazard handled:** the HTML parser collapses/merges adjacent and empty text nodes
> and trims whitespace. The `$`/`/` markers survive that; and because `ssg.rs`
> concatenates server output with no inter-element padding, the re-parsed DOM carries
> text nodes only where the template does — so a cursor walk stays aligned 1:1.

> **The deeper form of the same hazard: server output must re-parse 1:1.** Whitespace is the
> easy case. The hard case is *invalid nesting*, where the parser silently restructures the
> tree: a `<p>` is closed by any block-level start tag, so `<p><afw-callout><div>…` re-parses
> with the callout hoisted out of the paragraph, and the adopt walk claims the `<p>` and then
> finds nothing inside it (`expected <h1>, found nothing`). That's a page-level mismatch, so the
> router discards the *entire* pre-rendered route and rebuilds via CSR. The MDX front-end no
> longer wraps block-level content in `<p>` (`mdx.rs`); any other backend change that can emit
> structurally invalid HTML is a hydration bug, not a cosmetic one.

### 3.2 `hydrate.rs` codegen backend — adopt, don't create _(implemented for pages)_

Sibling to `csr.rs`. The crucial observation: **CSR and Hydrate differ only in node
acquisition.** CSR does `createElement` + `appendChild` (or, for a static subtree the
HTML parser is provably a no-op on, one `cloneNode` off a hoisted `<template>` —
`csr::Emitter::template_expr`); Hydrate adopts the existing node from a DOM cursor
(`claimElement`/`claimText`/`skipNode`). The **reactivity wiring is identical** — it
calls the same runtime helpers (`bindText`, `bindAttr`, event listeners, `effect`) on
the claimed nodes.

Both halves of that now treat a static subtree as one unit, which is what keeps a large
docs page's module small: the adopt walk claims its root and stops, and the build path —
which this target still carries for SPA navigation and mismatch recovery — stamps it.
Because the template declarations are module-scope `const`s and defining an element
upgrades a server-rendered host *synchronously*, they are emitted ahead of every class.
A compiled component never defines itself at module scope (it registers on the first
read of its `.tag`, §3.4), so nothing can render before the module has evaluated.

**What "not a copy" means in practice:** the CSR `Emitter` was *not* refactored into a
Create/Adopt-parameterized walker (that touches CSR's hot path and risks regressions).
Instead `hydrate.rs` is a focused backend that **reuses** `csr.rs`'s leaf emitters
(`js_string`, event-name/options handling) and the shared **runtime** binding helpers;
the adopt-walk is its own small pass (it must be — claiming is structurally different
from creating). The shared surface is the runtime contract, which is what actually
guarantees server/client agreement.

**The walk stops at static subtrees.** A subtree that is compile-time constant —
plain elements and text, static attributes only, and no ref, `on*`, spread,
component, hole, list or `{children}` slot anywhere below it
(`codegen::static_tree::is_static`) — is claimed at its root and not descended into.
Two properties make that sound: `claimElement` already advances the cursor past the
element's *whole* subtree (the same reason a child component is not walked into,
§3.2 below), and `emit_prop` skips `PropValue::Static` because those attributes are
already serialized in the server HTML. So descending emitted a `cursor` plus a
`claimElement`/`skipNode` per node purely to arrive back where it started. Note the
tradeoff: nothing inside such a subtree is verified against the server DOM any more,
so a backend disagreement *inside* static markup would no longer surface as a
mismatch — the cursor still lands correctly, because claiming the root is what moves
it. This is what keeps a large docs page's client module from growing a walk step per
node (benchmarks/ssg-build).

Output shapes (the hydrate target is a **dual module** — it emits the full CSR output
*and* the adopt path, so one client bundle both hydrates first paint and CSR-renders
client navigations):

- **Page / layout** _(implemented)_ → the CSR `export default` build factory **plus** a pair
  `export function hydrateAt(__c, props)` (the adopt walk, over an existing cursor) and
  `export function hydrate(__root, props)` = `hydrateAt(cursor(__root), props)`. On first
  paint the router threads one cursor through the whole layout chain via `hydrateAt`: each
  layout claims its own structure and, at its `{children}` slot, hands its cursor to the
  nested route's adopt thunk (`props.children(cur)`), which claims the inner subtree and
  advances the cursor; the default factory is used on client navigation (build). A page/layout
  the adopt walk can't handle gets CSR-only (no `hydrate` export); it still works, just without
  hydration.
- **Component** _(implemented)_ → `hydrate.rs` emits the **dual component**: one
  `connectedCallback` that branches on **`isHydrating() && this.firstChild`** — during the
  first-paint pass a server-rendered host *adopts* `this.childNodes`; a client-`createElement`'d
  host on SPA nav *builds* a fresh subtree. The CSR build is factored into a `__build` closure
  shared by the navigation arm and mismatch recovery (§3.5). All the class scaffolding (prop
  signals, host-class hook, error guard, effect teardown, `attributeChangedCallback`) is shared
  and emitted by a `csr.rs` helper; `hydrate.rs` reuses csr's build-view walk for the build arm
  and contributes only the adopt walk. `csr.rs` emits only build logic + the switch scaffold —
  it never generates adopt *steps*.

### 3.3 Runtime hydration context

A small runtime module (`runtime/hydrate.js`, _implemented_): a DOM **cursor**
(`cursor(parent)`), claim primitives (`claimElement(cur, tag)`, `claimText(cur)`,
`skipNode(cur)` — which asserts a text node, surfacing a cursor desync at its source),
the first-paint flag (`isHydrating()`, with `runHydration(fn)` for synchronous scopes and
`beginHydration()`/`endHydration()` for the async first-paint pass the router brackets),
and `HydrationMismatch`. There is no separate hydrate *binding* API — the Hydrate backend
wires reactivity by calling the existing `bindText`/`bindAttr` on the **claimed** nodes,
since those helpers already operate on existing nodes. Only acquisition (the claims) is new.

### 3.4 Client boot switch + custom-element adoption

- **First render hydrates `#app`** _(implemented)_ — `mountApp` detects the server
  sentinel `data-afw-hydrate` on the root and, when the route's page and every layout in its
  chain expose a `hydrateAt` factory, `hydrateRouteNode` threads one cursor through the chain
  to adopt the existing children instead of `replaceChildren()` + build (`runtime/router.js`).
  Subsequent client navigations keep the CSR build path. A route whose page or any layout
  isn't adoptable (no `hydrateAt`), or a thrown mismatch, falls through to a clean CSR build.
- **A server sentinel** _(implemented)_ — `<div id="app" data-afw-hydrate>`, stamped by
  the shell injection (`stampHydrateSentinel`) whenever the client bundle was built for
  the hydrate target. SSG build scripts and app-owned SSR servers stamp this
  sentinel when serving rendered markup; a plain CSR `esdev build` mounts into
  an empty `#app`, so it keeps the leaner CSR bundle and stamps no sentinel. The compiler
  serve protocol carries the target as a token (`csr`/`ssg`/`hydrate`), so the client
  build requests `--target=hydrate` and gets the dual module per route.
  The prerender records each page's route on the sentinel
  (`data-afw-hydrate="/docs/x"`, `stampRenderedPath`); the client adopts only when
  it matches the current URL (`renderedForPath`, ignoring trailing slashes and
  percent-encoding) and otherwise builds the requested route. A bare sentinel (SSR,
  which renders the requested URL) always matches.
- **`connectedCallback` branches on `isHydrating() && this.firstChild`** _(implemented)_ —
  a component upgrades — and runs this switch — the instant its class is
  `customElements.define`d.
  - **Compiled components register on first use** _(implemented, November 2026)_: the
    class defines itself inside its `static get tag()`, so it is defined when a call site
    first reads `X.tag`. During first paint that is the adopt walk's
    `claimElement(cur, X.tag)`: the define upgrades the server host, which adopts its own
    subtree before the claim returns. No import-time side effect, so a bundler drops unused
    components. (Earlier, every module ended with `customElements.define(...)` and both
    toolchain plugins forced `moduleSideEffects: true`, which pulled every component of a
    library barrel into every page.) A build can be what first reads `X.tag` (`runBuild`, the
    flag cleared), so the getter registers through `defineComponent`, which restores the
    pass's flag for the define: the hosts it upgrades are the server's. A hot (dev) build keeps a plain `static tag`, because
    `registerHotModule` defines the element itself.
  - **Framework built-ins still register at import**: `<Link>` (addressed by its literal
    `afw-link` tag, so `@opentf/afw`'s index bare-imports it) and the hand-written runtime
    elements (`afw-internal-*`). They are defined while the entry bundle evaluates, before
    `mountApp` runs. So the flag cannot merely be turned on inside
    `mountApp`/`beginHydration`: those eager hosts would already have upgraded with the flag
    off and taken the *build* arm, silently re-wrapping the server DOM they should have
    adopted (`<a><a>`).

  The flag therefore **initializes synchronously at `hydrate.js` module load from the server
  sentinel** (`document.querySelector("[data-afw-hydrate]")`, stamped only when the page
  shipped adoptable markup). The deferred entry bundle evaluates after the HTML is parsed, so
  the sentinel is present, and `hydrate.js` is a transitive dependency of every component (via
  the runtime), so it evaluates **before any component's `define`** — every server host, eager
  or lazy, observes the flag and adopts. `mountApp` still brackets the first-paint pass with
  `beginHydration`/`endHydration` and **clears the flag when it decides not to hydrate** (no
  sentinel / empty root), so a CSR mount and every later SPA navigation build fresh. (First
  paint is a single sequential boot step, so the module-global flag needs no re-entrancy
  guard; `runHydration` remains for synchronous unit tests.)

  > **Corrected assumption.** An earlier version of this section reasoned that "route chunks
  > are lazy, so `define` runs during `await import()`, so setting the flag in `beginHydration`
  > is early enough." That is false for eagerly-imported framework components (every `<Link>`
  > on every page double-built), and was invisible because a double-build throws no mismatch —
  > only a composition e2e that asserts *no `<a>` inside an `<a>`* catches it (§5).

### 3.5 Mismatch detection & recovery — per-component _(implemented)_

Per `ARCHITECTURE.md §6`, mismatches are "detected at a specific slot path and
reported, never silent." Because components are custom elements, the natural recovery
boundary is **per component**: on an adopt mismatch (expected tag/shape ≠ found),
log the slot path to the dev overlay and **rebuild that component via CSR**. The rest
of the page stays hydrated. Whole-page bail-out is not used — it throws away good work
and hides where the mismatch was.

**Content left out by the server.** A component that starts with its `{children}` hidden
(`{open && <div>{children}</div>}`) serves no slot, and only its caller holds the code that
builds them. `ssgComponent` marks the host (`data-afw-closed`) when a renderer with a slot
(`placesChildren`) never rendered it; `hydrateSlot` then throws `HiddenContent`, a mismatch
that is expected and not reported, so the caller is rebuilt: a component on its own, or the
route when a page or layout wrote the children. A layout that starts with its page hidden
takes the same path (`checkClaimed` in `router.js`). Emitting a build function beside every
adopt function would avoid the rebuild, but costs every component with children bundle size,
more so when nested.

**Implemented:** the component's adopt arm is wrapped in `try { <adopt> } catch (e)`; a
`HydrationMismatch` is reported via `reportError` (not routed to `<ErrorBoundary>` — the
component *recovers*) and the shared `__build` closure rebuilds the subtree after clearing
the mismatched server DOM. **The rebuild keeps what was slotted into the component:** on a
server-rendered host `this.childNodes` is the *rendered view*, not the call-site children, so
capturing it after the clear returned nothing and the parent's slotted content — page content —
was destroyed rather than re-slotted. Both rebuild paths (recovery and
`RebuildIfServerChildren`) now rescue the slot region by its markers (`slotChildren`) before
clearing. A non-adoptable component still flashes; nothing disappears. Any non-mismatch error re-throws to the outer render guard
(`handleError` → nearest boundary), as before. A **page**'s adopt walk collects its effect
disposers into a local `__disposers` and, if it throws partway, disposes them before
rethrowing — so the router's fallback CSR rebuild doesn't leave the partial walk's
`bindText`/`bindAttr`/`effect` subscriptions orphaned and double-subscribed.

**Text mismatches are adopted, and reported in development.** A text hole is not
structure: when the client's first value differs from the server's text, the client's
value is shown (it is the live state) and, in development, one `console.warn` per page names
both texts (`bindText` compares against what `claimText` recorded). Production stays silent,
as a clock or a browser-only read differs by design.

**A build during hydration must force its subtree to build (`runBuild`).** `isHydrating()`
is one module-global flag, but the invariant it must encode is narrower: *it may be true
only while the DOM being processed is the server's.* The moment a component builds fresh
DOM — a `RebuildIfServerChildren` view (not adoptable), the `__build` recovery above, or
any nested build — that subtree is **not** server-rendered. Its child islands are Custom
Elements that upgrade *synchronously* during `appendChild` inside the build, and if they
still read `isHydrating()` as true they take the **adopt** arm — trying to claim server
markers in DOM their parent just `createElement`'d, which mismatches on the first node and
recovers by rebuilding, whose *own* freshly-built children then do the same: a rebuild
cascade down every island. (A single non-adoptable layout at the top — e.g. one using the
`const body = <jsx/>` idiom the hydrate backend can't yet adopt — took down the whole docs
site's nav + sidebar this way: dozens of `expected <a>, found …` mismatches, self-healing to
correct DOM but flashing and error-spamming.) The fix is a scoped flag: codegen brackets
every build path (`RebuildIfServerChildren`, and the `Adopt` view's `__build`) in
`runBuild(() => …)`, which clears `isHydrating()` for the synchronous duration of the build
and restores it after. The fresh subtree's islands then **build** — matching the DOM they're
actually handed — instead of adopting a phantom. On client navigation the flag is already
clear, so `runBuild` is a no-op. This makes the build/adopt boundary correct regardless of
which views happen to be adoptable, so a non-adoptable component degrades to a clean local
rebuild instead of a page-wide cascade. Regression-guarded by a deliberately non-adoptable
`<Panel>` island (wrapping `<Tree>` → `<Link>`) in the real-browser e2e.

### 3.6 Data — loader data deferred to Phase 3; **island props hydrate now** (§3.7)

Phase 2 has no *loaders*, so `$state` signals initialize from identical values on both
sides — hydration is deterministic and matches. Genuinely non-deterministic code
(`Date.now()`, `Math.random()`, browser-only reads) is what the mismatch policy (§3.5)
catches. The reserved `<script type="application/json">` data channel is now **used for
component-prop hydration** (§3.7); loader-data hydration (TanStack-style dehydrate/rehydrate
of fetched data) still lands in Phase 3 on the same channel.

### 3.7 Rich data hydration — the serialized props payload _(implemented)_

**The problem this removes.** A component is a Custom Element, so on the server it can only
receive props as **string attributes** — but `ssgComponent` deliberately reflects *nothing*
onto the host (rich values don't round-trip through attributes; `class` collides with the
styling hook). The earlier stopgap was: render the value into the view, then on the client
re-apply each prop from a hydrating *ancestor* walk (`setProp`) after the component had
already upgraded with a missing/`null` prop. That is lossy (only ancestors that hydrate can
deliver props; rich objects can't be attributes at all), flashes (upgrade-then-correct), and
depends on upgrade ordering. It is the framework's per-component **serialization boundary**.

**The fix — a compiler-driven payload.** During SSR/SSG, `ssgComponent` assigns each island a
`data-h` id and records its **JSON-safe props** into one payload; the shell embeds it as a
single `<script type="application/json" id="__afw_h">`. The hydrate-target component's
**constructor** reads `hydrationProps(this)` (by the host's `data-h` id) and initializes its
prop **signals from the real JS values** — objects, arrays, numbers — falling back to the
attribute/default when absent (a client-`createElement`'d element on SPA nav, or a plain CSR
build with no payload). So:

- **Rich props round-trip** — an island can take `config={{…}}`/arrays; not just strings.
- **No flash** — the prop is correct at upgrade time; no adopt-then-`setProp` correction. The
  page walk no longer re-applies static props at all, and a dynamic prop's first effect run
  now matches the payload value (deterministic), so it doesn't repaint either.
- **No ordering dependence** — a standalone island reads its own payload; it doesn't need a
  hydrating ancestor to hand it props.
- **`class`/`style` props resolve cleanly** — the payload carries the prop's own value, not
  the host's merged `class` attribute (which includes the styling hook).

Mechanics: functions (event-callback props) are dropped by the JSON round-trip — they are
client-only and still delivered by the parent walk (invisible, so flash-free); `<` is escaped
so a value can't break out of the `<script>`; the payload is collected only during
`renderRoute` (SSR/SSG), so a plain CSR build ships neither ids nor payload. `csr.rs` emits the
payload-reading constructor **only for the hydrate target** — a CSR-only app references no
hydration helper. Loader/query data (Phase 3) will ride the **same** channel.

**Markup that stays put.** `<RawHtml>` and code fences (`CodeFence`) render their `html` prop as
their whole content, and hydration keeps the server's nodes. So their props are not in the payload,
and an `html` written as one string is not in the adopt walk either: the module holds it once, for
client-side navigation. An `html` that can change is applied when adopting, as any dynamic prop.

**A lost payload is reported.** The server gives a `data-h` id only to an island whose props
it recorded, so a host with an id but no entry means the payload never arrived: a stripped or
truncated `<script id="__afw_h">`, an HTML rewrite, a broken deploy. The island still renders
with its default props, so `hydrationProps` reports a `HydrationPayloadError` (`reason`:
`missing`, `unreadable` or `entry`) through `reportError` (phase `hydration`) once per page,
in production too, where wrong data would otherwise pass silently.

> **Not covered:** props whose values are genuinely non-serializable *and* visible (a live DOM
> node, a class instance) still can't cross — but those aren't hydratable in any framework
> without a custom (de)serializer, which is a Phase 3 concern. Structural region markers
> (lists/conditionals/`{children}` done in 2.1a–2.1d) are the structural-region axis; data hydration is orthogonal
> to them.

**What the payload cannot order — waiting for a parent.** Registering a component upgrades all of
its hosts at once, including ones the walk has not reached. `awaitHydrationProps` holds a host
back, and resumes it inside the pass, in two cases:

- A **function prop** is still unset (the payload only names it, `__afwFn`).
- The nearest **`<ContextProvider>`** has no value yet, so `$context` would read `undefined`. The
  provider's `value` setter resumes the hosts waiting on it. A provider the server rendered
  without a value holds nothing up.

If the awaited value never comes, the host builds from scratch when the pass ends.

### 3.8 The server's bytes must re-parse into the tree they were written as _(implemented)_

Every claim in §3.1 rests on one assumption: what the SSG backend serialized is what the
browser's HTML parser hands back. The parser is not a passthrough. It inserts, moves and
drops nodes to satisfy content models, and it does not parse markup inside raw-text
elements at all. Where the two disagree, a positional claim walk is addressing nodes that
are no longer where it left them — and the failure surfaces at whatever claim happens to
land on the difference, as a `HydrationMismatch` about a symptom (`expected <tr>, found
<tbody>`) rather than the cause, discarding the route's server DOM.

`codegen::static_tree` already modelled these rules for the CSR `<template>`-clone
optimization (`template_html`); the same model now answers the hydrate question too
(`reparse_hazard`), with three consequences:

- **Raw text carries no markers.** `<textarea>`, `<title>`, `<style>`, `<script>` and
  friends are RCDATA/raw text: a `<!--$-->` written in there is served as those literal
  characters — *visible* in the textarea, in the tab title, in the stylesheet, to a
  crawler and to a no-JS visitor. This was a **served-HTML** bug, not only a hydration
  one. The SSG backend now emits their content bare (`ssg::raw_text`), escaped the way the
  tokenizer expects (escapable raw text is escaped; `<script>`/`<style>` are verbatim, so
  `a > b` in a stylesheet stays `a > b`), and the claim side takes the element's single
  text node directly (`claimRawText`) instead of hunting for markers.
- **The implied `<tbody>` is inserted in lowering.** A bare `<tr>` under `<table>` is
  wrapped in the section the parser would imply — in the *shared* lowering, so SSG, CSR and
  the claim walk all describe the same tree (a pure CSR build produced no `tbody` at all,
  so `table > tr` selectors used to match on one path and not the other).
- **A component inside a `<p>` is a recoverable region.** Its own view may open with a
  block element, which closes the `<p>` early, but the compiler can't see that view. So the
  SSG backend writes a `<!--p]-->` marker after the paragraph and wraps its HTML in
  `ssgParagraph`, which warns at build time when a component really put a block element
  there. The hydrate backend adopts the paragraph through `hydrateParagraph`: kept as served
  when intact (inline markup, the usual MDX case), otherwise everything from the `<p>` to
  its marker is removed and that one paragraph is rebuilt. The parser never moves comments,
  so the marker always bounds what it made of the paragraph.
- **A component's own `{children}` slot inside a `<p>` is a recoverable region too**
  (`<p>{children}</p>`, a Text component). Inline content adopts as served. When the
  caller slotted a block element, the parser splits the paragraph; `hydrateParagraph`
  then gathers the caller's nodes from between the component's labeled
  `<!--c[tag-->`/`<!--c]tag-->` markers (wherever the parser left them) and the rebuilt
  paragraph re-slots them, markers included. The caller's `hydrateSlot` still finds and
  wires its content, and the served attributes the build has no source for (`...rest`)
  carry over. A page/layout slot in a `<p>` has no labeled markers and is still refused.
- **Anything else the parser reshapes is refused at compile time.** `<p><div>`, a
  page/layout `{children}` slot inside a `<p>`, `<a><a>`, `<form><form>`,
  a dynamic region directly inside `<table>`: the view is not adoptable, the page/component
  falls back to a clean CSR build, and the compiler says which shape and why. The refusal is
  deliberately narrow — an `<a>` is closed only by another `<a>`, an `<li>` only by another
  `<li>`, so `<a>{children}</a>` (the `Link` component) still adopts; only `<p>`, which any
  block-level tag ends, makes *unknown* content hazardous.

**Diagnostics have to be visible to exist.** `afwc serve` — the path the toolchain always
uses — dropped the compiler's non-fatal warnings on the floor, so every "this view can't be
adopted" fallback was silent. It now prints them (deduplicated, prefixed with the module),
which is what makes the open items in §6 observable in an ordinary native esdev build.

---

## 4. Phasing

| Step | Scope |
|---|---|
| **2.0** | marker scheme ✓ + `runtime/hydrate.js` primitives ✓ + dual-emit `hydrate.rs` (CSR build + `hydrate` adopt factory for pages) ✓ + `afwc --target=hydrate` ✓ + router boot switch (leaf routes) ✓ + toolchain wiring (serve-protocol target token + hydrate client bundle + `data-afw-hydrate` sentinel in `afw serve`/`--ssg`) ✓ + **dual component (build/adopt via `isHydrating() && this.firstChild`; server props re-applied on adopt; per-component mismatch → CSR rebuild)** ✓ + **`nav` config (spa/mpa) + `<Link reload>`** ✓ + ssg→hydrate, router-boot, serve-e2e & real-browser (CDP) hydration e2e (leaf page + component island + prop island) tests ✓ |
| **2.5** | **compiler-driven rich data hydration (§3.7)** — `ssgComponent` serializes each island's JSON-safe props into the `<script id="__afw_h">` payload (`data-h` ids); the hydrate-target constructor reads `hydrationProps(this)` and initializes prop signals from the rich values (objects/arrays), no attribute round-trip, no flash. Payload injection in `afw serve`/`--ssg`. ssg-collector + reader unit tests, codegen tests, and a real-browser (CDP) object-prop island e2e ✓ |
| **2.1a** | **keyed-list hydration** ✓ — server brackets the region with `<!--[-->…<!--]-->`; `hydrate.rs` emits an adopt-item walk (claims each item root off the shared cursor) + a CSR build-item fn, and `hydrateList` seeds the keyed reconcile from the adopted `{sig, node}` pairs so later data changes build/move/remove with no first-paint flash. ssg-marker + codegen tests, an ssg→hydrate happy-dom round-trip, and a real-browser (CDP) list adopt + reconcile e2e ✓ |
| **2.1b** | **conditional / dynamic-node hydration** ✓ — the server brackets the rendered branch with `<!--[-->…<!--]-->`; `hydrate.rs` emits an adopt fn + a CSR build fn per branch, and `hydrateChild` claims the rendered branch (adopt closure) then swaps to a freshly-built branch on change (build closure), the closing marker as the swap anchor. A falsy `&&` adopts an empty region. codegen tests, an ssg→hydrate happy-dom round-trip, and a real-browser (CDP) adopt + swap-both-ways e2e ✓ |
| **2.1c** | **layout-chain / `{children}`-slot hydration** ✓ — a page/layout emits `hydrateAt(cursor, props)` (walk) + a `hydrate(root, props)` wrapper; SSG brackets the `{children}` slot with `<!--[-->…<!--]-->`; the router's `hydrateRouteNode` threads one cursor through the chain, each layout handing its cursor to the nested route's adopt thunk at the slot. Codegen tests, a router chain-adopt unit test (+ non-adoptable-layout fallback), a compiled-layout ssg→hydrate happy-dom round-trip, and a real-browser (CDP) layout-chain e2e ✓ |
| **2.1d** | **component `{children}`-slot hydration** ✓ — a component's light-DOM slot is bracketed by distinct `<!--c[-->…<!--c]-->` markers; the component steps over it (`skipSlot`) while the composing parent locates the slot by its marker (`hydrateSlot`) and adopts the slotted content's reactivity (which it owns). Order-independent of the component's upgrade (adoption only wires, never moves, nodes). Codegen tests (component skipSlot + parent hydrateSlot), a happy-dom parent-slot-adoption round-trip, and a real-browser (CDP) `<Card>`-with-slotted-button e2e ✓ |
| **2.1e** | **JSX-value-local hydration** ✓ — the docs-layout idiom `const body = <jsx>` referenced from a `{body}` hole or a bare-identifier dynamic-node branch. `hydrate.rs` emits the local as a dual `{ build, adopt }` object; a `{body}` hole adopts the server subtree in place (`hydrateHole`, wrapping the `<!--$-->…<!--/-->` markers) instead of the claimText strip-and-rebuild that flashed and cascaded rebuilds through nested islands, and a bare branch reference adopts off the region cursor. Only the bare `const NAME = <jsx>` shape is adoptable (a JSX value inside an object/array/ternary stays on the safe `RebuildIfServerChildren` fallback). Codegen tests (hole adopt, bare-branch adopt/build, component-with-slot, object-embedded fallback) + a real-browser (CDP) `<Framed>` island (the DocsLayout shape wrapping a `<Tree>` → `<Link>`) proving the value-local adopts in place with its nested islands, alongside a still-non-adoptable `<Panel>` guarding the `runBuild` cascade ✓ |
| **2.1f** | **JSX values as data** ✓ — a JSX node that is not in a node position (a prop value, an element of module-level or component-local data, `content: props.children`) becomes `hydratableNode(build, adopt)` in the hydrate build. The receiving component's text hole keeps the server content (`claimText` no longer strips it); `bindText` adopts it when the value is the server's `{ __html }` stand-in or a hydratable, so a later update from the parent wires its reactivity onto the same nodes. Children read only as a value become `adoptedChildren()`, which keeps the server nodes found in that hole. Client builds are unchanged. During hydration these values are render-only objects, not DOM nodes. Runtime DOM tests, codegen tests, and real-browser cases (typed-before-hydration inputs, reactive content, module and component-local data, children as a value, the docs installation-page shape) ✓ |
| **2.2** | per-component island recovery wired into the dev overlay |
| **2.3** _(deferred)_ | lazy/partial island directives (`client:idle` / `visible` / `media`) — leveraging the custom-element lifecycle. **Not in Phase 2**; revisited once core hydration is solid. |

---

## 5. Verification bar _(decided)_

Hydration is notoriously bug-prone in ways unit tests miss (timing of upgrades,
whitespace nodes, double mounts). The bar:

- **Unit tests** for the runtime primitives and marker parsing (esdev native DOM). _(done)_
- **A CDP-driven browser e2e** _(implemented for leaf routes —
  `packages/afw-docs/tests/e2e/hydration.mjs`)_ that builds SSG/hydrate fixtures
  and checks adoption in headless Chromium and asserts the two properties that actually define correct
  hydration:
  1. **No DOM mutation on hydrate** — a document-start MutationObserver tags every
     server node as the parser inserts it; after hydrate the live `<main>`/`<button>`
     still carry the tag and zero tagged nodes were removed (adoption, not re-creation).
  2. **Server state preserved + interactivity works** — the counter shows its server
     value after hydrate and increments on click, on the same adopted text node, with no
     reset/flash.

  The harness now also covers component islands + rich data (2.5), list & conditional
  regions (2.1a/2.1b), the **layout chain** (2.1c), and a **component `{children}` slot**
  (2.1d): the fixture wraps its page in a layout and includes a `<Card>` island with a slotted
  button, and the e2e asserts the layout, the nested page, the card's own toggle, and the
  parent-owned slotted button all adopt with `removedServer === 0` (no rebuild anywhere).

  **Composition coverage (the bugs isolation missed).** Each feature above passed alone while
  real pages broke, because the failures live in *combinations*. The fixture now also composes:
  an **eagerly-defined `<Link>`** island (guards the flag-timing double-build — asserted by
  *no `<a>` nested in an `<a>`*, since a double-build throws no error), a **recursive `<Tree>`**
  of per-node rich props (guards the parent-clobbers-child-prop bug — asserted by each leaf
  adopting its own href and the right leaf/group branch), a **`<Link class=…>`** (guards the
  host-hook-clobbers-`class` bug), and a **conditional-root `<Pill>`** (guards fragment-root
  rebuild). And the suite now asserts a **clean console** (`[afw:hydrate]`/mismatch count `0`):
  a per-component mismatch is reported even when the DOM self-heals, so a correct *final* DOM
  is necessary but not sufficient — silent adoption is the actual bar.

  **Route-level coverage (the tier the fixtures missed).** Composition e2e fixtures were 84/84
  green while **1 of 62 real docs routes** hydrated cleanly: the failures lived in MDX output
  (`<p>` re-nesting), in hand-written built-ins that no compiler test touches
  (`<CodeFence>`/`<RawHtml>` overwriting their server DOM), and in forwarding chains no fixture
  composed. The check that catches this class is cheap and belongs in CI: build the site, serve
  `dist/`, tag every parser-inserted node from a document-start `MutationObserver`, then per
  route assert **zero mismatches logged and zero server nodes discarded**, attributing any
  client-built node to its nearest custom-element ancestor so a regression names the component.
  Post-fix that measure reads 53/62, with the remainder accounted for by the open items in §6.

  **Parser-reshape coverage (§3.8)** — `packages/afw-cli/tests/e2e/reparse-browser.mjs`. The
  route-level audit finds these but cannot say *why*; this suite pins the mechanism per shape.
  For each fixture it renders the SSG HTML in Bun and, in headless Chromium, asserts the served
  bytes are honest (no marker inside raw text; `textarea.value` is the value), that the parsed
  server tree has the same shape as the DOM the CSR backend builds from the same source, and
  that adoption is decided at compile time — an unreshaped fixture exposes a `hydrate` factory
  that discards zero server nodes, a reshaped one exposes none at all (and the suite proves the
  parser really does reshape it, so the refusal is earned rather than assumed).

---

## 6. Sub-design decisions & open items

**Decided:**

- **Marker byte scheme** (§3.1) — `<!--$-->value<!--/-->` for text holes; empty value
  synthesizes an anchor; static structure marker-free. Implemented in `runtime/hydrate.js`.
- **Node acquisition** (§3.3) — **cursor walk**, not absolute path indexing (both honor
  §4.8; cursor matches Solid and aligns 1:1 with the marker-free server output).

- **Component build-vs-adopt discriminator** (§0, §3.2) — **`isHydrating() && this.firstChild`**:
  the global first-paint flag, gated by a structural sanity check. _Supersedes the earlier
  "`this.firstChild` alone, no global flag" decision_, which couldn't distinguish a
  server-rendered host from a client-created one handed call-site children (§0 has the full
  rationale). The feared "`__AFW_HYDRATING` lifecycle across nested upgrades" is a non-issue
  because route chunks are lazy: the flag is set for the single, sequential first-paint import
  and cleared in `finally`, so there is nothing concurrent to sequence.
- **Navigation model** (§0, §7) — SSG/SSR default to SPA (client router); MPA is the
  always-available substrate, selectable via `nav` config.
- **List + conditional region markers** (§3.1, 2.1a/2.1b) — `<!--[-->…<!--]-->` bracket the
  region. `hydrateList` adopts each item root off the shared cursor and seeds the keyed
  reconcile; `hydrateChild` adopts the rendered conditional branch and swaps it when a
  condition's result changes.
  Both leave the closing marker as the reconcile/swap anchor — post-hydration changes
  build/move/remove/swap with no first-paint flash.
- **Layout-chain / `{children}`-slot adoption** (§3.2/§3.4, 2.1c) — a page/layout emits
  `hydrateAt(cursor, props)` + a `hydrate(root, props)` wrapper; the `{children}` slot is a
  `<!--[-->…<!--]-->` region, and the router's `hydrateRouteNode` threads one cursor through
  the chain, each layout handing its cursor to the nested route's adopt thunk at the slot.
- **Component `{children}`-slot adoption** (§3.1, 2.1d) — distinct `<!--c[-->…<!--c]-->`
  markers; the component `skipSlot`s over its slot, the parent `hydrateSlot`s to locate it and
  adopt the slotted content's reactivity. Order-independent (adoption only wires nodes).

**Prop-hydration ordering (fixed — regression-guarded by the composition e2e, §5):**

- **The flag must be live before *eager* defines, not just before the route import** — seeded
  from the sentinel at `hydrate.js` load (§3.4). Otherwise every eagerly-defined `<Link>`
  double-builds its server `<a>`.
- **A parent adopt walk must not stringify a child island's rich prop.** In a component
  tree, a parent's `connectedCallback` runs before its later-in-DOM children upgrade, so a
  `setProp(childHost, prop, obj)` found the child inert and fell back to `setAttr` —
  serializing the object and, via `attributeChangedCallback`, clobbering the child's
  payload-hydrated signal. `setProp` now forces the pending upgrade so a component prop
  always lands as a property.
- **A `class` prop must survive the host hook.** The server stamps the hook onto the host's
  `class` attribute; the hydrate constructor latches `_stampingHostClass` so the upgrade-time
  `attributeChangedCallback` for it doesn't overwrite the payload `class` value.

**Open:**

- **JSX values are render-only during hydration.** A JSX value used as data (2.1f) is a
  `hydratableNode` in the hydrate build, not a DOM node: render it with `{value}`. Code that
  manipulates such a value imperatively (`icon.cloneNode()`) works only in client builds.
- **A client-derived island has nothing to adopt.** A component that builds its content from
  the DOM at `onMount` ships empty and pops in. `<Toc>` avoids this on MDX pages by rendering
  `router.toc` (the page's `toc` export); on a plain JSX page, which has no export, it still
  reads the headings after mount.
- MPA-only build optimization: when `nav: "mpa"`, components never client-build, so the
  build arm is dead and `hydrate.rs` could emit pure-adopt components (smaller bundle).

---

## 7. Navigation model & config _(decided)_

MPA always works (it's the substrate — §0). The `nav` config chooses whether the client
router *enhances* it into an SPA:

| `afw.config` | Behavior | Components |
|---|---|---|
| `nav: "spa"` _(default)_ | client router intercepts same-origin `<Link>` clicks; no full reload | dual (build on nav, adopt on first paint) |
| `nav: "mpa"` | no interception; every nav is a full page load; each page hydrates its islands | only ever adopt (build arm dead) |

- **Per-link override:** `<Link reload>` forces a full navigation even in SPA mode (for
  crossing app boundaries or busting client state). External / cross-origin links and
  modified clicks (cmd/ctrl/middle) always do a full navigation regardless.
- The config flows from `afw.config` → the generated app entry → `mountApp({ nav })`,
  which decides whether to wire client-side link interception.
