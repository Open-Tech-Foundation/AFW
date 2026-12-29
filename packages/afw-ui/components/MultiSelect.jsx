// MultiSelect — choose several options from a list you can type to filter. The chosen ones
// show as tags in the field.
//
//   <Field label="Skills">
//     <MultiSelect name="skills" options={SKILLS} value={skills} onValueChange={(v) => (skills = v)} />
//   </Field>
//
// `value` is a list of option values; uncontrolled, it starts from `defaultValue`.
//
// - The keyboard works as in <Combobox>, except that Enter or a click switches an option on or
//   off and the list stays open. The highlight stays on that option when the filter is cleared.
// - Backspace in an empty input removes the last tag; not while the key is held, so clearing
//   the text doesn't take tags with it. Any other one is switched off in the list, so the
//   tags' own buttons are not Tab stops.
// - Focus reads what is chosen; adding and removing are announced.
// - `max` limits how many. `allowCustomValue` adds typed text on Enter or on leaving.
// - With `name`, a form submits one entry per value, like a native `<select multiple>`.
// - With `filter={false}` the options come from your query; tags keep the label of an option
//   that is no longer in the results.
// - `options`, `clearable` and `loading` are as in Combobox. A tag shows its option's icon.

import { given, inputHandler, left, problemOf } from "../internal/binding.js";
import { announce } from "../internal/announce.js";
import { tether } from "../internal/position.js";
import { uiText } from "../internal/texts.js";
import { VisuallyHidden } from "./Button.jsx";
import { ClearButton } from "./Combobox.jsx";
import { describe, FieldContext } from "./Field.jsx";
import { arrange, OptionBody, search, sections } from "./Option.jsx";
import { Spinner } from "./Status.jsx";

