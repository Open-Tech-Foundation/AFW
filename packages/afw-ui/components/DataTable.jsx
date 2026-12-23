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
};

const valueOf = (column, row) => (column.value ? column.value(row) : row[column.key]);
const alignOf = (column) => column.align ?? (column.type === "number" ? "end" : undefined);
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

  const width = $derived(columns.length + (selectable ? 1 : 0));
  const blanks = $derived(loading && !list.length ? Array.from({ length: loadingRows }, (_, i) => i) : []);

  return (
    <Table {...rest} class={["afw-ui-data-table", rest.class]} aria-busy={loading ? "true" : undefined}>
      <thead>
        <tr>
          {selectable ? (
            <td class="afw-ui-table-select">
              <Checkbox aria-label={text.selectAll} checked={all} indeterminate={some} disabled={!list.length} onCheckedChange={(on) => select(list.map(keyOf), on)} />
            </td>
          ) : null}
          {columns.map((column) => (
            <th key={column.key} scope="col" data-align={alignOf(column)} aria-sort={current?.key === column.key ? current.direction : undefined}>
              {column.sortable ? (
                <button type="button" class="afw-ui-table-sort" onclick={() => sortBy(column)}>
                  {column.label}
                  <svg class="afw-ui-table-sort-icon" viewBox="0 0 10 14" width="10" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path data-part="ascending" d="M2 5l3-3 3 3" />
                    <path data-part="descending" d="M2 9l3 3 3-3" />
                  </svg>
                </button>
              ) : (
                column.label
              )}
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
