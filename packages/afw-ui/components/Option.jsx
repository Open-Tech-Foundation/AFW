// The options of Combobox, MultiSelect, Listbox and Select, in one form:
//
//   "Paris"
//   { value: "in", label: "India", description: "+91", icon: () => <Flag code="in" />, group: "Asia", disabled: true }
//
// - `description` is a second, quieter line. Typing in a Combobox or MultiSelect finds it too.
// - `icon` is a function, as one option is drawn in more than one place.
// - Options of one `group` come together under its name, where the first of them is.

export const normalize = (o) => (typeof o === "object" && o !== null ? { ...o, label: String(o.label ?? o.value) } : { value: o, label: String(o) });

/** The options in the order they are shown, each with its place in it as `index`. */
export function arrange(options) {
  const groups = new Map();
  for (const o of (options ?? []).map(normalize)) {
    const name = o.group ?? null;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(o);
  }
  return [...groups.values()].flat().map((o, index) => ({ ...o, index }));
}

/** Arranged options as `{ name, rows }`, one for each group. `name` is null for those without. */
export function sections(shown) {
  const found = [];
  for (const o of shown) {
    const name = o.group ?? null;
    if (found.at(-1)?.name !== name || !found.length) found.push({ name, rows: [] });
    found.at(-1).rows.push(o);
  }
  return found;
}

export const search = (all, text) => {
  const q = text.trim().toLowerCase();
  return q ? all.filter((o) => o.label.toLowerCase().includes(q) || String(o.description ?? "").toLowerCase().includes(q)) : all;
};

/** What is in an option: its icon, name and second line. */
export function OptionBody({ option, icon, classes }) {
  return (
    <>
      {icon ? <span class={["afw-ui-item-icon", classes?.icon]} aria-hidden="true">{icon()}</span> : null}
      <span class={["afw-ui-item-text", classes?.text]}>
        <span class={["afw-ui-item-label", classes?.label]}>{option.label}</span>
        {option.description ? <span class={["afw-ui-item-note", classes?.description]}>{" "}{option.description}</span> : null}
      </span>
    </>
  );
}
