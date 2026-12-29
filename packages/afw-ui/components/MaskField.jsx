// MaskField — text of a fixed form, whose punctuation is written for the person.
//
//   <Field label="Phone"><MaskField mask="(999) 999-9999" type="tel" value={phone} onValueChange={(v) => (phone = v)} /></Field>
//   <Field label="Plate"><MaskField mask="aa-999" uppercase /></Field>
//
// - `9` is a digit, `a` a letter, `*` either; `\` before one of them makes it a plain character.
//   Everything else is the mask's own. Pasting works with or without it.
// - The value is the text as shown. `onValueChange(value, typed)` also gives what was typed
//   alone: "(415) 555-0123" and "4155550123". `onComplete` runs when the last one is in.
// - A value that isn't complete doesn't pass the form's own check.
// Say the form in the label or the description too: a placeholder goes once someone types.
// Not for names, addresses or international phone numbers: they have no one form.

import { inputHandler, left, problemOf } from "../internal/binding.js";
import { applyMask, caretAfter, maskPattern, parseMask, slotCount, unmask } from "../internal/mask.js";
import { describe, FieldContext, GroupContext } from "./Field.jsx";

export function MaskField({ mask, value, defaultValue, type = "text", variant, uppercase = false, onValueChange, onComplete, oninput, onblur, error, isTouched, checked, ...rest }) {
  const field = $context(FieldContext);
  const group = $context(GroupContext);
  const ownId = $id();
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));

  const slots = $derived(parseMask(mask));
  const digits = $derived(slots.every((s) => !s.token || s.token === "9"));
  const rawOf = (text) => {
    const raw = unmask(slots, text);
    return uppercase ? raw.toUpperCase() : raw;
  };
  const shown = $derived(applyMask(slots, rawOf(String(value ?? defaultValue ?? ""))));

  let last = shown; // what the field last held
  $effect(() => {
    last = shown;
  });

  const onInput = (e) => {
    const input = e.currentTarget;
    if (e.isComposing) return; // half a letter: `compositionend` brings it
    const caret = input.selectionStart;
    let raw = rawOf(input.value);
    let typed = rawOf(input.value.slice(0, caret)).length;
    // Deleting one of the mask's own characters takes the typed one beside it: it would only
    // be written again.
    if (raw === rawOf(last) && input.value.length < last.length) {
      const chars = [...raw];
      if (e.inputType === "deleteContentBackward" && typed > 0) chars.splice(--typed, 1);
      else if (e.inputType === "deleteContentForward") chars.splice(typed, 1);
      raw = chars.join("");
    }
    const next = applyMask(slots, raw);
    if (next !== input.value) {
      input.value = next;
      const to = caretAfter(slots, raw, typed);
      input.setSelectionRange(to, to);
    }
    const changed = next !== last;
    last = next;
    inputHandler(oninput, isTouched, onValueChange)?.(e);
    if (!changed) return;
    onValueChange?.(next, raw);
    if ([...raw].length === slotCount(slots)) onComplete?.(next, raw);
  };

  return (
    <input
      {...rest}
      type={type}
      id={field?.controlId ?? rest.id ?? ownId}
      class={["afw-ui-input", "afw-ui-mask", rest.class]}
      data-variant={variant}
      dir={rest.dir ?? "ltr"}
      value={shown}
      inputmode={rest.inputmode ?? (digits ? "numeric" : "text")}
      pattern={maskPattern(slots)}
      autocapitalize={uppercase ? "characters" : (rest.autocapitalize ?? "none")}
      spellcheck="false"
      aria-describedby={describe(field, group, rest["aria-describedby"])}
      aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
      required={field?.required() || "required" in rest || undefined}
      oninput={onInput}
      oncompositionend={onInput}
      onblur={left(onblur, isTouched)}
    />
  );
}
