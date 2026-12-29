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
// - `error` shows a message in place of the rows, with a button when there is `onRetry`.
// - A bar above the table holds what acts on it: `actions(keys)` for the rows selected, and
//   with `columnMenu` a menu that hides columns. It is there before anything is selected, so
//   selecting a row doesn't move the table.
// - `loading` with no rows shows placeholders; with rows it keeps them, marked busy.
// - Columns resize by dragging the line after their header, with the arrow keys on it, or with
//   the two buttons a tap on it shows (for who can't drag). A double-click or Enter fits the
//   content. The last column takes up what is left. `resizable={false}` turns it off.
// - `virtual` draws only the rows near what is in view, for thousands of them. It scrolls
//   inside `maxHeight` (default 28rem). The columns take their widths once and
//   keep them, or they would change while scrolling. Rows that aren't drawn can't be found
//   with the browser's own search.
// The first column names its row (a row header), and its row's checkbox.

import { router } from "@opentf/afw";
import { announce } from "../internal/announce.js";
import { uiText } from "../internal/texts.js";
import { createWindow, indexesOf, modelOf } from "../internal/virtual.js";
import { Button, VisuallyHidden } from "./Button.jsx";
import { Checkbox, CheckboxGroup } from "./Choice.jsx";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover.jsx";
import { Alert, Skeleton } from "./Status.jsx";
import { Table } from "./Table.jsx";

const texts = () => ({
  selectAll: uiText("selectAllRows"),
  selectRow: (name) => uiText("selectRow", { name }),
  sorted: (label, direction) => uiText(direction === "ascending" ? "sortedAscending" : "sortedDescending", { column: label }),
  loading: uiText("loading"),
  empty: uiText("noData"),
  resize: (label) => uiText("resizeColumn", { column: label }),
  width: (pixels) => uiText("columnWidth", { pixels }),
  selected: (count) => uiText("rowsSelected", { count }),
  clear: uiText("clear"),
  columns: uiText("columns"),
  retry: uiText("retry"),
  narrower: uiText("narrower"),
  wider: uiText("wider"),
});

