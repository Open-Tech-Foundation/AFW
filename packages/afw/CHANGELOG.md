# @opentf/afw

## [Unreleased]

## [0.48.0] - 2026-12-30

### Changed

- An event handler's result is ignored. One that returned `false`, such as `onclick={() => (open = false)}`
  or `() => ready && save()`, cancelled the click or key. To cancel, call `event.preventDefault()`. A callback
  prop that a component declares still gives its result to the component.

## [0.47.0] - 2026-12-29

### Security

- A folder's `_middleware` also guards its pages' locale URLs when only the router knows the locales
  (`configureI18n`). `/fr/admin` was served as `/admin` without running `app/admin/_middleware.js`, unless
  `createMiddleware` had the same `i18n` option. Loaders match those URLs too.
- A folder's `_middleware` also covers `/admin;x`, which some proxies and servers read as `/admin`. A path
  with an encoded NUL (`%00`) is answered with `400`.
- `setCookie`, `serializeCookie` and `deleteCookie` refuse a `path` or `domain` with a `;` or a control
  character. It could add attributes to the cookie.

### Added

- `revalidate` in a folder's `_config.js` keeps its server and static pages for that many seconds, and
  `revalidatePath(path)` from `@opentf/afw/server` refreshes one at once. Loaders of such a page cannot read
  cookies, headers or `locals`. Needs the matching `@opentf/afw-compiler`, `@opentf/afw-build` and toolchain plugin.
- `cors({ origin, credentials, … })` from `@opentf/afw/server`: a middleware that lets the origins you name
  call a folder's API routes from a browser.
- Loaders get `env` and `ctx`, the platform's `fetch` arguments (Workers bindings), like API routes and
  server functions. Needs the matching `@opentf/afw-build`, and a rebuild.
- `createFetchHandler`, and so the generated `createHandler`, sends `X-Content-Type-Options: nosniff` with
  every response that does not set the header.

### Fixed

- A component could show twice on a server-rendered page. When code that ran during hydration built one, the
  others of that component in the page built a second copy beside their served markup. Needs the matching
  `@opentf/afw-compiler`.
- A server-rendered page can import `optimistic` and `setQueryData`. The server build failed with
  `"optimistic" is not exported`.

## [0.46.0] - 2026-12-26

### Fixed

- The index of a keyed list follows its row: in `rows.map((row, i) => <li key={row.id}>…)`, `i` is the
  row's place now, also after others are added, moved or removed. It kept the first one, so a button or a
  form field could act on another row. Needs the matching `@opentf/afw-compiler`.
- A list served by the server updates before its rows do, like one built in the browser. A row that was
  about to go could read `rows[i]` past the end of the list, and log an error.

## [0.45.0] - 2026-12-25

### Changed

- `...rest` in a component follows the caller: a `title`, `aria-label`, `placeholder` or `class` passed on
  with `{...rest}` changes when its value does. It was read once, when the component appeared, and a later
  value landed on the component's host element instead.
- What the component's own element has *before* `{...rest}` is a default: it shows again when the caller's
  value goes.

### Fixed

- No focus ring around the page's heading after a navigation. The focus still moves there, so screen readers
  announce the page. The first page no longer takes the focus: `autofocus` works, and Tab starts at the top.
- `<p {...attrs} class="x">` keeps `x` when `attrs` changes, and a key that `attrs` no longer has is removed.
- A change to one key of a spread leaves the others alone, so it no longer resets text typed into a field.
- A component taken out of the page and put back later keeps the attributes it passed on.
- `title={undefined}` on a component is no title. In the browser it was the word "undefined".
- A list item or a branch of a condition that is added while the page still hydrates, such as from `onMount`,
  renders its components. They looked for server HTML that isn't there: a `HydrationMismatch`, and an empty place.
- A page rendered in the browser (`render: "client"`) shows its own title and description when it is
  opened directly. It kept the app's until the first navigation.

## [0.44.0] - 2026-12-24

### Fixed

- A server-rendered component whose prop has functions inside, like a table's
  `columns={[{ cell: (row) => … }]}`, waits for that prop before it hydrates, as it did for a
  prop that is a function. It started with a copy that lacked them: the page showed the raw
  values for a moment and logged a mismatch.
- Such a component also waits for its other object props (`rows`), so what they render, like a
  badge in a cell, is adopted instead of rendered again when the parent sets them.
- The same for a function prop with a default (`format = String`): it hydrated with the default
  before its parent's function arrived.

## [0.43.0] - 2026-12-23

### Security

- An error's message can no longer become markup. A page that failed to build, without an
  `error.jsx`, showed the message as HTML: one that quotes its input (`No report named ${query}`)
  let a crafted link run script in a client-rendered app. It is shown as text now.
- A route guard that throws no longer lets the page through. Its error was dropped and the
  navigation went on, so a failed session request showed the guarded page. The nearest `error.jsx`
  shows instead, and `onError` gets the error with the phase `"guard"`.
- API routes refuse a `POST` from another site that carries the user's cookies and could come from
  a plain form, with `403`. **A route that takes such posts**, like a sign-in provider's callback,
  now needs `export const crossSite = true`. JSON requests, webhooks, requests without cookies and
  the app's own subdomains are not affected.
- Data can no longer become markup. `{value}` inserted an object with an `__html` string as
  HTML, so `{ "__html": "<img onerror=…>" }` in an API answer ran script, on the server and in
  the browser. Only markup the compiler rendered is inserted now; use `<RawHtml>` for a trusted
  string. Needs the matching `@opentf/afw-compiler`.
- A folder's `_middleware` also governs the path a file server would resolve a request to.
  `/%61dmin/` and `//admin/` reached the prerendered page behind an `/admin` guard.
- The Node adapter reads at most 10 MiB of a request body (`maxBodyBytes`) and answers `413`
  beyond it; it held any body in memory. Server functions stop reading at their own limit
  instead of checking it after the whole body arrived.

- Spreading data (`<div {...data}>`) can no longer inject markup or code through its keys. A key
  that is not a plain attribute name is skipped (it could end the tag in server HTML, and threw
  in the browser), and so is an `on*` key holding a string, which the browser would run. On a
  component, `innerHTML`, `outerHTML` and `__proto__` are skipped unless it declares them as
  props. Function handlers work as before. A skipped key warns in development.

### Added

- `request.signal` aborts on Node when the client goes away before its answer is sent
  (`toNodeListener`), so a handler can stop work nobody waits for.
- `origin` and `trustProxy` for `createFetchHandler` and `toNodeListener`: the app's public URL
  behind a proxy that ends TLS. Without it server functions refused the app's own calls with
  `403`; that refusal now logs what to set.
- `isFilePath(pathname)`: whether a URL path may be mapped to a file.
- `redirect(url, init?)` from `@opentf/afw/server`: a redirect that accepts cookies, for "log in,
  set the cookie, redirect". Return it from middleware and API routes, throw it from loaders and
  server functions. `setCookie` on a read-only response (`Response.redirect()`, a fetched one)
  now names the fix instead of failing with "immutable".
- `_params.{js,ts}`: a Standard Schema (zod, valibot…) for a folder's route params. With
  `z.object({ id: z.coerce.number() })` in `app/products/[id]/`, `/products/7` gives the page and
  its loaders `params.id === 7`, and `/products/abc` shows the 404 page on the server, in the
  browser and for the page's data. Typed routes take the types of a `_params.ts`. Needs the
  matching `@opentf/afw-build`.
- A built-in 404 page: without an `app/404.jsx`, browsers get a small HTML page instead of the
  text `Not Found`. Used by `createFetchHandler` and `toNodeListener` when they have no `fallback`,
  and exported as `notFoundResponse(request)`.

### Fixed

- A `$derived` that throws no longer freezes what reads it. After one error
  (`$derived(user.name)` while `user` was `null`), its readers never updated again. The error now
  reaches each reader, and all of them recover when a dependency changes.
- An effect that keeps writing a value it reads is stopped after 1,000 runs and reported. It hung
  the page.
- An effect that throws as it is created is disposed. It stayed subscribed with nothing to stop it.
- Unitless numbers in a `style` object are the same in server HTML as in the browser:
  `gridColumn: 2` was served as `2px`, as were `aspectRatio`, `columns`, `strokeWidth` and others,
  so the layout was wrong until the page hydrated. `scale` and `WebkitLineClamp` take plain
  numbers too, and a number in a custom property (`"--gap": 4`) no longer gets `px` on the server.
- A navigation whose route guard finishes after a newer navigation no longer changes the URL.
- A response to a client that left while it was full no longer waits forever on Node.
- A component shown by a condition after the page loaded was rebuilt, and lost focus and state, when
  state that its setup had read changed. A component's setup no longer subscribes its parent.
- `style={{ … }}` on a component is applied in a client render; only a string was.
- A component that passes its `...rest` on to another component (`<Button {...rest} />`) passes all
  of it. In a client render `class`, `name`, `autocomplete` and other undeclared props were lost,
  and a `class` written after the spread too.
- `spellcheck="false"` on a component is no longer `true`, and a forwarded `hidden` or `autofocus`
  is no longer dropped.
- `disabled` and `checked` passed on with `{...rest}` turn the element's flag on in a client render, as
  in server HTML: a `<TextField disabled>` could be edited.
- The built-in error box of an `<ErrorBoundary>` is readable on a light page. Its text was 1.6:1
  against the background.
- `...rest` props survive hydration. The component found `rest.id` and the others `undefined`, so
  an `id` was dropped from its element, and an element it rebuilt lost its `name`. Needs the
  matching `@opentf/afw-compiler`.
- A reactive `id`, `role` or `aria-*` that a component forwards with `...rest` is no longer
  written on its host as well when the page hydrates (a duplicate id, a label naming the wrong
  element).
- JSX returned by a helper in a condition (`{cond ? <a/> : item(x)}`) hydrates in place.
- An API route or middleware that reads a body over ES-Runtime's `maxRequestBodySize` answers
  `413`; a streamed body gave a `500`.
- `$context` no longer reads `undefined` while a server-rendered page starts. When one component
  sat under several `<ContextProvider>`s, all its copies started before the later providers had
  their value: a copy using the value directly (`api.load()`) threw, others logged a hydration
  mismatch. Each copy now waits for its nearest provider.
- `<select value={…}>` and `<textarea value={…}>` work. A constant value was ignored, and a
  select lost its value when its options came from a list or changed later; the value is now kept
  across option changes, except over a choice the user made since. With no matching option, the
  first enabled one shows. `<select multiple>` takes an array. Server HTML marks the option
  `selected` and fills the textarea. Needs the matching `@opentf/afw-compiler`.
