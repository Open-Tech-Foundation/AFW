// DataTable — rows of data with sortable columns and row selection, on top of Table.
//
//   <DataTable caption="Invoices" rows={invoices} rowKey="id" selectable
//     selected={selected} onSelectedChange={(keys) => (selected = keys)}
//     columns={[
//       { key: "id", label: "Invoice", sortable: true },
//       { key: "amount", label: "Amount", type: "number", sortable: true, cell: (row) => money(row.amount) },
//       { key: "status", label: "Status", cell: (row) => <Badge>{row.status}</Badge> },
//     ]} />
//
// - A column shows `cell(row)`, or its value. It sorts by the value (`row[key]`, or
//   `value(row)`), never by what is shown, so "$1,200" sorts as a number.
// - The table sorts its own rows, starting from `defaultSort`. With `sort` or `onSortChange`
//   you own the order: rows show as given, and a header only reports what was asked for.
// - Sorting moves the existing rows, so focus and state inside them survive. Focus stays on
//   the header, and one message says the new order.
// - Selection is a list of row keys. "Select all" covers the rows shown, and leaves keys from
//   other pages alone.
// - `loading` with no rows shows placeholders; with rows it keeps them, marked busy.
// - Columns resize by dragging the line after their header, with the arrow keys on it, or with
//   the two buttons a tap on it shows (for who can't drag). A double-click or Enter fits the
//   content. The last column takes up what is left. `resizable={false}` turns it off.
// The first column names its row (a row header), and its row's checkbox.

import { router } from "@opentf/afw";
import { announce } from "../internal/announce.js";
import { VisuallyHidden } from "./Button.jsx";
import { Checkbox } from "./Choice.jsx";
import { Skeleton } from "./Status.jsx";
import { Table } from "./Table.jsx";

const LABELS = {
  selectAll: "Select all rows",
  selectRow: (name) => `Select ${name}`,
  sorted: (label, direction) => `Sorted by ${label}, ${direction}`,
  loading: "Loading",
  empty: "No data",
  resize: (label) => `Resize ${label}`,
  narrower: "Make narrower",
  wider: "Make wider",
};

const valueOf = (column, row) => (column.value ? column.value(row) : row[column.key]);
const alignOf = (column) => column.align ?? (column.type === "number" ? "end" : undefined);
const MIN_WIDTH = 64;
const MAX_WIDTH = 2000;
const STEP = 16;
const widthOf = (el) => el.getBoundingClientRect().width;
const isEmpty = (v) => v === null || v === undefined || v === "" || Number.isNaN(v);

// What a value sorts as: numbers and dates by amount, the rest as text.
function sortable(column, row) {
  const v = valueOf(column, row);
  if (isEmpty(v)) return null;
  if (v instanceof Date || column.type === "date") return +new Date(v) || null;
  if (column.type === "number") return Number.isNaN(Number(v)) ? null : Number(v);
  return typeof v === "number" || typeof v === "boolean" ? Number(v) : String(v);
}

function sortRows(rows, column, direction) {
  // A named locale: the server's and the browser's own may differ, and so would the order.
  const text = new Intl.Collator(router.locale || "en", { numeric: true, sensitivity: "base" });
  const sign = direction === "descending" ? -1 : 1;
  return rows
    .map((row) => ({ row, by: sortable(column, row) }))
    .sort((a, b) => {
      // Rows without a value come last in both directions.
      if (a.by === null || b.by === null) return (a.by === null) - (b.by === null);
      if (typeof a.by === "number" && typeof b.by === "number") return sign * (a.by - b.by);
      return sign * text.compare(a.by, b.by);
    })
    .map((x) => x.row);
}

