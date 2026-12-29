// TreeView — things inside things: files, categories, permissions.
//
//   <TreeView label="Files" items={files} selected={file} onSelectedChange={(id) => (file = id)} />
//
// An item is `{ id, label, children }`. Ids are unique in the whole tree and stay with their
// item: rows, open folders, the selection and the focus follow the id. To change the tree
// change the data, with `reactive()` or with `updateTreeItem(items, id, patch)`.
//
// - A press on a row selects it, a press on its arrow opens it. `expanded` and `selected` are
//   the app's, or the tree's own when left out (`defaultExpanded`, `defaultSelected`).
// - `multiple` puts a checkbox on every row, and `selected` is a list. Ticking a folder ticks
//   what is in it; the list has the leaves.
// - `loadChildren(item)` runs when a folder with `hasChildren` and no `children` opens. It puts
//   the children in the app's data and returns a promise. If it fails, a row offers to retry.
// - `renderItem(item, { open, level })` draws what is in a row. The row is the control, so
//   no buttons or links in there.
// - `lines` draws one down from each open folder, for a deep tree.
//
// Keyboard: one Tab stop. Up and down move, right opens a folder or enters it, left closes it
// or goes to its parent, Home, End, typing a name, and Enter or Space to select. `*` opens
// every folder beside this one. For the pages of an app use SideNav: those are links.

import { announce } from "../internal/announce.js";
import { uiText } from "../internal/texts.js";
import { flatten, ticksOf, toggleTick } from "../internal/tree.js";
import { typeahead } from "../internal/typeahead.js";
import { Spinner } from "./Status.jsx";

const TICK = { true: "M3.5 8.5l3 3 6-7", mixed: "M4 8h8" };

