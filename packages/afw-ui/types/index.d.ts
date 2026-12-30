// Types for @opentf/afw-ui. Every component also accepts the attributes of the element
// it renders (`aria-*`, `data-*`, `id`, `name`, …): they are forwarded with `...rest`.

type Child = unknown;
type Attrs = Record<string, unknown>;
type Component<P> = (props: P & Attrs) => Node;
/** Your own classes for the parts inside a component. `class` is for the component itself. */
type Classes<Part extends string> = { classes?: Partial<Record<Part, string>> };
type Placement =
  | "bottom-start" | "bottom" | "bottom-end"
  | "top-start" | "top" | "top-end"
  | "right-start" | "right" | "left-start" | "left";

/** What something means. A colour in the default theme, so say it in words too. */
export type Tone = "neutral" | "accent" | "info" | "success" | "warning" | "danger";

export const Button: Component<Classes<"spinner"> & {
  /** How loud it is. "primary", "secondary" and "danger" are a filled accent, an outline and a filled danger. */
  variant?: "filled" | "soft" | "outline" | "ghost" | "link" | "primary" | "secondary" | "danger" | (string & {});
  tone?: Tone;
  /** Renders a link with the button's look. */
  href?: string;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  /** "pill" has round ends. */
  shape?: "pill" | (string & {});
  type?: "button" | "submit" | "reset";
  /** Busy: `aria-busy`, still focusable, clicks ignored. */
  loading?: boolean;
  children?: Child;
}>;
/** A square button with only an icon; `label` is its name. Takes everything `Button` does. */
export const IconButton: Component<Classes<"spinner"> & {
  label: string;
  variant?: "filled" | "soft" | "outline" | "ghost" | (string & {});
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  /** "pill" makes it a circle. */
  shape?: "pill" | (string & {});
  type?: "button" | "submit" | "reset";
  href?: string;
  disabled?: boolean;
  loading?: boolean;
  children?: Child;
}>;
export const VisuallyHidden: Component<{ children?: Child }>;
/** Actions that stay at the bottom of the window. */
export const ActionBar: Component<Classes<"start" | "actions"> & {
  /** Names the group. */
  label: string;
  /** What the actions are about: "3 selected". */
  start?: Child;
  /** Default true. */
  open?: boolean;
  /** Over the page and centred, for a bar that comes and goes. */
  floating?: boolean;
  children?: Child;
}>;

export const Dialog: Component<{
  open?: boolean;
  defaultOpen?: boolean;
  /** `returnValue` is the closing button's `value` ("" when dismissed). */
  onOpenChange?: (open: boolean, returnValue: string) => void;
  children?: Child;
}>;
/** Button's look, for the buttons that open and close things. Without any of these they are plain. */
interface ButtonLook {
  variant?: "filled" | "soft" | "outline" | "ghost" | "link" | (string & {});
  tone?: Tone;
  size?: "sm" | "md" | "lg";
}
export const DialogTrigger: Component<ButtonLook & { children?: Child }>;
interface DialogCloseButton {
  /** The × in the corner. On, except for a question (`role="alertdialog"` or `closedby="none"`). */
  closeButton?: boolean;
  /** Its name for screen readers. Default "Close". */
  closeLabel?: string;
}
export const DialogContent: Component<Classes<"close"> & DialogCloseButton & {
  /** How it may be dismissed: "any" adds click outside; "none" only by its buttons. */
  closedby?: "any" | "closerequest" | "none";
  /** How wide it is. "full" fills the window. Default "md". */
  size?: "sm" | "md" | "lg" | "full";
  children?: Child;
}>;
/** In a `Dialog`, in place of `DialogContent`: a modal panel along one edge. */
export const DrawerContent: Component<Classes<"close"> & DialogCloseButton & {
  side?: "start" | "end" | "top" | "bottom";
  /** Default "any": a press outside closes it too. */
  closedby?: "any" | "closerequest" | "none";
  /** A finger can push it back to its edge. Default true; never with `closedby="none"`. */
  swipeToClose?: boolean;
  children?: Child;
}>;
export const DialogTitle: Component<{ children?: Child }>;
export const DialogDescription: Component<{ children?: Child }>;
export const DialogClose: Component<ButtonLook & { value?: string; children?: Child }>;

export const Popover: Component<{
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: Child;
}>;
export const PopoverTrigger: Component<ButtonLook & { children?: Child }>;
export const PopoverContent: Component<Classes<"arrow" | "body"> & { placement?: Placement; mode?: "auto" | "manual"; /** Points at the trigger. */ arrow?: boolean; children?: Child }>;
export const PopoverClose: Component<ButtonLook & { children?: Child }>;

export const Tooltip: Component<Classes<"anchor" | "arrow"> & {
  content: Child;
  placement?: Placement;
  /** Hover delay in ms before it opens (fallback path; native uses `interest-delay`). */
  delay?: number;
  /** Points at the trigger. */
  arrow?: boolean;
  children?: Child;
}>;

/** Buttons drawn as one, named by `label`. */
export const ButtonGroup: Component<{ label: string; children?: Child }>;
/** An action, and beside it a menu of others like it. */
export const SplitButton: Component<
  Classes<"root" | "arrow" | "spinner" | "popup"> & ButtonLook & {
    /** The `MenuItem`s. */
    menu: Child;
    /** Names the menu's button, such as "More ways to save". */
    menuLabel?: string;
    placement?: Placement;
    disabled?: boolean;
    loading?: boolean;
    /** Runs for the button, not for the menu's items. */
    onSelect?: (event: Event) => void;
    children?: Child;
  }
>;

export const Menu: Component<{ children?: Child }>;
export const MenuTrigger: Component<ButtonLook & { children?: Child }>;
export const MenuContent: Component<Classes<"popup"> & { placement?: Placement; children?: Child }>;
export const MenuItem: Component<Classes<"icon" | "text" | "label" | "description" | "shortcut"> & {
  /** A destination: renders a link that still opens in a new tab and works without script. */
  href?: string;
  disabled?: boolean;
  /** "danger" for a destructive command. */
  tone?: "danger";
  /** An icon before the name. */
  icon?: Child;
  /** A quieter second line. */
  description?: string;
  /** Shown at the end, such as "Ctrl+S". Listen for the keys yourself. */
  shortcut?: string;
  /** Runs on activation; call `event.preventDefault()` to keep the menu open. */
  onSelect?: (event: Event) => void;
  children?: Child;
}>;
export const MenuCheckboxItem: Component<Classes<"icon" | "text" | "label" | "description" | "shortcut"> & {
  checked?: boolean;
  disabled?: boolean;
  /** An icon before the name. */
  icon?: Child;
  /** A quieter second line. */
  description?: string;
  /** Shown at the end, such as "Ctrl+S". Listen for the keys yourself. */
  shortcut?: string;
  onCheckedChange?: (checked: boolean) => void;
  children?: Child;
}>;
/** Items under a title. */
export const MenuGroup: Component<Classes<"heading"> & { label: string; children?: Child }>;
export const MenuRadioGroup: Component<Classes<"heading"> & { label: string; value?: string; onValueChange?: (value: string) => void; children?: Child }>;
export const MenuRadioItem: Component<Classes<"icon" | "text" | "label" | "description" | "shortcut"> & {
  value: string;
  disabled?: boolean;
  /** An icon before the name. */
  icon?: Child;
  /** A quieter second line. */
  description?: string;
  /** Shown at the end, such as "Ctrl+S". Listen for the keys yourself. */
  shortcut?: string;
  children?: Child;
}>;
export const MenuSeparator: Component<{}>;
/** A menu inside a menu: wraps a `MenuSubTrigger` and its `MenuContent`. */
export const MenuSub: Component<{ children?: Child }>;
export const MenuSubTrigger: Component<Classes<"icon" | "text" | "label" | "description"> & {
  disabled?: boolean;
  /** An icon before the name. */
  icon?: Child;
  /** A quieter second line. */
  description?: string;
  children?: Child;
}>;

