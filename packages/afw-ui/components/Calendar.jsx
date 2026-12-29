// Calendar — a month to pick a day from, or a range of days.
//
//   <Calendar value={day} onValueChange={(d) => (day = d)} min="2026-01-01" />
//   <Calendar range months={2} value={stay} onValueChange={(r) => (stay = r)} />
//
// Dates are text, "2026-12-23"; a range is `{ start, end }`, with `end: null` after its first day.
// For a form field, use <DatePicker> or <DateRangePicker>, where a date can be typed too.
//
// - One day is a Tab stop. Arrows move by day and week, Home/End to the ends of the week,
//   Page Up/Down by month, with Shift by year; Enter or Space picks.
// - `isDateDisabled(date)` blocks days. They can still be reached, so a screen reader finds out
//   why a day can't be picked.
// - Names and the first day of the week follow `locale` (the router's), or `firstDayOfWeek`
//   (1 Monday … 7 Sunday).

import { router, untracked } from "@opentf/afw";
import { announce } from "../internal/announce.js";
import { clampDate, firstDayOf, firstOfMonth, formatter, monthWeeks, shift, today, validDate, weekEdge } from "../internal/dates.js";
import { uiText } from "../internal/texts.js";

const texts = () => ({ previous: uiText("previousMonth"), next: uiText("nextMonth"), month: uiText("month"), year: uiText("year") });
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));

