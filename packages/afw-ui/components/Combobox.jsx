// Combobox — a text input that filters a list of options (WAI-ARIA list autocomplete).
//
// Controlled with `value` + `onValueChange`, or uncontrolled with `defaultValue`.
//
//   <Field label="Country">
//     <Combobox name="country" options={COUNTRIES} value={country} onValueChange={(v) => (country = v)} />
//   </Field>
//
//   // server-side search: no local filtering, options from your query
//   <Combobox filter={false} options={results} onInputChange={(q) => search(q)} />
//
// - Focus stays in the input. `aria-activedescendant` names the highlighted option, so a
//   screen reader follows it without focus moving into the list.
// - Typing filters and opens the list. ArrowDown/ArrowUp open it and move through the
//   options (wrapping); Enter chooses; Esc closes, or clears the text when it is closed;
//   Tab and blur close it. Pointer: hover highlights, click chooses — the input keeps focus.
// - Leaving with text that matches no option puts back the chosen option's label
//   (`allowCustomValue` keeps free text and reports it with `onValueChange`).
// - With `name`, a hidden input submits the option's value, not its label.
// - The number of results is announced, debounced while typing.
//
// `options` are strings or `{ value, label, description, icon, group, disabled }`: see Option.jsx.
// `clearable` adds a button that empties it (Esc does so from the keyboard), and `loading`
// shows that options are on their way.

import { FieldContext } from "./Field.jsx";
import { arrange, OptionBody, search, sections } from "./Option.jsx";
import { Spinner } from "./Status.jsx";
import { given, inputHandler, left, problemOf } from "../internal/binding.js";
import { announce } from "../internal/announce.js";
import { tether } from "../internal/position.js";
import { uiText } from "../internal/texts.js";

