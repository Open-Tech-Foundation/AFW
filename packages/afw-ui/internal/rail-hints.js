// Names beside the icons of a collapsed sidebar. One hint for the whole sidebar, moved to
// the row under the pointer or the keyboard. For the eyes only (`aria-hidden`): the row's
// own text is still its name. It can be pointed at, and Esc closes it (WCAG 1.4.13).

import { tether } from "./position.js";

const ROW = ".afw-ui-sidenav-item, .afw-ui-sidenav-group-label, .afw-ui-shell-collapse";

/** Show `hint` for rows inside `sidebar` while `active()`. Returns a cleanup. */
export function railHints(sidebar, hint, active) {
  let row = null;
  let untether = null;
  let timer = 0;

  const hide = () => {
    clearTimeout(timer);
    if (hint.matches(":popover-open")) hint.hidePopover();
    untether?.();
    untether = row = null;
  };
  const show = (next) => {
    clearTimeout(timer);
    if (next === row) return;
    hide();
    const name = next.querySelector(".afw-ui-sidenav-text")?.textContent.trim();
    if (!name) return;
    row = next;
    const badge = next.querySelector(".afw-ui-sidenav-badge")?.textContent.trim();
    hint.textContent = badge ? `${name} (${badge})` : name;
    untether = tether(hint, next, "right");
    hint.showPopover();
  };
  const hideSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(hide, 100); // time to move onto the hint
  };

  const onOver = (e) => {
    if (e.pointerType === "touch" || !active()) return;
    const next = e.target.closest?.(ROW);
    if (next) show(next);
    else if (row) hideSoon();
  };
  const onFocus = (e) => {
    const next = active() ? e.target.closest?.(ROW) : null;
    if (next?.matches(":focus-visible")) show(next);
  };
  const onKey = (e) => {
    if (e.key !== "Escape" || !row) return;
    e.preventDefault();
    hide();
  };
  const keep = () => clearTimeout(timer);

  const listeners = [
    [sidebar, "pointerover", onOver],
    [sidebar, "pointerleave", hideSoon],
    [sidebar, "focusin", onFocus],
    [sidebar, "focusout", hide],
    [sidebar, "click", hide],
    [sidebar, "scroll", hide],
    [hint, "pointerenter", keep],
    [hint, "pointerleave", hideSoon],
    [document, "keydown", onKey],
  ];
  for (const [on, type, fn] of listeners) on.addEventListener(type, fn);
  return () => {
    hide();
    for (const [on, type, fn] of listeners) on.removeEventListener(type, fn);
  };
}
