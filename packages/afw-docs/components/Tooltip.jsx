// A small hint shown while a control is hovered or focused. Wrap one button or link and
// pass `text`:
//
//   <Tooltip text="Change theme"><button aria-label="Change theme">…</button></Tooltip>
//
// `placement` is "bottom" (default) or "top"; it flips when there is no room. Escape closes
// it, and the pointer can move onto it (WCAG 1.4.13). Behavior is `@opentf/afw-ui`'s Tooltip:
// a text that differs from the control's name is announced as its description.

import { Tooltip as Hint } from "@opentf/afw-ui";

export default function Tooltip(props) {
  return (
    <span class="afwd-tooltip">
      <Hint content={props.text} placement={props.placement === "top" ? "top" : "bottom"}>
        {props.children}
      </Hint>
    </span>
  );
}
