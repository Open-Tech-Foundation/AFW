// The navbar's menu on small screens, for pages without a sidebar drawer (a marketing
// home, a landing page): a button that opens the top-level links below the bar. On
// pages with a sidebar the links live in the drawer instead, so CSS shows this button
// only below the sidebar breakpoint and only while no <Sidebar> is mounted
// (`:root:not([data-afw-has-sidebar])`).
//
// It is `@opentf/afw-ui`'s Popover, so it opens before any script has run, and Escape or a
// press outside closes it. A navigation does too.

import { router } from "@opentf/afw";
import { Popover, PopoverContent, PopoverTrigger } from "@opentf/afw-ui";
import NavbarLink from "./NavbarLink.jsx";

export default function NavbarMenu(props) {
  const links = props.links || [];
  let open = $state(false);

  // A navigation (any link, here or elsewhere) closes the menu.
  $effect(() => {
    router.pathname;
    open = false;
  });

  return (
    <div class="afwd-navbar-menu-wrap">
      <Popover open={open} onOpenChange={(next) => (open = next)}>
        <PopoverTrigger class="afwd-navbar-icon afwd-navbar-menu-toggle" aria-label="Menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
          </svg>
        </PopoverTrigger>
        <PopoverContent class="afwd-navbar-menu" placement="bottom-end">
          <nav id="afw-navbar-menu" class="afwd-navbar-menu-links" aria-label="Menu">
            {links.map((l) => (
              <NavbarLink link={l} />
            ))}
          </nav>
        </PopoverContent>
      </Popover>
    </div>
  );
}
