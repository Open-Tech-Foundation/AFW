// DatePicker, DateRangePicker — a date typed in the browser's own date input, or picked from a
// <Calendar> beside it.
//
//   <Field label="Due"><DatePicker name="due" min="2026-01-01" value={due} onValueChange={(d) => (due = d)} /></Field>
//   <Field label="Stay"><DateRangePicker value={stay} onValueChange={(r) => (stay = r)} startName="from" endName="to" /></Field>
//
// - Values are text, "2026-12-23", or `null`; a range is `{ start, end }`. That is what a form
//   submits, and no time zone can move it by a day. `Temporal.PlainDate.from(value)` reads it.
// - The input shows and takes the date in the user's own format. A typed date outside `min`/`max`,
//   or one `isDateDisabled` blocks, is reported as typed, and the form won't submit it.
// - On a touch screen a tap on the input opens the phone's picker; the button opens the calendar.
// - Picking closes the calendar (a range: its second day), and focus goes back to the button.
// - `presets` on a range puts quick choices beside the calendar. Alone it is a common set; or list
//   the names you want ("today", "last7Days", "thisMonth", …) and your own
//   `{ label, range: { start, end } }`, where `range` may be a function. A choice is cut to
//   `min` and `max`: with `max` today, "thisMonth" is the month so far.
//
//   <DateRangePicker presets={["last7Days", "last30Days", { label: "Season 2026", range: SEASON }]} />


import { router, untracked } from "@opentf/afw";
import { inputHandler, leftAll, problemOf } from "../internal/binding.js";
import { firstDayOf, LAST_DAYS, presetRange, today, validDate } from "../internal/dates.js";
import { invoker } from "../internal/invoke.js";
import { tether } from "../internal/position.js";
import { viewport } from "../internal/responsive.js";
import { uiText } from "../internal/texts.js";
import { Calendar } from "./Calendar.jsx";
import { describe, FieldContext } from "./Field.jsx";

const texts = () => ({
  choose: uiText("chooseDate"),
  chooseRange: uiText("chooseDates"),
  start: uiText("startDate"),
  end: uiText("endDate"),
  unavailable: uiText("dateUnavailable"),
  presets: uiText("datePresets"),
  preset: (name) => {
    const days = LAST_DAYS.exec(name)?.[1];
    return days ? uiText("lastDays", { count: Number(days) }) : uiText(name);
  },
});

// `type="time"` is TimePicker's, "datetime-local" DateTimePicker's.
export function DateInput({ type = "date", value, min, max, blocked, disabled, readonly, required, invalid, variant, message, onValueChange, oninput, ...rest }) {
  const input = $ref();
  const initial = value ?? "";
  // Written only when it differs: half a typed date reads as "", and assigning would erase it.
  $effect(() => {
    const next = value ?? "";
    if (input && input.value !== next) input.value = next;
    input?.setCustomValidity(blocked ? message : "");
  });
  // A form reset changes the input without an event: read it back, once the form is done.
  onMount(() => {
    const form = input.form;
    const onReset = () => setTimeout(() => onValueChange(input.value || null));
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  });
  return (
    <input
      {...rest}
      ref={input}
      type={type}
      class={["afw-ui-input", "afw-ui-date-input", rest.class]}
      data-variant={variant}
      data-empty={value ? undefined : ""}
      value={initial}
      min={min}
      max={max ?? (type === "date" ? "9999-12-31" : type === "datetime-local" ? "9999-12-31T23:59" : undefined)}
      disabled={disabled}
      readonly={readonly}
      required={required || undefined}
      aria-invalid={invalid ? "true" : undefined}
      oninput={(e) => {
        oninput?.(e);
        onValueChange(e.currentTarget.value || null);
      }}
      onclick={(e) => {
        // Where a click opens the browser's own calendar (Firefox, Safari), there would be two.
        if (matchMedia("(pointer: fine)").matches) e.preventDefault();
      }}
    />
  );
}

export const CALENDAR = "M2.5 4.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1zM2.5 6.75h11M5.25 2v2.5M10.75 2v2.5";

// A date's frame: what is picked closes it, for a range its second day.
const COMMON = ["today", "yesterday", "last7Days", "last30Days", "thisMonth", "lastMonth"];