/** `Menu`s in a row that are one widget: File, Edit, View. */
export const Menubar: Component<{ label: string; children?: Child }>;

/** The menu of a thing, on a right click, a long press or the menu key: wraps a `ContextMenuTrigger` and a `MenuContent`. */
export const ContextMenu: Component<{ /** Names the menu. Default "Actions". */ label?: string; children?: Child }>;
export const ContextMenuTrigger: Component<{ children?: Child }>;

export const Tabs: Component<{
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** "automatic": selection follows focus. "manual": Enter/Space select. */
  activation?: "automatic" | "manual";
  variant?: "line" | "segmented" | (string & {});
  /** "vertical": a column of tabs beside the panels. */
  orientation?: "horizontal" | "vertical";
  children?: Child;
}>;
export const TabList: Component<{ children?: Child }>;
export const Tab: Component<Classes<"icon" | "count"> & {
  value: string;
  disabled?: boolean;
  icon?: Child;
  /** Shown after the name, such as how many are in it. */
  count?: number | string;
  children?: Child;
}>;
export const TabPanel: Component<{ value: string; children?: Child }>;

export const Accordion: Component<{ type?: "single" | "multiple"; variant?: "line" | "boxed" | (string & {}); children?: Child }>;
export const AccordionItem: Component<Classes<"summary" | "content"> & { summary: Child; open?: boolean; onOpenChange?: (open: boolean) => void; children?: Child }>;

/** A part of the page that a button shows and hides. */
export const Collapsible: Component<{ open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; disabled?: boolean; children?: Child }>;
export const CollapsibleTrigger: Component<ButtonLook & { children?: Child }>;
export const CollapsibleContent: Component<{ children?: Child }>;

/** A label, a description and an error for one control. Leave out `label` for a control that has its own. */
export const Field: Component<Classes<"label" | "description" | "error"> & { label?: Child; description?: Child; error?: Child; required?: boolean; children?: Child }>;
type ControlVariant = "outline" | "filled" | (string & {});
/** A one-time code: one input, drawn as boxes. */
export const OtpField: Component<Classes<"root" | "boxes" | "box"> & {
  value?: string;
  /** How many characters. Default 6. */
  length?: number;
  /** Allow A–Z as well as digits. */
  letters?: boolean;
  onValueChange?: (value: string) => void;
  /** The last character is in. */
  onComplete?: (value: string) => void;
}>;
interface Counted {
  /**
   * How much is written: "120 / 200". `true` takes the limit from `maxlength`, where the browser
   * stops. A number is a limit that people can go over: the count says by how much.
   */
  count?: boolean | number;
}
export const TextField: Component<Classes<"count"> & Counted & { value?: string; type?: string; variant?: ControlVariant; onValueChange?: (value: string) => void }>;
/** A field to search with: an icon, a clear button, and `onSearch` when the typing stops. */
export const SearchField: Component<Classes<"root" | "affix" | "mark" | "icon" | "spinner" | "clear" | "count"> & {
  value?: string;
  variant?: ControlVariant;
  /** On every key press. */
  onValueChange?: (value: string) => void;
  /** `delay` ms after the last key press; at once on Enter and when it is cleared. */
  onSearch?: (value: string) => void;
  /** Default 300. */
  delay?: number;
  /** A spinner in place of the icon. */
  loading?: boolean;
}>;
/** Copies a text, and says that it did. An icon, or an icon and its label. */
export const CopyButton: Component<Classes<"root" | "icon" | "tip"> & {
  text: string | (() => string);
  /** Its name. Say what is copied. Default "Copy". */
  label?: string;
  /** Show the label beside the icon. */
  showLabel?: boolean;
  /** Default "Copied". */
  copiedLabel?: string;
  /** Default "Couldn't copy". */
  failedLabel?: string;
  /** Default "ghost". */
  variant?: "filled" | "soft" | "outline" | "ghost" | (string & {});
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  shape?: "pill" | (string & {});
  disabled?: boolean;
}>;
/** A unit, icon, button or small `Select` (a country) inside a control's frame. Text is read with the control. */
export const InputGroup: Component<Classes<"affix"> & { start?: Child; end?: Child; children?: Child }>;
/** A password with a button that shows it. */
export const PasswordField: Component<Classes<"affix" | "toggle" | "slash" | "count"> & {
  value?: string;
  variant?: ControlVariant;
  onValueChange?: (value: string) => void;
  showLabel?: string;
  hideLabel?: string;
}>;
/** Text of a fixed form, whose punctuation is written for the person. */
export const MaskField: Component<{
  /** `9` a digit, `a` a letter, `*` either; `\\` before one makes it plain: "(999) 999-9999". */
  mask: string;
  /** The text as shown, or only what is typed. */
  value?: string;
  defaultValue?: string;
  type?: string;
  variant?: ControlVariant;
  uppercase?: boolean;
  /** `typed` is the value without the mask's characters. */
  onValueChange?: (value: string, typed: string) => void;
  /** The last character is in. */
  onComplete?: (value: string, typed: string) => void;
}>;
/** A score in stars, to give or, with `readonly`, to show. */
export const Rating: Component<Classes<"root" | "stars" | "row" | "star"> & {
  /** 0 is none given. */
  value?: number;
  defaultValue?: number;
  /** How many stars. Default 5. */
  max?: number;
  /** Default 1; 0.5 allows halves. */
  step?: number;
  readonly?: boolean;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  /** Names it. Leave it out inside a `Field`. */
  label?: string;
  /** What screen readers say. Default "4 out of 5". */
  valueText?: (value: number, max: number) => string;
  /** Drawn in place of the star: an `<svg>` in `currentColor`, 1em wide. */
  icon?: () => Child;
  onValueChange?: (value: number) => void;
}>;
/** A quantity, typed or stepped. `onValueChange` gets `null` while there is no number. */
export const NumberField: Component<Classes<"root" | "affix" | "steps"> & {
  value?: number | null;
  min?: number;
  max?: number;
  /** Default 1. `"any"` takes any number. */
  step?: number | "any";
  disabled?: boolean;
  readonly?: boolean;
  variant?: ControlVariant;
  /** A unit or icon in the frame, as in `InputGroup`. */
  start?: Child;
  end?: Child;
  decreaseLabel?: string;
  increaseLabel?: string;
  onValueChange?: (value: number | null) => void;
}>;
/** A value picked from a range. */
export const Slider: Component<Classes<"root" | "value"> & {
  value?: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  /** The text beside it, also read by screen readers. */
  format?: (value: number) => string;
  showValue?: boolean;
  /** All along a drag. */
  onValueChange?: (value: number) => void;
  /** Once, when a drag or key press ends. */
  onValueCommit?: (value: number) => void;
}>;
/** A low and a high value on one track. */
export const RangeSlider: Component<Classes<"pair" | "rail" | "input" | "value"> & {
  /** `[low, high]`. The whole range without one. */
  value?: [number, number] | null;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  /** Form names of the two values. */
  startName?: string;
  endName?: string;
  /** For the text beside it, also read by screen readers. */
  format?: (value: number) => string;
  showValue?: boolean;
  /** What the thumbs are called: "Minimum" and "Maximum". */
  labels?: { start?: string; end?: string };
  /** All along a drag. */
  onValueChange?: (value: [number, number]) => void;
  /** Once, when a drag or key press ends. */
  onValueCommit?: (value: [number, number]) => void;
}>;
export const Textarea: Component<Classes<"count"> & Counted & { value?: string; variant?: ControlVariant; onValueChange?: (value: string) => void }>;
export const Checkbox: Component<Classes<"root" | "icon" | "label" | "description"> & {
  checked?: boolean;
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** A second line, read after the name. */
  description?: Child;
  icon?: Child;
  /** "card" frames it. A group's variant is the default. */
  variant?: "card" | (string & {});
  children?: Child;
}>;
interface ToggleGroupProps {
  /** Names the group. Leave it out inside a `Field`. */
  label?: string;
  name?: string;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  children?: Child;
}
/** Buttons that stay pressed: one of them, or several with `multiple`. */
export const ToggleGroup: Component<
  ToggleGroupProps &
    (
      | { multiple?: false; value?: string; onValueChange?: (value: string) => void }
      | { multiple: true; value?: string[]; onValueChange?: (value: string[]) => void }
    )
