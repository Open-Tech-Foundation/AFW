# @opentf/afw-ui

## [Unreleased]

## [0.9.0] - 2026-12-31

### Fixed

- `DataTable`: hiding a column no longer logs "A list rendered without `key` reordered", and each cell keeps its own
  column's element.

## [0.8.0] - 2026-12-31

### Changed

- The browser tests press a `Collapsible` button with a real mouse. The components are unchanged; the fix for its
  arrow is in `@opentf/afw-ui-theme`.

## [0.7.0] - 2026-12-30

### Added

- `TimePicker`: a column each for hours and minutes, AM and PM where the locale has them, and "Now" and "Done".
  `minuteStep` shows fewer minutes, `seconds` adds a column. `DateTimePicker` has the same columns.
- `QRCode`: `logo`, a picture in the middle. The code is then made to be read with it there.
- `STYLING.md`: "Motion", with Tailwind classes that animate menus, dialogs, sections and toasts.
- `Switch`: `size="lg"`, and `onLabel="" offLabel=""` for a short one without words.

### Changed

- `TimePicker` and `DateTimePicker` show a list of times only with `interval`. For the list they had, set
  `interval={30}`.

### Fixed

- Menus, popovers, lists and tooltips keep 8px from the edge of the window, unless their button is nearer. They
  could touch it.
- `TextLink`: a link to another site did nothing when clicked, and neither did a `mailto:` or `#part` link.
- `MenuCheckboxItem`: the arrow keys stopped at it.
- `MaskField`: a first digit that is also in the mask's prefix was lost, as in `+\91 99999 99999`.

## [0.6.0] - 2026-12-29

### Added

- `Menubar`: the menus of an application in a row. One Tab stop, left and right go between them, and with one
  open, pointing at another shows that one.
- `NavigationMenu`: the links and menus of a `NavBar` anywhere in a page. `NavBarMenu` takes `columns` and an `aside`.
- `Collapsible`: a part of the page that a button shows and hides. The browser's search opens it.
- `Listbox`: a list to choose from that is always in sight, one option or several.
- `TimePicker`: the browser's time input with a list of times beside it.
- `MaskField`: text of a fixed form, such as a phone number, with its punctuation written as you type.
- `Rating`: stars to give, whole or half, or to show.
- `CircularProgress`, `Timeline`, `QRCode`, `AvatarGroup`, `Surface`, `AspectRatio` and `ActionBar`.
- `shape="pill"` on `Button` and `IconButton`, `onIcon` and `offIcon` on `Switch`, `loading` on `Alert`,
  `status` and `badge` on `Avatar`, `lines` on `TreeView`, and `skipped` on a step of `Stepper`.
- `head` on `Table` and `DataTable`: a dark, accent or subtle header.
- `InputGroup` can hold a `Select` with its own label, such as a country code.
- Options of `Combobox`, `MultiSelect` and `Listbox` take an `icon`, a `description` and a `group`. Typing finds the
  description too.
- `Select` takes the same `options`, and a `placeholder`. Browsers that cannot draw icons in a select show the names.
- `classes`: your own classes for the parts inside a component, such as `classes={{ option: "px-3" }}` on a `Combobox`.
  `Tooltip`, `Toaster`, `Confirmer`, `Tabs`, `MenuGroup` and `MenuSeparator` take a `class`, and so does one `toast()`.
- `@opentf/afw-ui/layout.css`: what the components need to work without the theme, and no look. For an app with its
  own design, in Tailwind or plain CSS.
- `STYLING.md`: how to style the kit yourself, with the name of every part and state.
- `SearchField`: a field with an icon, a clear button and a spinner. `onSearch` runs when the typing stops, and at once
  on Enter.
- `CopyButton`: copies a text and says that it did, or that the browser refused.
- `count` on `TextField` and `Textarea`: how much is written, such as "120 / 200".
- `size` on `DialogContent`: "sm", "md", "lg" or "full".
- `action` on a toast ("Undo"), `updateToast()` to change one in its place, and `toast.promise()`, which follows some
  work from "Saving…" to how it ended.
- `FormSection`: a part of a long form, its title beside the fields where there is room. `FormErrors`: what to fix, each
  a link to its field. It takes the focus after a refused submit, and works with `@opentf/afw-form` or plain messages.
- `variant="card"` and `columns` on `RadioGroup` and `CheckboxGroup`, `icon` and `description` on `Radio` and `Checkbox`.
- `presets` on `DateRangePicker`: quick choices such as "Last 7 days", or your own.
- `List` and `ListItem`: rows with a picture, two lines and actions. `Stat`: a number and how it changed.
- `DateTimePicker`: the browser's date and time input, with a calendar and a list of times beside it.
- `icon` and `count` on `Tab`, and `orientation="vertical"` on `Tabs`: a column of tabs beside the panels.
- `CommandPalette`: the actions of an app behind one search field, opened with Ctrl+K (⌘K on a Mac) or a button.
- `ButtonGroup`: buttons drawn as one. `SplitButton`: an action, and beside it a menu of others like it.
- `clearable` and `loading` on `Combobox` and `MultiSelect`.
- `icon`, `description` and `shortcut` on the items of a menu, and `MenuGroup`: items under a title.

