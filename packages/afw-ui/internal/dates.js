// Calendar dates as text, "2026-12-23": what <input type=date> holds and Temporal.PlainDate
// reads. A day has no time zone, so every calculation is made in UTC, where no day is skipped or
// repeated. `DateTime` (@opentf/std) uses Temporal where the browser has it, Intl elsewhere.
//
// Dates of this form sort as text: compare them with `<`.

import { DateTime } from "@opentf/std";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const at = (date) => new DateTime(date, { timeZone: "UTC" });
const text = (dt) => dt.toISOString().slice(0, 10);

/** The date if it is a real one ("2026-02-30" is not), else null. */
export function validDate(date) {
  if (typeof date !== "string" || !ISO.test(date) || date < "0001") return null; // no year 0 in a date input
  try {
    return text(at(date)) === date ? date : null;
  } catch {
    return null;
  }
}

/** Today where the user is. */
export function today() {
  const now = new Date();
  const pad = (n, size = 2) => String(n).padStart(size, "0");
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** `date` moved by `{ days, months, years }`; Jan 31 plus a month is the last of February. */
export function shift(date, by) {
  try {
    return validDate(text(at(date).add(by))) ?? date; // past year 9999, or before 1: stay
  } catch {
    return date;
  }
}

export const firstOfMonth = (date) => `${date.slice(0, 7)}-01`;
export const clampDate = (date, min, max) => (min && date < min ? min : max && date > max ? max : date);

/** The first or last day of the week `date` is in. `first`: 1 Monday … 7 Sunday. */
export const weekEdge = (date, first, end = false) => shift(date, { days: (end ? 6 : 0) - ((at(date).dayOfWeek - first + 7) % 7) });

export const LAST_DAYS = /^last(\d+)Days$/;

/** The range a preset names, around `now`. Weeks start on `first`, as in `weekEdge`. */
export function presetRange(name, now, first) {
  const count = Number(LAST_DAYS.exec(name)?.[1]);
  if (count) return { start: shift(now, { days: 1 - count }), end: now }; // today is one of them
  const month = firstOfMonth(now);
  const until = (start, by) => ({ start, end: shift(shift(start, by), { days: -1 }) });
  switch (name) {
    case "today": return { start: now, end: now };
    case "yesterday": return { start: shift(now, { days: -1 }), end: shift(now, { days: -1 }) };
    case "thisWeek": return { start: weekEdge(now, first), end: weekEdge(now, first, true) };
    case "lastWeek": return presetRange("thisWeek", shift(now, { days: -7 }), first);
    case "thisMonth": return until(month, { months: 1 });
    case "lastMonth": return { start: shift(month, { months: -1 }), end: shift(month, { days: -1 }) };
    case "thisYear": return { start: `${now.slice(0, 4)}-01-01`, end: `${now.slice(0, 4)}-12-31` };
    default: throw new TypeError(`DateRangePicker: there is no preset "${name}"`);
  }
}

/** Six weeks for the month of `date`, always six so its height stays; null outside the month. */
export function monthWeeks(date, first) {
  const start = firstOfMonth(date);
  const from = at(start);
  const lead = (from.dayOfWeek - first + 7) % 7;
  const last = from.daysInMonth;
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const n = week * 7 + day - lead + 1;
      return n < 1 || n > last ? null : `${start.slice(0, 8)}${String(n).padStart(2, "0")}`;
    }),
  );
}

// For browsers without Intl's week data (Firefox): regions whose week starts on Sunday or Saturday.
const SUNDAY = new Set("AG AS AU BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW".split(" "));
const SATURDAY = new Set("AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY".split(" "));

/** The first day of the week in `locale`: 1 Monday … 7 Sunday. */
export function firstDayOf(locale) {
  try {
    const l = new Intl.Locale(locale).maximize();
    const info = l.getWeekInfo?.() ?? l.weekInfo;
    if (info) return info.firstDay;
    return SUNDAY.has(l.region) ? 7 : SATURDAY.has(l.region) ? 6 : 1;
  } catch {
    return 1;
  }
}

/** A formatter for these dates: `formatter("de", { month: "long" })("2026-03-01")` → "März". */
export function formatter(locale, options) {
  const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC", calendar: "gregory" });
  return (date) => format.format(at(date).toDate());
}