- `value={undefined}` on an `<input>` or `<textarea>` shows an empty field, not "undefined".
- An `onCleanup` that throws no longer stops the component's other cleanups, which leaked its
  timers and listeners and left the element unable to mount again. The error is reported
  (`onError`, phase `"cleanup"`) with the component's name. Needs the matching
  `@opentf/afw-compiler`.
- A component that throws while rendering on the server is no longer silent. The browser still
  gets its empty element to render, and the server logs the error with the component and page:
  `[afw:server-render] <Chart> at /stats`. An `onError` subscriber gets it instead, with phase
  `"server-render"`. Needs the matching `@opentf/afw-compiler`.
- Cookies on a redirect thrown by a loader are set on a client navigation too, not only on a full
  page load.
- The Node adapter answers a malformed `Host` header with `400`, not `500` and an error in the log.
  A `Host` with a path in it (`x/admin`) no longer changes the path the app sees.
- `getCookie(request, "constructor")` is `undefined` when there is no such cookie; it returned a
  built-in function. A cookie with such a name is read too.
- `<RawHtml>` and code blocks render the first `html` set after hydration, when none was set
  during it.

### Changed

- What reads a `$derived` runs again only when its result changes, for strings, numbers, booleans
  and the like. `$derived(count > 5)` re-ran its readers on every change to `count`.
- Code fences and `<RawHtml>` no longer repeat their markup in the page's hydration data.

## [0.42.0] - 2026-12-22

### Added

- `$id()`: a stable, unique id for a component instance, for `for`/`id`,
  `aria-labelledby`, `aria-controls`, `popovertarget` and `anchor-name` links. The server
  stamps each host's id base as `data-afw-uid` and hydration reads it back, so ids match
  the server HTML; hosts built on the client get their own base that cannot collide with
  a server one. Typed in the macro globals (`$id(): string`).
- `setHandler(el, name, fn)`: binds an `on*` prop on a child component — its declared
  callback prop or a standard handler property, otherwise a listener on the host.
  Compiler-emitted; needs the matching `@opentf/afw-compiler`.

- `@opentf/afw/reactive`: the store on its own (`reactive`, `snapshot`, `toRawValue`,
  `isReactive`), with no DOM needed. A store module that imports it loads in a unit test
  without `--dom`, a script or a server. It shares its signals with `@opentf/afw`.
- Typed routes: with the plugin option `typedRoutes: true`, `<Link href>`, `navigate()`,
  `prefetch()`, `router.push()` and `router.replace()` accept only the app's pages.
  `PageProps<"/users/[id]">`, `Loader<…>` and `LoaderContext<…>` type a route's params.
  Without the generated `afw-routes.d.ts`, every path is accepted as before.
- `href(route, params)`: a route's URL with its params filled in and encoded.
- `defineSearch(schema, { arrays })`: the query as typed, checked values, through any
  Standard Schema library. `search.value` is live, `search.set()` changes some values,
  `search.href()` builds a link and `search.parse()` reads a loader's `searchParams`. A bad
  value falls back to its default, and defaults stay out of the URL.
- Loaders receive `searchParams`, with every value of a repeated name.

### Changed

- Navigating between two pages keeps the layouts they share, with their DOM, state, focus
  and scroll position; only what is inside them is replaced. Every navigation used to
  rebuild all layouts. A layout's `params` and `query` are live. A layout that copied the
  path, a param, the query or the data in a body is rebuilt when that changes, so it is
  never stale; `untracked()` marks a one-time read as intended. `onMount` in a layout, and
  in the components it renders, now runs once instead of on every navigation, and a value
  AFW cannot track (`localStorage`, a plain variable) is no longer read again.
- A navigation that changes only the query keeps the page and its layouts, with their
  state and focus; bindings, `$derived` and effects that read the query or `router.data`
  update. It used to rebuild everything. A view that copied either in a body
  (`const { users } = router.data`) is still rebuilt, so it is never stale. `onMount` no
  longer runs again on a kept page: use `$effect` to react to the query. A link still
  scrolls to the top, but focus stays where it is.
- `reactive()` array methods (`map`, `filter`, `find`, `reduce`, `forEach`, …) give their
  callbacks the store's elements and return them. An effect now follows the element fields
  it reads this way, where it used to follow only additions and removals. To compare a
  returned element with your original object by `===`, use `toRawValue(item)`;
  `includes`, `indexOf` and `lastIndexOf` accept either.
- Queued effects run in creation order, so a conditional region's condition runs before
  the bindings inside its branch.
- `<Link>` follows its props: `href`, `class`, `aria-label`, `aria-current` and `reload`
  used to be read once, when the link was built.

### Fixed

- Children that a component hides at first (`{open && <div>{children}</div>}`, a closed
  accordion) show when it opens on a server-rendered page. They never appeared: the HTML
  does not hold them, and nothing in the browser built them. The server now marks such a
  host, and the component that wrote the children is rebuilt on load, or the route when a
  page or layout wrote them. Needs the matching `@opentf/afw-compiler`.
- A layout can hide its page and show it again: the page comes back with its state, also when
  it has several root elements and after a server-rendered load. A layout that starts with
  its page hidden builds the route in the browser, since there is no HTML to adopt.
- An array of JSX values in server-rendered HTML (`const TABS = [<Card>…</Card>]`, then
  `{TABS}`) keeps its components' children on load. The array is rebuilt then, and its
  components tried to adopt the children they were just given: each reported a hydration
  mismatch and lost its content.
- A `? :` or `&&` region keeps its branch while the condition's result is the same.
  `{items.length === 0 ? <Empty/> : <ul>…</ul>}` rebuilt the whole list on every change to
  `items`, and `{user && <Profile/>}` rebuilt `Profile` for every new `user` object, losing
  typed text, focus and child state. Needs the matching `@opentf/afw-compiler`.
- A conditional or list nested in a branch or list item is disposed with it. Its bindings
  stayed subscribed after the branch was swapped out.
- `reactive()`: `items.find(…).done = true` updates the view; it changed the data only.
  Getters and setters on a store run against the store, so their reads and writes are
  tracked, and `includes`/`indexOf` follow a replaced element.
- Stale-chunk recovery after a redeploy now fires for every engine: a route loader
  rejection is tagged by `resolveModule` instead of relying on matching the browser's
  error wording, which missed `Loading imported module './chunk-<hash>.js' failed.`
  That wording fell through to the `Failed to load <path>` overlay instead of the
  guarded full reload.
- A conditional whose branch renders a list (`{show ? items.map(…) : <Empty/>}`) removes
  the list when it swaps the branch out. The list's items were left in the page beside the
  next branch, doubling on every swap. This covers items the list added after the branch
  was built, and a server-rendered list branch after hydration.
