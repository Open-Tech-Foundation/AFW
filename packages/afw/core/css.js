// How a `style={{ … }}` number becomes CSS, shared by the browser (`applyStyle`) and the
// server (`styleString`), so a page has the same styles before and after it hydrates.

// CSS properties whose numbers have no unit. Mirrors React's CSSProperty unitless list.
const UNITLESS = new Set([
  "animationIterationCount", "aspectRatio", "borderImageOutset", "borderImageSlice",
  "borderImageWidth", "boxFlex", "boxFlexGroup", "boxOrdinalGroup", "columnCount",
  "columns", "flex", "flexGrow", "flexShrink", "flexOrder", "gridArea", "gridRow",
  "gridRowEnd", "gridRowStart", "gridColumn", "gridColumnEnd", "gridColumnStart",
  "fontWeight", "lineClamp", "WebkitLineClamp", "lineHeight", "opacity", "order", "orphans",
  "scale", "tabSize", "widows", "zIndex", "zoom", "fillOpacity", "floodOpacity",
  "stopOpacity", "strokeDasharray", "strokeDashoffset", "strokeMiterlimit",
  "strokeOpacity", "strokeWidth",
]);

/** A number gets "px" unless `property` (camelCase) takes plain numbers: `width: 8` is 8px. */
export const cssValue = (property, value) =>
  typeof value === "number" && !UNITLESS.has(property) ? `${value}px` : value;
