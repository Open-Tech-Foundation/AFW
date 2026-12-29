// NavBar — the bar at the top of a site: its name, the links, and actions.
//
//   <NavBar sticky>
//     <NavBarBrand href="/">Acme</NavBarBrand>
//     <NavBarLinks>
//       <NavBarMenu label="Products">
//         <NavBarLink href="/analytics" description="Who visits, and why">Analytics</NavBarLink>
//         <NavBarLink href="/billing">Billing</NavBarLink>
//       </NavBarMenu>
//       <NavBarLink href="/pricing">Pricing</NavBarLink>
//     </NavBarLinks>
//     <NavBarActions><Button variant="primary">Sign up</Button></NavBarActions>
//   </NavBar>
//
// - One `<nav>` at every width. It is a row while everything fits on one line; when it
//   doesn't, the same list is a native popover behind a "Menu" button. That is measured, so
//   there is no breakpoint to choose, and longer words or larger text are taken into account.
// - `data-layout="wide" | "narrow"` for the theme. The server can't measure: until the
//   script runs, the theme guesses from the window's width, and both layouts already work.
// - Site navigation, not an application menu: links stay in the Tab order, with no menu
//   roles and no arrow keys. For commands use <Menu>.
// - NavBarMenu is a button and a list of links: a popover in the row (hover shows it, a click
//   keeps it), and in the narrow list an inline part that opens and closes. `columns` puts its
//   links side by side, and `aside` is what stands beside them: a picture, a short text.
//
// NavigationMenu — the same links and menus without the bar, anywhere in a page. They stay a row
// that wraps:
//
//   <NavigationMenu label="Documentation">
//     <NavBarMenu label="Guides" columns={2}><NavBarLink href="/start">Start</NavBarLink>…</NavBarMenu>
//     <NavBarLink href="/api">API</NavBarLink>
//   </NavigationMenu>

import { ContextProvider, createContext, localizePath, router } from "@opentf/afw";
import { isCurrentPath, navigateOnClick } from "../internal/navigate.js";
import { tether } from "../internal/position.js";
import { uiText } from "../internal/texts.js";

const NavBarContext = createContext(null);

export function NavBar({ sticky = false, children, classes, ...rest }) {
  const row = $ref();
  let layout = $state(null); // unknown until measured

  onMount(() => {
    const bar = row.parentElement;
    let natural = 0; // everything on one line
    const fit = () => {
      // An open list is out of the row; it was measured before it opened.
      if (!row.querySelector(".afw-ui-navbar-list:popover-open")) {
        const was = bar.getAttribute("data-layout");
        bar.setAttribute("data-layout", "wide");
        bar.setAttribute("data-measuring", "");
        natural = row.offsetWidth;
        bar.removeAttribute("data-measuring");
        if (was) bar.setAttribute("data-layout", was);
        else bar.removeAttribute("data-layout");
      }
      layout = natural <= row.offsetWidth + 1 ? "wide" : "narrow";
    };
    fit();
    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    // Its room, and what is in it: other words, another language, a web font.
    const resized = typeof ResizeObserver === "function" ? new ResizeObserver(soon) : null;
    resized?.observe(row);
    const changed = new MutationObserver(soon);
    changed.observe(row, { childList: true, characterData: true, subtree: true });
    document.fonts?.ready.then(soon);
    return () => {
      cancelAnimationFrame(frame);
      resized?.disconnect();
      changed.disconnect();
    };
  });

  return (
    <ContextProvider context={NavBarContext} value={{ layout: () => layout, row: () => row }}>
      <header {...rest} class={["afw-ui-navbar", rest.class]} data-layout={layout ?? undefined} data-sticky={sticky ? "" : undefined}>
        <div ref={row} class={["afw-ui-navbar-row", classes?.row]}>{children}</div>
      </header>
    </ContextProvider>
  );
}

export function NavBarBrand({ href = "/", children, ...rest }) {
  return (
    <a {...rest} href={localizePath(href)} class={["afw-ui-navbar-brand", rest.class]} onclick={navigateOnClick}>
      {children}
    </a>
  );
}

export function NavBarActions({ children, ...rest }) {
  return <div {...rest} class={["afw-ui-navbar-actions", rest.class]}>{children}</div>;
}

export function NavBarLinks({ label, menuLabel, children, classes, ...rest }) {
  const bar = $context(NavBarContext);
  const listId = $id();
  const nav = $ref();
  const list = $ref();

  $effect(() => {
    const layout = bar?.layout();
    if (!list || !layout) return;
    if (layout === "wide") list.removeAttribute("popover"); // closes it too
    else if (!list.hasAttribute("popover")) list.setAttribute("popover", "auto");
  });

  onMount(() => {
    const close = () => list.matches(":popover-open") && list.hidePopover();
    const stopTether = bar?.row() ? tether(list, bar.row(), "bottom-end") : null;
    // Going somewhere closes it, and so does moving on past it with the keyboard.
    const onClick = (e) => e.target.closest?.("a[href]") && close();
    const onLeave = (e) => e.relatedTarget && !nav.contains(e.relatedTarget) && close();
    nav.addEventListener("click", onClick);
    nav.addEventListener("focusout", onLeave);
    return () => {
      stopTether?.();
      nav.removeEventListener("click", onClick);
      nav.removeEventListener("focusout", onLeave);
    };
  });

  // Roles rather than <ul>/<li>: each entry is a component with a host element of its own.
  return (
    <nav {...rest} ref={nav} class={["afw-ui-navbar-nav", rest.class]} aria-label={label ?? uiText("mainNavigation")}>
      <button type="button" class={["afw-ui-navbar-toggle", classes?.toggle]} popovertarget={listId} aria-controls={listId}>
        <span class={["afw-ui-shell-menu-icon", classes?.icon]} aria-hidden="true"></span>
        {menuLabel ?? uiText("menu")}
      </button>
      <div ref={list} id={listId} popover="auto" class={["afw-ui-navbar-list", classes?.list]}>
        <div role="list" class={["afw-ui-navbar-items", classes?.items]}>{children}</div>
      </div>
    </nav>
  );
}

