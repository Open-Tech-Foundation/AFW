// DescriptionList — labels and their values, on a native <dl>: the facts on a details page.
//
//   <DescriptionList>
//     <div><dt>Customer</dt><dd>Acme Ltd</dd></div>
//     <div><dt>Status</dt><dd><Badge tone="success">Paid</Badge></dd></div>
//   </DescriptionList>
//
// Each pair is a <div> with a <dt> and one <dd> or more. (Not components: a <dl> may hold only
// these, and a screen reader loses the pairs when something stands between.)
// - `layout="inline"` puts the value beside its label, and below it where there is no room;
//   `labelWidth` sets how wide the labels are. `"stacked"` always puts it below.
// - `columns` stacks the pairs in that many columns, a number or one per breakpoint
//   (`columns={{ md: 3 }}`), as in `Grid`. One column below the first breakpoint.
// - `align="end"` pushes the values to the far edge: an order's totals.
// - `variant="line"` draws a line between the pairs.

import { gridStyle, has } from "../internal/grid.js";

export function DescriptionList({ layout, columns, labelWidth, align = "start", variant = "plain", children, ...rest }) {
  const style = $derived(
    [columns == null ? "" : gridStyle("100%", columns), labelWidth ? `--afw-ui-label: ${labelWidth}` : "", rest.style].filter(Boolean).join("; ") || undefined,
  );
  return (
    <dl
      {...rest}
      class={["afw-ui-description-list", columns == null ? "" : "afw-ui-grid", rest.class]}
      data-layout={layout ?? (columns == null ? "inline" : "stacked")}
      data-align={align}
      data-variant={variant}
      data-columns={has(columns, "base")}
      data-columns-sm={has(columns, "sm")}
      data-columns-md={has(columns, "md")}
      data-columns-lg={has(columns, "lg")}
      data-columns-xl={has(columns, "xl")}
      style={style}
    >
      {children}
    </dl>
  );
}
