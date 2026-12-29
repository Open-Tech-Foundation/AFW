// ToggleGroup — a row of buttons that stay pressed: one of them, or several.
//
//   <ToggleGroup label="View" value={view} onValueChange={(v) => (view = v)}>
//     <ToggleItem value="list">List</ToggleItem>
//     <ToggleItem value="grid" label="Grid"><GridIcon/></ToggleItem>
//   </ToggleGroup>
//   <ToggleGroup label="Format" multiple value={marks} onValueChange={(v) => (marks = v)}>…</ToggleGroup>
//
// Underneath they are native radios, or checkboxes with `multiple`: the arrow keys, the single
// Tab stop, form submission (with `name`) and "1 of 3" in a screen reader are the browser's, and
// it works before the script loads. `label` names the group; inside a `Field` its label does.
// To show another panel of content use Tabs, and for a choice in a long form RadioGroup.

import { ContextProvider, createContext } from "@opentf/afw";
import { given, leftAll, problemOf } from "../internal/binding.js";
import { FieldContext } from "./Field.jsx";

const ToggleContext = createContext(null);

export function ToggleGroup({ label, name, value, multiple = false, size = "md", disabled = false, onValueChange, oninput, onblur, error, isTouched, checked, children, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const chosen = $derived(given(value, isTouched));
  const ownName = $id();
  const api = {
    type: () => (multiple ? "checkbox" : "radio"),
    name: () => name ?? (multiple ? undefined : ownName),
    disabled: () => disabled,
    has: (v) => (multiple ? (chosen ?? []).includes(v) : chosen === v),
    choose: (v, on) => {
      if (!multiple) return onValueChange?.(v);
      const others = (chosen ?? []).filter((x) => x !== v);
      onValueChange?.(on ? [...others, v] : others);
    },
  };
  return (
    <ContextProvider context={ToggleContext} value={api}>
      <div
        {...rest}
        class={["afw-ui-toggle-group", rest.class]}
        role={multiple ? "group" : "radiogroup"}
        aria-label={label}
        aria-labelledby={label ? undefined : (field?.labelId ?? rest["aria-labelledby"])}
        aria-describedby={field?.describedBy() ?? rest["aria-describedby"]}
        aria-invalid={problem && !multiple ? "true" : undefined}
        data-size={size}
        onfocusout={leftAll(onblur, isTouched)}
      >
        {children}
      </div>
    </ContextProvider>
  );
}

// `label` names an item that is only an icon.
export function ToggleItem({ value, label, disabled = false, children, classes, ...rest }) {
  const group = $context(ToggleContext);
  return (
    <label class={["afw-ui-toggle", classes?.root]}>
      <input
        {...rest}
        class={["afw-ui-toggle-input", rest.class]}
        type={group?.type()}
        name={group?.name()}
        value={value}
        checked={group?.has(value)}
        disabled={disabled || group?.disabled() ? true : undefined}
        aria-label={label}
        onchange={(e) => group?.choose(value, e.currentTarget.checked)}
      />
      <span class={["afw-ui-toggle-face", classes?.face]}>{children}</span>
    </label>
  );
}