export function Combobox({
  options = [],
  value,
  defaultValue,
  onValueChange,
  onInputChange,
  filter = true,
  allowCustomValue = false,
  clearable = false,
  loading = false,
  name,
  placeholder,
  emptyText,
  resultsText,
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
  const ownId = $id();
  const listId = $id();
  const popupId = $id();
  const input = $ref();
  const popup = $ref();

  // Controlled with `value`, or uncontrolled from `defaultValue`.
  let internal = $state(defaultValue);
  const current = $derived(isTouched ? given(value, isTouched) : (value ?? internal)); // an unset prop reads null
  const setValue = (v) => {
    internal = v;
    onValueChange?.(v);
  };
  const all = $derived(arrange(options));
  const selected = $derived(all.find((o) => o.value === current));
  let query = $state("");
  let open = $state(false);
  let active = $state(-1);
  let typed = $state(false); // filter only after the user types; reopening shows every option

  const shown = $derived(filter && typed ? search(all, query) : all);
  const groups = $derived(sections(shown));
  const optionId = (o) => `${listId}-${o.index}`;
  const activeOption = $derived(open && active >= 0 ? shown[active] : undefined);

  // The chosen option's label (or the free text) shows, whenever the choice changes from outside.
  $effect(() => {
    const label = selected?.label;
    if (label !== undefined) query = label;
    else if (current == null) query = "";
    else if (allowCustomValue) query = String(current);
  });

  // Show or hide the popup; size it to the input.
  $effect(() => {
    if (!popup || !input) return;
    const isOpen = popup.matches(":popover-open");
    if (open && !isOpen) {
      popup.style.minInlineSize = `${input.getBoundingClientRect().width}px`;
      try {
        popup.showPopover({ source: input });
      } catch {
        popup.showPopover();
      }
    } else if (!open && isOpen) popup.hidePopover();
  });

  // Keep the highlighted option in view.
  $effect(() => {
    const o = activeOption;
    if (o) document.getElementById(optionId(o))?.scrollIntoView({ block: "nearest" });
  });

  // Announce how many options match, once typing pauses.
  let announceTimer = 0;
  $effect(() => {
    const n = shown.length;
    clearTimeout(announceTimer);
    if (!open || !typed || loading) return;
    announceTimer = setTimeout(() => announce(n ? (resultsText?.(n) ?? uiText("results", { count: n })) : (emptyText ?? uiText("noResults"))), 500);
  });

  onMount(() => {
    const stop = tether(popup, input, "bottom-start");
    return () => {
      stop();
      clearTimeout(announceTimer);
    };
  });

  const enabledIndex = (from, step) => {
    const n = shown.length;
    for (let i = 1; i <= n; i++) {
      const at = (((from + step * i) % n) + n) % n;
      if (!shown[at].disabled) return at;
    }
    return -1;
  };
  const choose = (o) => {
    if (!o || o.disabled) return;
    query = o.label;
    typed = false;
    open = false;
    active = -1;
    setValue(o.value);
  };
  const clear = () => {
    query = "";
    typed = false;
    open = false;
    active = -1;
    setValue(undefined);
    onInputChange?.("");
    input.focus();
  };
  const revert = () => {
    if (allowCustomValue) {
      if (query !== (selected?.label ?? "")) setValue(query || undefined);
    } else query = selected?.label ?? "";
    typed = false;
  };

  const onInput = (e) => {
    inputHandler(oninput, isTouched, onValueChange)?.(e);
    query = e.currentTarget.value;
    typed = true;
    open = true;
    active = -1;
    onInputChange?.(query);
  };
  const onKeyDown = (e) => {
    if (e.altKey && e.key === "ArrowDown") {
      e.preventDefault();
      open = true;
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) {
          open = true;
          active = enabledIndex(-1, 1);
        } else active = enabledIndex(active, 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) open = true;
        active = enabledIndex(active < 0 ? 0 : active, -1);
        break;
      case "Enter":
        if (open && activeOption) {
          e.preventDefault();
          choose(activeOption);
        }
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          open = false;
          active = -1;
        } else if (query) {
          e.preventDefault();
          query = "";
          typed = true;
          if (allowCustomValue || current != null) setValue(undefined);
        }
        break;
      case "Tab":
        open = false;
        break;
    }
  };
  const onBlur = (e) => {
    open = false;
    active = -1;
    revert();
    left(onblur, isTouched)(e);
  };

  return (
    <div class={["afw-ui-combobox", classes?.root]} data-end={clearable || loading ? "" : undefined}>
      <input
        {...rest}
        ref={input}
        type="text"
        role="combobox"
        id={field?.controlId ?? rest.id ?? ownId}
        class={["afw-ui-input", "afw-ui-combobox-input", rest.class]}
        value={query}
        placeholder={placeholder}
        autocomplete="off"
        aria-autocomplete="list"
        aria-expanded={open ? "true" : "false"}
        aria-controls={listId}
        aria-activedescendant={activeOption ? optionId(activeOption) : undefined}
        aria-describedby={field?.describedBy() ?? rest["aria-describedby"]}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        required={field?.required() || "required" in rest || undefined}
        oninput={onInput}
        onkeydown={onKeyDown}
        onblur={onBlur}
        onclick={() => (open = !open)}
      />
      {clearable || loading ? (
        <span class={["afw-ui-combobox-end", classes?.end]}>
          {loading ? <Spinner size="sm" label="" /> : null}
          {clearable ? <ClearButton classes={classes} hidden={!query || Boolean(rest.disabled)} onClear={clear} /> : null}
        </span>
      ) : null}
      {name ? <input type="hidden" name={name} value={allowCustomValue && !selected ? query : (current ?? "")} /> : null}
      <div ref={popup} id={popupId} popover="manual" class={["afw-ui-combobox-popup", classes?.popup]}>
        <div id={listId} role="listbox" class={["afw-ui-combobox-list", classes?.list]} aria-labelledby={field?.labelId} aria-label={field ? undefined : rest["aria-label"]} aria-busy={loading ? "true" : undefined}>
          {groups.map((g, n) => (
            <div key={g.name ?? ""} class={["afw-ui-option-group", classes?.group]} role={g.name ? "group" : "presentation"} aria-labelledby={g.name ? `${listId}-g${n}` : undefined}>
              {g.name ? <div id={`${listId}-g${n}`} role="presentation" class={["afw-ui-option-heading", classes?.heading]} onmousedown={(e) => e.preventDefault()}>{g.name}</div> : null}
              {g.rows.map((o) => (
                <div
                  key={o.value}
                  id={optionId(o)}
                  role="option"
                  class={["afw-ui-combobox-option", classes?.option]}
                  aria-selected={o.value === current ? "true" : "false"}
                  aria-disabled={o.disabled ? "true" : undefined}
                  data-active={activeOption === o ? "" : undefined}
                  onmousedown={(e) => e.preventDefault()}
                  onpointermove={() => !o.disabled && activeOption !== o && (active = shown.indexOf(o))}
                  onclick={() => choose(o)}
                >
                  <OptionBody option={o} icon={o.icon} classes={classes} />
                </div>
              ))}
            </div>
          ))}
        </div>
        {shown.length ? null : <p class={["afw-ui-combobox-empty", classes?.empty]}>{loading ? uiText("loading") : (emptyText ?? uiText("noResults"))}</p>}
      </div>
    </div>
  );
}

/** Empties the field it is in. Not a Tab stop: the keyboard has Esc, or Backspace. */
export function ClearButton({ hidden = false, onClear, classes }) {
  return (
    <button type="button" tabindex="-1" hidden={hidden} class={["afw-ui-combobox-clear", classes?.clear]} aria-label={uiText("clear")} onmousedown={(e) => e.preventDefault()} onclick={onClear}>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
    </button>
  );
}
