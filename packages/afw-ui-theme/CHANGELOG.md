# @opentf/afw-ui-theme

## [Unreleased]

## [0.9.0] - 2026-12-31

_Dependency updates._

## [0.8.0] - 2026-12-31

### Fixed

- `Collapsible`: with a `variant`, its button lost its arrow and got narrower for as long as it was pressed.

## [0.7.0] - 2026-12-30

### Added

- Styles for the time columns of `TimePicker` and `DateTimePicker`, and for `Switch` sizes. Icons on a switch are larger.
- `Accordion`: a section opens and closes smoothly, and its arrow turns. At once where the browser can't animate to
  `auto`, or for people who ask for less motion.

### Fixed

- `Collapsible`: while it opened, its content was drawn over what is below it.

## [0.6.0] - 2026-12-29

### Added

- Styles for `Menubar`, `NavigationMenu`, `Collapsible`, `Listbox`, `TimePicker`, `MaskField`, `Rating`,
  `CircularProgress`, `Timeline`, `QRCode`, `AvatarGroup`, `Surface`, `AspectRatio` and `ActionBar`.
- Styles for round buttons, icons on a switch, a loading alert, an avatar's status and badge, tree lines, a skipped
  step, and a select in an input group.
- Styles for `SearchField`, `CopyButton`, character counts, dialog sizes, and an action or a spinner in a toast.
- Styles for `FormSection`, `FormErrors`, `List`, `Stat`, choice cards and the presets of a `DateRangePicker`.
- Styles for `DateTimePicker`, icons and counts in tabs, and vertical tabs.
- Styles for `CommandPalette`, `ButtonGroup` and `SplitButton`.
- Styles for icons, descriptions and groups in lists, selects and menus, shortcuts in menus, and the clear button and
  spinner of `Combobox` and `MultiSelect`.
- `--afw-ui-table-head` and `--afw-ui-table-head-ink`: the colors of a table's header.
- `--afw-ui-rating-color`: the color of the stars.

### Changed

- A row of tabs that doesn't fit fades at the edge with more behind it, where the browser can. It had a scrollbar.
- A long row of tabs in a grid scrolls. It made the column wider.
- The selected tab is not heavier than the others, which moved them. The line and the darker text mark it.

### Fixed

- The label of a `RadioGroup` or `CheckboxGroup` is level with its choices. It was 2px off.
- In a right-to-left page, the date in a `DatePicker` starts at the right, as in the other fields. It was at the left.
- In a right-to-left page, the arrow of an open `Accordion` section points down. It pointed sideways.

## [0.5.0] - 2026-12-26

### Added

- Styles for the `position` of a `Toaster`. Toasts come in from the nearest edge, and stay clear of a phone's
  notch and home bar.
- The fade of a closed toast.

### Changed

- On a right-to-left page, toasts show at the left, the end of the line. They were at the right.
- Each toast keeps its own width. Those showing grew, and jumped sideways, when a longer one came or went.
- A one-line toast is level with its close button.

### Fixed

- Breadcrumb links are at least 24px tall in any font, as WCAG AA asks. In a wrapped trail with a tight font they were 18px.

## [0.4.0] - 2026-12-25

### Added

- Styles for `ToggleGroup`, `Chip`, `ChipGroup`, `DescriptionList`, `Stepper`, `OtpField`, `ContextMenu` and `TreeView`, and for a dialog's close button.
- Styles for `NavBar`, `ResizablePanels` and `VirtualList`, and for the collapsed sidebar with icons, badges,
  sections and a footer. `--afw-ui-rail-w` is the collapsed width.
- Styles for a `virtual` `DataTable`.
- Styles for the arrow of a popover or tooltip and the "…" of long breadcrumbs. The backdrop fades as a
  drawer is swiped away.
- Pressing shows. Buttons shrink a little and get a stronger color, and go back when let go; menu items,
  tabs, days and other rows change color. A button with a menu, popover or tooltip on it keeps its size,
  and its icon shrinks. With reduced motion only the color changes. `--afw-ui-pressed` is the color.

