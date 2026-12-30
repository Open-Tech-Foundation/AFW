// Menu — a popup list of commands and links, on `popover` + `focusgroup="menu"`.
//
//   <Menu>
//     <MenuTrigger>Actions</MenuTrigger>
//     <MenuContent>
//       <MenuItem onSelect={rename}>Rename</MenuItem>
//       <MenuItem href="/settings">Settings</MenuItem>
//       <MenuSeparator />
//       <MenuCheckboxItem checked={grid} onCheckedChange={(v) => (grid = v)}>Show grid</MenuCheckboxItem>
//       <MenuRadioGroup label="Sort by" value={sort} onValueChange={(v) => (sort = v)}>
//         <MenuRadioItem value="name">Name</MenuRadioItem>
//         <MenuRadioItem value="date">Date</MenuRadioItem>
//       </MenuRadioGroup>
//       <MenuSub>
//         <MenuSubTrigger>Export</MenuSubTrigger>
//         <MenuContent>
//           <MenuItem onSelect={pdf}>PDF</MenuItem>
//         </MenuContent>
//       </MenuSub>
//     </MenuContent>
//   </Menu>
//
// An item can have an `icon`, a `description` under its name and a `shortcut` at its end
// ("Ctrl+S"). The shortcut is only shown: listen for the keys yourself. `MenuGroup` puts a
// title over some of the items.
//
// Keyboard and focus (the platform's menu-button behavior):
// - The trigger is an ordinary button and Tab stop; focusing it does not open the menu.
// - Enter/Space/click toggle it natively (an invoker). A keyboard open focuses the first
//   item; a pointer open leaves focus on the trigger, without a ring.
// - ArrowDown on the trigger opens it (if needed) and focuses the first item; ArrowUp the
//   last. Inside: arrows move, Home/End jump, Esc closes and returns focus to the trigger.
// - Choosing a command closes the menu and returns focus to the trigger (no ring after a
//   pointer choice). A checkbox item toggles; Enter also closes, Space keeps it open.
// - Typing the start of an item's label focuses it.
// - Tab leaves the menu and closes it; focus never stays inside hidden content.
// Pointer hover focuses the item under it, so hover and focus are one item.
//
// Submenus: Enter, Space or the arrow toward the submenu opens it on its first item; the
// arrow back, or Esc, closes that one level. Hovering its trigger opens it after a moment,
// and a click opens it at once (never closes it). Arrowing past a trigger does not open it.
// Choosing an item closes every level.
//
// In a `Menubar`, left and right go to the menu beside it.

import { ContextProvider, createContext } from "@opentf/afw";
import { focusGroup } from "../internal/focus-group.js";
import { buttonClass, buttonVariant } from "../internal/button-look.js";
import { invoker } from "../internal/invoke.js";
import { tether } from "../internal/position.js";
import { headingFor } from "../internal/safe-triangle.js";
import { typeahead } from "../internal/typeahead.js";

export const MenuContext = createContext(null);
export const MenubarContext = createContext(null); // the bar a menu is in: Menubar.jsx
const RadioContext = createContext(null);

export const items = (group) =>
  [...group.querySelectorAll("button, a[href]")].filter((i) => i.closest("[focusgroup]") === group);
export const enabled = (i) => !i.disabled && i.getAttribute("aria-disabled") !== "true";
const isRtl = (el) => getComputedStyle(el).direction === "rtl";

// Which way an arrow key goes in a Menubar: 1, -1, or 0 for another key.
const barStep = (e) => {
  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  return isRtl(e.currentTarget) ? -step : step;
};

const HOVER_DELAY = 100; // before a hovered trigger opens its submenu: crossing it does not
const REST = 300; // a pointer that stops on its way to a submenu means the item it is on