export function MultiSelect({
  options = [],
  value,
  defaultValue,
  onValueChange,
  onInputChange,
  filter = true,
  allowCustomValue = false,
  clearable = false,
  loading = false,
  max,
  name,
  placeholder,
  variant,
  disabled = false,
  emptyText,
  resultsText,
  selectedText,
  addedText,
  removedText,
  removeLabel,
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
  const chosenId = $id();
  const box = $ref();
  const input = $ref();
  const popup = $ref();

  let internal = $state(defaultValue ?? []);
  const current = $derived(given(value, isTouched) ?? (isTouched ? [] : internal));
  const seen = new Map(); // every option there was, for tags whose option left the results
  const all = $derived(
    arrange(options).map((o) => {
      seen.set(o.value, o);
      return o;
    }),
  );
  const tags = $derived(all && current.map((v) => ({ value: v, label: seen.get(v)?.label ?? String(v), icon: seen.get(v)?.icon })));
  const full = $derived(max != null && current.length >= max);
  let query = $state("");
  let open = $state(false);
  let active = $state(null); // the highlighted option's value

  const shown = $derived(filter ? search(all, query) : all);
  const groups = $derived(sections(shown));
  const optionId = (o) => `${listId}-${o.index}`;
  const isOff = (o) => Boolean(o.disabled) || (full && !current.includes(o.value));
  const highlighted = $derived(open ? shown.find((o) => o.value === active) : undefined);

  const setValue = (next) => {
    internal = next;
    onValueChange?.(next);
  };
  const setQuery = (text) => {
    if (text === query) return;
    query = text;
    onInputChange?.(text);
  };
  const add = (v, label) => {
    if (full || current.includes(v)) return;
    setValue([...current, v]);
    announce(addedText?.(label) ?? uiText("itemAdded", { name: label }));
  };
  const remove = (tag) => {
    // Its button goes away with it: don't let the focus fall to the top of the page.
    if (document.activeElement !== input && box.contains(document.activeElement)) input.focus();
    setValue(current.filter((v) => v !== tag.value));
    announce(removedText?.(tag.label) ?? uiText("itemRemoved", { name: tag.label }));
  };
  const clear = () => {
    const names = tags.map((t) => t.label).join(", ");
    setQuery("");
    input.focus();
    if (!names) return;
    setValue([]);
    announce(removedText?.(names) ?? uiText("itemRemoved", { name: names }));
  };
  const toggle = (o) => {
    if (isOff(o)) return;
    if (current.includes(o.value)) remove(o);
    else add(o.value, o.label);
    active = o.value;
    setQuery("");
  };
  // Typed text: the option of that name, else a value of its own.
  const addTyped = () => {
    const text = query.trim();
    if (!text) return;
    const same = all.find((o) => o.label.toLowerCase() === text.toLowerCase());
    if (!same) add(text, text);
    else if (!isOff(same)) add(same.value, same.label);
    setQuery("");
  };

  $effect(() => {
    if (!popup || !box) return;
    const isOpen = popup.matches(":popover-open");
    if (open && !isOpen) {
      popup.style.minInlineSize = `${box.getBoundingClientRect().width}px`;
      try {
        popup.showPopover({ source: box });
      } catch {
        popup.showPopover();
      }
    } else if (!open && isOpen) popup.hidePopover();
  });

  $effect(() => {
    const o = highlighted;
    if (o) document.getElementById(optionId(o))?.scrollIntoView({ block: "nearest" });
  });

  let announceTimer = 0;
  $effect(() => {
    const n = shown.length;
    clearTimeout(announceTimer);
    if (open && query && !loading) announceTimer = setTimeout(() => announce(n ? (resultsText?.(n) ?? uiText("results", { count: n })) : (emptyText ?? uiText("noResults"))), 500);
  });

  onMount(() => {
    const stop = tether(popup, box, "bottom-start");
    return () => {
      stop();
      clearTimeout(announceTimer);
    };
  });

  const move = (step) => {
    const n = shown.length;
    const at = shown.findIndex((o) => o.value === active);
    const from = at < 0 ? (step > 0 ? -1 : 0) : at;
    for (let i = 1; i <= n; i++) {
      const o = shown[(((from + step * i) % n) + n) % n];
      if (!isOff(o)) return (active = o.value);
    }
  };
  const close = () => {
    open = false;
    active = null;
  };

  const onKeyDown = (e) => {
    if (e.isComposing) return;
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        open = true;
        if (!e.altKey) move(e.key === "ArrowDown" ? 1 : -1);
        break;
      case "Enter":
        // With text in it, Enter is about the text: it must not submit the form.
        if (highlighted || query) e.preventDefault();
        if (highlighted) toggle(highlighted);
        else if (allowCustomValue) addTyped();
        break;
      case "Backspace":
        if (!input.value && !e.repeat && tags.length) remove(tags.at(-1));
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          close();
        } else if (query) {
          e.preventDefault();
          setQuery("");
        }
        break;
      case "Tab":
        close();
        break;
    }
  };
  const onBlur = (e) => {
    close();
    if (allowCustomValue) addTyped();
    else setQuery("");
    left(onblur, isTouched)(e);
  };
  // A press beside the input must not take the focus from it. (A block body: a handler that
  // returns `false` cancels the press, and the input would never get the focus.)
  const keepFocus = (e) => {
    if (e.target !== input) e.preventDefault();
  };
  // The whole frame is the control: a press on it goes to the input.
  const onBoxClick = (e) => {
    if (disabled || e.target.closest("button")) return;
    if (e.target !== input) input.focus();
    if (open && !query) close();
    else open = true;
  };

  return (
    <div class={["afw-ui-multiselect", classes?.root]}>
      <div
        ref={box}
        class={["afw-ui-input-group afw-ui-multiselect-box", classes?.box]}
        data-end={clearable || loading ? "" : undefined}
        onmousedown={keepFocus}
        onclick={onBoxClick}
      >
        {tags.length ? (
          <ul class={["afw-ui-tags", classes?.tags]} role="list">
            {tags.map((tag) => (
              <li key={tag.value} class={["afw-ui-tag", classes?.tag]}>
                {tag.icon ? <span class={["afw-ui-item-icon", classes?.tagIcon]} aria-hidden="true">{tag.icon()}</span> : null}
                <span class={["afw-ui-tag-label", classes?.tagLabel]}>{tag.label}</span>
                <button type="button" tabindex="-1" class={["afw-ui-tag-remove", classes?.tagRemove]} aria-label={removeLabel?.(tag.label) ?? uiText("removeItem", { name: tag.label })} disabled={disabled} onclick={() => remove(tag)}>
                  <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <input
          {...rest}
          ref={input}
          type="text"
          role="combobox"
          id={field?.controlId ?? rest.id ?? ownId}
          class={["afw-ui-input", "afw-ui-multiselect-input", rest.class]}
          data-variant={variant}
          value={query}
          placeholder={tags.length ? undefined : placeholder}
          disabled={disabled}
          autocomplete="off"
          aria-autocomplete="list"
          aria-expanded={open ? "true" : "false"}
          aria-controls={listId}
          aria-activedescendant={highlighted ? optionId(highlighted) : undefined}
          aria-describedby={[tags.length ? chosenId : null, describe(field, null, rest["aria-describedby"])].filter(Boolean).join(" ") || undefined}
          aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
          aria-required={field?.required() || "required" in rest ? "true" : undefined}
          required={((field?.required() || "required" in rest) && !tags.length) || undefined}
          oninput={(e) => {
            inputHandler(oninput, isTouched, onValueChange)?.(e);
            setQuery(e.currentTarget.value);
            open = true;
            active = null;
          }}
          onkeydown={onKeyDown}
          onblur={onBlur}
        />
        {clearable || loading ? (
          <span class={["afw-ui-combobox-end", classes?.end]}>
            {loading ? <Spinner size="sm" label="" /> : null}
            {clearable ? <ClearButton classes={classes} hidden={disabled || !(query || tags.length)} onClear={clear} /> : null}
          </span>
        ) : null}
      </div>
      {tags.length ? (
        <VisuallyHidden id={chosenId}>{selectedText?.(tags.map((t) => t.label)) ?? uiText("selectedItems", { count: tags.length, names: tags.map((t) => t.label).join(", ") })}</VisuallyHidden>
      ) : null}
      {name ? tags.map((tag) => <input key={tag.value} type="hidden" name={name} value={tag.value} disabled={disabled} />) : null}
      <div ref={popup} popover="manual" class={["afw-ui-combobox-popup", classes?.popup]}>
        <div id={listId} role="listbox" aria-multiselectable="true" class={["afw-ui-combobox-list", classes?.list]} aria-labelledby={field?.labelId} aria-label={field ? undefined : rest["aria-label"]} aria-busy={loading ? "true" : undefined}>
          {groups.map((g, n) => (
            <div key={g.name ?? ""} class={["afw-ui-option-group", classes?.group]} role={g.name ? "group" : "presentation"} aria-labelledby={g.name ? `${listId}-g${n}` : undefined}>
              {g.name ? <div id={`${listId}-g${n}`} role="presentation" class={["afw-ui-option-heading", classes?.heading]} onmousedown={(e) => e.preventDefault()}>{g.name}</div> : null}
              {g.rows.map((o) => (
                <div
                  key={o.value}
                  id={optionId(o)}
                  role="option"
                  class={["afw-ui-combobox-option", classes?.option]}
                  aria-selected={current.includes(o.value) ? "true" : "false"}
                  aria-disabled={isOff(o) ? "true" : undefined}
                  data-active={highlighted === o ? "" : undefined}
                  onmousedown={(e) => e.preventDefault()}
                  onpointermove={() => !isOff(o) && active !== o.value && (active = o.value)}
                  onclick={() => toggle(o)}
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