### Changed

- An open dialog is a flex column, not a one-column grid. `justify-self` on something directly in it has
  no effect now: use `align-self`.

### Fixed

- Selected rows of a striped table are all highlighted. Every second one kept its stripe.
- In a table with a header that stays, focus moving up through the rows stops below the header, not under it.
- Right to left, the arrow of a closed `SideNavGroup` points at its text's end. It pointed down.
- In a very narrow place a `Calendar` shortens the month's name; its next button stuck out.
- Pressing − or + in a `NumberField` shows in dark mode.
- The two dates of a `DateRangePicker` wrap in a narrow column instead of running out of it.
- A vertical `Divider` fills its row in apps that use Tailwind. It was one line of text high, at the
  top of the row.

## [0.3.0] - 2026-12-24

### Added

- Styles for `Confirmer` and the vertical `Divider`.

### Changed

- The package's homepage is its new section of the site, `/ui/theming`.

### Fixed

- In an app that uses Tailwind, the theme lost its tokens, so components had no colors or spacing. With an
  older version, also import `@opentf/afw-ui-theme/tokens`.

## [0.2.0] - 2026-12-23

### Changed

- The `@opentf/afw-ui` peer range is a caret (`^`), so a patch release of `afw-ui` no longer conflicts with
  this package. It was one exact version.

### Fixed

- The listbox of a `Combobox` scrolls, not the popup around it, so accessibility checkers no longer
  report a long list as unreachable by keyboard.
- A dialog, and the app shell's drawer, keep their place and size while they close. The drawer jumped
  toward the middle of the page, and a dialog shrank.
- A hovered primary button is readable in dark mode: its white label was 4.07:1 against the
  lightened fill. The fill now darkens on hover in both modes.

### Added

- Styles for `Calendar`, `DatePicker` and `DateRangePicker`.
- Styles for `FileUpload`.
- Styles for `MultiSelect` and its tags.
- Styles for `NumberField`, `Slider` and `RangeSlider`.
- Styles for the bar above a `DataTable` and for the rows per page of `Pagination`, which now puts
  the two at opposite ends.
- Styles for `DataTable`: sort buttons, resize lines, selected rows, and the empty row.
- Styles for `IconButton`, `InputGroup`, `PasswordField`, `DrawerContent` and `Avatar`.
- The spinner is a weave: two parts that stretch into bars and draw themselves into the next corner.
  With reduced motion they stay put and fade.
- Styles for the new status components, `Table`, `CheckboxGroup` and every new variant, in six
  tones (neutral, accent, info, success, warning, danger), each checked for contrast.
- Styles for a submenu's trigger (`.afw-ui-menu-sub-trigger`).

## [0.1.0] - 2026-12-22

### Added

- First release: the default theme for `@opentf/afw-ui`, accented in the macOS system
  blue — design tokens and
  component styles in `afw-ui.*` cascade layers; light and dark modes; compact,
  comfortable and spacious densities; forced colors and reduced motion; WCAG contrast
  checked for every color pair.
- Layout, app shell, side navigation, page header, breadcrumbs and pagination styles; a
  `--afw-ui-space` scale per density for layout spacing.
- Responsive styles: per-breakpoint `data-<prop>-<bp>` hooks matched by container
  queries; `AppShellMain` and `Container` are measuring regions that wrap long words.
  Touch: on a coarse pointer, controls and rows are at least 44px in every density
  (`--afw-ui-target` is the floor for smaller parts). `display` and `3xl` headings ease
  down in a narrow region.
- Typography styles: a heading scale up to `3xl` and `display` (new `--afw-ui-text-3xl`,
  `--afw-ui-text-display`, `--afw-ui-leading-tight`) with balanced wrapping; text sizes,
  tones (muted, success, warning, danger — all 4.5:1) and weights; one-line and
  multi-line truncation; underlined links with an external-link mark; inline code,
  keycaps and code blocks.
- A component host holding only one kit part is `display: contents`, so layouts place
  the part itself (a card in a grid, a button row in a card footer).