- `hydrateParagraph` recovers a component's own `{children}` slot in a paragraph the
  parser split (`slotTag`): the caller's nodes are gathered from between the component's
  slot markers and the rebuilt paragraph re-slots them, so nothing the caller wired is
  lost. A rebuilt paragraph keeps the served attributes its build does not set (a
  component's `...rest` lives only in the served markup).
- Server rendering omits `class` and `style` whose value is absent (`class={undefined}`,
  an array of nothing) instead of writing `class=""`, matching the client.

- A route folder named `app` below the app directory (`app/settings/app/page.jsx`) is
  the route `/settings/app`. The router stripped everything up to the last `/app`, so
  the page answered `/` and its own URL was a 404.
- A component that does not declare `value`, `checked`, `selected` or `disabled` gets
  them from its parent as host attributes, so `...rest` forwards them. They used to be
  set as properties on the host and never reached the element the component renders.
- Server rendering renders a component's slot children inside the component (`ssgSlot`),
  so a provider the component wraps its `{children}` in reaches them. Needs the matching
  `@opentf/afw-compiler`.

## [0.41.0] - 2026-11-19

### Added

- `clearQueryCache()` forgets cached query data, for when it stops being the viewer's
  (logout). `invalidate()` keeps showing stale data while it refetches, so a remount with
  the same key showed the previous user's data. Cleared entries leave nothing to show,
  their requests in flight write nothing, and mounted resources that used them go back to
  loading and fetch again. `clearQueryCache(getTodo, { id })` clears one call.

- A lost hydration payload is reported: a server-rendered island whose props are missing
  from `<script id="__afw_h">` (stripped, truncated or unreadable) reports a
  `HydrationPayloadError` through `onError` (phase `hydration`) once per page. It used to
  render with its default props and no signal.
- In development, a text hole whose server text differs from the client's first value
  warns once per page, naming both texts. The client's text is still shown.

### Fixed

- A list item with several nodes whose content changes (a fragment holding a conditional)
  is moved and removed whole. The list tracked the nodes it had when built, so a swapped
  branch was left behind when the item moved or went.
- Server-rendered lists of multi-node items (`xs.map((x) => x.big ? <Big/> : <Small/>)`)
  hydrate in place. Each item is bracketed by its own region markers, which the adopt walk
  claims; a component holding such a list used to rebuild its server DOM.

## [0.40.0] - 2026-11-17

### Added

- In development, a server-only edit (a server function, loader, middleware or API
  route) refetches the page's data in place: live resources and the current route's
  loader data reload, and component state, form input and scroll stay. It listens for
  esdev's `esdev:server-update` (esdev 0.28+) and vite-plugin-afw's `afw:server-update`.

- Single-flight updates: an action calls `refresh(listTodos)` from its context, and the
  fresh data for every input the page shows comes back with the action's response. The
  page updates in one round trip. `refresh(getTodo, { id })` re-runs one input.
- Only queries in the action's folder or a parent folder are re-run in the action's
  request; the browser refetches the others through their own middleware.
- `optimistic(promise, query, update)` shows `update(data)` on the cached query until the
  action settles: the refreshed data shows on success, the previous data on failure.
- `setQueryData(query, input, value)` writes one cached call, for realtime pushes.
- Query calls whose request never reached the server are retried twice (300 ms, 1 s).
  HTTP errors and actions are not retried.
- New resource options: `timeout` aborts a slow run with a `TimeoutError`, and
  `revalidateOn: "focus" | "online"` refetches stale data when the tab is shown again or
  the browser reconnects.

- A query cache for server functions and keyed resources. Resources that show the same
  call share one request and the same data, and a refetch in one updates them all.
- A remounted cached resource shows its data at once (a `<Pending>` shows the content
  with its `refreshing` view, not the fallback), then revalidates it.
- New resource options: `staleTime` (default 0) skips the request while cached data is
  younger than it, and `gcTime` (default 5 minutes) drops unused entries.
- `resource(source, getTodo)` caches by the server function's input,
  `resource(listTodos)` calls one without input, and `{ key }` caches any fetcher.
- Identical query calls in flight share one request, even outside a resource; actions
  never do. A shared request is aborted only once every caller has aborted.
- `invalidate(getTodo, { id: 1 })` refetches only the resources that made that call. It
  also marks cached entries that are not on screen as stale, so they are fetched again
  when they next mount.

### Changed

- **Breaking:** `resource().refetch()` rejects when the fetch fails (it resolved
  `undefined` before), so `await r.refetch()` can be wrapped in `try`. A call whose
  promise is ignored is still not an unhandled rejection, and the failure still shows
  on `error`. `invalidate()` still does not reject.
- The `ServerFunction` type takes `{ signal }` as its second argument, as the browser
  stub always did.
- Keyed list reorders and `<Portal>` move nodes with `moveBefore()` where the browser has
  it (`moveNode`), so a moved row keeps its state: focus, a playing video, an iframe,
  running animations. Older browsers insert as before.
- JSX types: invoker commands (`commandfor`, `command`), `popovertarget`,
  `popovertargetaction`, `interestfor`, `<dialog closedby>`, `<input switch>` and the
  `popover` values type-check.


### Fixed

- A resource whose source starts paused (`null`/`false`) is no longer `loading` in a
  server render, matching the browser's first paint, so hydration adopts the same
  branch.
- A list whose items are fragments (`xs.map((x) => <><dt/><dd/></>)`) renders, reorders
  and shrinks. Each item is now tracked as the nodes it rendered; the list used to throw
  `NotFoundError` once a fragment had emptied itself into the DOM.


- Server-rendered components receiving function props (`onPress={…}`,
  `render={(x) => …}`) work after hydration. They adopted before the parent set them, so
  a callback did nothing and a render prop threw. The payload names them (`__afwFn`) and
  the component waits for its parent.
- `{count && <b/>}` with `count` 0 hydrates: the region's server text is claimed.
- `$context` in a server render reads the enclosing `<ContextProvider>`'s value
  (`ssgProvide`, `ssgContext`), so first paint no longer shows the default.


- Development refresh (`@opentf/afw/hmr`): a component whose export was renamed (or a
  module that gained a component) rendered as an unknown, empty element. The edited
  module invalidated its importers before defining the new tag, and they re-ran against it.
  It now defines its components first.
- Development refresh: a component whose shape changed (a prop added, a state
  declaration renamed) kept running its old code in the page, since a defined element
  keeps its class. The page now reloads instead.

- `notFound()` in a loader shows the 404 page on client navigation (`<Link>`,
  `navigate()`, `invalidate()`), as a full page load does. The router used to render
  the target page with `undefined` data. A loader that returns nothing still renders its
  page.
- A server-rendered 404 page for a loader's `notFound()` hydrates under a nested layout.
  The router adopted the route's layout chain, hit a mismatch against the root layout's
  markup and left the content blank. The 404 page's inline data now marks it
  (`isNotFoundPayload`), and first paint adopts it as the 404 page.

- `<ErrorBoundary>` renders a JSX fallback (`fallback={(error, reset) => <div>…</div>}`) on
  server-rendered pages. Their build passes the JSX as a compiled value rather than a
  DOM node, and the boundary showed its built-in alert instead. Any value a JSX hole
  renders now works: a node, an array, or compiled JSX.

- Route ranking: a page answers its own URL ahead of a sibling optional route.
  `/shop` used to lose to `/shop/[[...filters]]` (or `/shop/[[page]]`), since both match
  `/shop` and the longer one ranked first. This applies to the router and the server alike.

- JSX types: `key` type-checks on host elements (`<li key={todo.id}>`), not only on
  components, so keyed lists compile under `tsc` without a local shim.
- JSX types: listener modifiers on host elements (`onclick:once`,
  `onscroll:once-passive`) type-check, with the same event type as the plain prop. An
  unknown modifier is a type error.
- JSX types: `ref` type-checks on components (`<Modal ref={modal} />`).
- The lifecycle hooks (`onMount`, `onCleanup`, `onResize`, `onMediaQuery`,
  `onVisibilityChange`) are declared as globals next to the macros, as the docs say: no
  import is needed in TypeScript either.

## [0.39.0] - 2026-11-13

### Added

- `defineRoute({ render, data, paths })`: the default export of a folder's `_config.js`,
  which sets how the pages in that folder and below it render (`server`, `static` or
  `client`). Typed, exported from both the browser and server entries.
- Client routes: `clientRoute(load?)` marks a route-table entry as rendered in the browser
  (the generated route tables use it for folders whose `_config.js` says `render: "client"`).
  - The server render stops at the first client layout or page, renders the layouts above
    it around an empty `{children}` region, and reports `client: true`.
  - On first paint the browser adopts those layouts and builds the client part into the
    region; its components build rather than adopt. Client navigation is unchanged.
- `registerStaticPaths` (server entry): a `_config.js`'s `paths` list a dynamic static
  route's pages, ahead of the page's `getStaticPaths`. `collectRoutePaths` skips dynamic
  client routes, which have no server module.
- `registerHotHydrate` in `@opentf/afw/hmr`, used by the compiler's `hydrate-hot` output: a
  page adopted in development is refreshed in place, with its state, when it is edited.
- In development, the console warns (`[afw:hydrate] <path>: …`) when a server-rendered
  route is rebuilt because its page or a layout cannot adopt the server HTML.

## [0.38.0] - 2026-11-12

### Added

- Enter and exit transitions for elements that conditionals and lists add and remove.
  - `transition={fade()}` animates both ways; `in={…}` and `out={…}` animate one
    direction each.
  - Built-in `fade`, `scale`, `fly` and `slide` from `@opentf/afw/transition`, on the
    Web Animations API. Options: `duration`, `delay`, `easing`, `initial`.
  - A leaving element stays in place, `inert`, and is removed when its animation ends.
    Leaving mid-enter reverses the running animation.
  - The first render of a conditional or list, and a hydrated page, don't animate
    unless the transition sets `initial: true`.
  - `prefers-reduced-motion: reduce` skips the animations.
  - A custom transition is a function returning keyframes, a running animation
    (Motion) or any thenable (GSAP).
  - Apps without transitions load none of this code.
- `<Pending>`: one loading state for every resource inside it.
  - `fallback` shows until each resource has loaded once; the content is then
    revealed together.
  - It waits on resources created by components inside it, and on resources read
    while its children are built (a page resource passed down as a prop).
  - A refetch keeps the content and shows `refreshing` beside it, with a
    `data-pending` attribute for styling. `refetch="fallback"` shows the fallback
    again instead.
  - `delay` holds back the fallback and `refreshing`, so a fast load shows neither.
  - A first-load failure goes to the nearest `<ErrorBoundary>`, whose retry refetches
    it. A failed refetch keeps the last data and is reported.
  - The server renders the fallback through a declarative shadow root; hydration
    adopts it and reveals the content when the resources settle.
- `resource(fetcher, { errors: "inline" })` keeps failures on `error` only, even under
  `<Pending>`.
- `<ErrorBoundary>` retry also runs retry callbacks passed with a caught error, so a
  resource created outside the boundary is refetched.
- `loading.jsx` and `error.jsx` route files. The nearest of each, from the page's
  folder up, applies to the page inside its layouts.
  - `loading.jsx` shows when a navigation waits more than 150 ms (`LOADING_DELAY`) for
    loader data or route code, and is the `<Pending>` fallback for the resources the
    page reads.
  - `error.jsx` gets `{ error, retry, params, query }`. It replaces the page when the
    loader fails, the page throws while it builds, or an error inside the page reaches
    no `<ErrorBoundary>` (including a resource's failed first load). `retry` navigates
    to the page again.
  - A page the server rendered with its `error.jsx` (a failed loader) hydrates that
    view; the inline data carries `{ "__afwRouteError": { status, message } }`.
  - On the server, `renderRoute(path, params, search, { error })` renders the nearest
    `error.jsx` in place of the page with the error's status (500 by default) and a
    generic message in production.
  - `RouteErrorProps` and `RouteLoadingProps` types.
- Scroll restoration for client navigation (SPA mode). Each history entry keeps its
  scroll position (in `sessionStorage`, so a reload restores it too); back, forward and
  reload restore it after the page renders, and keep retrying while an async page grows,
  until it fits, the user scrolls, or 2 seconds pass. The router sets
  `history.scrollRestoration = "manual"`; MPA mode is unchanged.
- `mountApp({ viewTransitions: true })` runs client navigations inside
  `document.startViewTransition()`, skipped on the first paint, with reduced motion,
  and where unsupported.
- Layout loaders: a `layout.loader.{js,ts}` beside a `layout.*` loads data for every
  page beneath that layout.
  - A page's loaders (each layout's, root first, then its own) run in parallel and merge
    into one `router.data`, the page's keys on top. One `__data.json` request serves them.
  - `createLoaderRegistry(modules, { pageRoutes })` matches pages beneath a layout loader
    that have no loader of their own. `loaderPageRoutes`, `isLayoutLoaderFile` and
    `layoutWraps` are exported from `@opentf/afw/server`.
  - Loaders that share a page must return objects; a single loader can return any value.
- Layout errors: a layout that throws while it builds, a component in it that throws with
  no `<ErrorBoundary>`, or a failed layout loader shows the nearest `error.jsx` above that
  layout, inside the layouts above it. On a server render the failure is sent with HTTP
  500 and hydrates at the same site. The root layout has nothing above it, so its errors
  are reported, not caught.
  - `routeErrorSite`, `layoutFolders` and `layoutWraps` are exported from the router.
- Lazy components: `const Chart = () => import("./Chart.jsx")` at module level (or
  `.then((m) => m.Name)` for a named export) is a component whose code downloads when
  it first renders. The compiler turns it into `lazyComponent(loader, tag)`.
  - Its placeholder keeps props (including spread and `on*` callbacks) and children,
    loads once for every instance, then hands them to the component and forwards later
    updates and its `$expose`d methods to a `ref`.
  - It holds the nearest `<Pending>`'s fallback while loading; a failed download goes
    to `<Pending error>`, an `<ErrorBoundary>` or `error.jsx`, and retry reloads the page.
  - Calling the loader preloads it. Server rendering sends the empty placeholder.
  - `Lazy<C>` types a loader; JSX takes a loader's props from the component it loads.
- Route groups: a folder in parentheses, `(name)/`, is not part of the URL. Its
  layouts, `loading.jsx`, `error.jsx` and layout loaders apply to the pages inside it.
  - `_middleware.js` in a group covers exactly the group's pages, loader data, API routes
    and server functions (`createMiddleware` / `createApiHandler` take `groupScopes`),
    never a URL prefix.
  - Two pages answering the same URL from different groups throw in `registerRoutes`.
  - `urlOf`, `hasGroup`, `isGroupSegment`, `urlCollisions` and `scopeMatcher` are
    exported from the route matcher.
- Optional segments: `[[param]]` and `[[...rest]]` match with or without the segment;
  an absent one is `undefined`. They rank after `[param]` and `[...rest]` respectively.
  `getStaticPaths` may leave them out, and their segments drop from the path.
- `<Pending error={(error, retry) => view}>` shows a failed first load in the
  boundary itself; `retry` refetches what failed and shows the fallback while it
  reloads.

### Changed

- A resource created outside a component (in a page or module) registers with a
  `<Pending>` only where it is read while that boundary's children build, so a page
  resource read only inside a section holds that section, not the page.
- A resource counts as loaded for `<Pending>` only after it succeeds, so retrying a
  failed first load shows the fallback again.
- A `<Pending>` that is not yet in the document holds a resource failure until it
  connects, so the failure reaches the boundary above it.

### Fixed

- `<Pending>` no longer loops when something registers with it from inside another
  effect (a component connecting while a conditional region inserts it): it reads its
  own list untracked, so the region no longer depends on it.
- After a server-rendered first load, navigating to a page without a title keeps the
  shell's title (from the unmanaged `<title>` or the server's `afw-shell-title`) instead
  of leaving `document.title` empty.