export function Menu({ children }) {
  const bar = $context(MenubarContext);
  const menuId = $id();
  const triggerId = $id();
  let open = $state(false);

  const state = { enterOnOpen: null, pointer: false };
  const find = typeahead();
  const el = () => document.getElementById(menuId);
  const trigger = () => document.getElementById(triggerId);
  const group = () => el()?.querySelector("[focusgroup]");

  const api = {
    bar,
    menuId,
    triggerId,
    isOpen: () => open,
    setOpen: (next) => (open = next),
    hide: () => el()?.matches(":popover-open") && el().hidePopover(),
    // The pointer came from another open menu of the bar: show this one, on its trigger.
    showFromBar: () => {
      bar.setStop(triggerId);
      trigger()?.focus({ focusVisible: false });
      if (!el()?.matches(":popover-open")) el()?.showPopover({ source: trigger() });
    },
    // Open from the keyboard and land on the first (or last) enabled item.
    openAndEnter: (where = "first") => {
      const menu = el();
      if (!menu) return;
      if (menu.matches(":popover-open")) api.enter(where);
      else {
        state.enterOnOpen = where;
        trigger()?.click(); // the invoker is the one open path
      }
    },
    typeahead: (event) => {
      if (!group()) return;
      const item = find(event, items(group()).filter(enabled), document.activeElement);
      if (!item) return;
      event.preventDefault();
      item.focus();
    },
    subs: new Map(), // submenus by their trigger's id
    enter: (where) => {
      const list = group() ? items(group()).filter(enabled) : [];
      (where === "last" ? list.at(-1) : list[0])?.focus();
    },
    // Close and put focus back on the trigger (without a ring after a pointer action).
    close: ({ fromPointer = false } = {}) => {
      const t = trigger();
      if (t) t.focus({ focusVisible: !fromPointer });
      const menu = el();
      if (menu?.matches(":popover-open")) menu.hidePopover();
    },
    state,
  };
  bar?.claim(triggerId);
  onMount(() => bar?.add(triggerId, api));

  return (
    <ContextProvider context={MenuContext} value={api}>
      {children}
    </ContextProvider>
  );
}

export function MenuTrigger({ variant, tone, size, children, ...rest }) {
  const menu = $context(MenuContext);
  const button = $ref();

  onMount(() => {
    const stop = invoker(button);
    // A pointer press must not move focus: arrow keys still work after a pointer open
    // (the toggle handler focuses the trigger without a ring).
    const down = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      menu.state.pointer = true;
    };
    const click = (e) => {
      // Enter/Space produce a click with no pointer detail: a keyboard open enters.
      if (e.detail === 0 && !menu.state.pointer && !menu.isOpen()) menu.state.enterOnOpen ??= "first";
      menu.state.pointer = false;
    };
    button.addEventListener("pointerdown", down);
    button.addEventListener("click", click);
    return () => {
      stop();
      button.removeEventListener("pointerdown", down);
      button.removeEventListener("click", click);
    };
  });

  const onKeyDown = (e) => {
    if (menu?.bar && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const step = barStep(e);
      if (step || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        step ? menu.bar.move(menu.triggerId, step) : menu.bar.edge(e.key === "End");
        return;
      }
      if (e.key === "Tab") menu.hide();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      menu?.openAndEnter(e.key === "ArrowUp" ? "last" : "first");
    } else if (menu?.isOpen()) menu.typeahead(e); // opened by a pointer: focus is still here
  };

  return (
    <button
      {...rest}
      ref={button}
      id={menu?.triggerId}
      type="button"
      class={["afw-ui-menu-trigger", buttonClass(variant, tone, size), rest.class]}
      data-variant={buttonVariant(variant, tone, size) ?? rest["data-variant"]}
      data-tone={tone ?? rest["data-tone"]}
      data-size={size ?? rest["data-size"]}
      aria-haspopup="menu"
      aria-expanded={menu?.isOpen() ? "true" : "false"}
      commandfor={menu?.menuId}
      command="toggle-popover"
      role={menu?.bar ? "menuitem" : rest.role}
      tabindex={menu?.bar ? (menu.bar.isStop(menu.triggerId) ? "0" : "-1") : rest.tabindex}
      onkeydown={onKeyDown}
      onfocus={() => menu?.bar?.setStop(menu.triggerId)}
      onpointerenter={(e) => e.pointerType !== "touch" && menu?.bar?.anotherOpen(menu.triggerId) && menu.showFromBar()}
    >
      {children}
    </button>
  );
}