const valueOf = (column, row) => (column.value ? column.value(row) : row[column.key]);
const alignOf = (column) => column.align ?? (column.type === "number" ? "end" : undefined);
const MIN_WIDTH = 64;
const MAX_WIDTH = 2000;
const STEP = 16;
const widthOf = (el) => el.getBoundingClientRect().width;
const READABLE = 160; // a virtual table scrolls sideways before a column gets narrower than this, or its text
const FIRST_ROWS = 20; // what the server renders of a virtual table
// Rows that hold the place of those that aren't drawn: before, between (the row with the focus
// is far away) and after. The same objects every time, so their elements stay.
const GAPS = [{ gap: 0 }, { gap: 1 }, { gap: 2 }];
const isGap = (row) => GAPS.includes(row);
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
  error,
  onRetry,
  actions,
  columnMenu = false,
  hiddenColumns,
  onHiddenColumnsChange,
  resizable = true,
  onColumnResize,
  virtual = false,
  labels,
  // Table's own: named here, since `...rest` holds attributes, whose names are lowercase.
  caption,
  hideCaption,
  variant,
  head,
  maxHeight,
  classes,
  ...rest
}) {
  let ownSort = $state(defaultSort ?? null);
  let ownSelected = $state([]);
  let waiting = null; // what to announce once the sorted rows arrive

  const text = $derived({ ...texts(), ...labels });
  const keyOf = (row) => (isGap(row) ? `gap-${row.gap}` : typeof rowKey === "function" ? rowKey(row) : row[rowKey]);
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

  // Columns shown. The first one names its row, so it can't be hidden.
  let ownHidden = $state([]);
  const hidden = $derived(hiddenColumns ?? ownHidden);
  const cols = $derived(columns.filter((c, i) => i === 0 || !hidden.includes(c.key)));
  const optional = $derived(columns.filter((c, i) => i > 0 && c.hideable !== false));
  const showColumns = (keys) => {
    const next = optional.map((c) => c.key).filter((key) => !keys.includes(key));
    // Keys hidden by the app that the menu doesn't offer stay hidden.
    const kept = hidden.filter((key) => !optional.some((c) => c.key === key));
    ownHidden = [...kept, ...next];
    onHiddenColumnsChange?.([...kept, ...next]);
  };

  // A button that goes away with its own press ("Clear", "Try again", an action that empties
  // the selection) would drop the keyboard focus at the top of the page: move it to the table.
  let inBar = false;
  const focusTable = () => headRow.closest("[tabindex]").focus();
  $effect(() => {
    if (chosen.size || !inBar) return;
    inBar = false;
    queueMicrotask(() => (document.activeElement ?? document.body) === document.body && focusTable());
  });
  const retry = () => {
    focusTable();
    onRetry();
  };

  // Column widths. The browser sizes the columns to their content until the first resize;
  // then every width is fixed as it was, so only the resized column changes.
  const headRow = $ref();
  let widths = $state(null); // by column key, once fixed
  let selectWidth = $state(0);
  let measured = $state({}); // what a separator says before that
  let tapped = $state(null); // the column whose step buttons show

  const cellOf = (column) => headRow.cells[cols.indexOf(column) + (selectable ? 1 : 0)];
  const minOf = (column) => Math.min(column.minWidth ?? MIN_WIDTH, MAX_WIDTH);
  const measure = () => Object.fromEntries(cols.map((c) => [c.key, widthOf(cellOf(c))]));
  const fixed = $derived(widths ?? (cols.length && cols.every((c) => c.width) ? Object.fromEntries(cols.map((c) => [c.key, c.width])) : null));
  const total = $derived(fixed ? cols.reduce((sum, c) => sum + (fixed[c.key] ?? c.width ?? 160), 0) + (selectable ? selectWidth || 40 : 0) : 0);
  const colStyle = (column) => {
    // The last column has no width of its own, so the slack goes to it and to no other.
    const w = fixed ? (column === cols.at(-1) ? null : (fixed[column.key] ?? column.width ?? 160)) : column.width;
    return w ? `width:${w}px` : undefined;
  };
  const nowOf = (column) => Math.round(fixed?.[column.key] ?? measured[column.key] ?? column.width ?? minOf(column));

  const setWidth = (column, next) => {
    autoWidths = false;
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
    const colEls = [...table.querySelectorAll("col")];
    const saved = [table, ...colEls].map((el) => [el, el.getAttribute("style")]);
    table.style.cssText = "table-layout:auto;inline-size:max-content;min-inline-size:0;white-space:nowrap";
    for (const col of colEls) col.removeAttribute("style");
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

  // Virtual: the rows near the view.
  const body = $ref();
  const heights = new Map(); // key → px
  let range = $state({ from: 0, to: FIRST_ROWS });
  let sizes = $state(0); // goes up when a measured height changes a position
  let guess = $state(41); // a row's height until it is measured: the first rows' average
  let pinned = $state(null); // the key of the row with the focus
  const region = () => headRow?.closest(".afw-ui-table-region");
  const model = $derived(virtual ? modelOf(shown, keyOf, heights, guess) : null);
  const drawn = $derived(model ? indexesOf(model, range, pinned) : []);
  // The rows drawn, with a gap wherever some are left out.
  const withGaps = (m, indexes) => {
    const out = [];
    indexes.forEach((index, i) => {
      if (index > (i ? indexes[i - 1] + 1 : 0)) out.push(GAPS[i ? 1 : 0]);
      out.push(m.list[index]);
    });
    if (indexes.length && indexes.at(-1) < m.list.length - 1) out.push(GAPS[2]);
    return out;
  };
  const gapOf = ({ gap }, m, indexes, _sizes) => {
    const { offsets } = m;
    if (gap === 0) return offsets.start(indexes[0] ?? 0);
    if (gap === 2) return offsets.total - offsets.start((indexes.at(-1) ?? -1) + 1);
    const i = indexes.findIndex((index, n) => n && index > indexes[n - 1] + 1);
    return i < 0 ? 0 : offsets.start(indexes[i]) - offsets.start(indexes[i - 1] + 1);
  };
  const visible = $derived(model ? withGaps(model, drawn) : shown);
  const rowIndex = (row) => (model ? model.index.get(keyOf(row)) : undefined);
  const headHeight = () => headRow.getBoundingClientRect().height;
  const view = createWindow({
    model: () => model,
    range: () => range,
    setRange: (next) => (range = next),
    resized: () => sizes++,
    box: region,
    rows: () => (model && body ? body.querySelectorAll(":scope > tr[aria-rowindex]") : []),
    indexOf: (el) => el.ariaRowIndex - 2,
    measured: heights,
    lead: () => body.getBoundingClientRect().top - region().getBoundingClientRect().top - region().clientTop + region().scrollTop - headHeight(),
    cover: headHeight,
  });

  // How much longer a column's longest value is than those drawn: "R-9999" comes after "R-1".
  const longer = (column) => {
    const length = (row) => String(valueOf(column, row) ?? "").length;
    const most = (rows) => rows.reduce((max, row) => Math.max(max, length(row)), 1);
    return most(list) / most(drawn.map((i) => model.list[i]));
  };
  // Fix the columns at what the rows drawn now need. Again when the table gets another width
  // or other columns, until someone resizes one.
  let autoWidths = true;
  let settledAt = 0;
  const settle = () => {
    if (!virtual || !autoWidths || !headRow || !list.length || cols.every((c) => c.width)) return;
    settledAt = region().clientWidth;
    widths = null;
    queueMicrotask(() => {
      if (!headRow || !autoWidths) return;
      if (selectable) selectWidth = widthOf(headRow.cells[0]);
      const table = headRow.closest("table");
      const now = measure();
      const { inlineSize } = table.style;
      table.style.inlineSize = "max-content";
      const natural = measure();
      table.style.inlineSize = inlineSize;
      widths = Object.fromEntries(cols.map((c) => [c.key, Math.max(now[c.key], c.width ?? Math.min(natural[c.key] * longer(c), READABLE))]));
    });
  };
  $effect(() => {
    void (cols.length && list.length > 0);
    if (virtual) queueMicrotask(settle);
  });
  $effect(() => {
    void drawn;
    if (virtual) queueMicrotask(view.drawn);
  });
  let sortedBy = null;
  $effect(() => {
    if (!model) return;
    // Another order: the row being read is somewhere else now, so stay where it is scrolled.
    view.replaced(sortedBy === current);
    sortedBy = current;
  });
  onMount(() => {
    if (!virtual) return;
    const box = region();
    const first = [...body.querySelectorAll(":scope > tr[aria-rowindex]")];
    if (first.length) guess = first.reduce((sum, tr) => sum + tr.getBoundingClientRect().height, 0) / first.length;
    const stop = view.start(() => box.clientWidth !== settledAt && requestAnimationFrame(settle));
    box.addEventListener("scroll", view.look, { passive: true });
    return () => {
      stop?.();
      box.removeEventListener("scroll", view.look);
    };
  });
  const pin = (e) => {
    if (model) pinned = model.keys[e.target.closest("tr[aria-rowindex]")?.ariaRowIndex - 2] ?? null;
  };
  const unpin = () => model && queueMicrotask(() => !body?.contains(document.activeElement) && (pinned = null));

  const width = $derived(cols.length + (selectable ? 1 : 0));
  const failed = $derived(Boolean(error) && !loading);
  const blanks = $derived(loading && !list.length ? Array.from({ length: loadingRows }, (_, i) => i) : []);

  return (
    <>
    {(selectable && actions) || columnMenu ? (
      <div class={["afw-ui-table-bar", classes?.bar]}>
        {selectable && actions ? (
          <div class={["afw-ui-table-selection", classes?.selection]} onfocusin={() => (inBar = true)} onfocusout={(e) => e.relatedTarget && (inBar = false)}>
            <span role="status">{text.selected(chosen.size)}</span>
            {chosen.size ? (
              <span class={["afw-ui-table-actions", classes?.actions]}>
                {actions([...chosen])}
                <Button size="sm" variant="ghost" onclick={() => select([...chosen], false)}>{text.clear}</Button>
              </span>
            ) : null}
          </div>
        ) : null}
        {columnMenu ? (
          <Popover>
            <PopoverTrigger class={["afw-ui-table-columns", classes?.columns]}>{text.columns}</PopoverTrigger>
            <PopoverContent placement="bottom-end">
              <CheckboxGroup label={text.columns} value={optional.filter((c) => !hidden.includes(c.key)).map((c) => c.key)} onValueChange={showColumns}>
                {optional.map((column) => <Checkbox key={column.key} value={column.key}>{column.label}</Checkbox>)}
              </CheckboxGroup>
            </PopoverContent>
          </Popover>
        ) : null}
      </div>
    ) : null}
    <Table {...rest} classes={classes} caption={caption} hideCaption={hideCaption} variant={variant} head={head} maxHeight={maxHeight ?? (virtual ? "28rem" : undefined)} data-virtual={virtual ? "" : undefined} aria-rowcount={virtual ? list.length + 1 : undefined} class={["afw-ui-data-table", rest.class]} loading={loading} fixedWidth={fixed ? total : undefined}>
      <colgroup>
        {selectable ? <col style={fixed ? `width:${selectWidth || 40}px` : undefined} /> : null}
        {cols.map((column) => <col key={column.key} style={colStyle(column)} />)}
      </colgroup>
      <thead>
        <tr ref={headRow} aria-rowindex={virtual ? 1 : undefined}>
          {selectable ? (
            <td class={["afw-ui-table-select", classes?.select]}>
              <Checkbox aria-label={text.selectAll} checked={all} indeterminate={some} disabled={!list.length || failed} onCheckedChange={(on) => select(list.map(keyOf), on)} />
            </td>
          ) : null}
          {cols.map((column) => (
            <th key={column.key} class={classes?.header} scope="col" data-align={alignOf(column)} aria-sort={current?.key === column.key ? current.direction : undefined} aria-label={resizable ? column.label : undefined}>
              {column.sortable ? (
                <button type="button" class={["afw-ui-table-sort", classes?.sort]} onclick={() => sortBy(column)}>
                  <span class={["afw-ui-table-label", classes?.label]}>{column.label}</span>
                  <svg class={["afw-ui-table-sort-icon", classes?.sortIcon]} viewBox="0 0 10 14" width="10" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path data-part="ascending" d="M2 5l3-3 3 3" />
                    <path data-part="descending" d="M2 9l3 3 3-3" />
                  </svg>
                </button>
              ) : (
                <span class={["afw-ui-table-label", classes?.label]}>{column.label}</span>
              )}
              {resizable && column.resizable !== false ? (
                <span
                  class={["afw-ui-table-resize", classes?.resize]}
                  role="separator"
                  tabindex="0"
                  aria-orientation="vertical"
                  aria-label={text.resize(column.label)}
                  aria-valuenow={nowOf(column)}
                  aria-valuemin={minOf(column)}
                  aria-valuemax={MAX_WIDTH}
                  aria-valuetext={text.width(nowOf(column))}
                  onfocus={() => (measured = measure())}
                  onblur={() => (tapped = null)}
                  onpointerdown={(e) => startResize(column, e)}
                  ondblclick={() => fit(column)}
                  onkeydown={(e) => onResizeKey(column, e)}
                ></span>
              ) : null}
              {tapped === column.key ? (
                <span class={["afw-ui-table-steps", classes?.steps]} onpointerdown={(e) => e.preventDefault()} onmousedown={(e) => e.preventDefault()}>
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
      <tbody ref={body} onfocusin={pin} onfocusout={unpin}>
        {(failed ? [] : visible).map((row) => (
          <tr
            key={keyOf(row)}
            class={isGap(row) ? "afw-ui-table-gap" : classes?.row}
            aria-hidden={isGap(row) ? "true" : undefined}
            aria-rowindex={rowIndex(row) === undefined ? undefined : rowIndex(row) + 2}
            data-even={rowIndex(row) % 2 ? "" : undefined}
            data-selected={selectable && chosen.has(keyOf(row)) ? "" : undefined}
          >
            {isGap(row) ? <td colspan={width} style={`block-size:${gapOf(row, model, drawn, sizes)}px`}></td> : null}
            {selectable && !isGap(row) ? (
              <td class={["afw-ui-table-select", classes?.select]}>
                <Checkbox aria-label={text.selectRow(valueOf(cols[0], row))} checked={chosen.has(keyOf(row))} onCheckedChange={(on) => select([keyOf(row)], on)} />
              </td>
            ) : null}
            {(isGap(row) ? [] : cols).map((column, i) =>
              i === 0 ? (
                <th key={column.key} class={classes?.cell} scope="row" data-align={alignOf(column)} data-type={column.type}>{column.cell ? column.cell(row) : valueOf(column, row)}</th>
              ) : (
                <td key={column.key} class={classes?.cell} data-align={alignOf(column)} data-type={column.type}>{column.cell ? column.cell(row) : valueOf(column, row)}</td>
              ),
            )}
          </tr>
        ))}
        {blanks.map((i) => (
          <tr key={`blank-${i}`}>
            {Array.from({ length: width }, (_, c) => c).map((c) => (
              <td key={c} class={classes?.cell}>
                {i + c === 0 ? <VisuallyHidden>{text.loading}</VisuallyHidden> : null}
                <Skeleton />
              </td>
            ))}
          </tr>
        ))}
        {failed ? (
          <tr>
            <td class={["afw-ui-table-empty", classes?.empty]} colspan={width}>
              <Alert tone="danger" actions={onRetry ? <Button size="sm" onclick={retry}>{text.retry}</Button> : undefined}>{error}</Alert>
            </td>
          </tr>
        ) : null}
        {!list.length && !loading && !failed ? (
          <tr>
            <td class={["afw-ui-table-empty", classes?.empty]} colspan={width}>{empty ?? text.empty}</td>
          </tr>
        ) : null}
      </tbody>
    </Table>
    </>
  );
}