- A resource created in a component now stops when the component is removed: its
  fetch is aborted, and it no longer refetches on `invalidate()` or a source change.

## [0.37.0] - 2026-11-11

### Internal

- Comments brought up to date; no behavior change.
  - The `CodeFence` element: it renders plain escaped code, which afw-docs highlights
    at build time (`afw-compiler` no longer uses syntect).
  - `Link`'s bare import in the package index: it's the one component that still
    registers on import, since call sites address it by the literal `afw-link` tag.
  - The hydration flag seeded from the server sentinel: why it's still needed now
    that compiled components register on first use (`Link` and the `afw-internal-*`
    elements still register at import).
- The hydration construct-matrix test creates its element with
  `document.createElement(Panel.tag)`: a component registers on the first read of its
  `tag`, and only a registered element can be constructed.

## [0.36.0] - 2026-11-05

### Added

- A loader can throw a `Response`, as API routes and server functions can. A redirect
  on a client navigation navigates to its target (replacing the history entry): the
  data endpoint answers it with an `x-afw-redirect` header, since `fetch` would follow
  a real 3xx to an HTML page. Other statuses pass through. When middleware redirects a
  data request (an auth guard), the router loads the page in full so the server's
  redirect applies, instead of failing to parse HTML as data.

## [0.35.0] - 2026-11-04

### Added

- Server functions, server side (docs/SERVER_FUNCTIONS.md): `query(fn)` /
  `query(schema, fn)` for reads and `action(...)` for writes, from
  `@opentf/afw/server`. Input is validated with any Standard Schema library (Zod,
  Valibot, ArkType…) before the function runs; a function can also be called directly
  from server code. `createServerFunctions({ endpoint: fn })` answers their requests:
  queries by GET or POST, actions by POST, cross-site requests refused, `no-store`
  responses, invalid input as 400 with the issues, `notFound()` as 404, a thrown
  `Response` passed through, other errors as a generic 500. Types keep each
  function's input and output.
- Server function arguments and results use `@opentf/serialize` (a new dependency):
  `Date`, `Map`, `Set`, `BigInt`, `URL`, `RegExp`, `Error`, typed arrays, `undefined`
  and shared or cyclic references survive the call, while plain data stays readable
  JSON (`{"v": …}`). Request input is decoded within limits: `maxBodyBytes` (413
  beyond it) and `maxDepth` (default 64); a malformed body, or one without the
  envelope, is a 400; a `__proto__` key stays an own property. A result the codec
  refuses (a class instance, a function) is a generic 500.
- Server functions, browser side: `serverFunction(endpoint, kind)`, which the
  generated stubs call. Queries go by GET (POST for large arguments), actions by POST;
  an optional `{ signal }` aborts the call. Failures reject with a
  `ServerFunctionError` carrying `status` (and `issues` for invalid input); a redirect
  from the server is reported with `redirected: true` instead of being followed.
- `invalidate(...serverFunctions)`: refetch every live `resource()` whose fetcher
  called one of them, for example after an action changed the data.
  `invalidate()` with no arguments refetches every live resource and reloads the
  current page's loader data into `router.data`. Resources record the server
  functions they call as they start; `resource(fn, { invalidatedBy: [listTodos] })`
  names one called after an `await`.
- Link prefetching: `<Link>` warms its route on hover, focus or touch, loading the
  page and layout chunks and its loader data, which the navigation then reuses (once,
  within 30 s). `prefetch="viewport"` warms when the link scrolls into view and
  `prefetch="none"` never. Skipped when the browser asks to save data. `prefetch(path)`
  and `refreshRouteData()` are exported from `@opentf/afw`.

### Fixed

- Editing a page, layout or component in development no longer resets the state of
  the components it renders. The rebuilt view gets new component elements; each now
  takes the `$state` of the element it replaces, matched by tag and position, so a
  counter inside an edited page keeps its count. A component added by the edit starts
  fresh. Development builds only.

## [0.34.0] - 2026-11-03

### Fixed

- The development refresh runtime works under Vite's `import.meta.hot`, which has no
  `keep()`. Page and layout refresh keeps its record in `hot.data` there, the
  equivalent Vite API; under esdev it still uses `hot.keep`.

- Page routing ranks routes by specificity: a static page such as `/blog/new` is no
  longer shadowed by a dynamic sibling (`/blog/[slug]`) or a catch-all. The winner used
  to depend on file discovery order, which differs between file systems. Applies to
  client navigation and server rendering.
- API routes and route loaders rank by the same specificity rules: `/api/[id]` beats
  `/api/[...rest]`. They were sorted by the length of the route string, so a catch-all
  with a longer param name could take requests meant for a `[param]` route.
- `_middleware` files inside dynamic folders run. `app/users/[id]/_middleware.js` was
  compared literally against the request path, so it never matched `/users/7` and a
  guard placed there was silently skipped. Applies to pipeline middleware and the
  API-scoped middleware in `createApiHandler`.
- The Node adapter streams response bodies, so server-sent events and large downloads
  reach the client as they are produced. It used to buffer the whole body first. Writes
  wait for `drain` under backpressure, and a client disconnect cancels the body. A
  body that fails after the headers are sent now aborts the connection instead of
  appending a JSON error to the partial response.

### Added

- Types for the compiler macros: `$state`, `$derived`, `$effect`, `$ref`, `$context`
  and `$expose` are declared as globals in `macros.d.ts`, referenced from the
  package's types and its JSX types, so TypeScript projects use them without local
  declarations. `$state` keeps its initial value's type and `$context` its context's.

### Changed

- The JSX `ref` attribute also accepts a `$ref()` variable, which source code uses as
  the element itself.
- Documented how `query` handles a repeated name (API context, loader context and
  `router.query`): one value per name, and the last value wins. `?tag=a&tag=b` gives
  `{ tag: "b" }`; read every value with `searchParams.getAll(name)` from the request
  URL or `router.searchParams`. Behaviour is unchanged and now covered by tests.

## [0.33.0] - 2026-10-30


### Changed

- Dev refresh runtime: `registerHotModule(hot, entries, accept, exports)` and
  `registerHotRoute(hot, factory, shape, exports, data)` replace the `safe` flag with the
  source of the module's other exports, and `hotExpose` publishes `$expose` without
  leaving a renamed method behind. `refreshHotRoute` applies the update's own metadata
  and `toc`. Compiler-emitted; dev builds only.
- Package metadata: the npm description matches the README, `homepage` points at
  https://afw.opentechf.org instead of the GitHub README, and the keywords are refreshed.
- Project renamed **OTF Web → AFW — App Framework for the Web**. All package,
  binary and crate names move with it (no compatibility aliases): `@opentf/web*` →
  `@opentf/afw*`, `esdev-plugin-web` → `esdev-plugin-afw`, the `otfw`/`otfwc`
  binaries → `afw`/`afwc` (crate `otfw_cli` → `afw_cli`), `web.opentechf.org` →
  `afw.opentechf.org`, and the repo → `Open-Tech-Foundation/afw`.
- Rewrote the README: overview, install, configuration, API tables and links to the guides.
- The published package includes the MIT `LICENSE` file, copied from the repository root by a new `build` script that the release workflow runs before publishing.

### Added

- `hydrateParagraph` (hydration) and `ssgParagraph` / `paragraphBlockTag` (SSG runtime):
  the runtime half of recoverable paragraphs, emitted by the compiler for a `<p>` holding
  a component.
- `router.toc`: the current page's headings (the MDX `export const toc`), or `[]`. It is
  set from the page module before any page or layout factory runs, during server render,
  hydration and client navigation, so a layout can render a page outline as data.
  `setRouteToc(pageModule)` sets it directly (tests, custom renderers).
- `openGraph.locale` and `openGraph.alternateLocale` (string or array) metadata fields,
  rendered as `og:locale` and `og:locale:alternate`; no more `meta: [...]` escape hatch.
- `ssgAttrs(entries)` in the SSG runtime: merges an element's spread objects and named
  attributes (last wins) into one attribute string, skipping handlers and `ref`.
- `hydratableNode(build, adopt)` and `adoptedChildren()`: JSX values passed as data
  (a prop, module or component-local data, children read as a value) hydrate in place.
- Development route refresh rebuilds only the edited page or layout. Its `$state`
  carries over while the declarations match; outer layouts keep their nodes and
  state, and an edited layout reuses the existing page view as `children`, so the
  page and its components keep their state. A failed layout rebuild leaves the
  current view in place. Needs the matching `@opentf/web-compiler` (`otfwc`).

### Fixed

- **Dev refresh of a fragment-root page** (every MDX page, any `<>…</>` view) applies the
  edit. The fragment is empty once inserted, so the refresh replaced nothing and the old
  content stayed; a layout refresh would also have lost the page. Route views now keep the
  nodes a fragment root held, and the refresh replaces or re-parents exactly those.
