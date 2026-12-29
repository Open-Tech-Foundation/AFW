// Listbox — a list to choose from that is always in sight: one option, or several.
//
//   <Field label="Team"><Listbox options={TEAMS} value={team} onValueChange={(v) => (team = v)} /></Field>
//   <Listbox label="Columns" multiple options={COLUMNS} value={shown} onValueChange={(v) => (shown = v)} />
//
// - `options` are strings or `{ value, label, description, icon, group, disabled }`, as in
//   Combobox: see Option.jsx. `renderOption`
//   draws what is in a row; no buttons or links in there.
// - One Tab stop. Arrows, Home, End and typing a name move, Enter or Space choose. With
//   `multiple` they add or remove, and Ctrl+A takes all.
// - With `name` it submits the value, once per choice.
// For a list that opens from a button use Select or Combobox, for commands Menu.

import { given, leftAll, problemOf } from "../internal/binding.js";
import { typeahead } from "../internal/typeahead.js";
import { FieldContext } from "./Field.jsx";
import { arrange, OptionBody, sections } from "./Option.jsx";

export function Listbox({ options = [], value, defaultValue, multiple = false, label, name, disabled = false, startAt, renderOption, onValueChange, oninput, onblur, error, isTouched, checked, classes, ...rest }) {
  const field = $context(FieldContext);
  const problem = $derived(problemOf(error, isTouched));
  onMount(() => field?.report(() => problem));
  const ownId = $id();
  const id = $derived(field?.controlId ?? rest.id ?? ownId);
  const list = $ref();

  let internal = $state(defaultValue);
  const current = $derived(isTouched ? given(value, isTouched) : (value ?? internal));
  const all = $derived(arrange(options));
  const chosen = $derived(new Set(multiple ? (current ?? []) : current == null ? [] : [current]));
  const groups = $derived(sections(all));
  const enabled = (o) => Boolean(o) && !o.disabled;

  let at = $state(null); // the value the arrows are on; nothing until someone moves
  const firstOf = (rows, tests) => tests.reduce((found, test) => (found >= 0 ? found : rows.findIndex(test)), -1);
  const active = $derived(firstOf(all, [(o) => o.value === at, (o) => chosen.has(o.value), (o) => o.value === startAt, enabled]));
  // Another choice from outside takes the arrows with it.
  $effect(() => {
    if (!multiple && current !== undefined) at = null;
  });
  const optionId = (i) => `${id}-o${i}`;

  const show = (i) => document.getElementById(optionId(i))?.scrollIntoView({ block: "nearest" });
  const go = (i) => {
    if (i < 0) return;
    at = all[i].value;
    show(i);
  };
  const near = (from, step) => {
    for (let i = from; i >= 0 && i < all.length; i += step) if (enabled(all[i])) return i;
    return -1;
  };
  const report = (next) => {
    internal = next;
    onValueChange?.(next);
  };
  const choose = (o) => {
    if (disabled || !enabled(o)) return;
    at = o.value;
    if (!multiple) report(o.value);
    // In the order of the options, whichever was chosen first.
    else report(all.filter((x) => (x === o ? !chosen.has(x.value) : chosen.has(x.value))).map((x) => x.value));
  };

  const find = typeahead();
  const onKeyDown = (e) => {
    if (disabled || e.defaultPrevented) return;
    if (multiple && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      const open = all.filter(enabled);
      const rest = all.filter((o) => o.disabled && chosen.has(o.value));
      const every = open.every((o) => chosen.has(o.value));
      report(all.filter((o) => rest.includes(o) || (!every && open.includes(o))).map((o) => o.value));
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowDown") go(near(active + 1, 1));
    else if (e.key === "ArrowUp") go(near(active - 1, -1));
    else if (e.key === "Home") go(near(0, 1));
    else if (e.key === "End") go(near(all.length - 1, -1));
    else if (e.key === "Enter" || e.key === " ") choose(all[active]);
    else {
      const rows = [...list.querySelectorAll('[role="option"]')];
      const row = find(e, rows.filter((_, i) => enabled(all[i])), rows[active]);
      if (!row) return;
      go(rows.indexOf(row));
    }
    e.preventDefault();
  };

  return (
    <>
      <div
        {...rest}
        ref={list}
        id={id}
        role="listbox"
        class={["afw-ui-listbox", rest.class]}
        tabindex={disabled ? undefined : "0"}
        aria-label={label}
        aria-labelledby={label ? undefined : (field?.labelId ?? rest["aria-labelledby"])}
        aria-describedby={field?.describedBy() ?? rest["aria-describedby"]}
        aria-invalid={field?.invalid() || problem ? "true" : rest["aria-invalid"]}
        aria-required={field?.required() || undefined}
        aria-disabled={disabled ? "true" : undefined}
        aria-multiselectable={multiple ? "true" : undefined}
        aria-activedescendant={active >= 0 && !disabled ? optionId(active) : undefined}
        onkeydown={onKeyDown}
        onfocus={() => active >= 0 && show(active)}
        onfocusout={leftAll(onblur, isTouched)}
      >
        {groups.map((g, n) => (
          <div key={g.name ?? ""} class={["afw-ui-option-group", classes?.group]} role={g.name ? "group" : "presentation"} aria-labelledby={g.name ? `${id}-g${n}` : undefined}>
            {g.name ? <div id={`${id}-g${n}`} role="presentation" class={["afw-ui-option-heading", classes?.heading]}>{g.name}</div> : null}
            {g.rows.map((o) => (
              <div
                key={o.value}
                id={optionId(o.index)}
                role="option"
                class={["afw-ui-listbox-option", classes?.option]}
                aria-selected={chosen.has(o.value) ? "true" : "false"}
                aria-disabled={o.disabled || disabled ? "true" : undefined}
                data-active={o.index === active ? "" : undefined}
                onclick={() => choose(o)}
              >
                {renderOption ? <span class={["afw-ui-listbox-label", classes?.label]}>{renderOption(o)}</span> : <OptionBody option={o} icon={o.icon} classes={classes} />}
              </div>
            ))}
          </div>
        ))}
      </div>
      {name && !disabled ? [...chosen].map((v) => <input key={v} type="hidden" name={name} value={v} />) : null}
    </>
  );
}
