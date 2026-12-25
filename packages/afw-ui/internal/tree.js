// The data side of TreeView: which rows show, and which boxes are ticked. No DOM here.

/** A folder: it has `children` (also none), or `hasChildren` until they are loaded. */
export const isBranch = (item) => Array.isArray(item.children) || Boolean(item.hasChildren);

const patched = (item, patch) => ({ ...item, ...(typeof patch === "function" ? patch(item) : patch) });

/**
 * The items with one changed, found by its id at any depth: `patch` is the new values, or a
 * function from the item to them. `null` removes it. Everything else keeps its identity, and
 * an id that isn't there gives the same list back.
 */
export function updateTreeItem(items, id, patch) {
  let changed = false;
  const next = [];
  for (const item of items) {
    if (item.id === id) {
      changed = true;
      if (patch !== null) next.push(patched(item, patch));
      continue;
    }
    const children = item.children ? updateTreeItem(item.children, id, patch) : item.children;
    if (children !== item.children) changed = true;
    next.push(children === item.children ? item : { ...item, children });
  }
  return changed ? next : items;
}

/**
 * The rows on screen, top to bottom. `loads` says which folders are loading or failed.
 * A row that is as it was in `before` is the same object, so nothing about it is redrawn.
 */
export function flatten(items, open, loads, before = new Map()) {
  const rows = [];
  const add = (row) => {
    const old = before.get(row.key);
    rows.push(old && Object.keys(row).every((k) => old[k] === row[k]) ? old : row);
  };
  const walk = (list, level, parent) => {
    list.forEach((item, i) => {
      const branch = isBranch(item);
      const isOpen = branch && open.has(item.id);
      const load = loads[item.id];
      add({ key: `i:${item.id}`, id: item.id, item, level, parent, at: i + 1, of: list.length, branch, open: isOpen, busy: isOpen && load === "loading", disabled: Boolean(item.disabled), failed: false });
      if (!isOpen) return;
      if (item.children) walk(item.children, level + 1, item.id);
      else if (load === "error") add({ key: `e:${item.id}`, id: null, item, level: level + 1, parent: item.id, at: 1, of: 1, branch: false, open: false, busy: false, disabled: false, failed: true });
    });
  };
  walk(items, 1, null);
  return rows;
}

/** id → true, false or "mixed". An id in `selected` stands for everything in it. */
export function ticksOf(items, selected) {
  const ticks = new Map();
  const visit = (item, inside) => {
    const on = inside || selected.has(item.id);
    if (!item.children?.length) {
      ticks.set(item.id, on);
      return on;
    }
    const states = item.children.map((child) => visit(child, on));
    const state = states.every((s) => s === true) ? true : states.some(Boolean) ? "mixed" : false;
    ticks.set(item.id, state);
    return state;
  };
  for (const item of items) visit(item, false);
  return ticks;
}

/** The ticked ids after a press on `target`: leaves, and folders with nothing in them (yet). */
export function toggleTick(items, selected, target) {
  const ticks = ticksOf(items, selected);
  const ends = (item) => (item.children?.length ? item.children.flatMap(ends) : [item]);
  // Disabled ones, and what is in them, keep what they have.
  const free = (item) => (item.disabled ? [] : item.children?.length ? item.children.flatMap(free) : [item]);
  const own = free(target);
  const on = own.some((item) => !ticks.get(item.id));
  const mine = new Set(own.map((item) => item.id));
  const known = new Set(ticks.keys());
  return [
    ...[...selected].filter((id) => !known.has(id)), // not loaded, or gone for now
    ...items.flatMap(ends).map((item) => item.id).filter((id) => (mine.has(id) ? on : ticks.get(id))),
  ];
}
