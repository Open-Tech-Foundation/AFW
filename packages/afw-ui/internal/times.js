// Times of day as text, "14:30": what <input type=time> holds and Temporal.PlainTime reads.
// They sort as text.

const TIME = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d(\.\d+)?)?$/;
const DAY = 24 * 60;

/** Minutes since midnight, or null for no time. */
export function minutesOf(time) {
  const m = typeof time === "string" ? TIME.exec(time) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const pad = (n) => String(n).padStart(2, "0");
export const timeOf = (minutes) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;

/** Every `interval` minutes from `min` to `max`. A `max` before `min` is on the next day, as in the browser's input. */
export function timesBetween(min, max, interval) {
  const every = Math.max(1, Math.trunc(Number(interval)) || 30);
  const from = minutesOf(min) ?? 0;
  let to = minutesOf(max) ?? DAY - 1;
  if (to < from) to += DAY;
  const times = [];
  for (let at = from; at <= to && times.length < DAY; at += every) times.push(timeOf(at % DAY));
  return times;
}

/** "2:30 PM", as `locale` writes it. UTC, so no clock change moves it. */
export function timeFormat(locale) {
  const format = new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: "UTC" });
  return (time) => format.format(minutesOf(time) * 60000);
}
