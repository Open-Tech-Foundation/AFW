# @opentf/afw-ui

Accessible, headless UI components for [AFW](https://afw.opentechf.org), built on the
platform's own dialog, popover and form controls.

- **Native first:** `<dialog>`, `popover`, invoker commands (`commandfor`), `interestfor`,
  `focusgroup`, `<details name>`, the customizable `<select>`. The browser provides focus
  handling, top-layer rendering, light dismiss and keyboard behavior.
- **Works before hydration:** triggers are invokers, so dialogs and menus open from the
  server HTML where the browser supports invoker commands.
- **Own fallbacks, no polyfills:** where a feature is missing, a small built-in fallback
  takes over (positioning, arrow-key groups, hover hints, light dismiss, invokers, switch).
- **Headless:** nothing is drawn. Use [`@opentf/afw-ui-theme`](../afw-ui-theme), or your own look:
  every part takes your classes, so Tailwind alone will do ([STYLING.md](./STYLING.md)).
- **Server-rendered:** stable ids (`$id()`), context across parts, attributes forwarded
  with `...rest` — in SSG/SSR as on the client.

## Install

```bash
pnpm add @opentf/afw-ui @opentf/afw-ui-theme
```

```css
/* app stylesheet */
@import "@opentf/afw-ui-theme";
```

Or with your own design, in Tailwind classes ([how, and every part's name](./STYLING.md)):

```css
@layer theme, base, afw-ui, components, utilities;
@import "tailwindcss";
@import "@opentf/afw-ui/layout.css";
```

## Use

```jsx
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogClose } from "@opentf/afw-ui";

export default function DeleteProject() {
  return (
    <Dialog>
      <DialogTrigger>Delete project</DialogTrigger>
      <DialogContent role="alertdialog">
        <DialogTitle>Delete this project?</DialogTitle>
        <DialogClose autofocus>Keep it</DialogClose>
        <DialogClose value="delete" variant="filled" tone="danger">Delete</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
```

With [`@opentf/afw-form`](https://www.npmjs.com/package/@opentf/afw-form), spread a field onto its control.
`Field` shows the error once the person has left it or tried to submit:

```jsx
<Field label="Seats"><NumberField {...form.register("seats")} min={1} /></Field>
```

In a long form, list what is wrong at the top, with a link to each field. `focusError: false` leaves the focus to the list:

```jsx
const form = createForm({ initialValues, schema, focusError: false });

<form novalidate onsubmit={form.handleSubmit(save)}>
  <FormErrors form={form} />
  …
</form>
```

## Translations

English is built in. For other languages, put the kit's texts under `ui` in your messages and connect your translate
function once ([all the texts](https://afw.opentechf.org/ui/translations)):

```js
import { t } from "@opentf/afw-i18n";
import { connectTexts } from "@opentf/afw-ui";

connectTexts(t);
```

## Components

| Component | Built on |
| --- | --- |
| `Button`, `VisuallyHidden` | `<button>`; `shape="pill"` for round ends |
| `ButtonGroup`, `SplitButton` | a named `role="group"`; a `Button` beside a `Menu` |
| `SearchField` | `<input type="search">` with an icon, a clear button and a search that waits for the typing to stop |
| `CopyButton` | a `<button>` that copies a text, and says so in sight and to screen readers |
| `FormSection` | a `<fieldset>` named by its title, with the fields beside it where there is room |
| `FormErrors` | a list of links to the fields to fix; it takes the focus after a refused submit |
| `List`, `ListItem` | rows with a picture, two lines and actions; the whole row is its link or button |
| `Stat` | a `<dl>` with a number and how it changed, the trend said in words |
| `CommandPalette` | a `Dialog` with `<input role="combobox">` over a `listbox`; Ctrl+K, or ⌘K on a Mac |
| `ActionBar` | a named group, sticky at the bottom of the window or `floating` over the page |
| `Dialog` (+ `Trigger`, `Content`, `Title`, `Description`, `Close`) | `<dialog>` + `showModal()`; a close button (×) in the corner, except for a question (`closeButton`, `closeLabel`) |
| `Confirmer`, `confirm()` | a `Dialog` with `role="alertdialog"` |
| `Popover` (+ `Trigger`, `Content`, `Close`) | `popover="auto"` |
| `Tooltip` | `popover="hint"` + `interestfor` |
| `Menu` (+ `Trigger`, `Content`, `Item`, `CheckboxItem`, `RadioGroup`, `RadioItem`, `Separator`) | `popover` + `focusgroup="menu"` |
| `Menubar` | `Menu`s in `role="menubar"`: one Tab stop, left and right between them |
| `ContextMenu`, `ContextMenuTrigger` | the same `MenuContent`, `popover="manual"`, at the pointer |
| `Tabs` (+ `TabList`, `Tab`, `TabPanel`) | `focusgroup="tablist"` + `hidden="until-found"` |
| `Accordion`, `AccordionItem` | `<details name>` |
| `Collapsible` (+ `Trigger`, `Content`) | a button and `hidden="until-found"` |
| `Field`, `TextField`, `Textarea` | `<label>`, `<input>`, `<textarea>` |
| `OtpField` | one `<input autocomplete="one-time-code">` drawn as boxes |
| `MaskField` | `<input>` with the punctuation written as you type, and a `pattern` |
| `Rating` | `<input type="range">` under the stars; `readonly` is one image |
| `Listbox` | `role="listbox"` with one Tab stop and `aria-activedescendant` |
| `TimePicker` | `<input type="time">` with a `Listbox` for each of hours and minutes in a popover |
| `DateTimePicker` | `<input type="datetime-local">` with a `Calendar` and the same columns in a popover |
| `Checkbox`, `Switch`, `RadioGroup`, `Radio`, `Select` | native inputs, `<fieldset>`, `<select>` |
| `ToggleGroup`, `ToggleItem` | native radios, or checkboxes with `multiple` |
| `Stepper` | `<ol>` with `aria-current="step"`; finished steps are `<button>`s with `onStepChange` |
| `Timeline`, `TimelineItem` | a list with `<time>` |
| `CircularProgress` | `<progress>` drawn as an SVG ring |
| `Avatar`, `AvatarGroup` | an image named after the person, with a `status` or `badge`; a list of them |
| `QRCode` | one `<svg>`, made without a request |
| `TreeView`, `updateTreeItem()` | `role="tree"` with one Tab stop; rows from an `items` list, matched by `id` |
| `DescriptionList` | `<dl>` with your own `<div><dt><dd>` pairs |
| `Chip`, `ChipGroup` | `<span>` with a remove `<button>`, in a named group |
| `Combobox` | `<input role="combobox">` + `listbox` in a `popover="manual"`. Options with icons, second lines and groups, shared with `MultiSelect`, `Listbox` and `Select` |
| `Heading`, `Text`, `TextLink`, `Code`, `Kbd`, `CodeBlock` | `<h1>`–`<h6>`, `<p>`/`<span>`/`<div>`, `<a>`, `<code>`, nested `<kbd>`, `<pre>` |
| `Stack`, `Inline`, `Grid`, `Container`, `Card`, `Surface`, `AspectRatio`, `Divider` | flex, auto-fill grid, a centred column, `<article>`, `<hr>`; responsive props by container query |
| `breakpoints`, `viewport` | `sm` 40rem · `md` 48rem · `lg` 64rem · `xl` 80rem; `matchMedia` signals |
| `AppShell` (+ `Header`, `MenuButton`, `Sidebar`, `SidebarFooter`, `CollapseButton`, `Main`) | landmarks + skip link; the sidebar is a `popover="manual"` dialog on narrow screens |
| `NavBar` (+ `Brand`, `Links`, `Link`, `Menu`, `Actions`) | one `<nav>`: a row while it fits, a native popover behind a button when it doesn't |
| `NavigationMenu` | the same links and menus in a `<nav>` of their own |
| `ResizablePanels`, `ResizablePanel`, `ResizeHandle` | `role="separator"` with its value; drag, arrow keys, or − and + buttons |
| `VirtualList` | a list of the rows near the view, each with its position in the whole |
| `SideNav`, `SideNavItem`, `SideNavGroup` | `<nav>` list, `aria-current="page"` from the route, `<details>` groups |
| `PageHeader`, `Breadcrumbs`, `Pagination` | a level-1 `Heading` row; `<nav>` + `<ol>`; links or buttons with `aria-current` |
| `Toaster`, `toast()` | `popover="manual"` region + `ariaNotify` |

## Fallbacks

| Feature | Without it |
| --- | --- |
| Invoker commands | the trigger's click runs the command |
| Anchor positioning | fixed coordinates, flipped and clamped to the viewport |
| `focusgroup` | roles, roving `tabindex` and arrow keys |
| `interestfor` / `popover="hint"` | hover (after a delay) and keyboard focus open the hint |
| `<dialog closedby>` | press-and-release outside closes; `cancel` guards `closedby="none"` |
| `<input switch>` | `role="switch"` |
| `ariaNotify()` | a polite or assertive live region |
| Customizable `<select>` | the OS picker |

## Styling hooks

- Part classes: `.afw-ui-dialog`, `.afw-ui-menu-item`, `.afw-ui-tab`, …
- State: `[aria-expanded]`, `[aria-selected]`, `[aria-checked]`, `[aria-invalid]`,
  `[aria-busy]`, `:popover-open`, `[open]`, `data-variant`, `data-size`, `data-tone`,
  `data-placement`.
- `--afw-ui-offset`: the gap between a trigger and its overlay.

License: MIT