export function Calendar({
  value,
  onValueChange,
  range = false,
  months = 1,
  min,
  max,
  isDateDisabled,
  locale,
  firstDayOfWeek,
  labels,
  opened,
  classes,
  ...rest
}) {
  const root = $ref();
  const text = $derived({ ...texts(), ...labels });
  const lang = $derived(locale || router.locale || "en");
  const first = $derived(firstDayOfWeek ?? firstDayOf(lang));
  // Its own state, which follows `value`: null is a value too, so nothing says "uncontrolled".
  let picked = $state(value ?? null);
  let given = value;
  const start = $derived(validDate(range ? picked?.start : picked));
  const end = $derived(range ? validDate(picked?.end) : null);

  let now = $state(today());
  let current = $state(clampDate(validDate(range ? value?.start : value) ?? today(), min, max)); // the Tab stop
  let view = $state(firstOfMonth(current)); // the first month shown
  let hover = $state(null);

  const monthName = $derived(formatter(lang, { month: "long" }));
  const monthTitle = $derived(formatter(lang, { month: "long", year: "numeric" }));
  const dayLabel = $derived(formatter(lang, { dateStyle: "full" }));
  const digits = $derived(new Intl.NumberFormat(lang, { useGrouping: false }));
  const weekdays = $derived(
    Array.from({ length: 7 }, (_, i) => {
      const day = shift("2024-01-01", { days: first - 1 + i }); // a Monday
      return { short: formatter(lang, { weekday: "short" })(day), narrow: formatter(lang, { weekday: "narrow" })(day), long: formatter(lang, { weekday: "long" })(day) };
    }),
  );
  // Arabic, Hebrew and others have no short names, only whole words: too wide for a day's column.
  const brief = $derived(weekdays.every((d) => [...d.short.replace(".", "")].length <= 4));

  const blocked = (date) => Boolean((min && date < min) || (max && date > max) || isDateDisabled?.(date));
  // While the second day of a range is open, the range runs to the pointer or the focus.
  const until = $derived(range && start && !end ? (hover ?? current) : end);
  const low = $derived(start && until && until < start ? until : start);
  const high = $derived(start && until && until < start ? start : until);

  const panels = $derived(
    Array.from({ length: months }, (_, i) => {
      const month = shift(view, { months: i });
      return {
        month,
        title: monthTitle(month),
        weeks: monthWeeks(month, first).map((week) =>
          week.map((date) =>
            date === null
              ? { date }
              : {
                  date,
                  day: digits.format(Number(date.slice(8))),
                  label: dayLabel(date),
                  on: date === start || date === end,
                  within: Boolean(range && low && high && low !== high && date >= low && date <= high),
                  low: date === low,
                  high: date === high,
                  off: blocked(date),
                },
          ),
        ),
      };
    }),
  );
  // As far as the limits, else a century each way.
  const years = $derived(
    (() => {
      const shown = Number(view.slice(0, 4));
      const from = Math.min(shown, min ? Number(min.slice(0, 4)) : Number(now.slice(0, 4)) - 100);
      const to = Math.max(shown, max ? Number(max.slice(0, 4)) : Number(now.slice(0, 4)) + 100);
      return Array.from({ length: to - from + 1 }, (_, n) => String(from + n).padStart(4, "0"));
    })(),
  );
  const canGoBack = $derived(!min || view > min);
  const canGoOn = $derived(!max || shift(view, { months }) <= max);

  const goTo = (date) => {
    current = clampDate(date, min, max);
    const month = firstOfMonth(current);
    if (month < view) view = month;
    else if (month >= shift(view, { months })) view = shift(month, { months: 1 - months });
  };
  const focusCurrent = () => root.querySelector(`[data-date="${current}"]`)?.focus();
  // The buttons and lists over the days: the view moves, the Tab stop comes along.
  const turn = (by) => {
    view = shift(view, { months: by });
    current = clampDate(shift(current, { months: by }), min, max);
    announce(panels.map((p) => p.title).join(", "));
  };
  const showMonth = (month) => {
    view = month;
    const last = shift(shift(month, { months: 1 }), { days: -1 });
    current = clampDate(clampDate(`${month.slice(0, 8)}${current.slice(8)}`, month, last), min, max);
  };

  // Follow a value changed from outside, and start over each time a picker opens.
  $effect(() => {
    const next = value;
    untracked(() => {
      if (next === given) return;
      given = next;
      picked = next ?? null;
    });
  });
  $effect(() => {
    opened;
    const date = start;
    // Untracked: turning the month must not bring the view back to the value.
    untracked(() => {
      now = today();
      hover = null;
      if (date) goTo(date);
      else if (opened) goTo(now);
    });
  });

  const pick = (date) => {
    if (blocked(date)) return;
    let next = date;
    if (range) next = !start || end ? { start: date, end: null } : date < start ? { start: date, end: start } : { start, end: date };
    current = date;
    hover = null;
    picked = next;
    onValueChange?.(next);
  };

  const onKeyDown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const side = getComputedStyle(root).direction === "rtl" ? -1 : 1;
    const by = e.shiftKey ? { years: 1 } : { months: 1 };
    const back = e.shiftKey ? { years: -1 } : { months: -1 };
    const to = {
      ArrowRight: () => shift(current, { days: side }),
      ArrowLeft: () => shift(current, { days: -side }),
      ArrowDown: () => shift(current, { days: 7 }),
      ArrowUp: () => shift(current, { days: -7 }),
      Home: () => weekEdge(current, first),
      End: () => weekEdge(current, first, true),
      PageDown: () => shift(current, by),
      PageUp: () => shift(current, back),
    }[e.key];
    if (!to) return;
    e.preventDefault();
    hover = null;
    goTo(to());
    focusCurrent();
  };

  return (
    <div {...rest} ref={root} class={["afw-ui-calendar", rest.class]} role={rest.role ?? "group"} data-range={range ? "" : undefined}>
      {/* Keyed by place, not by date: the server's month becomes the user's in place. */}
      {panels.map((panel, i) => (
        <div key={i} class={["afw-ui-calendar-month", classes?.month]}>
          <div class={["afw-ui-calendar-head", classes?.head]}>
            {i === 0 ? (
              <button type="button" class={["afw-ui-calendar-turn", classes?.turn]} aria-label={text.previous} aria-disabled={canGoBack ? undefined : "true"} onclick={() => { if (canGoBack) turn(-1); }}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>
              </button>
            ) : null}
            {i === 0 ? (
              <span class={["afw-ui-calendar-title", classes?.title]}>
                <select class={["afw-ui-calendar-select", classes?.select]} aria-label={text.month} value={panel.month.slice(5, 7)} onchange={(e) => showMonth(`${panel.month.slice(0, 5)}${e.currentTarget.value}-01`)}>
                  {MONTHS.map((m) => <option key={m} value={m}>{monthName(`2024-${m}-01`)}</option>)}
                </select>
                <select class={["afw-ui-calendar-select", classes?.select]} aria-label={text.year} value={panel.month.slice(0, 4)} onchange={(e) => showMonth(`${e.currentTarget.value}${panel.month.slice(4)}`)}>
                  {years.map((y) => <option key={y} value={y}>{digits.format(Number(y))}</option>)}
                </select>
              </span>
            ) : (
              <span class={["afw-ui-calendar-title", classes?.title]} aria-hidden="true">{panel.title}</span>
            )}
            {i === months - 1 ? (
              <button type="button" class={["afw-ui-calendar-turn", classes?.turn]} aria-label={text.next} aria-disabled={canGoOn ? undefined : "true"} onclick={() => { if (canGoOn) turn(1); }}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
              </button>
            ) : null}
          </div>
          <table role="grid" class={["afw-ui-calendar-grid", classes?.grid]} aria-label={panel.title} aria-multiselectable={range ? "true" : undefined} onkeydown={onKeyDown} onpointerleave={() => { hover = null; }}>
            <thead>
              <tr>
                {weekdays.map((d, n) => <th key={n} scope="col" abbr={d.long}>{brief ? d.short : d.narrow}</th>)}
              </tr>
            </thead>
            <tbody>
              {panel.weeks.map((week, w) => (
                <tr key={w}>
                  {week.map((cell, d) => (
                    <td
                      key={d}
                      class={["afw-ui-calendar-cell", classes?.cell]}
                      aria-selected={cell.date ? (cell.on || cell.within ? "true" : "false") : undefined}
                      data-within={cell.within ? "" : undefined}
                      data-low={cell.within && cell.low ? "" : undefined}
                      data-high={cell.within && cell.high ? "" : undefined}
                    >
                      {/* Always there: a month from the server becomes the user's month in place. */}
                        <button
                          type="button"
                          class={["afw-ui-calendar-day", classes?.day]}
                          hidden={!cell.date}
                          data-date={cell.date ?? undefined}
                          tabindex={cell.date && cell.date === current ? "0" : "-1"}
                          aria-label={cell.label}
                          aria-pressed={cell.on ? "true" : "false"}
                          aria-current={cell.date && cell.date === now ? "date" : undefined}
                          aria-disabled={cell.off ? "true" : undefined}
                          onclick={() => pick(cell.date)}
                          onpointerenter={() => { if (range) hover = cell.date; }}
                        >
                          {cell.day}
                        </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
