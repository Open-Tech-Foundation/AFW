// OtpField — a one-time code from a message or an authenticator app.
//
//   <Field label="Code" description="We sent it to your phone.">
//     <OtpField name="code" value={code} onValueChange={(v) => (code = v)} onComplete={verify} />
//   </Field>
//
// One native input drawn as boxes, not an input per digit: the browser can fill in the code
// from the message, pasting works, and a screen reader reads one field. A code is text, so
// "012345" keeps its zero. Pasted spaces and dashes are dropped. `letters` allows A–Z too.

import { inputHandler, left, problemOf } from "../internal/binding.js";
import { describe, FieldContext } from "./Field.jsx";

export function OtpField({ value, length = 6, letters = false, onValueChange, onComplete, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  const field = $context(FieldContext);
  const ownId = $id();
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));

  const clean = (text) => text.replace(letters ? /[^a-z0-9]/gi : /[^0-9]/g, "").slice(0, length);
  let last = String(value ?? "");
  const onInput = (e) => {
    const input = e.currentTarget;
    const next = clean(input.value);
    if (next !== input.value) {
      const caret = clean(input.value.slice(0, input.selectionStart)).length;
      input.value = next;
      input.setSelectionRange(caret, caret);
    }
    inputHandler(oninput, isTouched, onValueChange)?.(e);
    if (next === last) return; // one key too many changes nothing
    last = next;
    onValueChange?.(next);
    if (next.length === length) onComplete?.(next);
  };
  // The app may clear it, for another try with the same code.
  $effect(() => {
    last = String(value ?? "");
  });

  return (
    <div class={["afw-ui-otp", classes?.root]} dir="ltr" style={{ "--afw-ui-otp-n": length }}>
      <div class={["afw-ui-otp-boxes", classes?.boxes]}>
        <input
          {...rest}
          type="text"
          id={field?.controlId ?? rest.id ?? ownId}
          class={["afw-ui-otp-input", rest.class]}
          value={value}
          inputmode={letters ? "text" : "numeric"}
          pattern={`[${letters ? "A-Za-z" : ""}0-9]{${length}}`}
          autocomplete={rest.autocomplete ?? "one-time-code"}
          autocapitalize={letters ? "characters" : "none"}
          spellcheck="false"
          aria-describedby={describe(field, null, rest["aria-describedby"])}
          aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
          required={field?.required() || "required" in rest || undefined}
          oninput={onInput}
          onblur={left(onblur, isTouched)}
        />
        {Array.from({ length }, (_, i) => <span key={i} class={["afw-ui-otp-box", classes?.box]} aria-hidden="true"></span>)}
      </div>
    </div>
  );
}