- A text hole holding server-rendered elements (JSX passed as a value, such as a `Tabs`
  panel's content) no longer discards them on hydration. `claimText` keeps the server
  nodes and `bindText` adopts them when the value is the server's `{ __html }` stand-in
  or a hydratable value, so inputs, focus and other state from before hydration survive.
  Other values still replace the server content.

## [0.32.0] - 2026-10-07

### Fixed

- Hydration adopts server markup only when it was rendered for the current URL.
  A prerendered page stamps its route on the `data-otfw-hydrate` sentinel; when a
  host serves that HTML for another path (an SPA fallback over static output), the
  client builds the requested route instead of showing the other page. A bare
  sentinel keeps the previous behavior.

- `@opentf/web/server` exports `setLocale`, `setRouteState`, `navigate`, `isHydrating`
  and `emit`. Server builds resolve a page's `@opentf/web` imports to this entry
  since 0.31.0, so a page importing one of them failed to prerender ("is not
  exported"). `setLocale` sets the request's locale during rendering; `navigate` is
  a no-op on the server.

## [0.31.0] - 2026-10-06

### Fixed

- Server rendering exposes DOM-free signals, stores, context tokens, lifecycle hooks and built-in component renderers. Compiled pages can import router and Link without an HTMLElement bootstrap.

## [0.30.0] - 2026-10-03

### Added

- Publish framework entry declarations and compiler JSX types for strict TypeScript starters.

- The DOM-free server entry exposes route registration, request-scoped router
  values and locale helpers for SSR setup without browser Custom Elements.

- Route metadata updates the browser head on SPA navigation and component route
  refresh. Async generators can await resolved parent metadata through their
  second argument.

- Development component refresh retains compatible state and props, disposes old
  effects/hooks, rebinds refs, and preserves slotted child hosts. Page/layout refresh
  updates the active route without navigation and remounts its views.

### Fixed

- Static path generation validates parameter values, encodes URL segments and
  rejects duplicate URLs. Route matching decodes captured parameters once.
  Unsupported generated `props` now points developers to loaders and `router.data`.

- SSR metadata and dynamic static-path collection resolve lazy route modules.
  Page/layout metadata keeps its merge precedence and async parameters; rendering
  reuses the same namespaces for HTML and metadata instead of loading them twice.
- Production route builds and hydrated pages/layouts own their reactive scopes,
  disposing effects and derived subscriptions on navigation. Effects created by
  mount hooks, partial failed builds and superseded navigations are also cleaned up.
- Concurrent SSR renders keep route parameters, query, locale, loader data and
  island hydration payloads isolated across async imports and metadata generation.
  Nested and failed renders no longer change another render's state.
- Reject unsupported `404.mdx` and `404.md` routes before changing the route table,
  preventing them from overwriting the homepage. Use `404.jsx` or `404.tsx` instead.
- Derived values can release owned subscriptions during view teardown. Effect
  disposal detaches dependencies even when a cleanup throws, and scope teardown
  continues through all owned consumers.

## [0.29.0] - 2026-10-01

### Fixed

- SPA navigation moves focus to the new page's heading, falling back to its main
  landmark, without changing the scroll position or adding a Tab stop.
- Custom 404 pages inherit the root layout so navigation and the site shell remain
  available when a route is missing.
- `Link` preserves slotted children and forwards `aria-label` / `aria-current`,
  including the `ariaLabel` / `ariaCurrent` prop aliases.
- Development diagnostics work when the ES-Runtime has no Node `process` global.

### Changed

- Migrate unit and component tests to esdev's `runtime:test` and project JSX plugin,
  replacing Bun tests and the JSX precompile setup.

## [0.28.0] - 2026-08-12

### Fixed

- **`<ContextProvider>` now works on server-rendered pages** (`server/builtins.js`,
  `server/ssg-runtime.js`). `readContext` resolves a consumer's provider with
  `closest('[data-otfw-ctx~=…]')`, but the SSG renderer emitted the provider as a bare
  passthrough that dropped every prop — so the marker attribute was absent from the served
  HTML. Consumers are Custom Elements that upgrade the moment their definition is
  registered, which happens *before* the enclosing component's hydrate code assigns the
  provider's `context` prop; finding no provider, every consumer on the page silently bound
  to the context **default** and never saw a provided value again. Context therefore worked
  under client rendering and was inert after hydration — values never propagated and nested
  providers never overrode. SSG renderers may now declare a `hostAttrs(props)` hook for
  attributes that must be in the markup before any script runs, and the provider uses it to
  emit `data-otfw-ctx`.

- **`ErrorBoundary`'s `reset()` can now recover from a fix made after the failure**
  (`runtime/error-boundary.js`). `reset()` replayed a `cloneNode(true)` snapshot taken at
  mount. A clone is a different element from the one the parent's reactive prop bindings
  target, so a prop corrected in response to the error never reached the rebuilt subtree —
  and on a server-rendered page the clone still carried `data-h`, making the rebuilt
  component re-read its frozen *server-time* props from the hydration payload. Retry
  therefore threw on the same stale value forever. The boundary now retains the live child
  nodes and re-inserts them, so the rebuilt subtree renders against current props; the
  re-insert is deferred one microtask so each child's disconnect teardown completes first.

## [0.27.0] - 2026-07-31

### Fixed

- **A JSX value held in data no longer renders as `[object Object]`** (`runtime/dom.js`). A JSX
  value the server cannot hand over as a DOM node — a component prop holding an element
  (`<Tabs tabs={[{ label, content: <CodeBlock/> }]} />`, the MDX idiom) or JSX embedded in a
  list's data — is rendered to HTML and crosses to the client in the hydration payload as an
  `{ __html }` marker. `ssgText` splices it raw on the server; the client had no counterpart, so
  it fell through to `String(value)` and the page showed a literal `[object Object]` where every
  tab panel should have been. The island cannot repair itself either: a prop read into a local is
  a snapshot (SPEC §1), so the parent's later `setProp` with the real nodes changes nothing.

  `toNodes`/`bindText` now parse the marker back into the nodes the server rendered, and skip the
  work when an unchanged marker re-runs — it is immutable, and re-parsing would tear down and
  re-upgrade the islands inside it.

- **Islands inside such markup keep their props** (`server/ssg-runtime.js`, `runtime/hydrate.js`).
  JSX in module-level data is rendered when the module is imported — before any
  `beginHydrationCollect` bracket — so there is no payload entry to key by `data-h`, and the
  re-parsed copy upgraded with no props at all and blanked its own content. Those hosts now carry
  their JSON-safe props inline as `data-hp`, which `hydrationProps` falls back to, so the markup
  hydrates correctly wherever it is spliced in.

- **Raw-text elements are served as raw text** (`server/ssg-runtime.js`, `runtime/hydrate.js`).
  `<textarea>`, `<title>`, `<style>` and `<script>` are RCDATA/raw text: the tokenizer does not
  parse markup in them, so the `<!--$-->…<!--/-->` hole markers were served as those literal
  characters — visible in the textarea, in the tab title and in the stylesheet, to a crawler and
  to a no-JS visitor. New `ssgRawText` writes a `<script>`/`<style>` hole verbatim (an escape
  would show through: `a &gt; b` is the entity, not `>`) with the element's own closing tag
  broken up so a value cannot end it early, and new `claimRawText` binds the element's single
  text node on hydration instead of hunting for markers that cannot exist there.

## [0.26.0] - 2026-07-30

### Added

- **`template(html)`** (`runtime/dom.js`) — compiles a static subtree into a `<template>` once and
  returns a function that stamps `cloneNode(true)` copies of it. CSR codegen emits one hoisted
  `const` per distinct static subtree in a module and calls it where it used to emit a
  `createElement` per node; see `@opentf/web-compiler`'s changelog for what that is worth on a
  large page. The parse is deferred to the first call so importing a compiled module never
  touches `document`.

  Not a general-purpose `innerHTML`: the compiler only routes markup here after proving the HTML
  parser rebuilds it exactly as `createElement` would, and handing it author markup would
  reintroduce every reparenting rule that analysis exists to avoid.

## [0.25.0] - 2026-07-29

### Performance

- **A route's page and layout chunks now download in parallel** (`runtime/router.js`).
  `buildRouteNode` and `hydrateRouteNode` awaited each `import()` in turn — the page chunk, then
  layout 1, then layout 2 — so a page under two layouts paid three stacked round trips (~1.1s at
  ~350–400ms per chunk) where one would do. Nothing required the serialization: `layoutChain`
  knows the whole set before the first import starts. Both now resolve every entry in a single
  `resolveAll` batch, which affects first paint *and* every SPA navigation on every app.

  `resolveAll` settles all imports before rethrowing the earliest failure, rather than using
  `Promise.all`. After a redeploy *every* stale chunk 404s, and `Promise.all` would reject on the
  first while leaving the others' rejections unhandled; the stale-chunk reload recovery still sees
  the same `isChunkLoadError` it did before.

### Changed

- `renderRoute` additionally returns `route` (the matched pattern, `null` for the 404 fallback)
  and `collectRoutePaths` entries carry `route` alongside `path`/`params` — so the toolchain can
  key build-time, per-route data (the chunk manifest behind `<link rel="modulepreload">`) by
  pattern. Purely additive.

## [0.24.0] - 2026-07-25

### Fixed

- **A route-guard redirect on first paint no longer leaves the hydration flag set**
  (`runtime/router.js`). The flag is seeded `true` from the server sentinel at module load, and
  `navigate` clears it in the `finally` of its `hydrate && match` block — but a guard that
  redirects returns *before* that block, so the flag stayed `true` for the rest of the session.
  Every island created by the redirected build then saw `isHydrating() && this.firstChild` and
  took the **adopt** arm against DOM its own parent had just `createElement`'d, mismatching
  (`HydrationMismatch: expected a region start marker, found <div>`) and rebuilding — and so did
  every SPA navigation after it. This is what broke the live `js-std.opentechf.org`, whose
  guard redirects `/` → `/docs`: a single reported mismatch and a full rebuild of the shell,
  navbar and 330-node sidebar on entry. The guard's `redirect`/`replace` now leave hydration
  before the target route builds (that route's server DOM belongs to the route being left, so
  building fresh is correct).
- **`hydrateSlot` tolerates an unlabeled slot marker.** Slot markers now carry the owning host's
  tag, but `@opentf/web-cli` pins `@opentf/web-compiler`, so this runtime can run against server
  HTML produced by a compiler one release behind that still emits bare `<!--c[-->`. A strict
  label comparison made the lookup match nothing — a silent no-op leaving every slot's
  reactivity dead on first paint with nothing logged. An unlabeled marker now falls back to the
  positional heuristic, so version skew degrades to the old behavior instead of a worse one.

## [0.23.0] - 2026-07-25

### Fixed

- **`<CodeFence>` / `<RawHtml>` no longer destroy their server-rendered DOM on hydration**
  (`runtime/code-block.js`, `runtime/raw-html.js`). Both are hand-written elements that assign
  `innerHTML` on connect — with no hydration awareness — and the adopt walk re-applies the
  `html` prop right after claiming the host (the MDX front-end writes `html={"…"}` as an
  expression, so it's a dynamic prop). Every code block on every page was therefore torn out
  and re-parsed on first paint: on the docs site that was **9,072 rebuilt nodes** and 264
  discarded server blocks, the single biggest source of first-paint churn. They now adopt the
  markup they were rendered with (wiring only the copy button) and re-render only when the
  value actually changes.
- **Slot markers are matched by label, and closes by depth** (`runtime/hydrate.js`). Slot
  regions nest whenever a component forwards `{children}` into another, and the old lookups
  couldn't cope: `skipSlot` scanned siblings for the *first* `<!--c]-->` and stopped inside a
  nested region (`expected <span>, found comment <!--c]-->` — `<Tooltip>`), while
  `hydrateSlot` guessed the host's slot by tree order and adopted against another component's
  region (`expected a children-slot marker, found <span>` — `<Card>`, whose children were then
  lost). The markers now carry the owning host's tag (see `otfw_compiler`), so `skipSlot`
  depth-matches its own close and `hydrateSlot` finds the marker labeled with `host.tagName`.
- **`hydrateChild` subscribes without building** (`runtime/dom.js`). Its first effect run used
  to evaluate the real build closure just to register dependencies, discarding the result — but
  a branch that re-slots `{children}` `appendChild`s those *live* server nodes into the
  throwaway tree, emptying the slot. It now takes an optional fourth argument, the same
  expression with null branches, and runs that instead.
- **New `slotChildren(host)`** — the nodes in a host's own `{children}` slot in the server DOM.
  A component that can't adopt (unsupported view shape, or a mismatch it's recovering from)
  rebuilds via CSR, and its build used to capture an already-cleared host: the page content the
  parent had slotted in was destroyed, not just rebuilt. Codegen now rescues it through this
  helper first.

## [0.22.0] - 2026-07-25

### Fixed

- **`hydrateSlot` no longer adopts a component's children against a *nested* component's slot.**
  It located the slot by the first `<!--c[-->` marker under the host, but a component renders
  chrome around its slot and any nested component in that chrome emits slot markers of its own —
  which come first in tree order. `<DocsLayout>` with the default `frame` is the case that broke:
  `<Navbar>` (with its own slotted `<Link>`s) sits before the prose slot, so the parent adopted
  its children against the navbar's region and threw
  `HydrationMismatch: expected <h1>, found comment <!--[-->`, tearing out and rebuilding the whole
  layout on first paint. The lookup now prefers the first marker with no intervening component
  host — unambiguously the host's own slot — and only falls back to first-in-tree-order when
  there is none, so the forwarding shape (`<Card>{children}</Card>` as the entire view) keeps
  working.

## [0.21.0] - 2026-07-24

### Fixed

- **`skipSlot` now returns the slotted nodes it steps over.** Adoption never *captures* a
  component's light-DOM children the way a CSR build does — they are already server-rendered in
  place — but a JSX-value local's `build` fallback still closes over the children local, so the
  compiler had no live binding to give it and the docs layout died on first paint with
  `ReferenceError: __children is not defined`. `skipSlot` still steps the cursor past the
  `<!--c[-->…<!--c]-->` region exactly as before; it just hands back the nodes in between so the
  hydrate backend can seed that binding. Purely additive — existing call sites ignore the return.
  Pairs with `@opentf/web-compiler` ≥ 0.11.0.

## [0.20.0] - 2026-07-18

### Tests

- **Isolated the SSG `server/render.test.js` suite from shared-route pollution.** It reset the
  shared route-table singleton only in `afterEach`, so its first test inherited whatever a
  sibling suite (e.g. `router.test.js`, which registers a root layout and never cleans up) left
  behind — a leftover layout wrapped the rendered HTML and the exact-equality assertion failed,
  flaky under CI's bun test-file ordering but green locally. Now resets the routes in
  `beforeEach` too, so the suite is isolated regardless of order.

## [0.19.0] - 2026-07-18

### Fixed

- **The docs-layout `const body = <jsx>` idiom now hydrates without a flash (Phase 2.1e).** A
  layout/component that binds JSX to a local and renders it at a `{body}` hole (or a bare
  dynamic-node branch) — the shape at the heart of `DocsLayout` — was not adoptable: on first
  navigation to a docs page the content area rebuilt from scratch, blanking and flashing, and
  the rebuild cascaded `HydrationMismatch`es through every nested island (nav, sidebar). The
  hydrate compiler now emits such a local as a dual `{ build, adopt }` object and adopts its
  server subtree in place. Adds a `hydrateHole` runtime helper (adopts a JSX-value hole between
  its `<!--$-->…<!--/-->` markers instead of stripping and rebuilding it).

## [0.18.0] - 2026-07-08

### Fixed

- **`metadata.links[].type` is now emitted in `<head>`.** A feed/alternate link such as
  `{ rel: "alternate", type: "application/rss+xml", href: "/blog/rss.xml" }` previously
  rendered without its `type` attribute, so crawlers couldn't tell the MIME type of the
  linked resource. `renderHead` now emits `type` alongside `rel`/`href`/`hreflang`.

### Added

- **Route-independent head rendering (`renderHead(meta, { path: null })`).** Renders
  site-wide metadata without stamping a route-specific `canonical` / `og:url` — a shared
  document (e.g. a CSR SPA shell served for every route) no longer claims one route's URL
  as canonical for all of them. An explicit `meta.canonical` is still honored. Backs the
  new plain-CSR layout-metadata injection in `@opentf/web-cli`.

## [0.17.0] - 2026-07-08

### Fixed

- **Stale route chunks after a redeploy no longer dead-end the page.** A tab still
  running the previous deploy's `index.html` holds the old content-hashed chunk names;
  the moment it navigates to a not-yet-loaded route, that chunk's lazy `import()` 404s
  (`Failed to fetch dynamically imported module`) and the router used to paint a
  `Failed to load` overlay. The client router now recovers with a single full page load,
  which fetches the fresh `index.html` (new hashes) and completes the navigation. The
  reload is guarded by a one-time, tab-scoped `sessionStorage` flag that survives the
  reload and clears on the next successful render, so a genuinely broken deploy reloads
  once and then surfaces the error instead of looping.

## [0.16.0] - 2026-07-07

### Added

- **Cookie helpers (`@opentf/web/server`)** — standards-based `Cookie` / `Set-Cookie`
  wrappers for middleware, API handlers, and loaders, closing the ergonomics gap with
  Next.js's `request.cookies`: `getCookie(source, name)` / `getCookies(source)` read from a
  `Request`, `Headers`, or raw header string (percent-decoded; first duplicate wins per
  RFC 6265); `setCookie(target, name, value, options)` appends a `Set-Cookie` to a
  `Response`/`Headers` (appends, never overwrites — session + CSRF coexist);
  `deleteCookie(target, name, { path, domain })` expires with `Max-Age=0`;
  `serializeCookie` builds the raw header value. Values round-trip through percent-encoding;
  `path` defaults to `"/"` (pass `path: null` to omit); invalid names/`maxAge`/`expires`/
  `sameSite` throw, and `sameSite: "None"` without `secure: true` fails at write time
  (browsers silently drop it otherwise). Fully typed (`CookieOptions`, `CookieSource`,
  `CookieTarget`). See docs/MIDDLEWARE.md §3.

## [0.15.0] - 2026-07-07

### Added

- **Request middleware for the whole pipeline (`createMiddleware`) — pages, API, and loader
  data alike, like Next.js middleware.** `_middleware.{js,ts}` files are no longer an
  API-only construct: the new `createMiddleware(middlewareModules, { appDir, i18n })` builds
  a scope-matched runner (`{ size, scopes, run(request, terminal, { env, ctx }) }`) the
  servers wrap around their entire request pipeline, so `app/_middleware.js` gates SSR pages,
  API endpoints, `__data.json` loader requests, and 404s equally. Middleware runs **before
  routing**: it can short-circuit (return/throw a `Response`), rewrite the request
  (`next(new Request(...))` re-routes downstream), decorate any outgoing response (wrap
  `next()`), and stamp `context.locals`. Scope matching is security-aware — a page's
  `__data.json` is governed by the page's scope (no loader-data leak around a guard) and a
  non-default locale prefix is stripped (`/fr/admin` is governed by `/admin` middleware).
  A forgotten `return next()` is a 500, not a hang. See the new **docs/MIDDLEWARE.md**.
- **`locals` flows into route loaders.** `createLoaderRegistry`'s `load`/`loadSerialized`
  accept `locals` and `handle` (the `__data.json` endpoint) takes `{ locals }`, so a loader
  reads what middleware stamped (`loader({ locals })`) — the `locals: {}` placeholder is now
  live. Empty at SSG prerender, where no middleware runs.
- **`createApiHandler` accepts a pipeline `locals` bag.** The handler is now
  `(request, env, ctx, init?)`; `init.locals` is shared by reference with handler contexts,
  so pipeline middleware and API handlers see the same bag. API-internal middleware chains
  also support `next(rewrittenRequest)`.
- **`createFetchHandler({ middleware })`.** The adapter wrapper can wrap the whole request —
  handler *and* fallback — in the middleware runner, so a Workers entry guards
  `env.ASSETS`-served pages too: `createFetchHandler(apiRoutes, { middleware, fallback })`.
  Pair it with the routes-only `apiRoutes` bundle export (the composed `apiHandler` would run
  API-scoped middleware twice). Types for all of the above (`MiddlewareContext`, `NextFn`
  with rewrite, `MiddlewareRunner`, `RequestHandler` `init`) added to `api.d.ts`.

### Changed

- `middlewareScopeFromPath` moved to `server/middleware.js` (still re-exported from
  `@opentf/web/server` and `server/api.js` — no import changes needed).

## [0.14.0] - 2026-07-07

### Added

- **API handlers receive the runtime's `env`/`ctx` (platform bindings) on the context.**
  `createApiHandler`'s handler is now `(request, env, ctx)` and threads them onto the
  per-request context, so on Cloudflare Workers a handler reaches its bindings via
  `context.env` (`env.DB` for D1, KV, secrets) and `context.ctx.waitUntil(...)` for
  post-response work; Bun/Node leave them `undefined` (use `process.env`). `createFetchHandler`
  forwards `env`/`ctx` to both the handler and the `fallback`, so a Worker entry can serve
  static assets from `env.ASSETS`: `createFetchHandler(apiHandler, { fallback: (req, env) =>
  env.ASSETS.fetch(req) })`. Types (`ApiContext.env`/`ctx`, `FetchHandlerOptions.fallback`)
  updated. See the new **Cloudflare Workers** deployment guide.

### Fixed

- **An array-valued dynamic hole renders each item instead of `[object Object]`.** A hole
  holding an array of JSX (`{[<a/>, <b/>]}`) or primitives (`{[1, 2, 3]}`) served through
  `ssgText` fell through to `String(v)` — emitting `[object Object],[object Object]` (or a
  comma-joined string) into the SSG/pre-rendered HTML, so first paint and no-JS/SEO output
  were wrong until the client rebuilt. `ssgText` now flattens arrays and concatenates each
  item with no separator, mirroring CSR's `toNodes`/`bindText` so the server HTML matches the
  hydrated render. (Workaround was to hoist the array to a `const`.)

### Tests

- Runtime tests that probe engine-fidelity paths (custom-element upgrade timing, the real
  microtask/event loop, portal relocation, event delegation) moved from happy-dom to real
  headless Chromium — `runtime/{dom,events,hydrate,context,portal,error-boundary}.test.js`
  are now `*.browser.js` (out of the `bun test` glob), run by the `web-cli` browser e2e
  orchestrator. happy-dom stays for fast logic + adequate-fidelity DOM units.
- New table-driven hydration construct matrix (`runtime/hydrate.e2e.test.js`) drives one
  source per JSX construct through the real compiler for both the ssg and hydrate targets
  and asserts the three first-paint invariants (expected marker shape, no adopt-walk rebuild,
  reactive change runs live on the adopted nodes). Adding a row is how a future hydration bug
  should be reproduced then fixed.

## [0.13.0] - 2026-07-07

### Fixed

- **`<Portal>` (and other passthrough built-ins) hydrate their content on first paint.**
  Reactive content wrapped in `<Portal>` — e.g. the docs navbar search modal — was dead until
  a later CSR rebuild (it only "woke up" after an SPA navigation). Two coupled causes: the
  hand-written SSG renderers for `web-internal-portal`/`-context-provider`/`-error-boundary`
  omitted the `<!--c[-->…<!--c]-->` slot markers the compiled `hydrateSlot` walk needs to
  locate the children, and the Portal relocated its children to `<body>` on connect *before*
  the owning component's adopt walk ran — tearing the slot out from under `hydrateSlot`, so
  the portaled bindings were never wired. The built-ins now emit the slot markers, and the
  Portal defers its move until hydration finishes (new `afterHydration`/`endHydration` flush)
  so the parent adopts the server nodes in place first, then relocates the now-live nodes.

## [0.12.0] - 2026-07-06

### Fixed

- **Hydration no longer duplicates a node-valued text hole.** A `{expr}` hole whose value
  is a JSX node (or array of them) stored in data — e.g. a code example rendered
  `{EXAMPLES.find(...).body}` — is server-rendered as inline markup inside the hole, but the
  client's `bindText` node arm *rebuilds* it rather than adopting. `claimText` used to leave
  that server node in the hole, so the rebuilt copy landed beside it and the content rendered
  twice. `claimText` now strips any non-text server content from the hole, keeping the single
  adopt-able text anchor, so exactly one copy survives.

## [0.11.0] - 2026-07-06

### Added

- SSR-safe no-op stubs for the new DOM lifecycle hooks — `onResize`, `onMediaQuery`,
  `onVisibilityChange` — alongside `onMount`/`onCleanup` in `runtime/lifecycle.js`, so
  source-level imports resolve and stray calls (SSR, outside a compiled component) are
  harmless. The real behavior is compiler-emitted (see `@opentf/web-compiler`).
- Real-browser end-to-end coverage for the DOM hooks lives in
  `@opentf/web-cli`'s e2e suite (`tests/e2e/lifecycle-hooks-browser.mjs`) — actual
  ResizeObserver/IntersectionObserver/matchMedia driven by real viewport, scroll,
  and SPA-navigation changes against an SSR-hydrated page.

## [0.10.0] - 2026-07-05

### Fixed

- **Route guard `to` object** now exposes `pathname` (the documented, platform-standard
  field, matching `router.pathname`) and `fullPath` (pathname + query + hash). `path` is kept
  as a back-compat alias. Guards can inspect the query/hash and build redirect-then-return
  flows (`redirect("/login?next=" + encodeURIComponent(to.fullPath))`).

## [0.9.0] - 2026-07-05

### Added

- `runBuild(fn)` — runs `fn` with the hydration flag (`isHydrating()`) cleared, restoring
  the prior value after (nesting-safe, synchronous). Codegen brackets every build path that
  can run mid-hydration with it, so a component that builds fresh DOM during first paint
  forces its child islands to build too, rather than adopt a subtree that was never
  server-rendered. See the `@opentf/web-compiler` note below and docs/HYDRATION.md §3.5.

### Fixed

- **Hydration: a build during first paint no longer cascades mismatches into child islands.**
  When a non-adoptable component (or a mismatch-recovery `__build`) built fresh DOM while
  `isHydrating()` was still set, each child Custom Element it created upgraded synchronously
  and took the *adopt* arm — claiming server markers in DOM that was just built, not
  server-rendered — mismatching and rebuilding, whose children then did the same. One
  non-adoptable layout could error-spam and flash a whole page's nested islands (nav, sidebar,
  every `<Link>`). The generated build paths now run inside `runBuild` (above), which clears
  the flag so the fresh subtree builds cleanly. The adopt path and true first-paint adoption
  are unchanged.
- **Hydration: eagerly-defined components no longer double-build the server DOM.** The
  build-vs-adopt flag (`isHydrating()`) was only set inside `mountApp` (`beginHydration`),
  but a custom element upgrades — and runs its build/adopt switch — the moment its class is
  `customElements.define`d. Framework components imported eagerly by the app entry (notably
  `<Link>`) are defined during the entry bundle's evaluation, *before* `mountApp` runs, so
  every server-rendered `<web-link>` took the build arm — capturing the server subtree as
  `children` and re-wrapping it (`<a><a>`), silently, on every page. The flag now initializes
  synchronously at module load from the server sentinel (`[data-otfw-hydrate]`), before any
  component defines; `mountApp` clears it when a mount isn't hydrating. First paint adopts;
  CSR mounts and SPA navigations build fresh.
- **Hydration: a parent adopt walk no longer clobbers a child island's rich props.** In a
  list/tree of components (e.g. a recursive sidebar), a parent's `connectedCallback` runs
  before its later-in-DOM children upgrade, so `setProp(childHost, "item", obj)` found the
  child still inert (`"item" in el` false) and fell back to `setAttr` — stringifying the
  object to `"[object Object]"` and, via `attributeChangedCallback`, overwriting the child's
  correct payload-hydrated signal. That flipped conditional branches (`item.path` became
  undefined) and threw `HydrationMismatch`. `setProp` now forces the pending upgrade so a
  component prop always lands as a property (rich value), never a stringified attribute.

## [0.8.0] - 2026-07-05

### Added

- **Route loaders — client half** (docs/DATA.md): the reactive `router.data` exposes a
  route's server-loader result to pages (like `router.params`); `mountApp({ loaders })` /
  `registerLoaderRoutes` register which route patterns have one. `navigate` resolves the
  data *before* committing (the inline `#__otfw_data` payload on first paint, a
  `<path>/__data.json` fetch on SPA navigation), discards a superseded navigation's late
  data via a sequence token, and reports a failed fetch (`phase: "data"`) while still
  committing with `router.data` undefined. `renderRoute` accepts a `{ data }` option
  (back-compatible) so the server render exposes the same value.
- **Route loaders — server half** (`@opentf/web/server`, docs/DATA.md):
  `createLoaderRegistry` turns discovered `loader.{js,ts}` modules into a matcher/runner
  (`[param]`/`[...rest]` + i18n locale-prefix stripping — the API handler's conventions)
  and the `<path>/__data.json` HTTP endpoint (`handle`); `notFound()`/`isNotFound`
  (property-marked, safe across bundle boundaries) give loaders 404 semantics;
  `serializeRouteData` escapes payloads for inline embedding. Typed in `server/index.d.ts`
  (`Loader`, `LoaderContext`, `LoaderRegistry`, …).
- **`resource()`** — the client-side async-data primitive (SPEC §7.4): wraps a fetcher in
  signals as reactive `{ data, loading, error, refetch }`; an optional reactive source
  re-fetches on change (`null`/`false` pauses); each run aborts the previous one
  (`AbortController` handed to the fetcher as `{ signal }`) and out-of-order resolutions
  are discarded; a rejection keeps the last good `data`. On the server nothing fetches and
  `loading` stays `true`, so SSG renders the loading branch and hydration stays aligned.
- **API routes runtime** (`@opentf/web/server`): `createApiHandler` dispatches file-based
  `Request → Response` endpoints — method-named handlers (`GET`/`POST`/…), `[param]` /
  `[...rest]` matching (shared with the page router), auto `HEAD`/`OPTIONS`, `405` + `Allow`,
  and nested `_middleware` composed outermost-first with a shared `context.locals`. Returns
  `null` on no-match so the caller can fall through to SSR. `createFetchHandler` wraps it
  into a total Fetch handler for Fetch-native runtimes (Bun/Cloudflare Workers/Deno), and
  `@opentf/web/server/adapters/node` (`toNodeListener`) bridges `node:http` — including
  multi-cookie responses (each `Set-Cookie` is written as its own header line). Params
  arrive percent-decoded, a root `app/_middleware.*` governs every endpoint, auto-`HEAD`
  mirrors the headers of a plain-value `GET`, and `createApiHandler` takes an `appDir`
  option (the CLI passes it) so route derivation is exact for any folder name. Ships
  TypeScript definitions for the server surface (`ApiHandler`, `Middleware`, `ApiContext`,
  `RouteParams`, …).
- **Reactive ownership scopes** (`scope()` in the signals core, exported from the package
  root): collects the disposers of every effect created while a build function runs, so a
  dynamic region can tear its bindings down as a unit. Effects created during a flush-time
  re-run never attach to an ambient scope — ownership is always explicit.

### Fixed

- **Route derivation clipped folders whose name starts with "app".** The page router
  stripped the app-dir prefix with a greedy `/app` match, so a route folder like
  `app/appointments/` derived to a broken path (`ointments`) and never matched. The
  prefix is now pinned to a complete `/app` path segment.
- **Literal regex characters in route folders were treated as patterns.** A `v1.0`
  folder matched `/v1X0` too; literal parts of a route are now regex-escaped in both
  the page router and the API dispatcher.
- **Evicted keyed-list items leaked their binding effects.** `bindList`/`hydrateList`
  removed a stale row's DOM node but left its `bindText`/`bindAttr` effects subscribed, so
  any signal shared across rows (e.g. a selection signal every row's `class` reads)
  accumulated one zombie effect per discarded row and re-ran them all on every later write.
  In the js-framework-benchmark suite this made *select row* cost more than *create 1,000
  rows* (~85 ms vs ~65 ms unthrottled). Items now build inside a `scope` and are disposed on
  eviction; the list's own disposer also tears down all live items.
- **Swapped conditional branches leaked their binding effects** the same way: `bindChild`/
  `hydrateChild` regions now own each branch's effects and dispose them when the branch is
  replaced (including the discarded subscribe-only first build during hydration).
- **Unmounted pages leaked their binding effects**: `mount()` now builds a factory view
  inside a `scope` and registers its disposer as a lifecycle cleanup, so the router's
  navigation teardown stops every effect the outgoing page created.

## [0.7.0] - 2026-07-03

### Added

- **Component `{children}`-slot hydration** (`docs/HYDRATION.md` §3.1 / phasing 2.1d): a
  component used *with* children (`<Card><button onclick=…/></Card>`) now hydrates instead of
  falling back to a rebuild — the last structural region. SSG brackets a component's light-DOM
  slot with **distinct** `<!--c[-->…<!--c]-->` markers; the component's adopt walk steps over
  its slot with the new `skipSlot`, while the **composing parent** owns the slotted content's
  reactivity (it's the parent's JSX) and adopts it via the new `hydrateSlot`, which locates the
  slot by scanning the host for its marker. This is order-independent of when the component
  upgrades, because adoption only wires (never moves) nodes — so a parent page and a
  self-upgrading child island can co-adopt the same host's interleaved content. New runtime
  API: `skipSlot`, `hydrateSlot`, `SLOT_START`/`SLOT_END`.
- **Layout-chain / `{children}`-slot hydration** (`docs/HYDRATION.md` §3.2/§3.4 / phasing
  2.1c): a layout-wrapped route now *adopts* its whole server DOM instead of falling back to
  a CSR rebuild — the last structural region. A page/layout now emits `hydrateAt(cursor,
  props)` (the adopt walk over an existing cursor) plus a `hydrate(root, props)` wrapper
  (`= hydrateAt(cursor(root), props)`); SSG brackets a page/layout `{children}` slot with
  `<!--[-->…<!--]-->`; and the router's new `hydrateRouteNode` threads **one cursor** through
  the entire layout chain — each layout claims its own structure and, at its `{children}`
  slot, hands its cursor to the nested route's adopt thunk (`props.children(cur)`), which
  claims the inner subtree and advances the cursor, down to the page. A route whose page or
  any layout isn't adoptable falls back to a clean CSR build; a mismatch anywhere disposes
  each layer's partial wiring on the way up. New runtime API: `hydrateRouteNode`.
- **Conditional / dynamic-node hydration** (`docs/HYDRATION.md` §3.1 / phasing 2.1b): a
  server-rendered `{cond ? <A/> : <B/>}` (or `{cond && <X/>}`) region now *adopts* the
  rendered branch instead of rebuilding. SSG brackets the branch with `<!--[-->…<!--]-->`
  (a falsy `&&` renders an empty region, like an empty list); the Hydrate codegen emits an
  adopt fn and a CSR build fn per branch, and the new `hydrateChild` runtime helper runs the
  adopt closure to claim the rendered branch off the shared cursor, then swaps to a
  freshly-built branch (via the build closure) when a later reactive change selects a
  different one — the closing `<!--]-->` is the swap anchor. `bindChild` is refactored to
  share the swap effect (`childEffect`) with `hydrateChild`. New runtime API: `hydrateChild`.
  The list/conditional region markers and their claim helpers are renamed to the neutral
  `REGION_START`/`REGION_END` and `claimRegionStart`/`claimRegionEnd` (shared by both).
- **Keyed-list hydration** (`docs/HYDRATION.md` §3.1 / phasing 2.1a): a server-rendered
  `{items.map(...)}` region now *adopts* instead of rebuilding. SSG brackets the region
  with `<!--[-->…<!--]-->` markers; the Hydrate codegen emits an adopt-item walk (claiming
  each item's root node off the shared cursor) plus a CSR build-item function, and the new
  `hydrateList` runtime helper seeds the keyed reconcile from the adopted `{signal, node}`
  pairs — so the first paint claims the server `<li>`s with no flash, and a later data
  change builds/moves/removes items from that adopted state (kept items keep their identity).
  The closing `<!--]-->` becomes the reconcile anchor. `bindList` is refactored to share the
  reconcile effect (`reconcileList`) with `hydrateList`. New runtime API: `hydrateList` and
  the shared region-marker helpers `claimRegionStart`/`claimRegionEnd`,
  `REGION_START`/`REGION_END`. A list-containing page that previously fell back to a CSR-only
  build now gets a full `hydrate` factory.
- **Compiler-driven rich data hydration** (`docs/HYDRATION.md` §3.7): a server-rendered
  island's props now cross to the client through a serialized payload — real JS values
  (objects, arrays, numbers), not lossy string attributes. During SSR/SSG, `ssgComponent`
  assigns each island a `data-h` id and records its JSON-safe props into a single
  `<script type="application/json" id="__otfw_h">` payload (injected by `otfw serve` and
  `--ssg`); the hydrate-target component's **constructor** reads `hydrationProps(this)` and
  initializes its prop *signals* from those rich values, falling back to the attribute/default
  when absent (client-created element on SPA nav, or a plain CSR build). This removes the
  per-component serialization boundary, the adopt-then-`setProp` flash, and the dependence on
  a hydrating ancestor to deliver props; `class`/`style` props also resolve to their own value
  rather than the host's merged attribute. Event-callback props are dropped from the payload
  (client-only) and still delivered by the parent walk. New runtime API: `hydrationProps`,
  and `beginHydrationCollect`/`endHydrationCollect` (server). A CSR-only app references no
  hydration helper. `renderRoute()` now also returns `hydration` (the payload JSON).

### Changed

- Hydration: the dual component's build-vs-adopt discriminator is now
  **`isHydrating() && this.firstChild`**, not `this.firstChild` alone (`docs/HYDRATION.md`
  §0/§3.4 — supersedes the earlier "no global flag" decision). The structural test can't
  tell a server-rendered host from a client-`createElement`'d one handed call-site children,
  so it mis-adopted on plain SPA navigation and mangled `{children}` components. Route chunks
  are lazy, so their custom elements upgrade during the router's `await import()`; the router
  now brackets first paint with `beginHydration()` (before the import) / `endHydration()` (in
  `finally`), so upgrading components observe the flag and adopt, while every later navigation
  builds. Adds `beginHydration`/`endHydration` to the runtime.

### Fixed

- Hydration: a **static prop on a server-rendered component now reaches the client**
  (`docs/HYDRATION.md` §3.2). `ssgComponent` reflects nothing onto the component host
  tag, so on adoption the upgrading component read a missing attribute (`null`) and its
  `bindText`/`bindAttr` clobbered the server-rendered value — a blank island. The Hydrate
  codegen now re-applies static component props through `setProp` during the adopt walk
  (exactly as the CSR build arm does), so the prop signal — and the adopted view — carry
  the right value.
- Hydration: an adopt-time **`HydrationMismatch` now recovers per component** (§3.5) —
  it is reported (never silent) and the component rebuilds via CSR through a shared
  `__build` closure; the rest of the page stays hydrated. Non-mismatch errors still route
  to the nearest `<ErrorBoundary>` as before.
- Hydration: the adopt walk now **collects `bindText`/`bindAttr` disposers** (it previously
  emitted them as bare calls), so a hydrated component tears them down on disconnect like
  the CSR path, and a page's partial walk disposes them if it throws a mismatch mid-way —
  no orphaned, double-subscribed effects after the router's fallback rebuild.
- Hydration: a `{children}`-slot component that falls back to rebuild no longer discards
  call-site children on client navigation (the pre-capture clear is now gated on
  `isHydrating()`), and no longer double-wraps its server DOM on first paint.
- Hydration: `skipNode` now asserts the aligned node is a real text node (like its sibling
  claim helpers) and throws `HydrationMismatch` on a cursor misalignment, surfacing the
  desync at the offending step instead of at an unrelated downstream claim.

## [0.6.0] - 2026-07-01

### Added

- Navigation mode (`docs/HYDRATION.md` §7): `mountApp({ nav })` selects `"spa"` (default —
  the client router intercepts same-origin `<Link>` clicks for reload-free navigation) or
  `"mpa"` (every navigation is a full page load; each page hydrates its own first paint).
  MPA is the always-available substrate — `nav` only toggles the SPA enhancement, and in
  MPA mode the router skips the `popstate` listener. `<Link reload>` is a per-link escape
  hatch that forces a full navigation even in SPA mode. `shouldInterceptNav()` exposes the
  current mode to `<Link>`.
- Router first-paint hydration boot switch (Phase 2.0 — see `docs/HYDRATION.md` §3.4):
  `mountApp` detects the server sentinel `data-otfw-hydrate` on the root and, when the
  route module exposes a `hydrate` adopt factory, the router calls it to *adopt* the
  server-rendered DOM instead of `replaceChildren()` + rebuild. Only leaf routes (no
  layout chain) hydrate so far; a missing `hydrate` export, a layout chain, or a thrown
  mismatch (reported via `reportError`, never silent) falls through to a clean CSR build.
  `mountApp` now returns the initial navigation promise.
- Hydration primitives (`runtime/hydrate.js`, Phase 2 foundation — see
  `docs/HYDRATION.md`): a cursor walk that adopts the server DOM instead of rebuilding
  it — `cursor`, `claimElement`, `claimText` (the `<!--$-->…<!--/-->` text-hole scheme),
  `skipNode`, the `isHydrating` / `runHydration` flag, and `HydrationMismatch`. Reactivity
  still wires through the existing `bindText`/`bindAttr`; only node acquisition is new.
  Inert until the Hydrate codegen and client-boot switch consume it.
- `renderRoute` now returns an HTTP `status` alongside `{ html, metadata }`: `200` when
  the path matched a real route, `404` when it fell back to the registered 404 page. The
  new `otfw serve` SSR server uses it to set the response status; SSG ignores it (the
  field is additive, so existing `{ html, metadata }` destructuring is unaffected).
- `web-internal-code-block` built-in (emitted by the MDX front-end as `<CodeFence>`):
  renders a trusted, build-time-highlighted code block like `RawHtml`, but **wires its
  own copy button** on connect. So a code block's copy action works wherever it's
  rendered, with no delegated listener in an ancestor layout. SSG renders the markup
  inline; the behavior wires when the element upgrades in the browser.
- `copyText(text)` and `copyWithFeedback(button, text)` clipboard helpers (async
  Clipboard API with an `execCommand` fallback for non-secure contexts).

## 0.5.0

### Minor Changes

- bb1c71b: Upgrade to new architecuture.
