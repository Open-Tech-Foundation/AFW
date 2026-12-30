// DateTimePicker — a date and time typed in the browser's own input, or picked from a
// <Calendar> with the time beside it.
//
//   <Field label="Starts"><DateTimePicker name="at" min="2026-12-01T00:00" dayStart="08:00" dayEnd="18:00" value={at} onValueChange={(d) => (at = d)} /></Field>
//
// - Values are text, "2026-12-23T14:30", or `null`: what a form submits. It is the time on the
//   wall, without a zone. `Temporal.PlainDateTime.from(value)` reads it.
// - The time has a column each for hours and minutes, as in TimePicker, or with `interval` one list
//   with a time every so many minutes. It goes from `dayStart` to `dayEnd`, and within `min` and
//   `max` on their days. Any minute can be typed. One that `isDateDisabled(date)` or
//   `isTimeDisabled(time, date)` blocks is reported as typed, and the form won't submit it.
// - Picking a day goes on to the time. "Done" closes, on a list picking a time does. A new day keeps the time it had.
//   Without one, nothing is reported until a time is picked: the picker makes none up.

import { router, untracked } from "@opentf/afw";
import { inputHandler, leftAll, problemOf } from "../internal/binding.js";
import { validDate } from "../internal/dates.js";
import { isOutside, minutesOf, timeFormat, timesBetween } from "../internal/times.js";
import { uiText } from "../internal/texts.js";
import { Calendar } from "./Calendar.jsx";
import { CALENDAR, DateInput, PickerFrame } from "./DatePicker.jsx";
import { describe, FieldContext } from "./Field.jsx";
import { Listbox } from "./Listbox.jsx";
import { TimeColumns } from "./TimeColumns.jsx";

const dateOf = (value) => validDate(value?.slice(0, 10)) ?? null;
const timeIn = (value) => {
  const time = value?.slice(11, 16);
  return minutesOf(time) === null ? null : time;
};

export function DateTimePicker({ value, defaultValue, onValueChange, min, max, dayStart, dayEnd, interval, minuteStep = 1, isDateDisabled, isTimeDisabled, disabled = false, readonly = false, variant, locale, firstDayOfWeek, labels, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const ownId = $id();
  let current = $state((value || defaultValue) ?? null);
  let given = value;
  $effect(() => {
    const next = value; // null is a value too, so the picker's own state follows it
    untracked(() => {
      if (next === given) return;
      given = next;
      current = next || null;
    });
  });
  const set = (next) => {
    current = next;
    onValueChange?.(next);
  };
  const date = $derived(dateOf(current));
  const time = $derived(timeIn(current));
  const blockedDate = $derived(Boolean(date && isDateDisabled?.(date)));
  const blockedTime = $derived(Boolean(date && time && isTimeDisabled?.(time, date)));

  return (
    <PickerFrame
      classes={classes}
      label={labels?.choose ?? uiText("chooseDateTime")}
      disabled={disabled || readonly}
      icon={CALENDAR}
      first='.afw-ui-calendar-day[tabindex="0"]'
      onLeave={leftAll(onblur, isTouched)}
      panel={(opened, close) => (
        <DateTimePanel
          classes={classes}
          opened={opened()}
          date={date}
          time={time}
          onPick={set}
          onDone={close}
          min={min}
          max={max}
          dayStart={dayStart}
          dayEnd={dayEnd}
          interval={interval}
          minuteStep={minuteStep}
          isDateDisabled={isDateDisabled}
          isTimeDisabled={isTimeDisabled}
          locale={locale}
          firstDayOfWeek={firstDayOfWeek}
          labels={labels}
        />
      )}
    >
      <DateInput
        {...rest}
        type="datetime-local"
        id={field?.controlId ?? rest.id ?? ownId}
        value={current}
        min={min}
        max={max}
        blocked={blockedDate || blockedTime}
        message={labels?.unavailable ?? uiText(blockedDate ? "dateUnavailable" : "timeUnavailable")}
        disabled={disabled}
        readonly={readonly}
        variant={variant}
        required={field?.required() || "required" in rest}
        invalid={field?.invalid() || problem || rest["aria-invalid"] === "true"}
        aria-describedby={describe(field, null, rest["aria-describedby"])}
        oninput={inputHandler(oninput, isTouched, onValueChange)}
        onValueChange={set}
      />
    </PickerFrame>
  );
}

function DateTimePanel({ opened, date, time, onPick, onDone, min, max, dayStart, dayEnd, interval, minuteStep, isDateDisabled, isTimeDisabled, locale, firstDayOfWeek, labels, classes }) {
  const root = $ref();
  let day = $state(date); // the day picked here, which waits for a time
  // Each time it opens, and when the field changes, from what the field has.
  $effect(() => {
    opened;
    day = date;
  });
  // The list opens with its time in the middle, once the browser shows the popup.
  $effect(() => {
    if (!opened) return;
    const frame = requestAnimationFrame(() => {
      const list = root?.querySelector(".afw-ui-time-list");
      const row = list?.querySelector("[data-active]");
      if (row) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - row.offsetHeight) / 2;
    });
    return () => cancelAnimationFrame(frame);
  });
  const format = $derived(timeFormat(locale || router.locale || undefined));
  const isOff = (t, on) => Boolean(on && ((min && `${on}T${t}` < min.slice(0, 16)) || (max && `${on}T${t}` > max.slice(0, 16)) || isTimeDisabled?.(t, on)));
  const options = $derived(!interval ? [] : timesBetween(dayStart, dayEnd, interval).map((t) => ({ value: t, label: format(t), disabled: isOff(t, day) })));
  const chosen = $derived(day === date ? time : null);
  const near = $derived(options.find((o) => !o.disabled && time && o.value >= time)?.value);

  const pickDay = (next) => {
    day = next;
    if (time && !isOff(time, next)) onPick(`${next}T${time}`);
    root.querySelector('.afw-ui-time-list, [data-unit="hour"]')?.focus();
  };
  return (
    <div ref={root} class={["afw-ui-datetime", classes?.panel]}>
      <Calendar
        classes={classes}
        opened={opened}
        value={day}
        onValueChange={pickDay}
        min={min?.slice(0, 10)}
        max={max?.slice(0, 10)}
        isDateDisabled={isDateDisabled}
        locale={locale}
        firstDayOfWeek={firstDayOfWeek}
        labels={labels}
      />
      <div class={["afw-ui-datetime-times", classes?.times]}>
        {interval ? (
          <Listbox
            classes={classes}
            class={["afw-ui-time-list", classes?.list]}
            label={labels?.chooseTime ?? uiText("chooseTime")}
            options={options}
            disabled={!day}
            value={chosen}
            startAt={near}
            onValueChange={(t) => {
              onPick(`${day}T${t}`);
              onDone();
            }}
          />
        ) : (
          <TimeColumns
            classes={classes}
            opened={opened}
            disabled={!day}
            value={chosen}
            minuteStep={minuteStep}
            isOff={(t) => isOutside(t, dayStart, dayEnd) || isOff(t, day)}
            locale={locale}
            labels={labels}
            onPick={(t) => onPick(`${day}T${t}`)}
            onDone={onDone}
          />
        )}
      </div>
    </div>
  );
}