>;
export const ToggleItem: Component<Classes<"root" | "face"> & {
  value: string;
  /** Names an item that is only an icon. */
  label?: string;
  disabled?: boolean;
  children?: Child;
}>;
/** Several `Checkbox value="…"` under one label. `value` lists the chosen values. */
export const CheckboxGroup: Component<Classes<"label" | "description" | "error"> & {
  label: Child;
  name?: string;
  value?: string[];
  description?: Child;
  error?: Child;
  /** "card" frames each choice. */
  variant?: "card" | (string & {});
  /** At most this many side by side; fewer where there is no room. Default 1. */
  columns?: number;
  onValueChange?: (value: string[]) => void;
  children?: Child;
}>;
export const Switch: Component<Classes<"root" | "icon" | "label"> & {
  checked?: boolean;
  size?: "md" | "lg";
  /** Visible state words inside the track (default "On" / "Off"); translate them here, or `""` for none. */
  onLabel?: string;
  offLabel?: string;
  /** Drawn on the thumb while on, 1em wide. */
  onIcon?: Child;
  offIcon?: Child;
  onCheckedChange?: (checked: boolean) => void;
  children?: Child;
}>;
export const RadioGroup: Component<Classes<"label" | "description" | "error"> & {
  label: Child;
  name?: string;
  value?: string;
  description?: Child;
  error?: Child;
  /** "card" frames each choice. */
  variant?: "card" | (string & {});
  /** At most this many side by side; fewer where there is no room. Default 1. */
  columns?: number;
  onValueChange?: (value: string) => void;
  children?: Child;
}>;
export const Radio: Component<Classes<"root" | "icon" | "label" | "description"> & {
  value: string;
  /** A second line, read after the name. */
  description?: Child;
  icon?: Child;
  children?: Child;
}>;
export const Select: Component<Classes<"body" | "icon" | "text" | "label" | "description"> & {
  /** The options, instead of `<option>`s as children. Icons and descriptions show where the browser can draw them. */
  options?: ListOption[];
  /** Shown until one is chosen. */
  placeholder?: string;
  value?: string | null;
  variant?: ControlVariant;
  onValueChange?: (value: string) => void;
  children?: Child;
}>;

/** An option of `Combobox`, `MultiSelect`, `Listbox` and `Select`. */
export type ListOption =
  | string
  | {
      value: string;
      label?: string;
      /** A quieter second line. Typing in a Combobox or MultiSelect finds it too. */
      description?: string;
      /** Draws the icon: a function, as an option can show in more than one place. */
      icon?: () => Child;
      /** The title it is listed under. */
      group?: string;
      disabled?: boolean;
    };
export type ComboboxOption = ListOption;

export type Command = Exclude<ListOption, string> & {
  /** Shown at the end, such as "Ctrl+N". Listen for the keys yourself. */
  shortcut?: string;
  /** Goes there when chosen. */
  href?: string;
  onSelect?: (value: string, option: Command) => void;
};
/** The actions of an app behind one search field. */
export const CommandPalette: Component<Classes<"body" | "field" | "input" | "list" | "group" | "heading" | "option" | "shortcut" | "empty" | "icon" | "text" | "label" | "description"> & {
  options: (string | Command)[];
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Runs for every choice, after the palette closed. */
  onSelect?: (value: string, option: Command) => void;
  /** The letter that opens it with Ctrl, or ⌘ on a Mac. Default "k"; `false` for none. */
  hotkey?: string | false;
  /** Its name for screen readers. */
  label?: string;
  placeholder?: string;
  /** Filter `options` by the text. Default true. */
  filter?: boolean;
  loading?: boolean;
  /** Each change to the text, and "" when it opens. */
  onInputChange?: (text: string) => void;
  emptyText?: string;
  resultsText?: (count: number) => string;
}>;
export const Combobox: Component<Classes<"root" | "end" | "popup" | "list" | "group" | "heading" | "option" | "empty" | "icon" | "text" | "label" | "description" | "clear"> & {
  options: ComboboxOption[];
  value?: string;
  /** The initial value when uncontrolled. */
  defaultValue?: string;
  onValueChange?: (value: string | undefined) => void;
  /** Each change to the text (for server-side search with `filter={false}`). */
  onInputChange?: (text: string) => void;
  /** Filter `options` by the text (case-insensitive substring). Default true. */
  filter?: boolean;
  /** Keep text that matches no option, and report it as the value. */
  allowCustomValue?: boolean;
  /** Submit the chosen option's value under this name. */
  name?: string;
  placeholder?: string;
  /** A button that empties the field. */
  clearable?: boolean;
  /** Options are on their way: shows a spinner. */
  loading?: boolean;
  emptyText?: string;
  resultsText?: (count: number) => string;
}>;
interface ListboxProps {
  options: ComboboxOption[];
  /** Names the list. Leave it out inside a `Field`. */
  label?: string;
  name?: string;
  disabled?: boolean;
  /** Where the arrows start while nothing is chosen. */
  startAt?: string;
  /** What is in a row, instead of the label. No buttons or links. */
  renderOption?: (option: any) => Child;
}
/** A list to choose from that is always in sight. */
export const Listbox: Component<
  Classes<"group" | "heading" | "option" | "label" | "icon" | "text" | "description"> & ListboxProps &
    (
      | { multiple?: false; value?: string | null; defaultValue?: string; onValueChange?: (value: string) => void }
      | { multiple: true; value?: string[]; defaultValue?: string[]; onValueChange?: (value: string[]) => void }
    )
>;
export interface UploadStatus {
  /** 0–100, or `true` while it is unknown. */
  progress?: number | true;
  error?: string | null;
  done?: boolean;
}
export interface RejectedFile {
  file: File;
  reason: "type" | "size" | "count" | "folder";
}
/** Days are text, "2026-12-23". */
export interface DateRange {
  start: string | null;
  end: string | null;
}
export interface DateLabels {
  previous?: string;
  next?: string;
  month?: string;
  year?: string;
  choose?: string;
  chooseRange?: string;
  start?: string;
  end?: string;
  /** For a typed date that `isDateDisabled` blocks. */
  unavailable?: string;
}
interface DateLimits {
  min?: string;
  max?: string;
  /** Block days, such as weekends. */
  isDateDisabled?: (date: string) => boolean;
  /** For names and formats. Defaults to the router's. */
  locale?: string;
  /** 1 Monday … 7 Sunday. Defaults to the locale's. */
  firstDayOfWeek?: number;
  labels?: DateLabels;
}
interface DateFieldProps extends DateLimits {
  disabled?: boolean;
  readonly?: boolean;
  required?: boolean;
  variant?: "outline" | "filled";
}
/** A month to pick a day from, or with `range`, a range of days. */
export const Calendar: Component<
  Classes<"month" | "head" | "turn" | "title" | "select" | "grid" | "cell" | "day"> & DateLimits & {
    /** How many months to show side by side. */
    months?: number;
  } & (
      | { range?: false; value?: string | null; onValueChange?: (value: string) => void }
      | { range: true; value?: DateRange | null; onValueChange?: (value: DateRange) => void }
    )
>;
/** The browser's date input with a calendar beside it. */
export const DatePicker: Component<
  Classes<"root" | "inputs" | "button" | "popup" | "panel" | "month" | "head" | "turn" | "title" | "select" | "grid" | "cell" | "day"> & DateFieldProps & {
    value?: string | null;
    /** The initial date when uncontrolled. */
    defaultValue?: string | null;
    onValueChange?: (value: string | null) => void;
  }
