# Styling `@opentf/afw-ui` yourself

How to give the components your own look with Tailwind CSS (or any CSS), without `@opentf/afw-ui-theme`.
For people and for coding agents: the parts and states below are all of them, so there is no need to read the source.

## Set up

```css
/* app/global.css */
@layer theme, base, afw-ui, components, utilities;
@import "tailwindcss";
@import "@opentf/afw-ui/layout.css";
```

- `layout.css` holds only what the components need to work: no colors, fonts, borders or shadows.
- The first line puts it after Tailwind's reset and before its utilities, so your classes win.
- Don't load `@opentf/afw-ui-theme` as well. It has all of this already.

## Two props

- **`class`** styles the component itself. For a field it is the `<input>`; its frame, where it has one, is `classes.root`.
- **`classes`** styles the parts inside, by name.

```jsx
<Field class="grid gap-1.5" classes={{ label: "font-semibold", error: "text-sm text-red-700" }} label="Berth">
  <Combobox
    class="h-10 w-full border px-3 aria-invalid:border-red-700"
    classes={{ popup: "border bg-white shadow-lg", option: "flex gap-3 px-3 py-2 data-active:bg-amber-200 aria-selected:font-semibold" }}
    options={berths}
  />
</Field>
```

- `toast("Saved", { class: "border-emerald-600" })` styles one toast. `Toaster` styles them all.
- `Confirmer` styles every `confirm()`.
- Every part also has a CSS class, such as `.afw-ui-combobox-option`.

## States

Components show their state in attributes. Tailwind has a variant for each:

| State | Tailwind |
| --- | --- |
| Chosen, checked, pressed | `aria-selected:`, `aria-checked:`, `aria-pressed:`, `checked:` |
| The current page or step | `aria-[current=page]:`, `aria-[current=step]:` |
| Open | `aria-expanded:` on the trigger, `open:` on a dialog or popup |
| The row the arrow keys are on | `data-active:` in lists, `focus:` in menus |
| Wrong, busy, disabled | `aria-invalid:`, `aria-busy:`, `aria-disabled:`, `disabled:` |
| Your props | `data-[variant=ghost]:`, `data-[tone=danger]:`, `data-[size=sm]:` |

## Rules that save time

- **Set your classes once.** Wrap a component in one of your own (`<AppButton>`), or keep the class names in a module.
- **Space with `gap-*`, not `space-x-*` or `space-y-*`.** A component renders inside an element of its own, which takes no margin.
- **`first:`, `last:` and `odd:` don't work on a component**, for the same reason: it is the only child there. On parts, such as an `option`, they do.
- **Buttons are bare too.** A `DialogTrigger` or `MenuTrigger` takes the same classes as your `Button`.
- **Keep a focus ring:** `focus-visible:outline-2`. Without the theme there is only the browser's.
- **Don't show a state with color alone.** Add weight, a line or a mark.
- **Checkable menu items, `Spinner`, `Skeleton` and `Switch` draw nothing by themselves.** Give them a mark or a shape. For a switch: `appearance-none` and a `before:` thumb.
- **`CircularProgress` and `Rating` have shapes but no colors.** For a ring, `classes={{ track: "stroke-slate-200", fill: "stroke-blue-600" }}`.
  For stars, `classes={{ row: "text-slate-300 data-filled:text-amber-500" }}`.
- **A dialog's `size` is only `data-size`** for you to style: `data-[size=full]:h-dvh data-[size=full]:w-full data-[size=full]:max-w-none`.
- **Dark mode:** use `dark:` as in the rest of your app.

