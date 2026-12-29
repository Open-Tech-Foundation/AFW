// Field — a label, an optional description and an error message, linked to one control.
//
//   <Field label="Email" description="We only use it for receipts." error={errors.email} required>
//     <TextField name="email" type="email" autocomplete="email" />
//   </Field>
//
// The control inside (TextField, Textarea, Select, Checkbox, Switch) reads the field's
// context: it takes the field's id (so the <label for> names it), `aria-describedby` the
// description and — while there is one — the error, `aria-invalid` while invalid, and
// `required`. A control works on its own too, with its own id.
//
//   <Field label="Amount"><InputGroup start="$" end="USD"><TextField inputmode="decimal" /></InputGroup></Field>
//   <Field label="Password"><PasswordField autocomplete="current-password" /></Field>
//
// With @opentf/afw-form, spread the field onto the control. `Field` shows its error once the
// person has left the control or tried to submit:
//
//   <Field label="Email"><TextField {...form.register("email")} type="email" /></Field>
//
// `count` on a TextField or Textarea shows how much is written: "120 / 200". `count` alone uses
// `maxlength`, where the browser stops the typing and cuts what is pasted. `count={200}` lets
// people go over, says by how much, and leaves the error to you.
//
//   <Field label="About you"><Textarea count={200} /></Field>
//
// Leave out `label` for a control that has its own, such as a Checkbox.

import { ContextProvider, createContext } from "@opentf/afw";
import { announce } from "../internal/announce.js";
import { inputHandler, left, problemOf } from "../internal/binding.js";
import { uiText } from "../internal/texts.js";
import { VisuallyHidden } from "./Button.jsx";

export const FieldContext = createContext(null);
export const GroupContext = createContext(null);

// A control's description: the field's (or its own), and the text around it in a group.
export const describe = (field, group, own) => [group?.describedBy(), field?.describedBy() ?? own].filter(Boolean).join(" ") || undefined;

export function Field({ label, description, error, required = false, children, classes, ...rest }) {
  const controlId = $id();
  const descriptionId = $id();
  const errorId = $id();
  const labelId = $id();
  let reported = $state(null); // reads the control's own error
  const message = $derived(error || reported?.());
  const api = {
    controlId,
    labelId: label ? labelId : undefined,
    required: () => Boolean(required),
    invalid: () => Boolean(message),
    report: (read) => {
      reported = read;
      return () => (reported = null);
    },
    describedBy: () =>
      [description ? descriptionId : null, message ? errorId : null].filter(Boolean).join(" ") || undefined,
  };
  return (
    <ContextProvider context={FieldContext} value={api}>
      <div {...rest} class={["afw-ui-field", rest.class]} data-invalid={message ? "" : undefined}>
        {label ? (
          <label id={labelId} for={controlId} class={["afw-ui-field-label", classes?.label]}>
            {label}
          </label>
        ) : null}
        {children}
        {description ? (
          <p id={descriptionId} class={["afw-ui-field-description", classes?.description]}>
            {description}
          </p>
        ) : null}
        {message ? (
          <p id={errorId} class={["afw-ui-field-error", classes?.error]}>
            {message}
          </p>
        ) : null}
      </div>
    </ContextProvider>
  );
}

// Something before or after a control, inside its frame: a unit, an icon, a button, or a small
// `Select` with an `aria-label` (a country, a currency). Text is read with the control
// ("Amount, $"); mark an icon `aria-hidden`.
export function InputGroup({ start, end, children, classes, ...rest }) {
  const startId = $id();
  const endId = $id();
  const box = $ref();
  const isText = (v) => typeof v === "string" || typeof v === "number";
  const api = {
    describedBy: () => [isText(start) ? startId : null, isText(end) ? endId : null].filter(Boolean).join(" "),
  };
  // The whole frame looks like the control, so a press on its text or icon goes there.
  const onClick = (e) => {
    if (!e.target.closest("button, a, input, select, textarea, label")) box.querySelector("input, select, textarea")?.focus();
  };
  return (
    <ContextProvider context={GroupContext} value={api}>
      <div {...rest} ref={box} class={["afw-ui-input-group", rest.class]} onclick={onClick}>
        {start ? <span id={startId} class={["afw-ui-input-affix", classes?.affix]}><Affix>{start}</Affix></span> : null}
        {children}
        {end ? <span id={endId} class={["afw-ui-input-affix", classes?.affix]}><Affix>{end}</Affix></span> : null}
      </div>
    </ContextProvider>
  );
}

// The field is the main control's: a Select beside it has its own id, name and errors.
function Affix({ children }) {
  return <ContextProvider context={FieldContext} value={null}>{children}</ContextProvider>;
}