>;
/** The texts of a time's columns. */
type ClockLabels = { hours?: string; minutes?: string; seconds?: string; period?: string; now?: string; done?: string };
/** The browser's date and time input, with a calendar and the time beside it. Values are text, "2026-12-23T14:30". */
export const DateTimePicker: Component<Classes<"root" | "inputs" | "button" | "popup" | "panel" | "times" | "list" | "month" | "head" | "turn" | "title" | "select" | "grid" | "cell" | "day" | "clock" | "columns" | "column" | "foot" | "action" | "group" | "heading" | "option" | "label" | "icon" | "text" | "description"> & {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** "2026-12-23T08:00". */
  min?: string;
  max?: string;
  /** The times on the list are from here on, each day. "08:00". */
  dayStart?: string;
  dayEnd?: string;
  /** One list with a time every so many minutes, in place of the columns. For slots to book. */
  interval?: number;
  /** Minutes between the rows of the minutes. Default 1. */
  minuteStep?: number;
  isDateDisabled?: (date: string) => boolean;
  isTimeDisabled?: (time: string, date: string) => boolean;
  disabled?: boolean;
  readonly?: boolean;
  required?: boolean;
  variant?: ControlVariant;
  locale?: string;
  firstDayOfWeek?: number;
  labels?: DateLabels & ClockLabels & { chooseTime?: string };
}>;
/** The browser's time input with its hours and minutes to pick beside it, or a list of times. Times are text, "14:30". */
export const TimePicker: Component<Classes<"root" | "inputs" | "button" | "popup" | "clock" | "columns" | "column" | "foot" | "action" | "list" | "group" | "heading" | "option" | "label" | "icon" | "text" | "description"> & {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  min?: string;
  /** Before `min`, it is on the next day. */
  max?: string;
  /** One list with a time every so many minutes, in place of the columns. For slots to book. */
  interval?: number;
  /** Minutes between the rows of the minutes. Default 1. */
  minuteStep?: number;
  /** A column for the seconds, and values such as "14:30:05". */
  seconds?: boolean;
  isTimeDisabled?: (time: string) => boolean;
  disabled?: boolean;
  readonly?: boolean;
  required?: boolean;
  variant?: ControlVariant;
  locale?: string;
  labels?: ClockLabels & { choose?: string; unavailable?: string };
}>;
export type DateRangePreset =
  | "today" | "yesterday" | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth" | "thisYear" | `last${number}Days`
  | { label: string; range: { start: string; end: string } | (() => { start: string; end: string }) };
/** Two date inputs that share a calendar. */
export const DateRangePicker: Component<
  Classes<"root" | "inputs" | "button" | "popup" | "panel" | "presets" | "preset" | "dash" | "month" | "head" | "turn" | "title" | "select" | "grid" | "cell" | "day"> & DateFieldProps & {
    value?: DateRange | null;
    defaultValue?: DateRange;
    onValueChange?: (value: DateRange) => void;
    /** Form names of the two dates. */
    startName?: string;
    endName?: string;
    /** Quick choices beside the calendar: a common set, or your own list. */
    presets?: boolean | DateRangePreset[];
  }
>;
/** Choose or drop files. Your app does the uploading and reports it with `status`. */
export const FileUpload: Component<Classes<"root" | "drop" | "icon" | "prompt" | "hint" | "rejected" | "error" | "files" | "file" | "info" | "name" | "meta" | "done" | "retry" | "remove" | "thumb"> & {
  value?: File[];
  onValueChange?: (files: File[]) => void;
  /** Files that didn't pass `accept`, `maxSize` or `maxFiles`. They are listed with the reason. */
  onReject?: (rejected: RejectedFile[]) => void;
  /** As on `<input type="file">`: "image/*,.pdf". */
  accept?: string;
  multiple?: boolean;
  /** In bytes. */
  maxSize?: number;
  maxFiles?: number;
  status?: (file: File) => UploadStatus | null | undefined;
  /** Adds a "Try again" button to a file with an error. */
  onRetry?: (file: File) => void;
  disabled?: boolean;
  labels?: {
    prompt?: (multiple: boolean) => string;
    drop?: string;
    limits?: (limits: { maxSize: string | null; maxFiles: number | null }) => string;
    files?: string;
    added?: (count: number) => string;
    removed?: (name: string) => string;
    remove?: (name: string) => string;
    uploading?: (name: string) => string;
    uploaded?: string;
    retry?: string;
    type?: string;
    size?: (maxSize: string) => string;
    count?: (maxFiles: number) => string;
    folder?: string;
  };
}>;
/** Several options from a list that filters as you type; the chosen ones show as tags. */
export const MultiSelect: Component<Classes<"root" | "box" | "tags" | "tag" | "tagIcon" | "tagLabel" | "tagRemove" | "end" | "popup" | "list" | "group" | "heading" | "option" | "empty" | "icon" | "text" | "label" | "description" | "clear"> & {
  options: ComboboxOption[];
  value?: string[];
  /** The initial values when uncontrolled. */
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  /** Each change to the text (for server-side search with `filter={false}`). */
  onInputChange?: (text: string) => void;
  filter?: boolean;
  /** Add typed text that matches no option, on Enter or on leaving. */
  allowCustomValue?: boolean;
  /** The most that can be chosen. */
  max?: number;
  /** Submit one entry per value under this name. */
  name?: string;
  placeholder?: string;
  variant?: ControlVariant;
  disabled?: boolean;
  /** A button that empties the field. */
  clearable?: boolean;
  /** Options are on their way: shows a spinner. */
  loading?: boolean;
  emptyText?: string;
  resultsText?: (count: number) => string;
  /** Read with the field: what is chosen. */
  selectedText?: (labels: string[]) => string;
  addedText?: (label: string) => string;
  removedText?: (label: string) => string;
  removeLabel?: (label: string) => string;
}>;

