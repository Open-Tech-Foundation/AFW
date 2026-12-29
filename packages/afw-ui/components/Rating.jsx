// Rating — a score in stars, to give or to show.
//
//   <Field label="Your rating"><Rating value={stars} onValueChange={(n) => (stars = n)} /></Field>
//   <Rating readonly value={4.3} label="Average rating" />
//
// - To give: one native range input under the stars, so the arrow keys, a press, a drag and a
//   finger work, and `name` submits it. `step={0.5}` allows halves. Nothing given is 0; the
//   Home key or a drag past the first star goes back to it.
// - `readonly` shows a score of any fraction, as one image that says it.
// - `icon` is drawn in place of the star: an `<svg>` in `currentColor`, 1em wide.

import { given, inputHandler, left, problemOf } from "../internal/binding.js";
import { uiText } from "../internal/texts.js";
import { FieldContext } from "./Field.jsx";

const number = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function Rating({ value, defaultValue, max = 5, step = 1, readonly = false, disabled = false, size = "md", label, valueText, icon, onValueChange, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const ownId = $id();
  let internal = $state(defaultValue);
  let preview = $state(null); // under the pointer
  const limit = $derived(Math.max(1, Math.trunc(number(max))));
  const score = $derived(Math.min(limit, Math.max(0, number(isTouched ? given(value, isTouched) : (value ?? internal)))));
  const text = $derived(valueText?.(score, limit) ?? (score || readonly ? uiText("ratingValue", { value: String(score), max: limit }) : uiText("notRated")));

  const onPointerMove = (e) => {
    if (e.pointerType === "touch" || disabled) return;
    const box = e.currentTarget.getBoundingClientRect();
    const along = getComputedStyle(e.currentTarget).direction === "rtl" ? box.right - e.clientX : e.clientX - box.left;
    preview = Math.min(limit, Math.max(step, Math.ceil(((along / box.width) * limit) / step) * step));
  };

  return readonly ? (
    <span {...rest} class={["afw-ui-rating", rest.class]} role="img" aria-label={label ? `${label}: ${text}` : text} data-size={size}>
      <Stars classes={classes} count={limit} shown={score} icon={icon} />
    </span>
  ) : (
    <span
      class={["afw-ui-rating", classes?.root]}
      data-size={size}
      data-disabled={disabled ? "" : undefined}
      data-preview={preview === null ? undefined : ""}
      style={{ "--afw-ui-rating-max": limit, "--afw-ui-rating-step": step }}
      onpointermove={onPointerMove}
      onpointerleave={() => (preview = null)}
    >
      <Stars classes={classes} count={limit} shown={preview ?? score} icon={icon} />
      <input
        {...rest}
        type="range"
        id={field?.controlId ?? rest.id ?? ownId}
        class={["afw-ui-rating-input", rest.class]}
        min="0"
        max={limit}
        step={step}
        value={score}
        disabled={disabled ? true : undefined}
        aria-label={label}
        aria-valuetext={text}
        aria-describedby={field?.describedBy() ?? rest["aria-describedby"]}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        oninput={(e) => {
          inputHandler(oninput, isTouched, onValueChange)?.(e);
          internal = Number(e.currentTarget.value);
          preview = null;
          onValueChange?.(internal);
        }}
        onblur={left(onblur, isTouched)}
      />
    </span>
  );
}

// Two rows of the same stars, the filled one over the other and cut off at the score.
function Stars({ count, shown, icon, classes }) {
  const row = $derived(Array.from({ length: count }, (_, i) => i));
  return (
    <span class={["afw-ui-rating-stars", classes?.stars]} aria-hidden="true">
      <span class={["afw-ui-rating-row", classes?.row]}>{row.map((i) => <span key={i} class={["afw-ui-rating-star", classes?.star]}>{icon ? icon() : <Star />}</span>)}</span>
      <span class={["afw-ui-rating-row", classes?.row]} data-filled="" style={{ "--afw-ui-rating-part": `${(shown / count) * 100}%` }}>
        {row.map((i) => <span key={i} class={["afw-ui-rating-star", classes?.star]}>{icon ? icon() : <Star />}</span>)}
      </span>
    </span>
  );
}

function Star() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round">
      <path d="M12 3l2.75 5.75 6.25.85-4.55 4.4 1.1 6.25L12 17.25 6.45 20.25l1.1-6.25L3 9.6l6.25-.85z" />
    </svg>
  );
}