// `{ label, range }` for each; a range is null when nothing of it can be chosen.
function presetsOf(presets, { min, max, isDateDisabled, locale, firstDayOfWeek }, text) {
  const now = today();
  const first = firstDayOfWeek ?? firstDayOf(locale || router.locale || "en");
  return (Array.isArray(presets) ? presets : COMMON).map((preset) => {
    const own = typeof preset === "object";
    const wanted = own ? (typeof preset.range === "function" ? preset.range() : preset.range) : presetRange(preset, now, first);
    const start = min && wanted.start < min ? min : wanted.start;
    const end = max && wanted.end > max ? max : wanted.end;
    const free = start <= end && !isDateDisabled?.(start) && !isDateDisabled?.(end);
    return { label: own ? preset.label : text.preset(preset), range: free ? { start, end } : null };
  });
}

// Quick choices for a range. Drawn when the popup opens, so "today" is the day it is then.
function Presets({ presets, value, calendar, text, onChoose, classes }) {
  const rows = $derived(presetsOf(presets, calendar, text));
  return (
    <div class={["afw-ui-date-presets", classes?.presets]} role="group" aria-label={text.presets}>
      {rows.map((row) => (
        <button
          key={row.label}
          type="button"
          class={["afw-ui-date-preset", classes?.preset]}
          aria-pressed={row.range && value?.start === row.range.start && value?.end === row.range.end ? "true" : "false"}
          disabled={!row.range}
          onclick={() => onChoose(row.range)}
        >
          {row.label}
        </button>
      ))}
    </div>
  );
}

function DateFrame({ label, disabled, range, months, calendar, value, presets, text, onPick, onLeave, children, classes }) {
  return (
    <PickerFrame
      classes={classes}
      label={label}
      disabled={disabled}
      range={range}
      icon={CALENDAR}
      first='.afw-ui-calendar-day[tabindex="0"]'
      onLeave={onLeave}
      panel={(opened, close) => (
        <div class={["afw-ui-date-panel", classes?.panel]}>
          {presets && opened() ? (
            <Presets
              classes={classes}
              presets={presets}
              value={value}
              calendar={calendar}
              text={text}
              onChoose={(next) => {
                onPick(next);
                close();
              }}
            />
          ) : null}
          <Calendar
            classes={classes}
            opened={opened()}
            range={range}
            months={months}
            value={value}
            onValueChange={(next) => {
              onPick(next);
              if (!range || next.end) close();
            }}
            min={calendar.min}
            max={calendar.max}
            isDateDisabled={calendar.isDateDisabled}
            locale={calendar.locale}
            firstDayOfWeek={calendar.firstDayOfWeek}
            labels={calendar.labels}
          />
        </div>
      )}
    >
      {children}
    </PickerFrame>
  );
}

// The frame, the button and the popup. `children` are the inputs, `panel(opened, close)` draws
// what the popup holds and `first` selects what gets the focus in it.
export function PickerFrame({ label, disabled, range = false, icon, first, panel, onLeave, children, classes }) {
  const popupId = $id();
  const box = $ref();
  const button = $ref();
  const popup = $ref();
  let open = $state(false);
  let opened = $state(0); // how often; 0 renders no calendar

  onMount(() => {
    invoker(button);
    const stop = tether(popup, box, "bottom-start");
    const onToggle = (e) => {
      open = e.newState === "open";
      if (open) popup.querySelector(first)?.focus();
    };
    popup.addEventListener("toggle", onToggle);
    return () => {
      stop();
      popup.removeEventListener("toggle", onToggle);
    };
  });

  const close = () => popup.hidePopover(); // focus returns to the button

  return (
    <div ref={box} class={["afw-ui-input-group afw-ui-date", classes?.root]} data-range={range ? "" : undefined} onfocusout={onLeave}>
      <span
        class={["afw-ui-date-inputs", classes?.inputs]}
        onkeydown={(e) => {
          // The browser's keys for its own calendar open ours.
          if (e.key !== " " && e.key !== "F4" && !(e.altKey && e.key === "ArrowDown")) return;
          e.preventDefault();
          button.click();
        }}
      >
        {children}
      </span>
      <button
        ref={button}
        type="button"
        class={["afw-ui-date-button", classes?.button]}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open ? "true" : "false"}
        commandfor={popupId}
        command="toggle-popover"
        disabled={disabled}
        onclick={() => {
          if (!open) opened++; // drawn before the browser shows the popup, so it opens at its size
        }}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
      </button>
      <div ref={popup} id={popupId} popover="auto" role="dialog" aria-label={label} class={["afw-ui-popover afw-ui-date-popup", classes?.popup]} data-placement="bottom-start">
        {opened ? panel(() => opened, close) : null}
      </div>
    </div>
  );
}

