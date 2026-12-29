// Menubar — the menus of an application in a row: File, Edit, View.
//
//   <Menubar label="Document">
//     <Menu><MenuTrigger>File</MenuTrigger><MenuContent>…</MenuContent></Menu>
//     <Menu><MenuTrigger>Edit</MenuTrigger><MenuContent>…</MenuContent></Menu>
//   </Menubar>
//
// Each is an ordinary Menu; the bar adds what makes them one widget:
// - One Tab stop. Left and right go to the next menu, around the ends, Home and End to the
//   first and last. From an open menu they open the next one.
// - With one open, pointing at another shows that one. With none open, pointing does nothing.
// For the links of a site use NavBar or NavigationMenu.

import { ContextProvider } from "@opentf/afw";
import { MenubarContext } from "./Menu.jsx";

export function Menubar({ label, children, ...rest }) {
  const bar = $ref();
  let stop = $state(null); // the trigger with the Tab stop
  let first = null; // until the bar is on the page: the first menu that rendered
  const menus = new Map(); // by their trigger's id
  const triggers = () => [...bar.querySelectorAll(".afw-ui-menu-trigger")].filter((t) => menus.has(t.id));
  const usable = (t) => !t.disabled && t.getAttribute("aria-disabled") !== "true";

  const api = {
    claim: (id) => (first ??= id),
    add: (id, menu) => {
      menus.set(id, menu);
      return () => {
        menus.delete(id);
        if (stop === id || first === id) stop = first = bar ? (triggers()[0]?.id ?? null) : null;
      };
    },
    isStop: (id) => (stop ?? first) === id,
    setStop: (id) => (stop = id),
    anotherOpen: (id) => [...menus].some(([key, menu]) => key !== id && menu.isOpen()),
    /** From the menu of `id` to the one `step` further, open if this one was. */
    move: (id, step) => {
      const wasOpen = menus.get(id)?.isOpen();
      const row = triggers().filter((t) => usable(t) || t.id === id);
      const next = row[(row.findIndex((t) => t.id === id) + step + row.length) % row.length];
      go(next, wasOpen);
    },
    edge: (last) => go(triggers().filter(usable).at(last ? -1 : 0), false),
  };
  const go = (trigger, open) => {
    if (!trigger) return;
    stop = trigger.id;
    trigger.focus(); // closes the menu the focus was in
    for (const [id, menu] of menus) if (id !== trigger.id && menu.isOpen()) menu.hide();
    if (open) menus.get(trigger.id).openAndEnter("first");
  };

  return (
    <ContextProvider context={MenubarContext} value={api}>
      <div {...rest} ref={bar} role="menubar" class={["afw-ui-menubar", rest.class]} aria-label={label}>
        {children}
      </div>
    </ContextProvider>
  );
}