// A menu inside a menu. Its `MenuContent` opens beside its `MenuSubTrigger`.
export function MenuSub({ children }) {
  const parent = $context(MenuContext);
  const menuId = $id();
  const triggerId = $id();
  let open = $state(false);

  const state = { enterOnOpen: null };
  const find = typeahead();
  const el = () => document.getElementById(menuId);
  const trigger = () => document.getElementById(triggerId);
  const own = () => {
    const group = el()?.querySelector("[focusgroup]");
    return group ? items(group).filter(enabled) : [];
  };
  const isOpen = () => el()?.matches(":popover-open") ?? false;
  let timer = 0;

  const api = {
    parent,
    menuId,
    triggerId,
    isOpen: () => open,
    setOpen: (next) => (open = next),
    show: () => {
      clearTimeout(timer);
      if (!isOpen()) el()?.showPopover({ source: trigger() });
    },
    openAndEnter: (where = "first") => {
      clearTimeout(timer);
      if (isOpen()) return api.enter(where);
      state.enterOnOpen = where;
      api.show();
    },
    // The pointer is on the trigger: open once it stays.
    hover: () => {
      clearTimeout(timer);
      timer = setTimeout(() => document.activeElement === trigger() && api.show(), HOVER_DELAY);
    },
    // Close this level only.
    back: () => {
      trigger()?.focus();
      if (isOpen()) el().hidePopover();
    },
    typeahead: (event) => {
      const item = find(event, own(), document.activeElement);
      if (!item) return;
      event.preventDefault();
      item.focus();
    },
    subs: new Map(),
    enter: (where) => (where === "last" ? own().at(-1) : own()[0])?.focus(),
    // A choice closes every level, from the top.
    close: (options) => parent?.close(options),
    state,
  };

  onMount(() => {
    parent?.subs.set(triggerId, api);
    return () => {
      clearTimeout(timer);
      parent?.subs.delete(triggerId);
    };
  });

  return (
    <ContextProvider context={MenuContext} value={api}>
      {children}
    </ContextProvider>
  );
}

export function MenuSubTrigger({ disabled = false, icon, description, children, classes, ...rest }) {
  const menu = $context(MenuContext);
  // `commandfor` opens it before this script runs; from here on a click opens, and never
  // closes what hovering has just opened.
  const onClick = (event) => {
    event.preventDefault();
    if (disabled) return;
    if (event.detail === 0) menu?.openAndEnter();
    else menu?.show();
  };
  const onKeyDown = (event) => {
    if (disabled || event.key !== (isRtl(event.currentTarget) ? "ArrowLeft" : "ArrowRight")) return;
    event.preventDefault();
    event.stopPropagation();
    menu?.openAndEnter();
  };
  return (
    <button
      {...rest}
      id={menu?.triggerId}
      type="button"
      role="menuitem"
      class={["afw-ui-menu-item afw-ui-menu-sub-trigger", rest.class]}
      aria-haspopup="menu"
      aria-expanded={menu?.isOpen() ? "true" : "false"}
      aria-disabled={disabled ? "true" : undefined}
      commandfor={disabled ? undefined : menu?.menuId}
      command={disabled ? undefined : "toggle-popover"}
      onclick={onClick}
      onkeydown={onKeyDown}
    >
      <ItemBody classes={classes} icon={icon} description={description}>{children}</ItemBody>
    </button>
  );
}

// The menu of a Menubar that `menu` is in, at any depth.
const barOf = (menu) => (menu.parent ? barOf(menu.parent) : menu.bar ? menu : null);