type Size = "sm" | "md" | "lg";
/** Work of unknown length. `label=""` hides it from screen readers, beside text that says it. */
export const Spinner: Component<{ label?: string; size?: Size; tone?: Tone }>;
/** Without a `value` it is indeterminate. `valueText` replaces the percentage. */
export const Progress: Component<Classes<"head" | "value" | "bar"> & {
  label: string;
  value?: number;
  max?: number;
  valueText?: string;
  hideLabel?: boolean;
  size?: Size;
  tone?: Tone;
}>;
/** The same in a ring. Without a `value` it turns. */
export const CircularProgress: Component<Classes<"native" | "svg" | "track" | "fill" | "middle"> & {
  /** Its name for screen readers; it isn't shown. */
  label: string;
  value?: number;
  max?: number;
  valueText?: string;
  /** Write the percentage in the middle, from size "md" up. */
  showValue?: boolean;
  size?: Size | "xl";
  tone?: Tone;
  /** In the middle, in place of the percentage. */
  children?: Child;
}>;
/** An amount in a known range; `low`, `high` and `optimum` pick the good, fair or poor look. */
export const Meter: Component<Classes<"head" | "value" | "bar"> & {
  label: string;
  value?: number;
  min?: number;
  max?: number;
  low?: number;
  high?: number;
  optimum?: number;
  valueText?: string;
  hideLabel?: boolean;
  size?: Size;
}>;
export const Skeleton: Component<Classes<"part"> & {
  shape?: "text" | "block" | "circle";
  /** Rows of text; the last is shorter. */
  lines?: number;
  width?: string | number;
  height?: string | number;
}>;
export const Badge: Component<{
  tone?: Tone;
  variant?: "soft" | "filled" | "outline" | (string & {});
  size?: "sm" | "md";
  dot?: boolean;
  children?: Child;
}>;
/** Something the user added and can take away, such as a filter. */
export const Chip: Component<Classes<"start" | "label" | "remove"> & {
  tone?: Tone;
  variant?: "soft" | "filled" | "outline" | (string & {});
  size?: "sm" | "md";
  /** Before the label: an icon or an `Avatar`. */
  start?: Child;
  /** Adds the remove button. Take the chip out of your state here. */
  onRemove?: () => unknown;
  /** Read before the chip's own label. Default "Remove". */
  removeLabel?: string;
  disabled?: boolean;
  children?: Child;
}>;
/** Chips under one name. Keeps keyboard focus when one is removed. */
export const ChipGroup: Component<{ label: string; children?: Child }>;
export const Alert: Component<Classes<"busy" | "spinner" | "icon" | "body" | "title" | "message" | "actions" | "close"> & {
  tone?: Tone;
  variant?: "soft" | "filled" | "outline" | (string & {});
  /** A spinner in place of the sign, for something under way. */
  loading?: boolean;
  title?: Child;
  /** Buttons under the message. */
  actions?: Child;
  /** Adds a close button. */
  onDismiss?: (event: Event) => void;
  dismissLabel?: string;
  children?: Child;
}>;
export const EmptyState: Component<Classes<"icon" | "description" | "actions"> & {
  title: Child;
  description?: Child;
  icon?: Child;
  /** Heading level, default 3. */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  children?: Child;
}>;
/** A picture, or the initials of `name` without one. */
export const Avatar: Component<Classes<"frame" | "status" | "badge" | "image" | "initials"> & {
  name: string;
  src?: string;
  size?: "xs" | Size | "xl";
  shape?: "circle" | "square";
  tone?: Tone;
  /** Hidden from screen readers, for one beside the name in text. */
  decorative?: boolean;
  /** A mark on its edge, which its name says too. */
  status?: AvatarStatus;
  /** On its corner: a count, or your own `Badge`, flag or icon. */
  badge?: Child;
}>;
export type AvatarStatus = "online" | "away" | "busy" | "offline";
/** A few people together, and how many more there are. */
export const AvatarGroup: Component<Classes<"avatar" | "more" | "frame" | "status" | "badge" | "image" | "initials"> & {
  items: { id?: string | number; name: string; src?: string; tone?: Tone; status?: AvatarStatus }[];
  /** How many to show. Default 4. */
  max?: number;
  /** The count, when `items` holds only the first of them. */
  total?: number;
  label?: string;
  size?: "xs" | Size | "xl";
  shape?: "circle" | "square";
}>;
/** What happened, in order. */
/** A part of a long form: a `<fieldset>` named by its title. */
export const FormSection: Component<Classes<"root" | "legend" | "title" | "description" | "fields"> & {
  title: Child;
  description?: Child;
  /** The title's heading level. Default 2. */
  level?: number;
  /** "aside" (default) puts the fields beside the title where there is room, "stacked" always under it. */
  layout?: "aside" | "stacked";
  /** Turns off every control in it. */
  disabled?: boolean;
  children?: Child;
}>;
type FormProblems = { [name: string]: unknown };
/** What to fix in a form, each a link to its field. Takes the focus after a refused submit. */
export const FormErrors: Component<Classes<"title" | "list" | "item" | "link" | "label"> & {
  /** The form of `createForm()` in @opentf/afw-form. */
  form?: { readonly errors: object; readonly formError?: unknown; readonly isSubmitting: boolean };
  /** Without one: messages by the `name` of the field; "" is the whole form. */
  errors?: FormProblems | null;
  /** Default "2 things to fix". */
  title?: Child;
  level?: number;
}>;
/** Rows with a picture, a title, a second line and actions. */
export const List: Component<{
  label?: string;
  /** "lines" between the rows (default), "outlined" with a frame, or "plain". */
  variant?: "lines" | "outlined" | "plain" | (string & {});
  children?: Child;
}>;
export const ListItem: Component<Classes<"icon" | "body" | "title" | "description" | "meta" | "actions"> & {
  title: Child;
  description?: Child;
  /** An icon or an Avatar; not read by screen readers. */
  icon?: Child;
  /** Short text at the end: a time, a role. */
  meta?: Child;
  /** Buttons at the end, apart from the row's own link. */
  actions?: Child;
  /** Makes the row a link. */
  href?: string;
  /** Makes the row a button. */
  onSelect?: (event: MouseEvent) => void;
  children?: Child;
}>;
/** A number, what it is, and how it changed. */
export const Stat: Component<Classes<"label" | "icon" | "value" | "foot" | "change" | "arrow" | "description"> & {
  label: Child;
  value: Child;
  icon?: Child;
  /** How much it changed: "12%". */
  change?: Child;
  trend?: "up" | "down" | "flat";
  /** Default: up is "success", down "danger". */
  tone?: Tone;
  description?: Child;
  size?: "sm" | "md" | "lg";
}>;
export const Timeline: Component<{ label?: string; children?: Child }>;
export const TimelineItem: Component<Classes<"marker" | "body" | "head" | "title" | "time" | "content"> & {
  title: Child;
  time?: Child;
  /** The time for machines: "2026-12-29T14:05". */
  datetime?: string;
  tone?: Tone;
  /** In place of the dot. */
  icon?: Child;
  children?: Child;
}>;
/** A link or a text for a phone's camera, as an SVG. */
export const QRCode: Component<{
  value: string;
  /** Say what it opens. Default "QR code". */
  label?: string;
  /** Its width; a number is pixels. Default 160. */
  size?: number | string;
  /** How much of it may be damaged or covered: 7, 15, 25 or 30%. Default "M", with a logo "H". */
  level?: "L" | "M" | "Q" | "H";
  /** The address of a picture for the middle, best a square one. */
  logo?: string;
}>;
/** The look of a table's header. For other colors set `--afw-ui-table-head` and `--afw-ui-table-head-ink`. */
type TableHead = "dark" | "accent" | "subtle" | (string & {});
/** Native table rows as children; `data-align="end"` on a cell for numbers. */
export const Table: Component<Classes<"region" | "caption"> & {
  caption: Child;
  hideCaption?: boolean;
  variant?: "line" | "striped" | "grid" | (string & {});
  head?: TableHead;
  /** Scrolls under a header that stays. */
  maxHeight?: string | number;
  /** Marks it busy (`aria-busy`). */
  loading?: boolean;
  /** Fixes the columns to their `<col>` widths, in a table at least this wide (px). */
  fixedWidth?: number;
  children?: Child;
}>;

export type DataTableSort = { key: string; direction: "ascending" | "descending" };
export type DataTableColumn<Row = any> = {
  key: string;
  label: string;
  /** How the value sorts. "number" also aligns the column at the end. */
  type?: "text" | "number" | "date";
  align?: "start" | "center" | "end";
  sortable?: boolean;
  /** The value to show and sort by. Default: `row[key]`. */
  value?: (row: Row) => unknown;
  /** What to show in place of the value. It still sorts by the value. */
  cell?: (row: Row) => Child;
  /** The starting width in px. Default: by its content. */
  width?: number;
  /** The narrowest it resizes to, in px. Default 64. */
  minWidth?: number;
  /** `false` keeps it out of the column menu. The first column is never in it. */
  hideable?: boolean;
  /** `false` keeps this column's width. */
  resizable?: boolean;
};
/** Rows of data with sortable columns and row selection. The first column names its row. */
export const DataTable: Component<Classes<"bar" | "selection" | "actions" | "columns" | "select" | "sort" | "label" | "sortIcon" | "resize" | "steps" | "empty" | "region" | "caption" | "header" | "row" | "cell"> & {
  caption: Child;
  hideCaption?: boolean;
  columns: DataTableColumn[];
  rows?: any[];
  /** The field, or a function, that identifies a row. Default "id". */
  rowKey?: string | ((row: any) => string | number);
  /** The table sorts its own rows, starting from this. */
  defaultSort?: DataTableSort;
  /** The order the rows are already in: with this or `onSortChange`, the table doesn't sort. */
  sort?: DataTableSort | null;
  onSortChange?: (sort: DataTableSort) => void;
  selectable?: boolean;
  /** The keys of the selected rows, on this page or not. */
  selected?: Array<string | number>;
  onSelectedChange?: (keys: Array<string | number>) => void;
  /** Placeholders while there are no rows; rows already shown stay. */
  loading?: boolean;
  loadingRows?: number;
  empty?: Child;
  /** A message in place of the rows. */
  error?: Child;
  /** Adds a "Try again" button to the error. */
  onRetry?: () => void;
  /** Buttons for the selected rows, in a bar above the table. */
  actions?: (keys: Array<string | number>) => Child;
  /** A button above the table that shows and hides columns. */
  columnMenu?: boolean;
  hiddenColumns?: string[];
  onHiddenColumnsChange?: (keys: string[]) => void;
  /** Columns can be resized. Default true. */
  resizable?: boolean;
  /** After a resize, with the column's new width in px. */
  onColumnResize?: (key: string, width: number) => void;
  /** Draw only the rows near what is in view, for thousands of them. Scrolls inside `maxHeight` (default 28rem). */
  virtual?: boolean;
  labels?: {
    resize?: (column: string) => string;
    selected?: (count: number) => string;
    clear?: string;
    columns?: string;
    retry?: string;
    width?: (pixels: number) => string;
    narrower?: string;
    wider?: string;
    selectAll?: string;
    selectRow?: (name: unknown) => string;
    sorted?: (column: string, direction: "ascending" | "descending") => string;
    loading?: string;
    empty?: string;
  };
  variant?: "line" | "striped" | "grid" | (string & {});
  head?: TableHead;
  maxHeight?: string | number;
}>;