### Changed

- `MenuRadioGroup` shows its `label` above the choices. It was only read by screen readers.
- A `TabList` that doesn't fit brings the selected tab into view, also when it is selected from script.
- The list of `Combobox` and `MultiSelect` is made of `<div>`s, not `<ul>` and `<li>`. The class names are the same.

### Fixed

- A select or another control beside the input of an `InputGroup` in a `Field` took the input's id, so the
  label named two controls.
- In a part of a page with its own `dir`, menus, popovers and other popups open at the right side of their button.
  They followed the direction of the whole page.
- `Code`, `CodeBlock` and the keys of a `Kbd` shortcut stay left to right in a right-to-left page.
- A toast with a `duration` that came while the pointer or the focus was on another one never went away.
- `style` on `Grid` was ignored, and an object as the `style` of `Table` was lost.

## [0.5.0] - 2026-12-26

### Added

- `Toaster` takes a `position`: `top-start`, `top-center`, `top-end`, `bottom-start`, `bottom-center` or
  `bottom-end` (the default). Needs the matching `@opentf/afw-ui-theme`.
- Toasts fade out when they close, and the others slide to their new places. The theme's `transition` on
  `.afw-ui-toast` sets the motion; there is none with reduced motion.

### Fixed

- `Breadcrumbs` with several items at the same address show each of them once. The trail repeated itself.

## [0.4.0] - 2026-12-25

### Added

- `ToggleGroup` and `ToggleItem`: buttons that stay pressed, one of them or several (`multiple`), on
  native radios and checkboxes.
- `Chip` and `ChipGroup`: a filter or tag with an optional remove button. Focus moves to the next chip
  when one is removed.
- `DescriptionList`: labels and values on a native `<dl>`, side by side, stacked or in columns.
- `Stepper`: where someone is in a task of several steps. Finished steps can be buttons that go back, a step can
  have an error, and in a narrow space only the current label shows.
- `OtpField`: a one-time code. One native input drawn as boxes, so the browser can fill it in from a message and
  pasting works. `onComplete` runs when the last character is in.
- `ContextMenu` and `ContextMenuTrigger`: `MenuContent` on a right click, a long press or the menu key.
- `TreeView`: files, categories or permissions, with one selected or, with `multiple`, checkboxes that a folder
  passes on. `loadChildren` fetches a folder when it opens, and `renderItem` draws the rows.
- `updateTreeItem(items, id, patch)`: the tree's data with one item changed or removed, at any depth.
- The sidebar of `AppShell` collapses to a strip of icons: `AppShellCollapseButton`, and `collapsed` with
  `onCollapsedChange` or `defaultCollapsed` on `AppShell`. `SideNavItem` takes an `icon` and a `badge`,
  `SideNavGroup` an `icon`. New: `SideNavSection` (items under a title) and `AppShellSidebarFooter`.
- `NavBar`: the bar at the top of a site. Its links are a row while they fit on one line, and behind a "Menu"
  button when they don't; there is no breakpoint to set. `NavBarMenu` holds links behind a button.
- `ResizablePanels`, `ResizablePanel` and `ResizeHandle`: areas side by side or stacked, resized by dragging,
  with the arrow keys, or with − and + buttons. A panel can be `collapsible`,
  and `grip` shows a small handle on the line.
- `VirtualList`: a long list that draws only the rows near what is in view. Rows can have any height, and
  `onEndReached` loads more.
- `virtual` on `DataTable`: only the rows near what is in view are drawn, for thousands of them. Sorting and
  "select all" still cover every row.
- `arrow` on `PopoverContent` and `Tooltip`: it points at the trigger, on whichever side the overlay ends up.
- A drawer can be swiped back to its edge with a finger, and so can the sidebar of `AppShell` on small screens.
  A `cancel` listener can refuse, as for Esc. `swipeToClose={false}` on `DrawerContent` turns it off.
- `Breadcrumbs` that don't fit on one line show the first and the last two pages, and a "…" button with the rest.
  `collapse={false}` lets them wrap, as before.
- Every field takes `{...form.register("name")}` of `@opentf/afw-form`: numbers, lists, ranges, dates and
  files arrive as what they are, and the field shows its error once the person has left it or tried to
  submit. Needs the `@opentf/afw-form` released with this version.
- `connectTexts(t)`: the kit's own texts ("Close", "Rows per page", announcements) in the app's language, from its
  messages under `ui`. It takes the `t` of `@opentf/afw-i18n` or any other translate function. Without it, or for
  a text that isn't translated, the English shows. A prop still wins. The `UITexts` type lists them.
