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

import { describe, FieldContext, GroupContext, InputGroup } from "./Field.jsx";

const numberOf = (text) => (text === "" ? null : Number(text));
const HOLD = 400; // ms before a held button repeats
const REPEAT = 60;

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
  decreaseLabel = "Decrease",
  increaseLabel = "Increase",
  onValueChange,
  ...rest
}) {
  return (
    <InputGroup class="afw-ui-number" start={start} end={end}>
      <NumberInput
        {...rest}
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
      />
    </InputGroup>
  );
}

// Inside the group, to be described by the text around it.
function NumberInput({ value, min, max, step, disabled, readonly, variant, decreaseLabel, increaseLabel, onValueChange, ...rest }) {
  const field = $context(FieldContext);
  const group = $context(GroupContext);
  const ownId = $id();
  const id = field?.controlId ?? rest.id ?? ownId;
  const input = $ref();
  let now = $state(value ?? null);
  const first = value ?? "";

  // Written only when the number differs: "1.", "1.0" and "-" are on their way to a number, and
  // assigning the value would take away what was typed.
  $effect(() => {
    if (value === undefined || !input) return;
    if (numberOf(input.value) !== (value ?? null)) input.value = String(value ?? "");
    now = value ?? null;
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

  const change = () => {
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
        aria-invalid={field?.invalid() ? "true" : rest["aria-invalid"]}
        required={field?.required() || "required" in rest || undefined}
        oninput={change}
      />
      {/* Not Tab stops: the arrow keys do the same in the input. */}
      <span class="afw-ui-number-steps" onmousedown={(e) => e.preventDefault()} oncontextmenu={(e) => e.preventDefault()}>
        <button type="button" tabindex="-1" aria-label={decreaseLabel} aria-controls={id} disabled={disabled || readonly} aria-disabled={atMin ? "true" : undefined}
          onpointerdown={(e) => hold(e, -1)} onpointerup={stop} onpointercancel={stop} onpointerleave={stop} onclick={() => press(-1)}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8" /></svg>
        </button>
        <button type="button" tabindex="-1" aria-label={increaseLabel} aria-controls={id} disabled={disabled || readonly} aria-disabled={atMax ? "true" : undefined}
          onpointerdown={(e) => hold(e, 1)} onpointerup={stop} onpointercancel={stop} onpointerleave={stop} onclick={() => press(1)}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8M8 4v8" /></svg>
        </button>
      </span>
    </>
  );
}

export function Slider({ value, min = 0, max = 100, step = 1, disabled = false, format, showValue = true, onValueChange, onValueCommit, ...rest }) {
  const field = $context(FieldContext);
  const ownId = $id();
  const input = $ref();
  // Where the thumb is: the app's value, then wherever it was moved, so the fill and the text
  // follow it even when the app keeps passing the same value. Without one it starts in the
  // middle, as the browser does.
  let own = $state(value ?? min + (max - min) / 2);
  const now = $derived(Math.min(Math.max(own, min), Math.max(min, max)));
  const say = (n) => String(format ? format(n) : n);
  const text = $derived(say(now));
  const filled = $derived(max > min ? (now - min) / (max - min) : 0);

  $effect(() => {
    if (value !== undefined && value !== null) own = value;
  });
  // After `min` and `max`: the browser clamps a value to the limits it has at that moment.
  $effect(() => {
    const next = [min, max, step, now].map(String)[3];
    if (input && input.value !== next) input.value = next;
  });

  return (
    <span class="afw-ui-slider" data-disabled={disabled ? "" : undefined}>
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
        aria-invalid={field?.invalid() ? "true" : rest["aria-invalid"]}
        oninput={(e) => {
          own = Number(e.currentTarget.value);
          onValueChange?.(own);
        }}
        onchange={(e) => onValueCommit?.(Number(e.currentTarget.value))}
      />
      {showValue ? (
        // The texts of both ends hold its width, so the track keeps its length during a drag.
        <span class="afw-ui-slider-value" aria-hidden="true" data-min={say(min)} data-max={say(max)}>{text}</span>
      ) : null}
    </span>
  );
}
