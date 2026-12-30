// Native choice controls: Checkbox, CheckboxGroup, Switch, RadioGroup + Radio, Select.
//
// They are the platform's own inputs, so keyboard behavior, form submission, autofill
// and screen reader semantics come for free; a theme restyles them (`accent-color`,
// `appearance: base-select`) instead of rebuilding them.
//
//   <Checkbox checked={terms} onCheckedChange={(v) => (terms = v)}>I accept the terms</Checkbox>
//   <CheckboxGroup label="Notify me about" name="topics" value={topics} onValueChange={(v) => (topics = v)}>
//     <Checkbox value="billing">Billing</Checkbox>
//     <Checkbox value="security">Security</Checkbox>
//   </CheckboxGroup>
//   <Switch checked={alerts} onCheckedChange={(v) => (alerts = v)}>Email alerts</Switch>
//   <RadioGroup label="Plan" name="plan" value={plan} onValueChange={(v) => (plan = v)}>
//     <Radio value="free">Free</Radio>
//     <Radio value="team">Team</Radio>
//   </RadioGroup>
//
// `description` is a second line and `icon` a picture, for either. `variant="card"` on a group (or
// on one Checkbox) frames each choice, and a press anywhere in the frame chooses it. `columns`
// puts the choices side by side, fewer where there is no room:
//
//   <RadioGroup label="Plan" variant="card" columns={3} value={plan} onValueChange={(v) => (plan = v)}>
//     <Radio value="team" icon={<TeamIcon />} description="Up to 10 people">Team</Radio>
//   </RadioGroup>
//
//   <Field label="Country"><Select name="country" value={c} onValueChange={(v) => (c = v)}>…<option/>…</Select></Field>

import { ContextProvider, createContext } from "@opentf/afw";
import { arrange, sections } from "./Option.jsx";
import { FieldContext } from "./Field.jsx";
import { given, inputHandler, left, leftAll, problemOf } from "../internal/binding.js";
import { styles } from "../internal/style.js";
import { supportsSwitch } from "../internal/support.js";
import { uiText } from "../internal/texts.js";

const RadioContext = createContext(null);
const CheckboxContext = createContext(null);

// What the look of a group needs. `--afw-ui-cols` is how many fit at most.
const columnsOf = (columns, style) => (columns > 1 ? styles({ "--afw-ui-cols": Math.trunc(columns) }, style) : style);

// With a description the control is named by its label alone, and the description read after it.
const named = (description, labelId, field) => (description ? [field?.labelId, labelId].filter(Boolean).join(" ") : undefined);