export function MenuContent({ placement, children, classes, ...rest }) {
  const menu = $context(MenuContext);
  const side = () => placement ?? (menu?.parent ? "right-start" : "bottom-start");
  const el = $ref();
  const list = $ref();

  onMount(() => {
    const trigger = document.getElementById(menu.triggerId);
    const stopTether = trigger ? tether(el, trigger, side()) : null;
    const fg = focusGroup(list, { kind: "menu", items: () => items(list) });

    const onToggle = (e) => {
      const opened = e.newState === "open";
      menu.setOpen(opened);
      if (opened) {
        fg.sync();
        const where = menu.state.enterOnOpen;
        menu.state.enterOnOpen = null;
        if (where) menu.enter(where);
        else if (menu.refocus) list.focus({ focusVisible: false }); // no button to stay on
        else trigger?.focus({ focusVisible: false });
      } else if (el.contains(document.activeElement)) {
        menu.refocus ? menu.refocus() : trigger?.focus(); // closed with focus inside (Esc, script): never leave it in hidden content
      }
    };
    // Tab (or a click) taking focus out of the menu closes it.
    const onFocusOut = (e) => {
      const to = e.relatedTarget;
      if (to && !el.contains(to) && to !== trigger && el.matches(":popover-open")) el.hidePopover();
    };
    // Focus moving from a submenu's trigger to another item closes the submenu.
    const onTriggerBlur = (e) => {
      const to = e.relatedTarget;
      if (menu.parent && to && !el.contains(to) && el.matches(":popover-open")) el.hidePopover();
    };
    // Hover follows focus.
    const hover = (item, touch) => {
      if (document.activeElement !== item) item.focus({ focusVisible: false });
      if (!touch && !menu.subs.get(item.id)?.isOpen()) menu.subs.get(item.id)?.hover();
    };
    let from = null; // where the pointer last was on the open submenu's trigger
    let last = null;
    let resting = 0;
    const onPointerMove = (e) => {
      clearTimeout(resting);
      const item = e.target.closest?.("button, a[href]");
      if (!item || !enabled(item) || item.closest("[focusgroup]") !== list) return;
      const touch = e.pointerType === "touch";
      const to = { x: e.clientX, y: e.clientY };
      const before = last ?? to;
      last = to;
      const sub = [...menu.subs.values()].find((s) => s.isOpen());
      if (sub && item.id === sub.triggerId) from = to;
      else if (!sub) from = null;
      else if (from && !touch && headingFor(document.getElementById(sub.menuId).getBoundingClientRect(), from, before, to)) {
        resting = setTimeout(() => sub.isOpen() && hover(item, touch), REST);
        return;
      }
      hover(item, touch);
    };
    const onKeyDown = (e) => {
      if (e.target.closest("[focusgroup]") !== list) return; // a submenu's own
      if (menu.parent && e.key === (isRtl(list) ? "ArrowRight" : "ArrowLeft")) {
        e.preventDefault();
        e.stopPropagation(); // one level at a time
        menu.back();
      } else if (barStep(e) && barOf(menu)) {
        // Left in a menu of the bar, or right anywhere but on a submenu's trigger.
        e.preventDefault();
        e.stopPropagation();
        const root = barOf(menu);
        root.bar.move(root.triggerId, barStep(e));
      } else if (e.key === "Tab" && !e.defaultPrevented) {
        // Out of every level: forward from the trigger, or back onto it.
        if (e.shiftKey) e.preventDefault();
        menu.close();
      } else if (e.target === list && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault(); // a context menu a pointer opened: no item has the focus yet
        menu.enter(e.key === "ArrowUp" ? "last" : "first");
      } else menu.typeahead(e);
    };
    const onContextMenu = (e) => menu.refocus && e.preventDefault(); // no menu of the menu
    el.addEventListener("contextmenu", onContextMenu);
    el.addEventListener("toggle", onToggle);
    el.addEventListener("focusout", onFocusOut);
    el.addEventListener("pointermove", onPointerMove);
    list.addEventListener("keydown", onKeyDown);
    trigger?.addEventListener("blur", onTriggerBlur);
    return () => {
      stopTether?.();
      fg.cleanup();
      el.removeEventListener("contextmenu", onContextMenu);
      el.removeEventListener("toggle", onToggle);
      el.removeEventListener("focusout", onFocusOut);
      el.removeEventListener("pointermove", onPointerMove);
      list.removeEventListener("keydown", onKeyDown);
      trigger?.removeEventListener("blur", onTriggerBlur);
      clearTimeout(resting);
    };
  });

  return (
    <div ref={el} id={menu?.menuId} popover={menu?.refocus ? "manual" : "auto"} class={["afw-ui-menu", classes?.popup]} data-placement={side()}>
      <div {...rest} ref={list} role="menu" class={["afw-ui-menu-list", rest.class]} focusgroup="menu nomemory" tabindex={menu?.refocus ? "-1" : undefined} aria-label={menu?.label?.() ?? rest["aria-label"]} aria-labelledby={menu?.label ? undefined : menu?.triggerId}>
        {children}
      </div>
    </div>
  );
}

// "Ctrl+Shift+S" as `aria-keyshortcuts` writes it: "Control+Shift+S".
const KEYS = { ctrl: "Control", cmd: "Meta", "⌘": "Meta", "⌃": "Control", option: "Alt", opt: "Alt", "⌥": "Alt", "⇧": "Shift", esc: "Escape", del: "Delete" };
export const ariaKeys = (shortcut) => shortcut?.split(/\+(?=.)/).map((k) => KEYS[k.trim().toLowerCase()] ?? k.trim()).join("+");

// What is in an item. The shortcut is not part of its name: `aria-keyshortcuts` tells it.
function ItemBody({ icon, description, shortcut, children, classes }) {
  return (
    <>
      {icon ? <span class={["afw-ui-item-icon", classes?.icon]} aria-hidden="true">{icon}</span> : null}
      <span class={["afw-ui-item-text", classes?.text]}>
        <span class={["afw-ui-item-label", classes?.label]}>{children}</span>
        {description ? <span class={["afw-ui-item-note", classes?.description]}>{" "}{description}</span> : null}
      </span>
      {shortcut ? <span class={["afw-ui-item-keys", classes?.shortcut]} dir="ltr" aria-hidden="true">{shortcut}</span> : null}
    </>
  );
}

