// What `form.register("name")` of @opentf/afw-form hands a control, next to plain props:
// `value`, `onValueChange`, `oninput`, `onblur`, and `error` and `isTouched` as signals.
// A control that gets `isTouched` belongs to a form.

const read = (v) => (v !== null && typeof v === "object" && !("nodeType" in v) && "value" in v ? v.value : v);

// A list or an object can have an error per part; the control shows the first.
const firstOf = (v) => (v && typeof v === "object" ? Object.values(v).reduce((found, part) => found ?? firstOf(part), null) : v || null);

/** The error to show: not before the person has left the field or tried to submit. */
export const problemOf = (error, isTouched) => {
  if (!isTouched) return read(error) || null;
  return read(isTouched) ? firstOf(read(error)) : null;
};

/** The form's value. It gives "" for none, which is no number, list or choice. */
export const given = (value, isTouched) => (isTouched && value === "" ? null : value);

/** The `input` handler to call. The form's reads the DOM; `onValueChange` tells it the real value. */
export const inputHandler = (oninput, isTouched, onValueChange) => (isTouched && onValueChange ? undefined : oninput);

const RELEASES = ["mouseup", "pointercancel", "dragend"];

/**
 * A control's `blur` handler. The form's one can bring up an error, which moves the page: while
 * the mouse is down on a button, the button would move away and the click be lost. It waits for
 * the release, and still runs before the click.
 */
export const left = (onblur, isTouched) => (e) => {
  if (!isTouched || !document.querySelector(":active")) return onblur?.(e);
  const run = () => {
    for (const type of RELEASES) removeEventListener(type, run, true);
    onblur?.(e);
  };
  for (const type of RELEASES) addEventListener(type, run, true);
};

/** The same for a control made of several parts, on `focusout`: the focus has left them all. */
export const leftAll = (onblur, isTouched) => (e) => {
  if (!e.currentTarget.contains(e.relatedTarget)) left(onblur, isTouched)(e);
};