// `indeterminate` is a property only (no attribute), so it is applied from script.
// In a form, `oninput` reports it: the form reads a checkbox's `checked`.
export function Checkbox({ checked, value, indeterminate = false, onCheckedChange, onValueChange, onblur, error, isTouched, description, icon, variant, children, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const group = $context(CheckboxContext);
  const labelId = $id();
  const descriptionId = $id();
  const look = $derived(variant ?? group?.variant());
  const input = $ref();
  $effect(() => {
    if (input) input.indeterminate = Boolean(indeterminate);
  });
  return (
    <label class={["afw-ui-checkbox", classes?.root]} data-variant={look} data-rich={description || icon ? "" : undefined}>
      <input
        {...rest}
        ref={input}
        type="checkbox"
        value={isTouched ? "on" : (value ?? "on")}
        id={field?.controlId ?? rest.id}
        name={rest.name ?? group?.name()}
        checked={group?.value() ? group.value().includes(value) : checked}
        aria-labelledby={named(description, labelId, field) ?? rest["aria-labelledby"]}
        aria-describedby={[description ? descriptionId : null, field?.describedBy() ?? rest["aria-describedby"]].filter(Boolean).join(" ") || undefined}
        aria-invalid={field?.invalid() || group?.invalid() || problem ? "true" : rest["aria-invalid"]}
        onchange={(e) => {
          group?.toggle(value, e.currentTarget.checked);
          onCheckedChange?.(e.currentTarget.checked);
        }}
        onblur={left(onblur, isTouched)}
      />
      {icon ? <span class={["afw-ui-choice-icon", classes?.icon]} aria-hidden="true">{icon}</span> : null}
      <span id={labelId} class={["afw-ui-checkbox-label", classes?.label]}>{children}</span>
      {description ? <span id={descriptionId} class={["afw-ui-choice-description", classes?.description]}>{description}</span> : null}
    </label>
  );
}

// Several choices under one label: a <fieldset> named by its <legend>. `value` is the list of
// chosen values; each `Checkbox` inside carries one, and submits it under the group's `name`.
// `error` marks every box invalid and is read with the group.
export function CheckboxGroup({ label, name, value, onValueChange, description, variant, columns, style, error, isTouched, oninput, onblur, checked, children, classes, ...rest }) {
  const descriptionId = $id();
  const errorId = $id();
  const problem = $derived(problemOf(error, isTouched));
  const chosen = $derived(given(value, isTouched) ?? (isTouched ? [] : null));
  const api = {
    name: () => name,
    variant: () => variant,
    value: () => chosen,
    invalid: () => Boolean(problem),
    toggle: (v, on) => {
      const others = (chosen ?? []).filter((x) => x !== v);
      onValueChange?.(on ? [...others, v] : others);
    },
  };
  return (
    <ContextProvider context={CheckboxContext} value={api}>
      <fieldset
        {...rest}
        class={["afw-ui-choice-group", rest.class]}
        style={columnsOf(columns, style)}
        data-variant={variant}
        data-columns={columns > 1 ? "" : undefined}
        onfocusout={leftAll(onblur, isTouched)}
        aria-describedby={[description ? descriptionId : null, problem ? errorId : null].filter(Boolean).join(" ") || undefined}
      >
        <legend class={["afw-ui-choice-group-label", classes?.label]}>{label}</legend>
        {description ? (
          <p id={descriptionId} class={["afw-ui-field-description", classes?.description]}>
            {description}
          </p>
        ) : null}
        {children}
        {problem ? (
          <p id={errorId} class={["afw-ui-field-error", classes?.error]}>
            {problem}
          </p>
        ) : null}
      </fieldset>
    </ContextProvider>
  );
}

// A checkbox with the `switch` attribute: native switch semantics where supported, and
// `role="switch"` (the same accessible role) where not. Its state is on/off, read with
// `.checked`. `onLabel`/`offLabel` ("On"/"Off") are the visible state words a theme draws
// inside the track (`data-on`/`data-off`), so the state reads without relying on color
// or thumb position; screen readers already announce it, so they are not exposed again.
// Empty words (`onLabel="" offLabel=""`) leave a short track without them.
// `onIcon`/`offIcon` are drawn on the thumb (a sun and a moon), 1em wide. `size`: "md", "lg".
export function Switch({ checked, value, size, onLabel, offLabel, onIcon, offIcon, onCheckedChange, onValueChange, onblur, error, isTouched, children, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const input = $ref();
  onMount(() => {
    if (!supportsSwitch()) input.setAttribute("role", "switch");
  });
  return (
    <label class={["afw-ui-switch", classes?.root]} data-size={size}>
      <input
        {...rest}
        ref={input}
        type="checkbox"
        switch=""
        value={isTouched ? "on" : (value ?? "on")}
        data-on={onLabel ?? uiText("on")}
        data-off={offLabel ?? uiText("off")}
        id={field?.controlId ?? rest.id}
        checked={checked}
        aria-describedby={field?.describedBy() ?? rest["aria-describedby"]}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        onchange={(e) => onCheckedChange?.(e.currentTarget.checked)}
        onblur={left(onblur, isTouched)}
      />
      {onIcon ? <span class={["afw-ui-switch-icon", classes?.icon]} data-when="on" aria-hidden="true">{onIcon}</span> : null}
      {offIcon ? <span class={["afw-ui-switch-icon", classes?.icon]} data-when="off" aria-hidden="true">{offIcon}</span> : null}
      <span class={["afw-ui-switch-label", classes?.label]}>{children}</span>
    </label>
  );
}

// A <fieldset> named by its <legend>; native radios with one `name` give the group its
// arrow-key behavior and single Tab stop.
export function RadioGroup({ label, name, value, onValueChange, description, variant, columns, style, error, isTouched, oninput, onblur, checked, children, classes, ...rest }) {
  const ownName = $id();
  const problem = $derived(problemOf(error, isTouched));
  const descriptionId = $id();
  const errorId = $id();
  const api = {
    name: name ?? ownName,
    variant: () => variant,
    value: () => value,
    choose: (v) => onValueChange?.(v),
    invalid: () => Boolean(problem),
  };
  return (
    <ContextProvider context={RadioContext} value={api}>
      <fieldset {...rest} class={["afw-ui-radio-group", rest.class]} style={columnsOf(columns, style)} data-variant={variant} data-columns={columns > 1 ? "" : undefined} onfocusout={leftAll(onblur, isTouched)} aria-describedby={[description ? descriptionId : null, problem ? errorId : null].filter(Boolean).join(" ") || undefined}>
        <legend class={["afw-ui-radio-group-label", classes?.label]}>{label}</legend>
        {description ? (
          <p id={descriptionId} class={["afw-ui-field-description", classes?.description]}>
            {description}
          </p>
        ) : null}
        {children}
        {problem ? (
          <p id={errorId} class={["afw-ui-field-error", classes?.error]}>
            {problem}
          </p>
        ) : null}
      </fieldset>
    </ContextProvider>
  );
}

export function Radio({ value, description, icon, children, classes, ...rest }) {
  const group = $context(RadioContext);
  const labelId = $id();
  const descriptionId = $id();
  return (
    <label class={["afw-ui-radio", classes?.root]} data-variant={group?.variant()} data-rich={description || icon ? "" : undefined}>
      <input
        {...rest}
        type="radio"
        name={group?.name}
        value={value}
        checked={group ? group.value() === value : undefined}
        aria-labelledby={named(description, labelId) ?? rest["aria-labelledby"]}
        aria-describedby={description ? descriptionId : rest["aria-describedby"]}
        aria-invalid={group?.invalid() ? "true" : undefined}
        onchange={(e) => e.currentTarget.checked && group?.choose(value)}
      />
      {icon ? <span class={["afw-ui-choice-icon", classes?.icon]} aria-hidden="true">{icon}</span> : null}
      <span id={labelId} class={["afw-ui-radio-label", classes?.label]}>{children}</span>
      {description ? <span id={descriptionId} class={["afw-ui-choice-description", classes?.description]}>{description}</span> : null}
    </label>
  );
}

// A native <select>. Its options are its children, or `options` as in Combobox: strings or
// `{ value, label, description, icon, group, disabled }`. `placeholder` shows until one is chosen.
//
//   <Select placeholder="Choose a country" options={COUNTRIES} value={country} onValueChange={…} />
//
// The theme opts it into the customizable select (`appearance: base-select`); without support
// it is the OS picker. That one shows names only, and a parser without support drops markup in
// an <option>, so icons and descriptions are added in the browser, where they can be drawn.
export function Select({ options, placeholder, value, variant, onValueChange, oninput, onblur, error, isTouched, checked, children, classes, ...rest }) {
  const field = $context(FieldContext);
  const ownId = $id();
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const el = $ref();
  const all = $derived(arrange(options));
  const groups = $derived(sections(all));
  const empty = value == null || value === ""; // at the start: then the placeholder shows
  let rich = $state(false);
  let at = $state(null); // the value it is on, which the browser may change by itself
  const chosen = $derived(all.find((o) => String(o.value) === at));
  // The button with the chosen icon. Made here and not in the markup below: a parser without
  // support drops a <button> in a <select>, and the server's HTML could not be adopted.
  $effect(() => {
    const first = el?.firstElementChild;
    const old = first?.localName === "button" ? first : null;
    if (!rich || !all.some((o) => o.icon)) return old?.remove();
    const button = old ?? document.createElement("button");
    button.type = "button";
    button.className = "afw-ui-select-value";
    const text = document.createElement("span");
    text.className = "afw-ui-select-label";
    text.textContent = chosen?.label ?? placeholder ?? "";
    // A still copy of what the option shows, without the components that drew it.
    const drawn = chosen?.icon ? [...el.options].find((o) => o.value === at)?.querySelector(".afw-ui-item-icon") : null;
    const icon = drawn?.cloneNode(true);
    for (const part of icon?.querySelectorAll("*") ?? []) if (part.localName.includes("-")) part.replaceWith(...part.childNodes);
    button.replaceChildren(...[icon, text].filter(Boolean));
    if (!old) el.prepend(button);
  });
  // The options may come after the value.
  $effect(() => {
    if (!all.length || !el) return;
    const wanted = value;
    if (wanted != null && el.value !== String(wanted)) el.value = wanted;
    at = el.value;
  });
  onMount(() => {
    // Once the page has taken over the server's HTML, which has names only.
    const later = setTimeout(() => (rich = getComputedStyle(el).appearance === "base-select"));
    at = el.value;
    const onReset = () => setTimeout(() => (at = el?.value ?? null));
    const form = el.form;
    form?.addEventListener("reset", onReset);
    return () => {
      clearTimeout(later);
      form?.removeEventListener("reset", onReset);
    };
  });
  // As OptionBody, but plain markup.
  const optionBody = (o) => (
    <span class={["afw-ui-select-body", classes?.body]}>
      {o.icon ? <span class={["afw-ui-item-icon", classes?.icon]} aria-hidden="true">{o.icon()}</span> : null}
      <span class={["afw-ui-item-text", classes?.text]}>
        <span class={["afw-ui-item-label", classes?.label]}>{o.label}</span>
        {o.description ? <span class={["afw-ui-item-note", classes?.description]}>{" "}{o.description}</span> : null}
      </span>
    </span>
  );
  return (
    <select
      {...rest}
      ref={el}
      value={placeholder ? (value ?? "") : value}
      id={field?.controlId ?? rest.id ?? ownId}
      class={["afw-ui-select", rest.class]}
      data-variant={variant}
      aria-describedby={field?.describedBy() ?? rest["aria-describedby"]}
      aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
      required={field?.required() || "required" in rest || undefined}
      oninput={(e) => inputHandler(oninput, isTouched, onValueChange)?.(e)}
      onchange={(e) => {
        at = e.currentTarget.value;
        onValueChange?.(at);
      }}
      onblur={left(onblur, isTouched)}
    >
      {placeholder ? <option value="" disabled hidden selected={empty}>{placeholder}</option> : null}
      {groups.map((g) =>
        g.name ? (
          <optgroup key={g.name} label={g.name}>
            {g.rows.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{rich ? optionBody(o) : o.label}</option>)}
          </optgroup>
        ) : (
          g.rows.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{rich ? optionBody(o) : o.label}</option>)
        ),
      )}
      {children}
    </select>
  );
}