type TextSize = "xs" | "sm" | "md" | "lg";
/** `level` is the element (h1–h6); `size` only the look (default: by level, h1 → 2xl … h6 → xs). */
export const Heading: Component<{
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  size?: TextSize | "xl" | "2xl" | "3xl" | "display";
  children?: Child;
}>;
export const Text: Component<{
  as?: "p" | "span" | "div";
  size?: TextSize;
  tone?: "muted" | "danger" | "success" | "warning";
  weight?: "regular" | "medium" | "semibold" | "bold";
  /** One line with an ellipsis (visual only: the full text stays in the DOM). */
  truncate?: boolean;
  /** At most this many lines, then an ellipsis. */
  lines?: number;
  children?: Child;
}>;
/** An app path ("/…") follows the locale and navigates on the client. */
export const TextLink: Component<{ href: string; external?: boolean; newTabLabel?: string; children?: Child }>;
export const Code: Component<{ children?: Child }>;
/** `keys={["Ctrl", "K"]}`: one <kbd> per key, joined by `separator`; otherwise `children`. */
export const Kbd: Component<Classes<"step" | "separator" | "key"> & { keys?: string[]; separator?: string; children?: Child }>;
export const CodeBlock: Component<{ label?: string; language?: string; children?: Child }>;

type Space = "xs" | "sm" | "md" | "lg" | "xl";
export type Breakpoint = "sm" | "md" | "lg" | "xl";
/**
 * One value, or one per breakpoint: `{ base: "sm", md: "lg" }`. A breakpoint is the width
 * of the space the component sits in (the nearest AppShellMain, Container or Card).
 */
export type Responsive<T> = T | ({ base?: T } & { [B in Breakpoint]?: T });
/** Breakpoint min-widths: sm 40rem, md 48rem, lg 64rem, xl 80rem. */
export const breakpoints: Readonly<Record<Breakpoint, string>>;
/** The window against the breakpoints, reactive; `false` on the server. */
export const viewport: { atLeast(name: Breakpoint): boolean; below(name: Breakpoint): boolean };

export const Stack: Component<{
  gap?: Responsive<Space>;
  align?: Responsive<"start" | "center" | "end">;
  direction?: Responsive<"column" | "row">;
  children?: Child;
}>;
export const Inline: Component<{
  gap?: Responsive<Space>;
  align?: Responsive<"start" | "center" | "end" | "baseline">;
  justify?: Responsive<"start" | "center" | "end" | "between">;
  wrap?: boolean;
  children?: Child;
}>;
/**
 * As many columns as fit at `min` wide (a CSS length), down to one; or `columns` equal
 * columns from the breakpoint given.
 */
export const Grid: Component<{ min?: string; gap?: Responsive<Space>; columns?: Responsive<number>; children?: Child }>;
export interface TreeItem {
  /** Unique in the whole tree, and the same for as long as the item lives. */
  id: string;
  label?: Child;
  /** Makes it a folder, also when empty. */
  children?: TreeItem[];
  /** A folder whose `children` are not loaded yet. */
  hasChildren?: boolean;
  disabled?: boolean;
  [key: string]: any;
}
interface TreeViewProps {
  items: TreeItem[];
  /** Names the tree. */
  label?: string;
  /** Ids of the open folders. Leave it out and the tree keeps them itself. */
  expanded?: string[];
  /** Draw a line down from each open folder. */
  lines?: boolean;
  defaultExpanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  /** Runs when a folder with `hasChildren` opens. Put its `children` in your data. */
  loadChildren?: (item: any) => Promise<unknown>;
  /** What is in a row, instead of the label. No buttons or links. */
  renderItem?: (item: any, state: { open: boolean; level: number }) => Child;
}
/** Things inside things. To change it change `items`, with `reactive()` or `updateTreeItem()`. */
export const TreeView: Component<
  Classes<"row" | "arrow" | "box" | "label" | "retry"> & TreeViewProps &
    (
      | { multiple?: false; selected?: string | null; defaultSelected?: string; onSelectedChange?: (id: string) => void }
      | { multiple: true; /** Ticked leaves; a folder's id stands for all in it. */ selected?: string[]; defaultSelected?: string[]; onSelectedChange?: (ids: string[]) => void }
    )
>;
/**
 * The items with one changed, found by its id at any depth. `patch` is its new values, or a
 * function from the item to them; `null` removes it.
 */
export function updateTreeItem<T extends TreeItem>(items: T[], id: string, patch: Partial<T> | ((item: T) => Partial<T>) | null): T[];
/** Labels and values: `<div><dt>…</dt><dd>…</dd></div>` for each pair. */
export const DescriptionList: Component<{
  /** "inline" (default): the value beside its label, below it where there is no room. "stacked": always below. */
  layout?: "inline" | "stacked";
  /** Stack the pairs in this many columns, or a count per breakpoint. */
  columns?: Responsive<number>;
  /** How wide the labels are, a CSS length. Default "9rem". */
  labelWidth?: string;
  /** "end" pushes the values to the far edge. */
  align?: "start" | "end";
  variant?: "plain" | "line" | (string & {});
  children?: Child;
}>;
/** A centred column capped at `size`, with notch-safe side padding; a measuring region. */
export const Container: Component<{ size?: Breakpoint | "full"; children?: Child }>;
export const Card: Component<{ variant?: "outline" | "raised" | "filled" | "plain" | (string & {}); children?: Child }>;
/** A plain panel. */
export const Surface: Component<{
  /** How it lies on the page. Default "base". */
  level?: "base" | "raised" | "sunken" | "accent" | (string & {});
  /** Default "md". */
  padding?: "none" | Space;
  border?: boolean;
  children?: Child;
}>;
/** A box that keeps its proportions; what is directly inside fills it. */
export const AspectRatio: Component<{ /** A number or "16 / 9" (the default). */ ratio?: number | string; fit?: "cover" | "contain"; children?: Child }>;
export const Divider: Component<{ /** "vertical" stands between things in a row. */ orientation?: "horizontal" | "vertical" }>;

