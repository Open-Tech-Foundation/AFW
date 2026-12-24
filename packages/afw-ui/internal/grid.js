// The `columns` of a Grid, and of a DescriptionList.

import { at } from "./responsive.js";

// `columns` as a custom property per breakpoint (a count CSS can't read from an attribute
// everywhere yet), next to the auto-fill minimum.
export function gridStyle(min, columns) {
  const parts = [`--afw-ui-grid-min: ${min}`];
  for (const bp of ["base", "sm", "md", "lg", "xl"]) {
    const n = Math.trunc(Number(at(columns, bp)));
    if (n > 0) parts.push(`--afw-ui-cols${bp === "base" ? "" : `-${bp}`}: ${n}`);
  }
  return parts.join("; ");
}

/** The hook for a breakpoint that has a count. */
export const has = (columns, bp) => (Math.trunc(Number(at(columns, bp))) > 0 ? "" : undefined);