// `exact`: current only on this path, not on pages below it. `description` is a second line,
// for the links of a NavBarMenu.
export function NavBarLink({ href, exact = false, description, children, classes, ...rest }) {
  const current = $derived(isCurrentPath(router.pathname, href, exact));
  return (
    <div role="listitem" class={["afw-ui-navbar-item", classes?.item]}>
      <a
        {...rest}
        href={localizePath(href)}
        class={["afw-ui-navbar-link", rest.class]}
        aria-current={current ? "page" : undefined}
        onclick={navigateOnClick}
      >
        <span class={["afw-ui-navbar-text", classes?.text]}>{children}</span>
        {description ? <>{" "}<span class={["afw-ui-navbar-description", classes?.description]}>{description}</span></> : null}
      </a>
    </div>
  );
}

export function NavigationMenu({ label, children, classes, ...rest }) {
  return (
    <ContextProvider context={NavBarContext} value={{ layout: () => "wide", row: () => null }}>
      <nav {...rest} class={["afw-ui-navmenu", rest.class]} aria-label={label ?? uiText("navigation")}>
        <div role="list" class={["afw-ui-navbar-items", classes?.items]}>{children}</div>
      </nav>
    </ContextProvider>
  );
}

export function NavBarMenu({ label, columns, aside, children, classes, ...rest }) {
  const bar = $context(NavBarContext);
  const subId = $id();
  const entry = $ref();
  const trigger = $ref();
  const sub = $ref();
  let open = $state(false);
  let preview = false; // open because the pointer is here
  let timer = 0;

  const isWide = () => bar?.layout() === "wide";
  const hide = () => {
    clearTimeout(timer);
    if (sub.matches(":popover-open")) sub.hidePopover();
  };

  // In the row a popover, in the narrow list a part of it.
  $effect(() => {
    const layout = bar?.layout();
    if (!sub || !layout) return;
    if (layout === "wide") {
      sub.setAttribute("popover", "auto");
      open = false;
    } else {
      sub.removeAttribute("popover");
      open = Boolean(sub.querySelector('[aria-current="page"]')); // where you are is in sight
    }
  });
  $effect(() => {
    const shown = open;
    if (sub) sub.hidden = bar?.layout() === "narrow" && !shown;
  });

  onMount(() => {
    const stopTether = tether(sub, trigger, "bottom-start");
    const onToggle = (e) => {
      if (!isWide()) return;
      open = e.newState === "open";
      if (!open) preview = false;
    };
    const onEnter = (e) => {
      if (!isWide() || e.pointerType === "touch") return;
      clearTimeout(timer);
      if (sub.matches(":popover-open")) return;
      timer = setTimeout(() => {
        preview = true;
        try {
          sub.showPopover({ source: trigger });
        } catch {
          sub.showPopover();
        }
      }, 80);
    };
    const onLeave = (e) => {
      if (e.pointerType === "touch") return;
      clearTimeout(timer);
      if (preview) timer = setTimeout(hide, 150); // time to cross the gap
    };
    const onFocusOut = (e) => isWide() && e.relatedTarget && !entry.contains(e.relatedTarget) && hide();
    const onClick = (e) => isWide() && e.target.closest?.("a[href]") && hide();
    sub.addEventListener("toggle", onToggle);
    entry.addEventListener("pointerenter", onEnter);
    entry.addEventListener("pointerleave", onLeave);
    entry.addEventListener("focusout", onFocusOut);
    entry.addEventListener("click", onClick);
    return () => {
      clearTimeout(timer);
      stopTether?.();
      sub.removeEventListener("toggle", onToggle);
      entry.removeEventListener("pointerenter", onEnter);
      entry.removeEventListener("pointerleave", onLeave);
      entry.removeEventListener("focusout", onFocusOut);
      entry.removeEventListener("click", onClick);
    };
  });

  return (
    <div ref={entry} role="listitem" class={["afw-ui-navbar-item", classes?.item]}>
      <button
        {...rest}
        ref={trigger}
        type="button"
        class={["afw-ui-navbar-link", "afw-ui-navbar-trigger", rest.class]}
        popovertarget={subId}
        aria-controls={subId}
        aria-expanded={open ? "true" : "false"}
        onclick={(e) => {
          clearTimeout(timer);
          if (!isWide()) {
            if (bar?.layout()) open = !open;
          } else if (preview) {
            e.preventDefault(); // already showing: the click keeps it
            preview = false;
          }
        }}
      >
        <span class={["afw-ui-navbar-text", classes?.text]}>{label}</span>
      </button>
      <div ref={sub} id={subId} popover="auto" class={["afw-ui-navbar-sub", classes?.sub]} data-columns={columns > 1 ? "" : undefined} style={columns > 1 ? { "--afw-ui-nav-cols": columns } : undefined}>
        <div role="list" class={["afw-ui-navbar-sub-items", classes?.subItems]}>{children}</div>
        {aside ? <div class={["afw-ui-navbar-aside", classes?.aside]}>{aside}</div> : null}
      </div>
    </div>
  );
}