export function DatePicker({
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  isDateDisabled,
  disabled = false,
  readonly = false,
  variant,
  locale,
  firstDayOfWeek,
  labels,
  oninput,
  onblur,
  error,
  isTouched,
  checked,
  classes,
  ...rest
}) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const ownId = $id();
  const text = $derived({ ...texts(), ...labels });
  let current = $state(value ?? defaultValue ?? null);
  let given = value;
  $effect(() => {
    const next = value; // null is a value too, so the picker's own state follows it
    untracked(() => {
      if (next === given) return;
      given = next;
      current = next ?? null;
    });
  });
  const set = (next) => {
    current = next;
    onValueChange?.(next);
  };
  return (
    <DateFrame classes={classes} label={text.choose} disabled={disabled || readonly} range={false} months={1} value={current} onPick={set} onLeave={leftAll(onblur, isTouched)} calendar={{ min, max, isDateDisabled, locale, firstDayOfWeek, labels }}>
      <DateInput
        {...rest}
        id={field?.controlId ?? rest.id ?? ownId}
        value={current}
        min={min}
        max={max}
        blocked={Boolean(validDate(current) && isDateDisabled?.(current))}
        message={text.unavailable}
        disabled={disabled}
        readonly={readonly}
        variant={variant}
        required={field?.required() || "required" in rest}
        invalid={field?.invalid() || problem || rest["aria-invalid"] === "true"}
        aria-describedby={describe(field, null, rest["aria-describedby"])}
        oninput={inputHandler(oninput, isTouched, onValueChange)}
        onValueChange={set}
      />
    </DateFrame>
  );
}

const NONE = { start: null, end: null };

export function DateRangePicker({
  value,
  defaultValue,
  onValueChange,
  startName,
  endName,
  min,
  max,
  isDateDisabled,
  disabled = false,
  readonly = false,
  variant,
  locale,
  firstDayOfWeek,
  labels,
  presets,
  oninput,
  onblur,
  error,
  isTouched,
  checked,
  classes,
  ...rest
}) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const ownId = $id();
  const text = $derived({ ...texts(), ...labels });
  let current = $state(value || defaultValue || NONE);
  let given = value;
  $effect(() => {
    const next = value; // null is a value too, so the picker's own state follows it
    untracked(() => {
      if (next === given) return;
      given = next;
      current = next || NONE;
    });
  });
  const isBlocked = (date) => Boolean(validDate(date) && isDateDisabled?.(date));
  const set = (next) => {
    current = next;
    onValueChange?.(next);
  };
  const describedBy = $derived(describe(field, null, rest["aria-describedby"]));
  const required = $derived(field?.required() || "required" in rest);
  const invalid = $derived(field?.invalid() || problem || rest["aria-invalid"] === "true");
  return (
    <div {...rest} class={["afw-ui-date-range", rest.class]} role="group" aria-labelledby={field?.labelId ?? rest["aria-labelledby"]} aria-describedby={describedBy}>
      <DateFrame classes={classes} label={text.chooseRange} presets={presets} text={text} disabled={disabled || readonly} range={true} months={viewport.atLeast("sm") ? 2 : 1} value={current} onPick={set} onLeave={leftAll(onblur, isTouched)} calendar={{ min, max, isDateDisabled, locale, firstDayOfWeek, labels }}>
        <DateInput
          id={field?.controlId ?? ownId}
          aria-label={text.start}
          name={startName}
          value={current.start}
          min={min}
          max={max}
          blocked={isBlocked(current.start)}
          message={text.unavailable}
          disabled={disabled}
          readonly={readonly}
          variant={variant}
          required={required}
          invalid={invalid}
          onValueChange={(start) => set({ start, end: current.end ?? null })}
        />
        <span class={["afw-ui-date-dash", classes?.dash]} aria-hidden="true">–</span>
        <DateInput
          aria-label={text.end}
          name={endName}
          value={current.end}
          min={validDate(current.start) ?? min}
          max={max}
          blocked={isBlocked(current.end)}
          message={text.unavailable}
          disabled={disabled}
          readonly={readonly}
          variant={variant}
          required={required}
          invalid={invalid}
          onValueChange={(end) => set({ start: current.start ?? null, end })}
        />
      </DateFrame>
    </div>
  );
}