export function TreeView({ items = [], label, selected, defaultSelected, multiple = false, lines = false, onSelectedChange, expanded, defaultExpanded = [], onExpandedChange, loadChildren, renderItem, classes, ...rest }) {
  const tree = $ref();
  let ownSelected = $state(defaultSelected);
  let ownExpanded = $state(defaultExpanded);
  let loads = $state({}); // folder id → "loading", "error" or "done"
  let active = $state(null); // the row with the Tab stop, by key

  const chosen = $derived(selected ?? ownSelected);
  // A prop left out reads as `null`, so an app that goes back to `null` clears it here.
  let given = null;
  $effect(() => {
    if (selected == null && given != null) ownSelected = null;
    given = selected;
  });
  const open = $derived(new Set(expanded ?? ownExpanded));
  let cache = new Map();
  const visible = (list, opened, loading) => {
    const next = flatten(list, opened, loading, cache);
    cache = new Map(next.map((r) => [r.key, r]));
    return next;
  };
  const rows = $derived(visible(items, open, loads));
  const ticks = $derived(multiple ? ticksOf(items, new Set(chosen ?? [])) : null);
  const stop = $derived(rows.some((r) => r.key === active) ? active : (rows.find((r) => !multiple && r.id !== null && r.id === chosen) ?? rows[0])?.key);

  const els = () => [...tree.querySelectorAll('[role="treeitem"]')];
  const focusRow = (key) => {
    const el = els().find((e) => e.dataset.key === key);
    el?.focus();
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return Boolean(el);
  };

  const setOpen = (ids, on) => {
    const next = on ? [...new Set([...open, ...ids])] : [...open].filter((id) => !ids.includes(id));
    ownExpanded = next;
    onExpandedChange?.(next);
  };
  const toggle = (row) => row.branch && setOpen([row.id], !row.open);

  const mark = (id, state) => {
    const { [id]: _, ...others } = loads;
    loads = state ? { ...others, [id]: state } : others;
  };
  const load = async (item) => {
    mark(item.id, "loading");
    announce(uiText("loading"));
    try {
      await loadChildren(item);
      mark(item.id, "done");
    } catch {
      mark(item.id, "error");
      announce(uiText("treeLoadFailed"));
    }
  };
  // However a folder was opened, its children load once.
  $effect(() => {
    if (!loadChildren) return;
    const missing = rows.filter((r) => r.open && !r.item.children && !loads[r.id]).map((r) => r.item);
    if (missing.length) queueMicrotask(() => missing.forEach((item) => !loads[item.id] && load(item)));
  });

  const choose = (row) => {
    if (row.failed) {
      const folder = rows.find((r) => r.id === row.parent);
      focusRow(folder.key); // this row goes
      load(folder.item);
      return;
    }
    if (row.disabled) return;
    const next = multiple ? toggleTick(items, new Set(chosen ?? []), row.item) : row.id;
    ownSelected = next;
    onSelectedChange?.(next);
  };

  // The focused row can go: removed, or in a folder that closes. The focus moves to the row
  // after it, before it, or its folder. A browser may drop the focus first, so it is
  // remembered for a moment.
  let held = false;
  let before = [];
  $effect(() => {
    const now = new Map(rows.map((r) => [r.key, r]));
    const at = before.findIndex((r) => r.key === active);
    const lost = held && at >= 0 && !now.has(active);
    if (lost) {
      const gone = before[at];
      const beside = [...before.slice(at + 1), ...before.slice(0, at).reverse()].filter((r) => r.parent === gone.parent);
      let to = beside.find((r) => now.has(r.key))?.key;
      for (let up = gone.parent; !to && up !== null; up = before.find((r) => r.id === up)?.parent ?? null) {
        if (now.has(`i:${up}`)) to = `i:${up}`;
      }
      to ??= rows[0]?.key;
      if (to) setTimeout(() => (document.activeElement === document.body || tree.contains(document.activeElement)) && focusRow(to));
    }
    before = rows;
  });
  const onFocusIn = (e) => {
    const key = e.target.dataset.key;
    if (!key) return;
    held = true;
    active = key;
  };
  const onFocusOut = (e) => {
    if (!tree.contains(e.relatedTarget)) setTimeout(() => (held = tree?.contains(document.activeElement) ?? false));
  };

  const find = typeahead();
  const onKeyDown = (e) => {
    const at = rows.findIndex((r) => r.key === e.target.dataset.key);
    if (at < 0 || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const row = rows[at];
    const rtl = getComputedStyle(tree).direction === "rtl";
    const key = rtl ? ({ ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" }[e.key] ?? e.key) : e.key;
    const go = (to) => to && to !== row && focusRow(to.key);
    let done = true;
    if (key === "ArrowDown") done = go(rows[at + 1]); // past the last row the page scrolls
    else if (key === "ArrowUp") done = go(rows[at - 1]);
    else if (key === "Home") go(rows[0]);
    else if (key === "End") go(rows.at(-1));
    else if (key === "ArrowRight") {
      if (row.branch && !row.open) toggle(row);
      else done = row.open && rows[at + 1]?.parent === row.id && go(rows[at + 1]);
    } else if (key === "ArrowLeft") {
      if (row.open) toggle(row);
      else done = go(rows.find((r) => r.id !== null && r.id === row.parent));
    } else if (key === "Enter" || key === " ") choose(row);
    else if (key === "*") setOpen(rows.filter((r) => r.parent === row.parent && r.branch).map((r) => r.id), true);
    else {
      const el = find(e, els(), e.target);
      if (el) el.focus();
      done = Boolean(el);
    }
    if (done) e.preventDefault();
  };

  return (
    <div {...rest} ref={tree} class={["afw-ui-tree", rest.class]} role="tree" aria-label={label} data-lines={lines ? "" : undefined} onkeydown={onKeyDown} onfocusin={onFocusIn} onfocusout={onFocusOut}>
      {rows.map((row) => (
        <div
          key={row.key}
          class={["afw-ui-tree-row", classes?.row]}
          role="treeitem"
          data-key={row.key}
          data-failed={row.failed ? "" : undefined}
          tabindex={row.key === stop ? "0" : "-1"}
          style={{ "--afw-ui-tree-level": row.level }}
          aria-level={row.level}
          aria-posinset={row.at}
          aria-setsize={row.of}
          aria-expanded={row.branch ? String(row.open) : undefined}
          aria-selected={multiple || row.failed ? undefined : String(row.id === chosen)}
          aria-checked={multiple && !row.failed ? String(ticks.get(row.id) ?? false) : undefined}
          aria-busy={row.busy ? "true" : undefined}
          aria-disabled={row.disabled ? "true" : undefined}
          onclick={(e) => (e.target.closest(".afw-ui-tree-arrow[data-branch]") ? toggle(row) : choose(row))}
        >
          <span class={["afw-ui-tree-arrow", classes?.arrow]} data-branch={row.branch ? "" : undefined} aria-hidden="true">
            {row.busy ? <Spinner label="" size="sm" /> : row.branch ? (
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l4 4-4 4" /></svg>
            ) : null}
          </span>
          {multiple && !row.failed ? (
            <span class={["afw-ui-tree-box", classes?.box]} aria-hidden="true">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={TICK[ticks.get(row.id)] ?? ""} /></svg>
            </span>
          ) : null}
          <span class={["afw-ui-tree-label", classes?.label]}>
            {row.failed ? <>{uiText("treeLoadFailed")} <span class={["afw-ui-tree-retry", classes?.retry]}>{uiText("retry")}</span></> : renderItem ? renderItem(row.item, { open: row.open, level: row.level }) : row.item.label}
          </span>
        </div>
      ))}
    </div>
  );
}