// A password with a button that shows it. It is hidden again when its form is submitted, so
// browsers still offer to save it. Set `autocomplete` ("current-password", "new-password").
export function PasswordField({ showLabel, hideLabel, value, onValueChange, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  let shown = $state(false);
  const button = $ref();
  onMount(() => {
    const form = button.closest("form");
    const hide = () => (shown = false);
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  });
  return (
    <InputGroup
      classes={classes}
      end={
        <button ref={button} type="button" class={["afw-ui-password-toggle", classes?.toggle]} aria-label={shown ? (hideLabel ?? uiText("hidePassword")) : (showLabel ?? uiText("showPassword"))} onclick={() => (shown = !shown)}>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
            <circle cx="8" cy="8" r="2" />
            <path class={["afw-ui-password-slash", classes?.slash]} d="M2.5 13.5l11-11" data-shown={shown ? "" : undefined} />
          </svg>
        </button>
      }
    >
      <TextField
        {...rest}
        classes={classes}
        value={value}
        onValueChange={onValueChange}
        oninput={oninput}
        onblur={onblur}
        error={error}
        isTouched={isTouched}
        type={shown ? "text" : "password"}
        spellcheck="false"
        autocapitalize="none"
      />
    </InputGroup>
  );
}

// How much is written, for the control with the id `of`. `name` is its own id: as `id` it would land on the host too. Characters are counted as `maxlength`
// does. Read with the control on focus as what is left, and said aloud near the end, when the
// person pauses.
function Count({ name, of, value, limit, classes }) {
  let typed = $state(null); // newer than `value`, until the app passes it back
  const length = $derived(String(typed ?? value ?? "").length);
  const left = $derived(limit ? limit - length : 0);
  const words = $derived(!limit ? "" : left < 0 ? uiText("charactersOver", { count: -left }) : uiText("charactersLeft", { count: left }));
  $effect(() => {
    void value;
    typed = null;
  });
  onMount(() => {
    const el = document.getElementById(of);
    if (!el) return;
    let timer = 0;
    const read = () => (typed = el.value);
    const onInput = () => {
      read();
      clearTimeout(timer);
      if (limit && left <= Math.max(10, limit / 10)) timer = setTimeout(() => announce(words), 1000);
    };
    const onReset = () => setTimeout(read);
    const form = el.form;
    read();
    el.addEventListener("input", onInput);
    form?.addEventListener("reset", onReset);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("input", onInput);
      form?.removeEventListener("reset", onReset);
    };
  });
  return (
    <span id={name} class={["afw-ui-count", classes?.count]} data-over={limit && left < 0 ? "" : undefined}>
      <span aria-hidden={limit ? "true" : undefined}>{limit ? `${length} / ${limit}` : length}</span>
      {limit ? <VisuallyHidden>{words}</VisuallyHidden> : null}
    </span>
  );
}

const limitOf = (count, maxlength) => Number(typeof count === "number" ? count : maxlength) || 0;

export function TextField({ value, type = "text", variant, onValueChange, oninput, onblur, error, isTouched, checked, count, classes, ...rest }) {
  const field = $context(FieldContext);
  const group = $context(GroupContext);
  const ownId = $id();
  const countId = $id();
  const id = field?.controlId ?? rest.id ?? ownId;
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  return (
    <>
      <input
        {...rest}
        type={type}
        id={id}
        class={["afw-ui-input", rest.class]}
        data-variant={variant}
        value={value}
        aria-describedby={[describe(field, group, rest["aria-describedby"]), count ? countId : null].filter(Boolean).join(" ") || undefined}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        required={field?.required() || "required" in rest || undefined}
        oninput={(e) => {
          inputHandler(oninput, isTouched, onValueChange)?.(e);
          onValueChange?.(e.currentTarget.value);
        }}
        onblur={left(onblur, isTouched)}
      />
      {count ? <Count name={countId} of={id} value={value} limit={limitOf(count, rest.maxlength)} classes={classes} /> : null}
    </>
  );
}

export function Textarea({ value, variant, onValueChange, oninput, onblur, error, isTouched, checked, count, classes, ...rest }) {
  const field = $context(FieldContext);
  const ownId = $id();
  const countId = $id();
  const id = field?.controlId ?? rest.id ?? ownId;
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  return (
    <>
      <textarea
        {...rest}
        id={id}
        class={["afw-ui-textarea", rest.class]}
        data-variant={variant}
        value={value}
        aria-describedby={[field?.describedBy() ?? rest["aria-describedby"], count ? countId : null].filter(Boolean).join(" ") || undefined}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        required={field?.required() || "required" in rest || undefined}
        oninput={(e) => {
          inputHandler(oninput, isTouched, onValueChange)?.(e);
          onValueChange?.(e.currentTarget.value);
        }}
        onblur={left(onblur, isTouched)}
      ></textarea>
      {count ? <Count name={countId} of={id} value={value} limit={limitOf(count, rest.maxlength)} classes={classes} /> : null}
    </>
  );
}
