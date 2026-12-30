// TimeColumns — the hours, minutes and seconds beside each other in a time picker's popup.
// Used by TimePicker and DateTimePicker.
//
// - Each column is a Listbox: up and down in it, left and right to the next one.
// - Every choice is reported at once, as soon as the time is whole. The popup stays open for
//   the next column, and "Done" closes it.
// - `isOff(time)` blocks one. An hour with no time left in it is blocked too, and a choice that
//   makes the time a blocked one takes the nearest free one instead.

import { router, untracked } from "@opentf/afw";
import { uiText } from "../internal/texts.js";
import { clockFormat, nearestFree, pad, splitTime } from "../internal/times.js";
import { Listbox } from "./Listbox.jsx";

const range = (n) => Array.from({ length: n }, (_, i) => i);

export function TimeColumns({ opened, value, onPick, onDone, onNow, minuteStep, seconds = false, isOff, disabled = false, locale, labels, classes }) {
  const root = $ref();
  let hour = $state(null);
  let minute = $state(null);
  let second = $state(null);
  let late = $state(false); // the half of the day, before there is an hour
  const clock = $derived(clockFormat(locale || router.locale || undefined));
  const step = $derived(Math.max(1, Math.trunc(Number(minuteStep)) || 1));
  // A minute between two steps, typed or given, is on the list as well.
  const minutes = $derived(range(60).filter((m) => m % step === 0 || m === minute));
  const off = (h, m) => Boolean(isOff?.(`${pad(h)}:${pad(m)}`));
  const isHourOff = (h) => minutes.every((m) => off(h, m));
  const isHalfOff = (pm) => range(12).every((h) => isHourOff(h + (pm ? 12 : 0)));

  const now = new Date();
  const hours = $derived(range(clock.h12 ? 12 : 24).map((n) => {
    const h = clock.h12 && late ? n + 12 : n;
    return { value: h, label: clock.hour(h), disabled: isHourOff(h) };
  }));
  const minutesOff = (m) => hours.every((h) => h.disabled || off(h.value, m));
  const shownMinutes = $derived(minutes.map((m) => ({ value: m, label: clock.minute(m), disabled: hour === null ? minutesOff(m) : off(hour, m) })));
  // Each time it opens, and when the field changes, from what the field has.
  $effect(() => {
    opened;
    const time = splitTime(value);
    untracked(() => {
      hour = time ? time[0] : null;
      minute = time ? time[1] : null;
      second = time ? time[2] : null;
      late = time ? time[0] >= 12 : isHalfOff(false);
    });
  });
  // The chosen rows are in the middle once the browser shows the popup.
  $effect(() => {
    if (!opened) return;
    const frame = requestAnimationFrame(() => {
      for (const list of root?.querySelectorAll('[role="listbox"]') ?? []) {
        const row = list.querySelector("[data-active]");
        if (row) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - row.offsetHeight) / 2;
      }
    });
    return () => cancelAnimationFrame(frame);
  });

  const next = (from) => {
    const all = [...root.querySelectorAll('[role="listbox"]:not([data-unit="period"])')];
    all[all.indexOf(root.querySelector(`[data-unit="${from}"]`)) + 1]?.focus();
  };
  const report = () => {
    if (hour === null || minute === null || (seconds && second === null)) return;
    onPick(`${pad(hour)}:${pad(minute)}${seconds ? `:${pad(second)}` : ""}`);
  };
  const setHour = (h) => {
    hour = h;
    if (minute !== null && off(h, minute)) minute = nearestFree(minutes, minute, (m) => off(h, m));
    report();
  };
  const setHalf = (pm) => {
    late = pm;
    if (hour === null) return;
    const wanted = (hour % 12) + (pm ? 12 : 0);
    setHour(isHourOff(wanted) ? nearestFree(hours.map((h) => h.value), wanted, isHourOff) : wanted);
  };

  const onKeyDown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    const all = [...root.querySelectorAll('[role="listbox"]')];
    const to = all[all.indexOf(e.target) + step];
    if (!to) return;
    e.preventDefault();
    to.focus();
  };
  const halves = $derived([
    { value: false, label: clock.period(false), disabled: isHalfOff(false) },
    { value: true, label: clock.period(true), disabled: isHalfOff(true) },
  ]);

  return (
    <div class={["afw-ui-clock", classes?.clock]}>
      <div ref={root} class={["afw-ui-clock-columns", classes?.columns]} dir="ltr" onkeydown={onKeyDown}>
        {clock.h12 && clock.periodFirst ? (
          <Listbox classes={classes} class={["afw-ui-clock-column", classes?.column]} data-unit="period" label={labels?.period ?? uiText("dayPeriod")} disabled={disabled} options={halves} value={late} onValueChange={setHalf} />
        ) : null}
        <Listbox
          classes={classes}
          class={["afw-ui-clock-column", classes?.column]}
          data-unit="hour"
          label={labels?.hours ?? uiText("hours")}
          disabled={disabled}
          options={hours}
          value={hour}
          startAt={clock.h12 ? (now.getHours() % 12) + (late ? 12 : 0) : now.getHours()}
          onValueChange={(h) => {
            setHour(h);
            next("hour");
          }}
        />
        <Listbox
          classes={classes}
          class={["afw-ui-clock-column", classes?.column]}
          data-unit="minute"
          label={labels?.minutes ?? uiText("minutes")}
          disabled={disabled}
          options={shownMinutes}
          value={minute}
          onValueChange={(m) => {
            minute = m;
            report();
            next("minute");
          }}
        />
        {seconds ? (
          <Listbox
            classes={classes}
            class={["afw-ui-clock-column", classes?.column]}
            data-unit="second"
            label={labels?.seconds ?? uiText("seconds")}
            disabled={disabled}
            options={range(60).map((s) => ({ value: s, label: clock.minute(s), disabled: hour !== null && minute !== null && Boolean(isOff?.(`${pad(hour)}:${pad(minute)}:${pad(s)}`)) }))}
            value={second}
            onValueChange={(s) => {
              second = s;
              report();
            }}
          />
        ) : null}
        {clock.h12 && !clock.periodFirst ? (
          <Listbox classes={classes} class={["afw-ui-clock-column", classes?.column]} data-unit="period" label={labels?.period ?? uiText("dayPeriod")} disabled={disabled} options={halves} value={late} onValueChange={setHalf} />
        ) : null}
      </div>
      <div class={["afw-ui-clock-foot", classes?.foot]}>
        {onNow ? <button type="button" class={["afw-ui-clock-button", classes?.action]} onclick={() => onNow(step)}>{labels?.now ?? uiText("now")}</button> : null}
        <button type="button" class={["afw-ui-clock-button", classes?.action]} data-main="" onclick={() => onDone()}>{labels?.done ?? uiText("done")}</button>
      </div>
    </div>
  );
}