export function DataTable({
  columns = [],
  rows = [],
  rowKey = "id",
  sort,
  defaultSort,
  onSortChange,
  selectable = false,
  selected,
  onSelectedChange,
  loading = false,
  loadingRows = 5,
  empty,
  resizable = true,
  onColumnResize,
  labels,
  ...rest
}) {
  let ownSort = $state(defaultSort ?? null);
  let ownSelected = $state([]);
  let waiting = null; // what to announce once the sorted rows arrive

  const text = $derived({ ...LABELS, ...labels });
  const keyOf = (row) => (typeof rowKey === "function" ? rowKey(row) : row[rowKey]);
  const owned = $derived(Boolean(sort || onSortChange)); // by the app, not this table
  const current = $derived(owned ? sort : ownSort);
  const list = $derived(rows ?? []);
  const shown = $derived(() => {
    const column = !owned && current && columns.find((c) => c.key === current.key);
    return column ? sortRows(list, column, current.direction) : list;
  });

  const chosen = $derived(new Set(selected ?? ownSelected));
  const all = $derived(list.length > 0 && list.every((row) => chosen.has(keyOf(row))));
  const some = $derived(!all && list.some((row) => chosen.has(keyOf(row))));
  const select = (keys, on) => {
    const next = new Set(chosen);
    for (const key of keys) on ? next.add(key) : next.delete(key);
    ownSelected = [...next];
    onSelectedChange?.([...next]);
  };

  const sortBy = (column) => {
    const direction = current?.key === column.key && current.direction === "ascending" ? "descending" : "ascending";
    const message = text.sorted(column.label, direction);
    if (owned) waiting = { message, rows: list };
    else {
      ownSort = { key: column.key, direction };
      announce(message);
    }
    onSortChange?.({ key: column.key, direction });
  };
  $effect(() => {
    if (list === waiting?.rows || !waiting) return;
    announce(waiting.message);
    waiting = null;
  });

  // Column widths. The browser sizes the columns to their content until the first resize;
  // then every width is fixed as it was, so only the resized column changes.
  const headRow = $ref();
  let widths = $state(null); // by column key, once fixed
  let selectWidth = $state(0);
  let measured = $state({}); // what a separator says before that
  let tapped = $state(null); // the column whose step buttons show

  const cellOf = (column) => headRow.cells[columns.indexOf(column) + (selectable ? 1 : 0)];
  const minOf = (column) => Math.min(column.minWidth ?? MIN_WIDTH, MAX_WIDTH);
  const measure = () => Object.fromEntries(columns.map((c) => [c.key, widthOf(cellOf(c))]));
  const fixed = $derived(widths ?? (columns.length && columns.every((c) => c.width) ? Object.fromEntries(columns.map((c) => [c.key, c.width])) : null));
  const total = $derived(fixed ? columns.reduce((sum, c) => sum + (fixed[c.key] ?? c.width ?? 160), 0) + (selectable ? selectWidth || 40 : 0) : 0);
  const colStyle = (column) => {
    // The last column has no width of its own, so the slack goes to it and to no other.
    const w = fixed ? (column === columns.at(-1) ? null : (fixed[column.key] ?? column.width ?? 160)) : column.width;
    return w ? `width:${w}px` : undefined;
  };
  const nowOf = (column) => Math.round(fixed?.[column.key] ?? measured[column.key] ?? column.width ?? minOf(column));

  const setWidth = (column, next) => {
    // Measured once: the last column may since have taken slack, which is not its own width.
    if (!widths && selectable) selectWidth = widthOf(headRow.cells[0]);
    widths = { ...measure(), ...widths, [column.key]: Math.min(MAX_WIDTH, Math.max(minOf(column), next)) };
  };
  const report = (column) => onColumnResize?.(column.key, Math.round(widths[column.key]));
  const step = (column, by) => {
    setWidth(column, widthOf(cellOf(column)) + by);
    report(column);
  };

  // The width at which nothing in the column wraps, up to the space the table has.
  const fit = (column) => {
    const table = headRow.closest("table");
    const cols = [...table.querySelectorAll("col")];
    const saved = [table, ...cols].map((el) => [el, el.getAttribute("style")]);
    table.style.cssText = "table-layout:auto;inline-size:max-content;min-inline-size:0;white-space:nowrap";
    for (const col of cols) col.removeAttribute("style");
    const natural = Math.ceil(widthOf(cellOf(column)));
    for (const [el, style] of saved) style === null ? el.removeAttribute("style") : el.setAttribute("style", style);
    setWidth(column, Math.min(natural, table.parentElement.clientWidth));
    report(column);
  };

  // A drag ends when the pointer lifts, or is taken away (`pointercancel`), or on Esc, which
  // puts the widths back.
  const startResize = (column, down) => {
    if (down.button !== 0) return;
    const handle = down.currentTarget;
    const before = widths;
    const start = widthOf(cellOf(column));
    const sign = getComputedStyle(headRow).direction === "rtl" ? -1 : 1;
    let moved = false;
    handle.setPointerCapture(down.pointerId);
    const move = (e) => {
      const by = (e.clientX - down.clientX) * sign;
      if (!moved && Math.abs(by) < 3) return; // a tap with an unsteady hand
      if (!moved) handle.toggleAttribute("data-dragging", (moved = true));
      tapped = null;
      setWidth(column, start + by);
    };
    const end = (e) => {
      const undo = e.type === "pointercancel" || e.type === "keydown";
      if (e.type === "keydown" && e.key !== "Escape") return;
      for (const [type, fn] of listeners) handle.removeEventListener(type, fn);
      handle.removeAttribute("data-dragging");
      if (undo) {
        if (e.type === "keydown") e.preventDefault();
        widths = before;
      } else if (moved) report(column);
      else tapped = column.key;
    };
    const listeners = [["pointermove", move], ["pointerup", end], ["pointercancel", end], ["keydown", end]];
    for (const [type, fn] of listeners) handle.addEventListener(type, fn);
  };
  const onResizeKey = (column, e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.currentTarget.hasAttribute("data-dragging")) return;
    const sign = getComputedStyle(headRow).direction === "rtl" ? -1 : 1;
    const by = STEP * (e.shiftKey ? 4 : 1) * sign;
    if (e.key === "ArrowRight") step(column, by);
    else if (e.key === "ArrowLeft") step(column, -by);
    else if (e.key === "Home") step(column, -MAX_WIDTH);
    else if (e.key === "Enter") fit(column);
    else return;
    e.preventDefault();
  };

  const width = $derived(columns.length + (selectable ? 1 : 0));
  const blanks = $derived(loading && !list.length ? Array.from({ length: loadingRows }, (_, i) => i) : []);

  return (
    <Table {...rest} class={["afw-ui-data-table", rest.class]} loading={loading} fixedWidth={fixed ? total : undefined}>
      <colgroup>
        {selectable ? <col style={fixed ? `width:${selectWidth || 40}px` : undefined} /> : null}
        {columns.map((column) => <col key={column.key} style={colStyle(column)} />)}
      </colgroup>
      <thead>
        <tr ref={headRow}>
          {selectable ? (
            <td class="afw-ui-table-select">
              <Checkbox aria-label={text.selectAll} checked={all} indeterminate={some} disabled={!list.length} onCheckedChange={(on) => select(list.map(keyOf), on)} />
            </td>
          ) : null}
          {columns.map((column) => (
            <th key={column.key} scope="col" data-align={alignOf(column)} aria-sort={current?.key === column.key ? current.direction : undefined} aria-label={resizable ? column.label : undefined}>
              {column.sortable ? (
                <button type="button" class="afw-ui-table-sort" onclick={() => sortBy(column)}>
                  <span class="afw-ui-table-label">{column.label}</span>
                  <svg class="afw-ui-table-sort-icon" viewBox="0 0 10 14" width="10" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path data-part="ascending" d="M2 5l3-3 3 3" />
                    <path data-part="descending" d="M2 9l3 3 3-3" />
                  </svg>
                </button>
              ) : (
                <span class="afw-ui-table-label">{column.label}</span>
              )}
              {resizable && column.resizable !== false ? (
                <span
                  class="afw-ui-table-resize"
                  role="separator"
                  tabindex="0"
                  aria-orientation="vertical"
                  aria-label={text.resize(column.label)}
                  aria-valuenow={nowOf(column)}
                  aria-valuemin={minOf(column)}
                  aria-valuemax={MAX_WIDTH}
                  aria-valuetext={`${nowOf(column)} px`}
                  onfocus={() => (measured = measure())}
                  onblur={() => (tapped = null)}
                  onpointerdown={(e) => startResize(column, e)}
                  ondblclick={() => fit(column)}
                  onkeydown={(e) => onResizeKey(column, e)}
                ></span>
              ) : null}
              {tapped === column.key ? (
                <span class="afw-ui-table-steps" onpointerdown={(e) => e.preventDefault()} onmousedown={(e) => e.preventDefault()}>
                  <button type="button" tabindex="-1" aria-label={text.narrower} onclick={() => step(column, -STEP)}>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8" /></svg>
                  </button>
                  <button type="button" tabindex="-1" aria-label={text.wider} onclick={() => step(column, STEP)}>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8M8 4v8" /></svg>
                  </button>
                </span>
              ) : null}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.map((row) => (
          <tr key={keyOf(row)} data-selected={selectable && chosen.has(keyOf(row)) ? "" : undefined}>
            {selectable ? (
              <td class="afw-ui-table-select">
                <Checkbox aria-label={text.selectRow(valueOf(columns[0], row))} checked={chosen.has(keyOf(row))} onCheckedChange={(on) => select([keyOf(row)], on)} />
              </td>
            ) : null}
            {columns.map((column, i) =>
              i === 0 ? (
                <th key={column.key} scope="row" data-align={alignOf(column)} data-type={column.type}>{column.cell ? column.cell(row) : valueOf(column, row)}</th>
              ) : (
                <td key={column.key} data-align={alignOf(column)} data-type={column.type}>{column.cell ? column.cell(row) : valueOf(column, row)}</td>
              ),
            )}
          </tr>
        ))}
        {blanks.map((i) => (
          <tr key={`blank-${i}`}>
            {Array.from({ length: width }, (_, c) => c).map((c) => (
              <td key={c}>
                {i + c === 0 ? <VisuallyHidden>{text.loading}</VisuallyHidden> : null}
                <Skeleton />
              </td>
            ))}
          </tr>
        ))}
        {!list.length && !loading ? (
          <tr>
            <td class="afw-ui-table-empty" colspan={width}>{empty ?? text.empty}</td>
          </tr>
        ) : null}
      </tbody>
    </Table>
  );
}