- `labels.width` on `DataTable`, for the width a column's resizer reads out.
- `Field` works without a `label`, for a control that has its own, such as a `Checkbox`.
- `variant`, `tone` and `size` on `DialogTrigger`, `DialogClose`, `PopoverTrigger`, `PopoverClose` and
  `MenuTrigger`, for the look of a `Button`. They needed its class and `data-*` attributes before.

### Changed

- The text of a `SideNavItem` and `SideNavGroup` is in a `<span class="afw-ui-sidenav-text">`.
- `DialogContent` and `DrawerContent` have a close button (×) in the corner. If you added your own,
  remove it or set `closeButton={false}`. `closeLabel` names it ("Close"). A question has none:
  `role="alertdialog"`, `closedby="none"` and `confirm()`.

### Fixed

- Right to left, the sidebar of `AppShell` on small screens comes from the right. It came from the left.
- `Calendar` shows one-letter day names in languages without short ones (Arabic, Hebrew, Hindi). They
  overlapped.
- `DataTable` follows a change of `caption`, `hideCaption`, `variant` and `maxHeight`.
- In browsers without anchor positioning, a menu or popover is placed against its button's full size,
  also while a theme shows the button smaller for a press.
- `onblur` on a field is called. It was attached to a wrapper that blur events never reach, so a form
  that validates on blur (the default of `@opentf/afw-form`) did not.
- `Switch` is marked invalid when its `Field` has an error.
- `Combobox` with `allowCustomValue` shows a value that is not one of its options.
- A `Dialog` or `Popover` with `defaultOpen` (or `open`) that is added to a page already loaded opens.
  It threw, and its content was not rendered.

## [0.3.0] - 2026-12-24

### Added

- `confirm()` and `Confirmer`: ask "are you sure?" from anywhere and await the answer. A danger
  starts on Cancel, and `onConfirm` keeps the dialog open while it works or fails.
- `Divider` takes `orientation="vertical"`, for things in a row.

### Changed

- The package's homepage is its new section of the site, `/ui`.

## [0.2.0] - 2026-12-23

### Changed

- A loading `Button` holds an `.afw-ui-spinner` element. A theme that drew its own indicator on
  `.afw-ui-button[aria-busy="true"]` now shows two.
- The `@opentf/afw` peer range is a caret (`^`), so a patch release of `afw` no longer conflicts with
  this package. It was one exact version.

### Fixed

- An overlay placed beside its trigger (`right`, `left`) opens below it when neither side has room,
  instead of covering it.
- `Menu`: Tab closes the menu in browsers without `focusgroup` too, where it moved to the next item.
- `SideNav` is a valid list: its lists and entries are `role="list"` / `role="listitem"` elements
  instead of a `<ul>` and `<li>` with a component element between them.
- `Tabs` and `Menu` have their roles in the server HTML. A browser without `focusgroup` had none
  until the script ran.
- `Select` hydrates in place and keeps its `name`, so a form submits it. `Checkbox` and `Switch`
  keep their `id`.
- `Pagination` hydrates in place, and keeps keyboard focus on the control you used when the page
  changes. An end that leads nowhere is `aria-disabled` instead of `disabled`, for buttons as it
  was for links: style `[aria-disabled="true"]`.
- `Select` renders its chosen option in server HTML, and keeps it when its options change.

### Added

- `RangeSlider`: a low and a high value on one track, such as a price filter.
- `DatePicker` and `DateRangePicker`: a date typed in the browser's own input or picked from a calendar,
  and `Calendar` on its own. Values are text, `"2026-12-23"`. Adds a dependency on `@opentf/std`.
- `FileUpload`: choose or drop files, with limits, previews, and the progress your app reports.
- `MultiSelect`: several options from a list that filters as you type, shown as removable tags.
- `NumberField`: a quantity, typed or stepped with − and + buttons that repeat while held.
- `Slider`: a value from a range, with its text beside it (`format`) and `onValueCommit` for the end
  of a drag.
- `Pagination`: `pageSize` and `onPageSizeChange` offer how many rows a page has.
- `DataTable`: rows of data from a `columns` list, on top of `Table`.
  - Columns sort by their value, not by what `cell` shows. With `onSortChange`, your server sorts.
  - `selectable` adds row checkboxes and "select all"; the selection is a list of row keys.
  - `loading` shows placeholder rows, `empty` what to show without any.
  - `error` and `onRetry` show a failed load, `actions` puts buttons for the selected rows above
    the table, and `columnMenu` lets people hide columns.
  - Columns resize: drag, arrow keys, or two buttons after a tap; a double-click or Enter fits the
    content. `width`, `minWidth` and `onColumnResize` start, limit and report the widths.