A whole app made this way, with no CSS of its own, is in the repository: [`packages/afw-ui/e2e/headless/app`](https://github.com/Open-Tech-Foundation/afw/tree/main/packages/afw-ui/e2e/headless/app).

## Motion

Without the theme nothing moves: menus, dialogs and sections open and close at once. These classes add a short fade, or
a change of height.

```jsx
// Menus, popovers, tooltips, lists: on the popup. Dialogs: on `class`.
const popup = "opacity-0 transition-[opacity,display,overlay] transition-discrete duration-150 open:opacity-100 starting:open:opacity-0 motion-reduce:transition-none";
<MenuContent classes={{ popup }}>…</MenuContent>

// The dialog's backdrop too.
const backdrop = "backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-150 open:backdrop:opacity-100 starting:open:backdrop:opacity-0 motion-reduce:backdrop:transition-none";
<DialogContent class={`${popup} ${backdrop}`}>…</DialogContent>

const accordion = "[interpolate-size:allow-keywords] details-content:h-0 details-content:overflow-clip details-content:transition-[height,content-visibility] details-content:transition-discrete details-content:duration-200 open:details-content:h-auto motion-reduce:details-content:transition-none";
<AccordionItem class={accordion} summary="Shipping">…</AccordionItem>

const collapsible = "[interpolate-size:allow-keywords] overflow-clip transition-[height,content-visibility] transition-discrete duration-200 [&[hidden]]:h-0 motion-reduce:transition-none";
<CollapsibleContent class={collapsible}>…</CollapsibleContent>

const toast = "transition-[opacity,translate] duration-150 starting:translate-y-2 starting:opacity-0 data-leaving:fixed data-leaving:opacity-0 starting:data-leaving:translate-y-0 starting:data-leaving:opacity-100 motion-reduce:transition-none";
<Toaster classes={{ toast }} />
```

- **`transition-discrete`** keeps a popup on screen until its fade has ended. Without it, only opening is animated.
- **`starting:`** is where the fade begins, as a popup that was not there has no style to start from.
- **A closed toast is replaced by a copy** with `data-leaving`, held where it was. It goes when its transition ends, or
  at once if it has none. `data-leaving:fixed` is needed.
- **Heights animate in Chrome and Edge.** Firefox and Safari open and close them at once, until they have
  `interpolate-size`.
- **Keep `motion-reduce:`**, for people who ask for less motion.
- **`overflow-clip` also cuts focus rings** at the edge of a section. Give what is inside some padding.
- **`Spinner` and `Skeleton` need `animate-spin` and `animate-pulse`** of your own.

## Every part

A component that isn't here has no parts inside: `class` is all it takes.

| Component | `classes` | States |
| --- | --- | --- |
| `AccordionItem` | `summary`, `content` |  |
| `ActionBar` | `start`, `actions` | `data-floating` |
| `Alert` | `busy`, `spinner`, `icon`, `body`, `title`, `message`, `actions`, `close` | `data-tone`, `data-variant` |
| `AppShell` | `skipLink` | `data-layout="drawer"`, `data-collapsed` |
| `AppShellCollapseButton` | `icon`, `arrow`, `text` |  |
| `AppShellMenuButton` | `icon` |  |
| `AppShellSidebar` | `tooltip` |  |
| `Avatar` | `frame`, `status`, `badge`, `image`, `initials` | `data-size`, `data-shape`; `status`: `data-status` |
| `AvatarGroup` | `avatar`, `more`, `frame`, `status`, `badge`, `image`, `initials` |  |
| `Breadcrumbs` | `list`, `item`, `more`, `hidden`, `hiddenList`, `hiddenLink`, `link` |  |
| `Button` | `spinner` | `aria-busy`, `aria-disabled`, `data-variant`, `data-tone`, `data-size` |
| `Calendar` | `month`, `head`, `turn`, `title`, `select`, `grid`, `cell`, `day` | `day`: `aria-pressed`, `aria-current="date"` (today), `aria-disabled`, `data-within` (in the range) |
| `Checkbox` | `root`, `icon`, `label`, `description` | `root`: `data-variant`, `data-rich` (an icon or a description), `has-checked:`; itself (the input): `checked:`, `indeterminate:` |
| `CheckboxGroup` | `label`, `description`, `error` | `data-variant`, `data-columns` |
| `Chip` | `start`, `label`, `remove` | `data-tone`, `data-variant`, `data-disabled` |
| `CircularProgress` | `native`, `svg`, `track`, `fill`, `middle` |  |
| `Combobox` | `root`, `end`, `popup`, `list`, `group`, `heading`, `option`, `empty`, `icon`, `text`, `label`, `description`, `clear` | `option`: `data-active` (the arrows are on it), `aria-selected`, `aria-disabled` |
| `CommandPalette` | `body`, `field`, `input`, `list`, `group`, `heading`, `option`, `shortcut`, `empty`, `icon`, `text`, `label`, `description` | as `Combobox` |
| `Confirmer` | `title`, `description`, `actions`, `cancel`, `accept`, `spinner`, `label`, `error` | `accept`: `aria-busy`, `data-tone` |
| `CopyButton` | `root`, `icon`, `tip` | `root`: `data-state` ("copied", "failed") |
| `DataTable` | `bar`, `selection`, `actions`, `columns`, `select`, `sort`, `label`, `sortIcon`, `resize`, `steps`, `empty`, `region`, `caption`, `header`, `row`, `cell` | `row`: `data-selected`, `data-even`; `header`: `aria-sort`; `cell`: `data-align`, `data-type` |
| `DatePicker` | `root`, `inputs`, `button`, `popup`, `panel`, `month`, `head`, `turn`, `title`, `select`, `grid`, `cell`, `day` | as `Calendar`; `root`: `data-range` |
| `DateRangePicker` | `root`, `inputs`, `button`, `popup`, `panel`, `presets`, `preset`, `dash`, `month`, `head`, `turn`, `title`, `select`, `grid`, `cell`, `day` | as `DatePicker`; `preset`: `aria-pressed`, `disabled:` |
| `DateTimePicker` | `root`, `inputs`, `button`, `popup`, `panel`, `times`, `list`, `month`, `head`, `turn`, `title`, `select`, `grid`, `cell`, `day`, `clock`, `columns`, `column`, `foot`, `action`, `group`, `heading`, `option`, `label`, `icon`, `text`, `description` | as `Calendar` and `Listbox`. `list` is with an interval only |
| `DialogContent` | `close` | `data-size` |
| `DrawerContent` | `close` | `data-side` |
| `EmptyState` | `icon`, `description`, `actions` |  |
| `Field` | `label`, `description`, `error` | `data-invalid` |
| `FileUpload` | `root`, `drop`, `icon`, `prompt`, `hint`, `rejected`, `error`, `files`, `file`, `info`, `name`, `meta`, `done`, `retry`, `remove`, `thumb` | `drop`: `data-dragging`, `data-disabled`; `file`: `data-error` |
| `FormErrors` | `title`, `list`, `item`, `link`, `label` | `focus:` (it takes the focus) |
| `FormSection` | `root`, `legend`, `title`, `description`, `fields` | `root`: `data-layout`; itself: `disabled:` |
| `IconButton` | `spinner` | as `Button` |
| `InputGroup` | `affix` |  |
| `Kbd` | `step`, `separator`, `key` |  |
| `ListItem` | `icon`, `body`, `title`, `description`, `meta`, `actions` | `data-pressable` (it has a link or a button) |
| `Listbox` | `group`, `heading`, `option`, `label`, `icon`, `text`, `description` | as `Combobox` |
| `MenuCheckboxItem` | `icon`, `text`, `label`, `description`, `shortcut` | itself: `aria-checked` |
| `MenuContent` | `popup` | `popup`: `data-placement` |
| `MenuGroup` | `heading` |  |
| `MenuItem` | `icon`, `text`, `label`, `description`, `shortcut` | itself: `focus:`, `aria-disabled`, `data-tone` |
| `MenuRadioGroup` | `heading` |  |
| `MenuRadioItem` | `icon`, `text`, `label`, `description`, `shortcut` | itself: `aria-checked` |
| `MenuSubTrigger` | `icon`, `text`, `label`, `description` | itself: `aria-expanded` |
| `Meter` | `head`, `value`, `bar` |  |
| `MultiSelect` | `root`, `box`, `tags`, `tag`, `tagIcon`, `tagLabel`, `tagRemove`, `end`, `popup`, `list`, `group`, `heading`, `option`, `empty`, `icon`, `text`, `label`, `description`, `clear` | as `Combobox` |
| `NavBar` | `row` |  |
| `NavBarLink` | `item`, `text`, `description` | itself: `aria-current="page"` |
| `NavBarLinks` | `toggle`, `icon`, `list`, `items` |  |
| `NavBarMenu` | `item`, `text`, `sub`, `subItems`, `aside` | itself: `aria-expanded` |
| `NavigationMenu` | `items` |  |
| `NumberField` | `root`, `affix`, `steps` |  |
| `OtpField` | `root`, `boxes`, `box` | the input lies over the boxes |
| `PageHeader` | `text`, `title`, `description`, `actions` |  |
| `Pagination` | `size`, `list`, `prev`, `gap`, `next`, `link` | `link`: `aria-current="page"`, `aria-disabled` |
| `PasswordField` | `affix`, `toggle`, `slash`, `count` | `toggle`: `aria-pressed` |
| `PopoverContent` | `arrow`, `body` |  |
| `Progress` | `head`, `value`, `bar` | `data-tone`, `data-indeterminate` |
| `Radio` | `root`, `icon`, `label`, `description` | as `Checkbox` |
| `RadioGroup` | `label`, `description`, `error` | `data-variant`, `data-columns` |
| `RangeSlider` | `pair`, `rail`, `input`, `value` |  |
| `Rating` | `root`, `stars`, `row`, `star` | `row`: `data-filled` (the coloured one) |
| `ResizablePanel` | `root` |  |
| `ResizeHandle` | `divider`, `grip`, `steps` | itself: `aria-orientation` |
| `SearchField` | `root`, `affix`, `mark`, `icon`, `spinner`, `clear`, `count` | as `TextField` |
| `Select` | `body`, `icon`, `text`, `label`, `description` |  |
| `SideNav` | `list` |  |
| `SideNavGroup` | `entry`, `label`, `icon`, `text`, `list` |  |
| `SideNavItem` | `entry`, `icon`, `text`, `badge` | itself: `aria-current="page"` |
| `SideNavSection` | `title`, `list` |  |
| `Skeleton` | `part` |  |
| `Slider` | `root`, `value` |  |
| `SplitButton` | `root`, `arrow`, `spinner`, `popup` |  |
| `Stat` | `label`, `icon`, `value`, `foot`, `change`, `arrow`, `description` | `data-tone`, `data-size` |
| `Stepper` | `list`, `step`, `body`, `now`, `label`, `note`, `marker`, `skip`, `text` | `step`: `data-state` ("done", "current", "skipped"), `data-error` |
| `Switch` | `root`, `icon`, `label` | itself (the input): `checked:`, `disabled:`. `root`: `data-[size=lg]:` |
| `Tab` | `icon`, `count` | itself: `aria-selected`, `aria-disabled` |
| `Table` | `region`, `caption` | `aria-busy`, `data-variant` |
| `TextField` | `count` | itself: `aria-invalid`; `count`: `data-over` |
| `Textarea` | `count` | as `TextField` |
| `TimePicker` | `root`, `inputs`, `button`, `popup`, `clock`, `columns`, `column`, `foot`, `action`, `list`, `group`, `heading`, `option`, `label`, `icon`, `text`, `description` | as `Listbox`. `clock` holds the columns, `foot` their buttons. `list` is with an interval only |
| `TimelineItem` | `marker`, `body`, `head`, `title`, `time`, `content` |  |
| `Toaster` | `list`, `toast`, `body`, `title`, `message`, `close`, `spinner`, `action` | `toast`: `data-tone`, `data-loading`; itself: `data-position` |
| `ToggleItem` | `root`, `face` | `face`: `peer-checked:` with `class="peer"` on the item |
| `Tooltip` | `anchor`, `arrow` | itself: `data-placement` |
| `TreeView` | `row`, `arrow`, `box`, `label`, `retry` | `row`: `aria-selected`, `aria-expanded`, `aria-busy` |
| `VirtualList` | `rows`, `row`, `more` |  |
