// ContextMenu — the menu of a thing, on a right click, a long press or the menu key.
//
//   <ContextMenu label="Report.pdf">
//     <ContextMenuTrigger><FileCard file={file} /></ContextMenuTrigger>
//     <MenuContent>
//       <MenuItem onSelect={rename}>Rename</MenuItem>
//     </MenuContent>
//   </ContextMenu>
//
// Everything inside is Menu's: items, submenus, typing a label. It opens at the pointer; from
// the keyboard (Shift+F10) under the focused element, on its first item. Closing puts focus
// back where it was. Text fields keep the browser's own menu, for pasting and spelling, and so
// does whatever calls `preventDefault()` in an `oncontextmenu` of its own.
//
// Nothing shows that it is there, so offer its commands somewhere visible as well.

import { ContextProvider } from "@opentf/afw";
import { typeahead } from "../internal/typeahead.js";
import { uiText } from "../internal/texts.js";
import { enabled, items, MenuContext } from "./Menu.jsx";

const HOLD = 500; // a long press, where the browser has no `contextmenu` for it (iOS)
const SLIP = 10; // px a finger may move and still be holding

export function ContextMenu({ label, children }) {
  const menuId = $id();
  const triggerId = $id(); // the point it opens at
  const point = $ref();
  let open = $state(false);

  const state = { enterOnOpen: null };
  const find = typeahead();
  let before = null; // had the focus when it opened
  const el = () => document.getElementById(menuId);
  const own = () => {
    const group = el()?.querySelector("[focusgroup]");
    return group ? items(group).filter(enabled) : [];
  };
  const showing = () => el()?.matches(":popover-open") ?? false;

  // A `popover="auto"` opened while the button or finger is still down closes when it lifts, so
  // this one is "manual" and closes itself.
  const onPress = (e) => {
    if (!el()?.contains(e.target)) api.hide();
  };
  const onKey = (e) => {
    if (e.key !== "Escape" || [...api.subs.values()].some((s) => s.isOpen())) return;
    e.preventDefault();
    api.close();
  };
  const listen = (on) => {
    const set = on ? "addEventListener" : "removeEventListener";
    document[set]("pointerdown", onPress, true);
    document[set]("keydown", onKey, true);
  };
  onMount(() => () => listen(false));

  const api = {
    menuId,
    triggerId,
    label: () => label ?? uiText("actions"),
    isOpen: () => open,
    setOpen: (next) => {
      open = next;
      listen(next);
    },
    showAt: (x, y, { enter = false } = {}) => {
      const menu = el();
      if (!menu) return;
      if (showing()) menu.hidePopover();
      const active = document.activeElement;
      before = active && active !== document.body && !menu.contains(active) ? active : null;
      const s = point.style;
      s.left = `${x}px`;
      s.top = `${y}px`;
      // Inside a transformed parent, `fixed` counts from there.
      const at = point.getBoundingClientRect();
      if (at.left !== x) s.left = `${2 * x - at.left}px`;
      if (at.top !== y) s.top = `${2 * y - at.top}px`;
      state.enterOnOpen = enter ? "first" : null;
      menu.showPopover({ source: point });
    },
    hide: () => showing() && el().hidePopover(),
    refocus: (options) => before?.isConnected && before.focus(options),
    typeahead: (event) => {
      const item = find(event, own(), document.activeElement);
      if (!item) return;
      event.preventDefault();
      item.focus();
    },
    subs: new Map(),
    enter: (where) => (where === "last" ? own().at(-1) : own()[0])?.focus(),
    close: ({ fromPointer = false } = {}) => {
      api.refocus({ focusVisible: !fromPointer });
      api.hide();
    },
    state,
  };

  return (
    <ContextProvider context={MenuContext} value={api}>
      <span ref={point} id={triggerId} aria-hidden="true" style="position: fixed; inline-size: 0; block-size: 0; pointer-events: none"></span>
      {children}
    </ContextProvider>
  );
}

const EDITABLE = "input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=range]), textarea, [contenteditable]:not([contenteditable=false])";

export function ContextMenuTrigger({ children, ...rest }) {
  const menu = $context(MenuContext);
  const el = $ref();

  onMount(() => {
    let key = false; // the last input was a key
    let hold = 0;
    let from = null;
    let held = false; // opened by holding: the release is not a click

    const show = (x, y) => {
      if (!key) return menu.showAt(x, y);
      const at = document.activeElement;
      const r = (el.contains(at) ? at : el).getBoundingClientRect();
      menu.showAt(getComputedStyle(el).direction === "rtl" ? r.right : r.left, Math.min(r.bottom, innerHeight), { enter: true });
    };
    const onContextMenu = (e) => {
      clearTimeout(hold);
      if (e.defaultPrevented || e.target.closest(EDITABLE)) return;
      e.preventDefault();
      if (!held) show(e.clientX, e.clientY);
    };
    const onDown = (e) => {
      key = false;
      held = false;
      clearTimeout(hold);
      if (e.pointerType !== "touch" || !e.isPrimary || e.target.closest(EDITABLE)) return;
      from = { x: e.clientX, y: e.clientY };
      // Past the browser's own long press, so where there is a `contextmenu` it comes first.
      hold = setTimeout(() => {
        held = true;
        show(from.x, from.y);
      }, HOLD + 150);
    };
    const onMove = (e) => {
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLIP) clearTimeout(hold);
    };
    const onEnd = () => clearTimeout(hold);
    const onClick = (e) => {
      if (!held) return;
      held = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const onKeyDown = () => (key = true);
    el.addEventListener("contextmenu", onContextMenu);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerup", onEnd);
    el.addEventListener("pointercancel", onEnd);
    el.addEventListener("click", onClick, true);
    el.addEventListener("keydown", onKeyDown, true);
    return () => clearTimeout(hold); // the listeners go with the element
  });

  return (
    <div {...rest} ref={el} class={["afw-ui-context-trigger", rest.class]} data-open={menu?.isOpen() ? "" : undefined}>
      {children}
    </div>
  );
}