- `IconButton`: a square button with only an icon, named by `label`.
- `InputGroup`: a unit, icon or button inside a text field's frame (`start`, `end`), and
  `PasswordField`, which can show what was typed.
- `DrawerContent`: a `Dialog` along an edge of the screen (`side`: start, end, top, bottom).
- `Avatar`: a picture, or initials when there is none or it fails to load.
- Status components:
  - `Spinner`: work of unknown length, an indeterminate progress bar to screen readers.
  - `Progress` and `Meter`: native, with a visible label and value.
  - `Skeleton`: text lines, a block or a circle.
  - `Badge`, `Alert` (with actions and an optional close button) and `EmptyState`.
- `Table`: a native table with a caption, in its own scroll region; `maxHeight` keeps the header
  in view.
- `CheckboxGroup`: several choices under one label, description and error. `RadioGroup` takes an
  `error` too.
- `Button`: `href` renders a link with the button's look; `variant` gains `filled`, `soft`,
  `outline` and `link`, and `tone` sets the meaning. `primary`, `secondary` and `danger` stay.
- Variants: `Card` (`raised`, `filled`, `plain`), `Tabs` (`segmented`), `Accordion` (`boxed`),
  `TextField`, `Textarea` and `Select` (`filled`). `MenuItem` takes `tone="danger"`.
- `Menu`: submenus, with `MenuSub` and `MenuSubTrigger` around a `MenuContent`.
  - The arrow toward the submenu, Enter or Space opens it on its first item; the arrow back or Esc
    closes that level. Hovering opens it after a moment, and the pointer may cross other items on
    its way there. Choosing an item closes every level.
- `Menu`: typing the start of an item's label focuses it.

## [0.1.0] - 2026-12-22

### Added

- First release: accessible, headless components on native platform features —
  `Button`, `VisuallyHidden`, `Dialog`, `Popover`, `Tooltip`, `Menu`, `Tabs`,
  `Accordion`, `Field`, `TextField`, `Textarea`, `Checkbox`, `Switch`, `RadioGroup`,
  `Radio`, `Select`, `Toaster` with `toast()`, and `announce()`.
- `Switch` shows its state as a word inside the track ("On" / "Off", translatable with
  `onLabel` / `offLabel`), so it reads without relying on color or thumb position.
- `Combobox`: a text input that filters a list of options (WAI-ARIA list autocomplete) —
  `aria-activedescendant` highlighting, arrows/Enter/Esc, a hidden form value, free text
  with `allowCustomValue`, server-side search with `filter={false}` and `onInputChange`,
  debounced result-count announcements; controlled or uncontrolled (`defaultValue`).
- Layout: `Stack`, `Inline`, `Grid` (as many columns as fit), `Card` (an `<article>`
  whose regions are its children) and `Divider`.
- `AppShell` with `AppShellHeader`, `AppShellMenuButton`, `AppShellSidebar` and
  `AppShellMain`: landmarks and a skip link that moves focus into main; below
  `drawerBelow` the sidebar becomes a modal drawer (a `popover="manual"` dialog, page
  inert, Esc / outside press / link choice close it, focus returns to the menu button).
- `SideNav`, `SideNavItem`, `SideNavGroup`: links marked `aria-current="page"` from the
  router's path on the server and after each client navigation; groups open when they
  hold the current page.
- `PageHeader`, `Breadcrumbs` (`<nav>` + `<ol>`, the last link current, CSS separators)
  and `Pagination` (links with `href(page)` or buttons with `onPageChange`).
- Responsive layout: breakpoints (`sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem,
  exported as `breakpoints`). `Stack` (`gap`, `align`, new `direction`), `Inline` (`gap`,
  `align`, `justify`) and `Grid` (`gap`, new `columns`) take one value or one per
  breakpoint, measured on the space they sit in (`AppShellMain`, `Container`, `Card`), not
  the window. New `Container` (a centred column capped at `size`). `viewport.atLeast()` /
  `below()` for script. `AppShell drawerBelow` takes a breakpoint name; the default is
  `lg`.
- Typography: `Heading` (`level` picks h1–h6, `size` only the look), `Text` (`as`
  p/span/div, `size`, `tone`, `weight`, `truncate`, `lines`), `TextLink` (an always
  underlined `<a>` that navigates on the client; `external` opens a new tab and says so),
  `Code`, `Kbd` (`keys={["Ctrl", "K"]}` renders the nested `<kbd>` combination) and
  `CodeBlock` (a named, scrollable tab stop). `PageHeader`'s title is a level-1 `Heading`.
- `DialogDescription` renders a `<div>`, so rich descriptions hydrate in place.
- Built-in fallbacks (no polyfill packages) for invoker commands, anchor positioning,
  `focusgroup`, interest invokers and `popover="hint"`, `<dialog closedby>`, the
  `switch` input and `ariaNotify()`.
