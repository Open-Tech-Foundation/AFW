// The kit's own texts: names of buttons nobody labels, empty states, announcements.
//
// English is built in. `connectTexts(t)` hands every lookup to the app's translate function
// first, as `t("ui.close")`, so translations live with the app's other messages. A prop
// (`closeLabel`, `labels`) wins over both.
//
// Messages are ICU, what @opentf/afw-i18n reads, so a translator starts from these strings.
// The kit formats only its own English, and only with `{name}` and a one-level plural.
//
// Read a text where it is shown (`{closeLabel ?? uiText("close")}`), never as a default prop:
// a default is worked out once and would keep the old language after a switch.
// A new text also goes in types/index.d.ts (`UITexts`) and in the site's Translations page.

import { signal } from "@opentf/afw";

export const TEXTS = {
  // Shared
  close: "Close",
  cancel: "Cancel",
  confirm: "Confirm",
  clear: "Clear",
  remove: "Remove",
  removeItem: "Remove {name}",
  retry: "Try again",
  loading: "Loading",
  done: "Done",
  now: "Now",
  copy: "Copy",
  copied: "Copied",
  copyFailed: "Couldn't copy",
  actions: "Actions",
  previous: "Previous",
  next: "Next",
  // Overlays and messages
  confirmFailed: "That didn't work. Try again.",
  dismiss: "Dismiss",
  notifications: "Notifications",
  actionsAvailable: "Actions available",
  moreOptions: "More options",
  commands: "Commands",
  searchCommands: "Search commands",
  // Navigation and layout
  skipToContent: "Skip to content",
  menu: "Menu",
  collapseSidebar: "Collapse sidebar",
  expandSidebar: "Expand sidebar",
  navigation: "Navigation",
  mainNavigation: "Main",
  breadcrumbs: "Breadcrumbs",
  hiddenPages: "Show hidden pages",
  pagination: "Pagination",
  page: "Page {page}",
  rowsPerPage: "Rows per page",
  opensInNewTab: "(opens in a new tab)",
  codeSample: "Code sample",
  qrCode: "QR code",
  stepCompleted: "Completed",
  stepSkipped: "Skipped",
  // Avatar
  statusOnline: "Online",
  statusAway: "Away",
  statusBusy: "Busy",
  statusOffline: "Offline",
  morePeople: "{count} more",
  // Fields
  on: "On",
  off: "Off",
  showPassword: "Show password",
  hidePassword: "Hide password",
  charactersLeft: "{count, plural, one {# character left} other {# characters left}}",
  charactersOver: "{count, plural, one {# character too many} other {# characters too many}}",
  decrease: "Decrease",
  increase: "Increase",
  minimum: "Minimum",
  maximum: "Maximum",
  ratingValue: "{value} out of {max}",
  notRated: "Not rated",
  // FormErrors
  thingsToFix: "{count, plural, one {# thing to fix} other {# things to fix}}",
  // Stat
  trendUp: "Up",
  trendDown: "Down",
  trendFlat: "No change",
  // Combobox and MultiSelect
  noResults: "No results",
  results: "{count, plural, one {# result} other {# results}}",
  selectedItems: "{count} selected: {names}",
  itemAdded: "{name} added",
  itemRemoved: "{name} removed",
  // Dates
  chooseDate: "Choose a date",
  chooseDates: "Choose dates",
  startDate: "Start date",
  endDate: "End date",
  dateUnavailable: "This date isn't available",
  chooseTime: "Choose a time",
  timeUnavailable: "This time isn't available",
  chooseDateTime: "Choose a date and time",
  hours: "Hours",
  minutes: "Minutes",
  seconds: "Seconds",
  dayPeriod: "AM or PM",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  month: "Month",
  year: "Year",
  datePresets: "Quick choices",
  today: "Today",
  yesterday: "Yesterday",
  lastDays: "{count, plural, one {Last day} other {Last # days}}",
  thisWeek: "This week",
  lastWeek: "Last week",
  thisMonth: "This month",
  lastMonth: "Last month",
  thisYear: "This year",
  // DataTable
  selectAllRows: "Select all rows",
  selectRow: "Select {name}",
  rowsSelected: "{count, plural, =0 {None selected} other {# selected}}",
  sortedAscending: "Sorted by {column}, ascending",
  sortedDescending: "Sorted by {column}, descending",
  noData: "No data",
  columns: "Columns",
  resizeColumn: "Resize {column}",
  columnWidth: "{pixels} px",
  narrower: "Make narrower",
  wider: "Make wider",
  // ResizablePanels
  resizePanel: "Resize {name}",
  resizePanels: "Resize the panels",
  smaller: "Make smaller",
  larger: "Make larger",
  // TreeView
  treeLoadFailed: "Couldn't load these.",
  // FileUpload
  dropFile: "Drop a file here or choose a file",
  dropFiles: "Drop files here or choose files",
  dropToAdd: "Drop to add",
  filesLimit: "{count, plural, one {Up to # file} other {Up to # files}}",
  sizeLimit: "Up to {size}",
  filesAndSizeLimit: "{count, plural, one {Up to # file} other {Up to # files}}, {size} each",
  chosenFiles: "Chosen files",
  filesAdded: "{count, plural, one {# file added} other {# files added}}",
  uploading: "Uploading {name}",
  uploaded: "Uploaded",
  fileTypeRefused: "This kind of file isn't accepted",
  fileTooLarge: "Larger than {size}",
  tooManyFiles: "{count, plural, one {Only one file can be added} other {Only # files can be added}}",
  folderRefused: "Folders can't be added",
};

// A signal, so what is already on the page follows a function connected after it.
const translate = signal(null);

/**
 * Translate the kit's own texts with the app's function: `connectTexts(t)` with the `t` of
 * `@opentf/afw-i18n`. It is called with `"ui.close"`, and with values where a text has them.
 * An answer that is empty or the key itself means "not translated": the English shows.
 * `connectTexts(null)` disconnects it.
 */
export function connectTexts(t) {
  if (t != null && typeof t !== "function") throw new TypeError("connectTexts(t): `t` must be a function");
  translate.value = t ?? null;
}

const numbers = new Intl.NumberFormat("en");
const ARGUMENT = /\{(\w+)(?:, plural, ((?:\s*[\w=]+ \{[^{}]*\})+))?\}/g;
const FORM = /([\w=]+) \{([^{}]*)\}/g;

/** The kit's English for `key`. */
export function english(key, values = {}) {
  return TEXTS[key].replace(ARGUMENT, (_, name, plural) => {
    const value = values[name];
    if (!plural) return String(value);
    const forms = Object.fromEntries([...plural.matchAll(FORM)].map((m) => [m[1], m[2]]));
    return (forms[`=${value}`] ?? (value === 1 ? forms.one : undefined) ?? forms.other).replace("#", numbers.format(value));
  });
}

/** The text for `key` in the current language. Reactive where the app's function is. */
export function uiText(key, values) {
  const id = `ui.${key}`;
  const own = translate.value?.(id, values);
  return typeof own === "string" && own !== "" && own !== id ? own : english(key, values);
}
