import Dot from "./HelperDot.jsx";

// No component here: functions and values that hold JSX.
export const badge = (color) => () => <Dot color={color} />;
export function cell(value) {
  if (value > 9) return <b>many</b>;
  return <i>{value}</i>;
}