// Activate an item: run its handler, then (unless it called preventDefault) close.
function activate(menu, event, run, { close = true } = {}) {
  run?.(event);
  if (close && !event.defaultPrevented) menu?.close({ fromPointer: event.detail > 0 });
}

export function MenuItem({ href, disabled = false, tone, icon, description, shortcut, onSelect, children, classes, ...rest }) {
  const menu = $context(MenuContext);
  const onClick = (event) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    // A link navigates on its own; close the menu behind it.
    activate(menu, event, onSelect);
  };
  return href ? (
    <a
      {...rest}
      href={disabled ? undefined : href}
      role="menuitem"
      class={["afw-ui-menu-item", rest.class]}
      data-tone={tone}
      aria-keyshortcuts={ariaKeys(shortcut)}
      aria-disabled={disabled ? "true" : undefined}
      onclick={onClick}
    >
      <ItemBody classes={classes} icon={icon} description={description} shortcut={shortcut}>{children}</ItemBody>
    </a>
  ) : (
    <button
      {...rest}
      type="button"
      role="menuitem"
      class={["afw-ui-menu-item", rest.class]}
      data-tone={tone}
      aria-keyshortcuts={ariaKeys(shortcut)}
      aria-disabled={disabled ? "true" : undefined}
      onclick={onClick}
    >
      <ItemBody classes={classes} icon={icon} description={description} shortcut={shortcut}>{children}</ItemBody>
    </button>
  );
}

export function MenuCheckboxItem({ checked = false, disabled = false, icon, description, shortcut, onCheckedChange, children, classes, ...rest }) {
  const menu = $context(MenuContext);
  let space = false;
  // A block: `false` from a handler cancels the key, and the arrows would stop here.
  const onKeyDown = (e) => {
    space = e.key === " ";
  };
  const onClick = (event) => {
    if (disabled) return;
    const keep = space; // Space toggles and stays open; Enter and click close
    space = false;
    activate(menu, event, () => onCheckedChange?.(!checked), { close: !keep });
  };
  return (
    <button
      {...rest}
      type="button"
      role="menuitemcheckbox"
      class={["afw-ui-menu-item", rest.class]}
      aria-checked={checked ? "true" : "false"}
      aria-keyshortcuts={ariaKeys(shortcut)}
      aria-disabled={disabled ? "true" : undefined}
      onkeydown={onKeyDown}
      onclick={onClick}
    >
      <ItemBody classes={classes} icon={icon} description={description} shortcut={shortcut}>{children}</ItemBody>
    </button>
  );
}

export function MenuRadioGroup({ label, value, onValueChange, children, ...rest }) {
  const api = { value: () => value, choose: (v) => onValueChange?.(v) };
  return (
    <ContextProvider context={RadioContext} value={api}>
      <MenuGroup {...rest} label={label}>{children}</MenuGroup>
    </ContextProvider>
  );
}

// Items that belong together, under a title.
export function MenuGroup({ label, children, classes, ...rest }) {
  const id = $id();
  return (
    <div role="group" aria-labelledby={id} class={["afw-ui-menu-group", rest.class]}>
      <div id={id} role="presentation" class={["afw-ui-option-heading", classes?.heading]}>{label}</div>
      {children}
    </div>
  );
}

export function MenuRadioItem({ value, disabled = false, icon, description, shortcut, children, classes, ...rest }) {
  const menu = $context(MenuContext);
  const radio = $context(RadioContext);
  const onClick = (event) => {
    if (disabled) return;
    activate(menu, event, () => radio?.choose(value));
  };
  return (
    <button
      {...rest}
      type="button"
      role="menuitemradio"
      class={["afw-ui-menu-item", rest.class]}
      aria-checked={radio?.value() === value ? "true" : "false"}
      aria-keyshortcuts={ariaKeys(shortcut)}
      aria-disabled={disabled ? "true" : undefined}
      onclick={onClick}
    >
      <ItemBody classes={classes} icon={icon} description={description} shortcut={shortcut}>{children}</ItemBody>
    </button>
  );
}

// A native separator: not focusable, skipped by the arrows.
export function MenuSeparator({ ...rest }) {
  return <hr class={["afw-ui-menu-separator", rest.class]} />;
}
