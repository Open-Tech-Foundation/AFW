// Table — a native <table> of plain data, named by its caption.
//
//   <Table caption="Invoices" variant="striped">
//     <thead><tr><th>Invoice</th><th data-align="end">Amount</th></tr></thead>
//     <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.id}</th><td data-align="end">{r.amount}</td></tr>)}</tbody>
//   </Table>
//
// The rows are ordinary table markup, so headers, `scope` and `colspan` work as in HTML.
// (Not components: the HTML parser allows only table elements inside a <table>.)
// - A table wider than its space scrolls inside its own region, not the page. The region is
//   a Tab stop named by the caption, so the keyboard can scroll it.
// - `maxHeight` scrolls it vertically too, under a header that stays.
// - `hideCaption` keeps the caption for screen readers only.
// - `loading` marks it busy. `fixedWidth` (px) fixes the columns to their `<col>` widths, the
//   table filling its space or wider.
// - `head` is the look of the header: "dark", "accent" or "subtle". For any other colors set
//   `--afw-ui-table-head` and `--afw-ui-table-head-ink` in `style`.
// - `data-align="end"` on a cell aligns numbers at the end, in even-width digits.

import { length, styles } from "../internal/style.js";

export function Table({ caption, hideCaption = false, variant = "line", head, maxHeight, loading = false, fixedWidth, children, classes, ...rest }) {
  const captionId = $id();
  const height = $derived(styles({ "max-block-size": length(maxHeight) }));
  // Named props, not `...rest`, which is read once: these change while the table is shown.
  const style = $derived(styles(rest.style, fixedWidth ? `table-layout:fixed;inline-size:max(100%, ${fixedWidth}px)` : ""));
  return (
    <div class={["afw-ui-table-region", classes?.region]} role="region" aria-labelledby={captionId} tabindex="0" style={height} data-sticky={maxHeight == null ? undefined : ""}>
      <table {...rest} class={["afw-ui-table", rest.class]} data-variant={variant} data-head={head} aria-busy={loading ? "true" : undefined} data-fixed={fixedWidth ? "" : undefined} style={style}>
        <caption id={captionId} class={["afw-ui-table-caption", classes?.caption]} data-hidden={hideCaption ? "" : undefined}>{caption}</caption>
        {children}
      </table>
    </div>
  );
}
