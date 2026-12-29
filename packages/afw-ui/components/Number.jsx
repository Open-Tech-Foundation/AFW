// NumberField — a quantity: typed, or stepped with the arrow keys or its − and + buttons.
//
//   <Field label="Seats"><NumberField name="seats" min={1} max={50} value={seats} onValueChange={(n) => (seats = n)} /></Field>
//   <Field label="Weight"><NumberField step={0.1} end="kg" /></Field>
//
// - The native number input: it submits a plain number, brings up the number keyboard, takes
//   the decimal sign of the user's language, and checks `min`, `max` and `step`.
// - `onValueChange` gets a number, or `null` while there is none ("", "-").
// - A typed number out of range is reported as typed, and the form won't submit it. The
//   buttons and arrow keys stop at the limits.
// - Not for codes (a card, a ZIP code, a one-time code): those are text, `inputmode="numeric"`.
//
// Slider — a value picked by feel from a range, where the exact number matters less.
//
//   <Field label="Volume"><Slider value={volume} onValueChange={(n) => (volume = n)} /></Field>
//   <Slider aria-label="Budget" min={0} max={5000} step={50} format={(n) => `$${n}`} onValueCommit={save} />
//
// - The native range input, so arrows, Page Up/Down, Home/End, touch and a press on the track
//   work. `onValueChange` runs all along a drag, `onValueCommit` once at its end.
// - `format` is what is shown beside it and what screen readers say. `showValue={false}` hides
//   the text.
//
// RangeSlider — a low and a high value on one track, such as a price filter.
//
//   <Field label="Price"><RangeSlider max={500} value={price} onValueChange={(p) => (price = p)} /></Field>
//
// - The value is `[low, high]`; without one it is the whole range. `startName` and `endName`
//   submit the two.
// - Two native range inputs, so each thumb is a Tab stop with the same keys. Each is clipped
//   halfway between the thumbs: a press on the track moves the nearer one.
// - A thumb stops at the other. Thumbs on the same value come apart whichever way you drag.

import { describe, FieldContext, GroupContext, InputGroup } from "./Field.jsx";
import { given, inputHandler, left, leftAll, problemOf } from "../internal/binding.js";
import { uiText } from "../internal/texts.js";

const numberOf = (text) => (text === "" ? null : Number(text));
const HOLD = 400; // ms before a held button repeats
const REPEAT = 60;
const rangeTexts = () => ({ start: uiText("minimum"), end: uiText("maximum") });

// A form reset changes its inputs without an event; `run` is called once it has.
function onFormReset(input, run) {
  const { form } = input;
  const later = () => setTimeout(run);
  form?.addEventListener("reset", later);
  return () => form?.removeEventListener("reset", later);
}

export function NumberField({
  value,
  min,
  max,
  step = 1,
  disabled = false,
  readonly = false,
  variant,
  start,
  end,
  decreaseLabel,
  increaseLabel,
  onValueChange,
  oninput,
  onblur,
  error,
  isTouched,
  checked,
  classes,
  ...rest
}) {
  return (
    <InputGroup class={["afw-ui-number", classes?.root]} classes={classes} start={start} end={end}>
      <NumberInput
        {...rest}
        classes={classes}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        readonly={readonly}
        variant={variant}
        decreaseLabel={decreaseLabel}
        increaseLabel={increaseLabel}
        onValueChange={onValueChange}
        oninput={oninput}
        onblur={onblur}
        error={error}
        isTouched={isTouched}
      />
    </InputGroup>
  );
}