export const AppShell: Component<Classes<"skipLink"> & {
  /** Below this width — a breakpoint name or a CSS length — the sidebar is a drawer. Default "lg". */
  drawerBelow?: Breakpoint | (string & {});
  /** Whether the sidebar is a strip of icons (wide layout only). Pair with `onCollapsedChange`. */
  collapsed?: boolean;
  /** Start collapsed, and let the shell keep track. */
  defaultCollapsed?: boolean;
  /** The sidebar was collapsed or expanded. Save it, in a cookie for the server to read. */
  onCollapsedChange?: (collapsed: boolean) => void;
  skipLabel?: string;
  children?: Child;
}>;
export const AppShellHeader: Component<{ children?: Child }>;
export const AppShellMenuButton: Component<Classes<"icon"> & { label?: string }>;
export const AppShellSidebar: Component<Classes<"tooltip"> & { label?: string; children?: Child }>;
/** Stays at the bottom of the sidebar while the navigation scrolls. */
export const AppShellSidebarFooter: Component<{ children?: Child }>;
/** Collapses the sidebar to its icons and back. Not shown while the sidebar is a drawer. */
export const AppShellCollapseButton: Component<Classes<"icon" | "arrow" | "text"> & { collapseLabel?: string; expandLabel?: string }>;
export const AppShellMain: Component<{ children?: Child }>;

/**
 * The bar at the top of a site. Its links are a row while they fit on one line, and behind a
 * "Menu" button when they don't.
 */
export const NavBar: Component<Classes<"row"> & { /** Stay at the top of the window while the page scrolls. */ sticky?: boolean; children?: Child }>;
export const NavBarBrand: Component<{ /** Default "/". */ href?: string; children?: Child }>;
export const NavBarLinks: Component<Classes<"toggle" | "icon" | "list" | "items"> & { /** Names the navigation. */ label?: string; /** The button's text. */ menuLabel?: string; children?: Child }>;
export const NavBarLink: Component<Classes<"item" | "text" | "description"> & { href: string; exact?: boolean; /** A second line, inside a `NavBarMenu`. */ description?: Child; children?: Child }>;
/** Links behind a button. Hover shows them, a click keeps them open. */
export const NavBarMenu: Component<Classes<"item" | "text" | "sub" | "subItems" | "aside"> & {
  label: Child;
  /** Put its links side by side. */
  columns?: number;
  /** What stands beside the links: a picture, a short text. */
  aside?: Child;
  children?: Child;
}>;
/** `NavBarLink`s and `NavBarMenu`s in a row, without the bar. */
export const NavigationMenu: Component<Classes<"items"> & { label?: string; children?: Child }>;
export const NavBarActions: Component<{ children?: Child }>;

/** Areas with lines between them that can be moved. Put a `ResizeHandle` between two panels. */
export const ResizablePanels: Component<{
  /** Side by side ("row", the default) or stacked ("column": the group needs a height). */
  direction?: "row" | "column";
  /** The panels' percentages, at the end of a change. Give them back as `defaultSize`. */
  onSizesChange?: (sizes: number[]) => void;
  children?: Child;
}>;
export const ResizablePanel: Component<Classes<"root"> & {
  /** A percentage, or a CSS length. Without one it takes what is left; 0 starts closed. */
  defaultSize?: number | string;
  /** Default 10 (percent). */
  minSize?: number | string;
  maxSize?: number | string;
  /** It can be closed: by making it very small, or with Enter on the handle. */
  collapsible?: boolean;
  /** Names the handle after it: "Resize Files". */
  label?: string;
  children?: Child;
}>;
export const ResizeHandle: Component<Classes<"divider" | "grip" | "steps"> & { label?: string; /** Show a small handle on the line. */ grip?: boolean }>;

/** A long list that draws only the rows near what is in view. Rows can have any height. */
export const VirtualList: Component<Classes<"rows" | "row" | "more"> & {
  items: any[];
  /** What makes an item itself: a property's name or a function. Default: its position. */
  itemKey?: string | ((item: any, index: number) => string | number);
  renderItem: (item: any, index: number) => Child;
  /** Names the list. */
  label: string;
  /** Its height, a CSS length. Default "24rem". */
  height?: string;
  /** A row's height in px until it is measured. Default 48. */
  estimateSize?: number;
  /** How many rows the server renders. Default 20. */
  initialCount?: number;
  /** Scrolls this row into view when it changes. */
  showIndex?: number;
  /** More are on their way: a spinner after the rows, and `onEndReached` isn't called. */
  loading?: boolean;
  /** The end is near: load more. Once per length of `items`, and again when someone comes back to the end. */
  onEndReached?: () => void;
  /** After the rows. */
  children?: Child;
}>;

export const SideNav: Component<Classes<"list"> & { label?: string; children?: Child }>;
export const SideNavItem: Component<Classes<"entry" | "icon" | "text" | "badge"> & {
  href: string;
  exact?: boolean;
  /** Shown before the text, and alone in a collapsed sidebar. */
  icon?: Child;
  /** A short count or word after the text; a dot in a collapsed sidebar. */
  badge?: Child;
  children?: Child;
}>;
export const SideNavGroup: Component<Classes<"entry" | "label" | "icon" | "text" | "list"> & { label: Child; icon?: Child; open?: boolean; children?: Child }>;
/** Items under a title. */
export const SideNavSection: Component<Classes<"title" | "list"> & { title: Child; children?: Child }>;
export const PageHeader: Component<Classes<"text" | "title" | "description" | "actions"> & { title: Child; description?: Child; children?: Child }>;
export interface StepperStep {
  label: Child;
  description?: Child;
  /** What is wrong with this step. */
  error?: Child;
  /** It was passed over. */
  skipped?: boolean;
}
/** Where someone is in a task of several steps. */
export const Stepper: Component<Classes<"list" | "step" | "body" | "now" | "label" | "note" | "marker" | "skip" | "text"> & {
  steps: StepperStep[];
  /** Counts from 1; one past the last means all are done. */
  step?: number;
  /** Names the list. */
  label?: string;
  orientation?: "horizontal" | "vertical";
  /** Every step is a button, not only the finished ones. */
  free?: boolean;
  /** Makes the steps buttons. */
  onStepChange?: (step: number) => void;
}>;
export const Breadcrumbs: Component<Classes<"list" | "item" | "more" | "hidden" | "hiddenList" | "hiddenLink" | "link"> & {
  items: { label: Child; href: string }[];
  label?: string;
  /** Default true: a trail that doesn't fit shows the first and last two, and "…" for the rest. */
  collapse?: boolean;
}>;
export const Pagination: Component<Classes<"size" | "list" | "prev" | "gap" | "next" | "link"> & {
  page: number;
  pageCount: number;
  onPageChange?: (page: number) => void;
  /** Render links (a URL per page) instead of buttons. */
  href?: (page: number) => string;
  siblings?: number;
  /** Shows a choice of rows per page. */
  pageSize?: number;
  pageSizes?: number[];
  /** `page` is the one that keeps the first row in view. */
  onPageSizeChange?: (size: number, page: number) => void;
  pageSizeLabel?: string;
  label?: string;
  previousLabel?: string;
  nextLabel?: string;
  pageLabel?: (page: number) => string;
}>;
export function pageRange(page: number, count: number, siblings?: number): (number | "…")[];

export interface ToastOptions {
  title?: string;
  tone?: "info" | "success" | "warning" | "danger";
  /** Dismiss after this many ms (paused while the pointer or focus is inside). Default: until closed. */
  duration?: number;
  /** One button, which also closes the toast: "Undo". Offer the same on the page too. */
  action?: { label: string; onSelect?: () => void };
  /** A spinner, for work that isn't done. */
  loading?: boolean;
  /** Your own class for this toast. */
  class?: string;
}
type ToastText<V> = string | (ToastOptions & { message: string }) | ((value: V) => string | (ToastOptions & { message: string }));
export interface ToastPromiseOptions<T> extends Omit<ToastOptions, "loading" | "tone"> {
  /** Default "Loading". */
  loading?: string;
  /** Default "Done". `duration` counts from here. */
  success?: ToastText<T>;
  /** Default "That didn't work. Try again." It stays until it is closed. */
  error?: ToastText<unknown>;
}
export type ToastPosition =
  | "top-start" | "top-center" | "top-end"
  | "bottom-start" | "bottom-center" | "bottom-end";
