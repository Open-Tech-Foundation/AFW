// TimePicker — a time typed in the browser's own time input, or picked beside it.
//
//   <Field label="Starts"><TimePicker name="from" value={from} onValueChange={(t) => (from = t)} /></Field>
//   <Field label="Visit"><TimePicker interval={30} min="08:00" max="18:00" /></Field>
//
// - The popup has a column each for hours and minutes, with `seconds` one for those, and AM and PM
//   where the locale has them. `minuteStep` shows fewer minutes.
// - With `interval` it is one list instead, with a time every so many minutes: for slots to book.
// - Values are text, "14:30", or `null`: what a form submits, whatever the user's clock.
//   `Temporal.PlainTime.from(value)` reads it.
// - The input shows and takes the time in the user's own format, any minute of it. A typed time
//   outside `min`/`max`, or one `isTimeDisabled` blocks, is reported as typed, and the form
//   won't submit it.
// - A `max` before `min` is on the next day: "22:00" to "06:00".

import { router, untracked } from "@opentf/afw";
import { inputHandler, leftAll, problemOf } from "../internal/binding.js";
import { isOutside, minutesOf, timeFormat, timeNow, timesBetween } from "../internal/times.js";
import { uiText } from "../internal/texts.js";
import { DateInput, PickerFrame } from "./DatePicker.jsx";
import { describe, FieldContext } from "./Field.jsx";
import { Listbox } from "./Listbox.jsx";
import { TimeColumns } from "./TimeColumns.jsx";

const CLOCK = "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 4.75V8l2.25 1.5";

export function TimePicker({ value, defaultValue, onValueChange, min, max, interval, minuteStep = 1, seconds = false, isTimeDisabled, disabled = false, readonly = false, variant, locale, labels, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const ownId = $id();
  const choose = $derived(labels?.choose ?? uiText("chooseTime"));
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
  // "14:30:00" is on the list as "14:30".
  const short = $derived(minutesOf(current) === null ? null : current.slice(0, 5));
  const format = $derived(timeFormat(locale || router.locale || undefined));
  const isOff = (t) => isOutside(t, min, max) || Boolean(isTimeDisabled?.(t));
  const options = $derived(!interval ? [] : timesBetween(min, max, interval).map((t) => ({ value: t, label: format(t), disabled: Boolean(isTimeDisabled?.(t)) })));
  // Where the list opens without a time that is on it: at the next one.
  const near = $derived(options.find((o) => !o.disabled && short && o.value >= short)?.value);

  return (
    <PickerFrame
      classes={classes}
      label={choose}
      disabled={disabled || readonly}
      icon={CLOCK}
      first='.afw-ui-time-list, [data-unit="hour"]'
      onLeave={leftAll(onblur, isTouched)}
      panel={(opened, close) => interval ? (
        <Listbox
          classes={classes}
          class={["afw-ui-time-list", classes?.list]}
          label={choose}
          options={options}
          value={short}
          startAt={near}
          onValueChange={(t) => {
            set(t);
            close();
          }}
        />
      ) : (
        <TimeColumns
          classes={classes}
          opened={opened()}
          value={current}
          minuteStep={minuteStep}
          seconds={seconds}
          isOff={isOff}
          locale={locale}
          labels={labels}
          onPick={set}
          onDone={close}
          onNow={isOff(timeNow(minuteStep)) ? undefined : (step) => {
            set(timeNow(step, seconds));
            close();
          }}
        />
      )}
    >
      <DateInput
        {...rest}
        type="time"
        id={field?.controlId ?? rest.id ?? ownId}
        value={current}
        min={min}
        max={max}
        step={rest.step ?? (seconds ? "1" : undefined)}
        blocked={Boolean(short && isTimeDisabled?.(short))}
        message={labels?.unavailable ?? uiText("timeUnavailable")}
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