// Inside the group, to be described by the text around it.
function NumberInput({ value, min, max, step, disabled, readonly, variant, decreaseLabel, increaseLabel, onValueChange, oninput, onblur, error, isTouched, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const group = $context(GroupContext);
  const ownId = $id();
  const id = $derived(field?.controlId ?? rest.id ?? ownId);
  const input = $ref();
  const number = $derived(given(value, isTouched));
  let now = $state(number ?? null);
  const first = number ?? "";

  // Written only when the number differs: "1.", "1.0" and "-" are on their way to a number, and
  // assigning the value would take away what was typed.
  $effect(() => {
    if (number === undefined || !input) return;
    if (numberOf(input.value) !== number) input.value = String(number ?? "");
    now = number;
  });

  // The wheel must scroll the page, not change a number that has the focus.
  onMount(() => {
    const blur = () => document.activeElement === input && input.blur();
    input.addEventListener("wheel", blur, { passive: true });
    return () => {
      input.removeEventListener("wheel", blur);
      stop();
    };
  });

  const change = (e) => {
    inputHandler(oninput, isTouched, onValueChange)?.(e);
    now = numberOf(input.value);
    onValueChange?.(now);
  };
  const atMin = $derived(now !== null && min !== undefined && min !== null && now <= Number(min));
  const atMax = $derived(now !== null && max !== undefined && max !== null && now >= Number(max));

  const stepBy = (by) => {
    if (input.matches(":disabled") || input.readOnly) return false;
    const before = input.value;
    if (input.step === "any") input.value = String((numberOf(before) ?? 0) + by);
    else if (by > 0) input.stepUp();
    else input.stepDown();
    if (input.value === before) return false;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  };

  // A press steps once, on `click` (so a tap that turns into a scroll does nothing). Held, it
  // repeats, and the click that ends the hold is not one more step.
  let timer;
  let held = false;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    if (held) input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const hold = (e, by) => {
    held = false;
    if (e.button !== 0) return;
    const again = () => {
      held = true;
      if (stepBy(by)) timer = setTimeout(again, REPEAT);
    };
    timer = setTimeout(again, HOLD);
  };
  const press = (by) => {
    if (held) {
      held = false;
      return;
    }
    if (stepBy(by)) input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  return (
    <>
      <input
        {...rest}
        ref={input}
        type="number"
        id={id}
        class={["afw-ui-input", rest.class]}
        data-variant={variant}
        min={min}
        max={max}
        step={step}
        value={first}
        disabled={disabled}
        readonly={readonly}
        aria-describedby={describe(field, group, rest["aria-describedby"])}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        required={field?.required() || "required" in rest || undefined}
        oninput={change}
        onblur={left(onblur, isTouched)}
      />
      {/* Not Tab stops: the arrow keys do the same in the input. */}
      <span class={["afw-ui-number-steps", classes?.steps]} onmousedown={(e) => e.preventDefault()} oncontextmenu={(e) => e.preventDefault()}>
        <button type="button" tabindex="-1" aria-label={decreaseLabel ?? uiText("decrease")} aria-controls={id} disabled={disabled || readonly} aria-disabled={atMin ? "true" : undefined}
          onpointerdown={(e) => hold(e, -1)} onpointerup={stop} onpointercancel={stop} onpointerleave={stop} onclick={() => press(-1)}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8" /></svg>
        </button>
        <button type="button" tabindex="-1" aria-label={increaseLabel ?? uiText("increase")} aria-controls={id} disabled={disabled || readonly} aria-disabled={atMax ? "true" : undefined}
          onpointerdown={(e) => hold(e, 1)} onpointerup={stop} onpointercancel={stop} onpointerleave={stop} onclick={() => press(1)}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8M8 4v8" /></svg>
        </button>
      </span>
    </>
  );
}

export function Slider({ value, min = 0, max = 100, step = 1, disabled = false, format, showValue = true, onValueChange, onValueCommit, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const number = $derived(given(value, isTouched));
  const ownId = $id();
  const input = $ref();
  // Where the thumb is: the app's value, then wherever it was moved, so the fill and the text
  // follow it even when the app keeps passing the same value. Without one it starts in the
  // middle, as the browser does.
  const middle = () => min + (max - min) / 2;
  let own = $state(number ?? middle());
  const now = $derived(Math.min(Math.max(own, min), Math.max(min, max)));
  const say = (n) => String(format ? format(n) : n);
  const text = $derived(say(now));
  const filled = $derived(max > min ? (now - min) / (max - min) : 0);

  $effect(() => {
    if (number !== undefined && number !== null) own = number;
    else if (isTouched) own = middle(); // the form was reset to no value
  });
  // After `min` and `max`: the browser clamps a value to the limits it has at that moment.
  $effect(() => {
    const next = [min, max, step, now].map(String)[3];
    if (input && input.value !== next) input.value = next;
  });
  const first = now;
  onMount(() =>
    onFormReset(input, () => {
      own = first;
      input.value = String(first);
      onValueChange?.(first);
    }),
  );

  return (
    <span class={["afw-ui-slider", classes?.root]} data-disabled={disabled ? "" : undefined}>
      <input
        {...rest}
        ref={input}
        type="range"
        id={field?.controlId ?? rest.id ?? ownId}
        class={["afw-ui-slider-input", rest.class]}
        style={`--afw-ui-filled:${filled}`}
        min={min}
        max={max}
        step={step}
        value={now}
        disabled={disabled}
        aria-valuetext={format ? text : undefined}
        aria-describedby={describe(field, null, rest["aria-describedby"])}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        oninput={(e) => {
          inputHandler(oninput, isTouched, onValueChange)?.(e);
          own = Number(e.currentTarget.value);
          onValueChange?.(own);
        }}
        onchange={(e) => onValueCommit?.(Number(e.currentTarget.value))}
        onblur={left(onblur, isTouched)}
      />
      {showValue ? (
        // The texts of both ends hold its width, so the track keeps its length during a drag.
        <span class={["afw-ui-slider-value", classes?.value]} aria-hidden="true" data-min={say(min)} data-max={say(max)}>{text}</span>
      ) : null}
    </span>
  );
}

export function RangeSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  startName,
  endName,
  format,
  showValue = true,
  labels,
  onValueChange,
  onValueCommit,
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
  const range = $derived(given(value, isTouched));
  const ownId = $id();
  const lowInput = $ref();
  const highInput = $ref();
  const names = $derived({ ...rangeTexts(), ...labels });
  // Its own state, which follows `value`. `null` is the whole range, also when the limits change.
  let own = $state(range ?? null);
  const pair = $derived(
    (own ?? [min, max]).map((n) => Math.min(Math.max(n, min), Math.max(min, max))).sort((a, b) => a - b),
  );
  const low = $derived(pair[0]);
  const high = $derived(pair[1]);
  const say = (n) => String(format ? format(n) : n);
  const both = (a, b) => `${say(a)} – ${say(b)}`;
  const part = (n) => (max > min ? (n - min) / (max - min) : 0);
  const invalid = $derived(field?.invalid() || problem || rest["aria-invalid"] === "true");
  const first = range ?? null;

  let held = $state(null); // the thumb a drag is moving: 0 or 1
  let together = null; // where both thumbs were when a press began
  let before = null; // the value until the change that isn't committed yet

  $effect(() => {
    if (range !== undefined && range !== null) own = range;
    else if (isTouched) own = null;
  });
  const write = (a, b) => {
    if (lowInput.value !== String(a)) lowInput.value = String(a);
    if (highInput.value !== String(b)) highInput.value = String(b);
  };
  // After `min` and `max`: the browser clamps a value to the limits it has at that moment.
  $effect(() => {
    const [, , , a, b] = [min, max, step, low, high];
    if (lowInput) write(a, b);
  });

  const commit = () => {
    if (before === null) return;
    const was = before;
    before = null;
    if (was !== pair.join()) onValueCommit?.([low, high]);
  };
  const change = (e, side) => {
    const to = Number(e.currentTarget.value);
    let next = side === 0 ? [Math.min(to, high), high] : [low, Math.max(to, low)];
    let moved = side;
    if (together !== null) {
      next = to < together ? [to, together] : [together, to];
      if (to !== together) moved = to < together ? 0 : 1;
    }
    if (held !== null) held = moved;
    else if (moved !== side) (moved ? highInput : lowInput).focus({ preventScroll: true });
    const changed = next[0] !== low || next[1] !== high;
    if (changed) {
      before ??= pair.join();
      own = next;
    }
    write(next[0], next[1]); // a thumb dragged past the other goes back to it
    if (changed) onValueChange?.(next);
  };
  const press = (side) => {
    if (disabled) return;
    together = low === high ? low : null;
    held = side;
    const release = () => {
      removeEventListener("pointerup", release);
      removeEventListener("pointercancel", release);
      const last = held;
      held = null;
      if (last !== side && last !== null) (last ? highInput : lowInput).focus({ preventScroll: true });
      commit(); // the browser reports no change for a thumb we have put back
    };
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);
  };
  const byKey = () => {
    together = null;
  };

  onMount(() =>
    onFormReset(lowInput, () => {
      own = first;
      write(low, high);
      onValueChange?.([low, high]);
    }),
  );

  return (
    <span
      {...rest}
      class={["afw-ui-slider", rest.class]}
      role="group"
      onfocusout={leftAll(onblur, isTouched)}
      aria-labelledby={field?.labelId ?? rest["aria-labelledby"]}
      aria-describedby={describe(field, null, rest["aria-describedby"])}
      data-disabled={disabled ? "" : undefined}
    >
      <span class={["afw-ui-slider-pair", classes?.pair]} style={`--afw-ui-low:${part(low)};--afw-ui-high:${part(high)}`}>
        <span class={["afw-ui-slider-rail", classes?.rail]} />
        <input
          ref={lowInput}
          type="range"
          id={field?.controlId ?? ownId}
          class={["afw-ui-slider-input", classes?.input]}
          data-thumb="start"
          data-held={held === 0 ? "" : undefined}
          name={startName}
          aria-label={names.start}
          min={min}
          max={max}
          step={step}
          value={low}
          disabled={disabled}
          aria-valuetext={format ? say(low) : undefined}
          aria-invalid={invalid ? "true" : undefined}
          onpointerdown={() => press(0)}
          onkeydown={byKey}
          onkeyup={commit}
          oninput={(e) => change(e, 0)}
          onchange={commit}
        />
        <input
          ref={highInput}
          type="range"
          class={["afw-ui-slider-input", classes?.input]}
          data-thumb="end"
          data-held={held === 1 ? "" : undefined}
          name={endName}
          aria-label={names.end}
          min={min}
          max={max}
          step={step}
          value={high}
          disabled={disabled}
          aria-valuetext={format ? say(high) : undefined}
          aria-invalid={invalid ? "true" : undefined}
          onpointerdown={() => press(1)}
          onkeydown={byKey}
          onkeyup={commit}
          oninput={(e) => change(e, 1)}
          onchange={commit}
        />
      </span>
      {showValue ? (
        <span class={["afw-ui-slider-value", classes?.value]} aria-hidden="true" data-min={both(min, min)} data-max={both(max, max)}>{both(low, high)}</span>
      ) : null}
    </span>
  );
}