export const Toaster: Component<Classes<"list" | "toast" | "body" | "title" | "message" | "close" | "spinner" | "action"> & { label?: string; closeLabel?: string; /** Where the toasts show. Default: "bottom-end". */ position?: ToastPosition }>;
export const toast: {
  (message: string, options?: ToastOptions): number;
  /** A toast that follows some work: loading, then how it ended. Returns the work's promise. */
  promise<T>(work: Promise<T> | (() => T | Promise<T>), options?: ToastPromiseOptions<T>): Promise<T>;
};
/** Change a toast where it is. What is left out goes back to its default. `false` when it is gone. */
export function updateToast(id: number, message: string, options?: ToastOptions): boolean;
export function dismissToast(id: number): void;
export function clearToasts(): void;

export interface ConfirmOptions {
  title: string;
  description?: Child;
  /** Name the action: "Delete", not "OK". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" also puts focus on Cancel. */
  tone?: "neutral" | "accent" | "info" | "success" | "warning" | "danger";
  /** Runs with the dialog open. If it throws, the error's message shows and it can be tried again. */
  onConfirm?: () => unknown;
}
/** Shows the questions `confirm()` asks. Put one in the root layout. */
export const Confirmer: Component<Classes<"title" | "description" | "actions" | "cancel" | "accept" | "spinner" | "label" | "error"> & { confirmLabel?: string; cancelLabel?: string; errorLabel?: string }>;
/** Ask a question: `true` when confirmed, `false` for Cancel or Esc. */
export function confirm(options: string | ConfirmOptions): Promise<boolean>;

/** Announce text to screen readers without moving focus. */
export function announce(text: string, options?: { priority?: "normal" | "high" }): void;

/**
 * The kit's own texts, as ICU messages. Put them under `ui` in the app's messages; what is left
 * out stays in English. The comments are the English.
 */
export interface UITexts {
  /** Close */
  close?: string;
  /** Cancel */
  cancel?: string;
  /** Confirm */
  confirm?: string;
  /** Clear */
  clear?: string;
  /** Remove */
  remove?: string;
  /** Remove {name} */
  removeItem?: string;
  /** Try again */
  retry?: string;
  /** Loading */
  loading?: string;
  /** Done */
  done?: string;
  /** Copy */
  copy?: string;
  /** Copied */
  copied?: string;
  /** Couldn't copy */
  copyFailed?: string;
  /** Actions */
  actions?: string;
  /** Previous */
  previous?: string;
  /** Next */
  next?: string;
  /** That didn't work. Try again. */
  confirmFailed?: string;
  /** Dismiss */
  dismiss?: string;
  /** Notifications */
  notifications?: string;
  /** Actions available */
  actionsAvailable?: string;
  /** More options */
  moreOptions?: string;
  /** Commands */
  commands?: string;
  /** Search commands */
  searchCommands?: string;
  /** Skip to content */
  skipToContent?: string;
  /** Menu */
  menu?: string;
  /** Navigation */
  navigation?: string;
  /** Main */
  mainNavigation?: string;
  /** Breadcrumbs */
  breadcrumbs?: string;
  /** Show hidden pages */
  hiddenPages?: string;
  collapseSidebar?: string;
  expandSidebar?: string;
  /** Pagination */
  pagination?: string;
  /** Page {page} */
  page?: string;
  /** Rows per page */
  rowsPerPage?: string;
  /** (opens in a new tab) */
  opensInNewTab?: string;
  /** Code sample */
  codeSample?: string;
  /** Completed */
  stepCompleted?: string;
  /** On */
  on?: string;
  /** Off */
  off?: string;
  /** Show password */
  showPassword?: string;
  /** Hide password */
  hidePassword?: string;
  /** {count, plural, one {# character left} other {# characters left}} */
  charactersLeft?: string;
  /** {count, plural, one {# character too many} other {# characters too many}} */
  charactersOver?: string;
  /** Decrease */
  decrease?: string;
  /** Increase */
  increase?: string;
  /** Minimum */
  minimum?: string;
  /** Maximum */
  maximum?: string;
  /** {count, plural, one {# thing to fix} other {# things to fix}} */
  thingsToFix?: string;
  /** Up */
  trendUp?: string;
  /** Down */
  trendDown?: string;
  /** No change */
  trendFlat?: string;
  /** No results */
  noResults?: string;
  /** {count, plural, one {# result} other {# results}} */
  results?: string;
  /** {count} selected: {names} */
  selectedItems?: string;
  /** {name} added */
  itemAdded?: string;
  /** {name} removed */
  itemRemoved?: string;
  /** Choose a date */
  chooseDate?: string;
  /** Choose dates */
  chooseDates?: string;
  /** Start date */
  startDate?: string;
  /** End date */
  endDate?: string;
  /** This date isn't available */
  dateUnavailable?: string;
  /** Previous month */
  previousMonth?: string;
  /** Next month */
  nextMonth?: string;
  /** Month */
  month?: string;
  /** Year */
  year?: string;
  /** Quick choices */
  datePresets?: string;
  /** Today */
  today?: string;
  /** Yesterday */
  yesterday?: string;
  /** {count, plural, one {Last day} other {Last # days}} */
  lastDays?: string;
  /** This week */
  thisWeek?: string;
  /** Last week */
  lastWeek?: string;
  /** This month */
  thisMonth?: string;
  /** Last month */
  lastMonth?: string;
  /** This year */
  thisYear?: string;
  /** Select all rows */
  selectAllRows?: string;
  /** Select {name} */
  selectRow?: string;
  /** {count, plural, =0 {None selected} other {# selected}} */
  rowsSelected?: string;
  /** Sorted by {column}, ascending */
  sortedAscending?: string;
  /** Sorted by {column}, descending */
  sortedDescending?: string;
  /** No data */
  noData?: string;
  /** Columns */
  columns?: string;
  /** Resize {column} */
  resizeColumn?: string;
  /** {pixels} px */
  columnWidth?: string;
  /** Make narrower */
  narrower?: string;
  /** Make wider */
  wider?: string;
  /** Couldn't load these. */
  resizePanel?: string;
  resizePanels?: string;
  smaller?: string;
  larger?: string;
  treeLoadFailed?: string;
  /** Skipped */
  stepSkipped?: string;
  /** QR code */
  qrCode?: string;
  /** Online */
  statusOnline?: string;
  /** Away */
  statusAway?: string;
  /** Busy */
  statusBusy?: string;
  /** Offline */
  statusOffline?: string;
  /** {count} more */
  morePeople?: string;
  /** {value} out of {max} */
  ratingValue?: string;
  /** Not rated */
  notRated?: string;
  /** Choose a time */
  chooseTime?: string;
  /** This time isn't available */
  timeUnavailable?: string;
  /** Choose a date and time */
  chooseDateTime?: string;
  /** Drop a file here or choose a file */
  dropFile?: string;
  /** Drop files here or choose files */
  dropFiles?: string;
  /** Drop to add */
  dropToAdd?: string;
  /** {count, plural, one {Up to # file} other {Up to # files}} */
  filesLimit?: string;
  /** Up to {size} */
  sizeLimit?: string;
  /** {count, plural, one {Up to # file} other {Up to # files}}, {size} each */
  filesAndSizeLimit?: string;
  /** Chosen files */
  chosenFiles?: string;
  /** {count, plural, one {# file added} other {# files added}} */
  filesAdded?: string;
  /** Uploading {name} */
  uploading?: string;
  /** Uploaded */
  uploaded?: string;
  /** This kind of file isn't accepted */
  fileTypeRefused?: string;
  /** Larger than {size} */
  fileTooLarge?: string;
  /** {count, plural, one {Only one file can be added} other {Only # files can be added}} */
  tooManyFiles?: string;
  /** Folders can't be added */
  folderRefused?: string;
}
/**
 * Translate the kit's own texts with the app's function: `connectTexts(t)` with the `t` of
 * `@opentf/afw-i18n`. It is called with `"ui.close"`, and with values where a text has them.
 * `null` goes back to English.
 */
export function connectTexts(t: ((key: string, values?: Record<string, unknown>) => string) | null | undefined): void;
