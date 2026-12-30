// Times of day as text, "14:30": what <input type=time> holds and Temporal.PlainTime reads.
// They sort as text.

const TIME = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d(\.\d+)?)?$/;
const DAY = 24 * 60;

/** Minutes since midnight, or null for no time. */
export function minutesOf(time) {
  const m = typeof time === "string" ? TIME.exec(time) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export const pad = (n) => String(n).padStart(2, "0");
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

/** `[hours, minutes, seconds]` of "14:30:05", or null for no time. */
export function splitTime(time) {
  return minutesOf(time) === null ? null : [Number(time.slice(0, 2)), Number(time.slice(3, 5)), Number(time.slice(6, 8))];
}

/** Whether `time` is outside `min` to `max`. A `max` before `min` is on the next day. */
export function isOutside(time, from, to) {
  // Compared to the second only when `time` has them: "18:00" is within a `max` of "18:00:30".
  const [min, max] = [from, to].map((t) => t && `${t}:00`.slice(0, time.length));
  if (min && max && max < min) return time < min && time > max;
  return Boolean((min && time < min) || (max && time > max));
}

/** The one of `list` nearest to `wanted` that isn't `off`, or `null`. */
export function nearestFree(list, wanted, off) {
  const free = list.filter((n) => !off(n));
  return free.length ? free.reduce((best, n) => (Math.abs(n - wanted) < Math.abs(best - wanted) ? n : best)) : null;
}

/** The time it is, cut to a minute on `step`: "14:35", or with `seconds`, "14:35:07". */
export function timeNow(step = 1, seconds = false, now = new Date()) {
  const minute = now.getMinutes() - (now.getMinutes() % step);
  return `${pad(now.getHours())}:${pad(minute)}${seconds ? `:${pad(now.getSeconds())}` : ""}`;
}

/** The parts of a clock as `locale` writes them: 12 or 24 hours, its digits, and on which side AM and PM are. */
export function clockFormat(locale) {
  const format = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  const parts = (h, m = 0) => format.formatToParts((h * 60 + m) * 60000);
  const part = (all, type) => all.find((p) => p.type === type)?.value ?? "";
  const order = parts(9).map((p) => p.type);
  const rtl = /^(ar|fa|he|iw|ur|ps|sd|ug|yi|dv|ckb)\b/.test(format.resolvedOptions().locale);
  return {
    h12: order.includes("dayPeriod"),
    // The columns run left to right in every language, as the numbers of a time do.
    periodFirst: order.indexOf("dayPeriod") < order.indexOf("hour") !== rtl,
    hour: (h) => part(parts(h), "hour"),
    minute: (m) => part(parts(0, m), "minute"),
    period: (pm) => part(parts(pm ? 12 : 0), "dayPeriod"),
  };
}
