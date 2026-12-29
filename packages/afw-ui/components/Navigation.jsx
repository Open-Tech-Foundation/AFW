// Navigation: SideNav, PageHeader, Breadcrumbs, Pagination.
//
//   <SideNav label="Main">
//     <SideNavItem href="/" icon={<HomeIcon />}>Overview</SideNavItem>
//     <SideNavItem href="/inbox" icon={<InboxIcon />} badge={3}>Inbox</SideNavItem>
//     <SideNavSection title="Workspace">
//       <SideNavItem href="/team" icon={<TeamIcon />}>Team</SideNavItem>
//     </SideNavSection>
//     <SideNavGroup label="Projects">
//       <SideNavItem href="/projects">All projects</SideNavItem>
//       <SideNavItem href="/projects/archived">Archived</SideNavItem>
//     </SideNavGroup>
//   </SideNav>
//
//   <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Projects", href: "/projects" }, { label: "Atlas", href: "/projects/atlas" }]} />
//   <PageHeader title="Atlas" description="Shipping dashboard"><Button>Share</Button></PageHeader>
//   <Pagination page={page} pageCount={12} onPageChange={(p) => (page = p)} />
//
// Links are plain <a> (they work without script and open in a new tab) and navigate on the
// client like <Link>. The current page is `aria-current="page"`, from the router's path,
// on the server and after every client navigation.

import { localizePath, router } from "@opentf/afw";
import { isCurrentPath, navigateOnClick } from "../internal/navigate.js";
import { ShellContext } from "../internal/shell.js";
import { uiText } from "../internal/texts.js";
import { Select } from "./Choice.jsx";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover.jsx";
import { Heading } from "./Typography.jsx";

// Roles rather than <ul>/<li>: each entry is a component, whose host element would sit
// between the two, and a <ul> may hold only <li>.
export function SideNav({ label, children, classes, ...rest }) {
  return (
    <nav {...rest} class={["afw-ui-sidenav", rest.class]} aria-label={label ?? uiText("mainNavigation")}>
      <div role="list" class={["afw-ui-sidenav-list", classes?.list]}>{children}</div>
    </nav>
  );
}

// `exact`: current only on this path, not on pages below it (use for "/" and overviews).
// `icon` is what a collapsed sidebar shows; without one, the text's first letter. `badge` is a
// short count or word, read as part of the name.
export function SideNavItem({ href, exact = false, icon, badge, children, classes, ...rest }) {
  const current = $derived(isCurrentPath(router.pathname, href, exact));
  return (
    <div role="listitem" class={["afw-ui-sidenav-entry", classes?.entry]}>
      <a
        {...rest}
        href={localizePath(href)}
        class={["afw-ui-sidenav-item", rest.class]}
        aria-current={current ? "page" : undefined}
        onclick={navigateOnClick}
      >
        {icon ? <span class={["afw-ui-sidenav-icon", classes?.icon]} aria-hidden="true">{icon}</span> : null}
        <span class={["afw-ui-sidenav-text", classes?.text]}>{children}</span>
        {badge != null && badge !== "" ? <>{" "}<span class={["afw-ui-sidenav-badge", classes?.badge]}>{badge}</span></> : null}
      </a>
    </div>
  );
}

// Items under a title. The title is a line between them in a collapsed sidebar.
export function SideNavSection({ title, children, classes, ...rest }) {
  const titleId = $id();
  return (
    <div role="listitem" {...rest} class={["afw-ui-sidenav-section", rest.class]}>
      <span id={titleId} class={["afw-ui-sidenav-title", classes?.title]}>{title}</span>
      <div role="list" class={["afw-ui-sidenav-list", classes?.list]} aria-labelledby={titleId}>{children}</div>
    </div>
  );
}

// A collapsible group on <details>; it opens itself when it holds the current page. In a
// collapsed sidebar it is closed, and choosing it opens the sidebar and the group.
export function SideNavGroup({ label, icon, open = false, children, classes, ...rest }) {
  const shell = $context(ShellContext);
  const details = $ref();
  let wanted = $state(open); // open or not while there is room to show it
  $effect(() => {
    wanted = open;
  });
  $effect(() => {
    router.pathname; // re-check after each navigation
    if (details) queueMicrotask(() => details.querySelector('[aria-current="page"]') && (wanted = true));
  });
  return (
    <div role="listitem" class={["afw-ui-sidenav-entry", classes?.entry]}>
      <details {...rest} ref={details} class={["afw-ui-sidenav-group", rest.class]} open={(wanted && !shell?.isRail()) || undefined}
        ontoggle={(e) => {
          if (!shell?.isRail()) wanted = e.currentTarget.open;
          rest.ontoggle?.(e);
        }}
      >
        <summary
          class={["afw-ui-sidenav-group-label", classes?.label]}
          onclick={(e) => {
            if (!shell?.isRail()) return;
            e.preventDefault();
            wanted = true;
            shell.setCollapsed(false);
          }}
        >
          {icon ? <span class={["afw-ui-sidenav-icon", classes?.icon]} aria-hidden="true">{icon}</span> : null}
          <span class={["afw-ui-sidenav-text", classes?.text]}>{label}</span>
        </summary>
        <div role="list" class={["afw-ui-sidenav-list", classes?.list]}>{children}</div>
      </details>
    </div>
  );
}

// The page's title row: heading, an optional description, and actions (its children).
export function PageHeader({ title, description, children, classes, ...rest }) {
  return (
    <div {...rest} class={["afw-ui-page-header", rest.class]}>
      <div class={["afw-ui-page-header-text", classes?.text]}>
        <Heading level={1} size="2xl" class={["afw-ui-page-title", classes?.title]}>
          {title}
        </Heading>
        {description ? <p class={["afw-ui-page-description", classes?.description]}>{description}</p> : null}
      </div>
      <div class={["afw-ui-page-actions", classes?.actions]}>{children}</div>
    </div>
  );
}

// `items`: `{ label, href }` from the root to the current page (the last item). Separators
// are drawn by CSS and hidden from screen readers.
//
// A trail of more than three that doesn't fit on one line keeps its first and its last two
// pages; the rest are links behind a "…" button. `collapse={false}` lets it wrap instead, as it
// does without script.
export function Breadcrumbs({ items = [], label, collapse = true, classes, ...rest }) {
  const list = $ref();
  let folded = $state(false);
  let open = $state(false);
  let natural = 0; // the width of the whole trail on one line, from when it last showed
  const shown = $derived(folded && items.length > 3 ? [items[0], { hidden: items.slice(1, -2) }, ...items.slice(-2)] : items);

  const fit = () => {
    if (!list) return;
    if (!collapse || items.length <= 3) {
      folded = false;
      return;
    }
    if (!folded) {
      const gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0;
      natural = [...list.children].reduce((sum, li) => sum + li.getBoundingClientRect().width + gap, -gap);
    }
    folded = natural > list.clientWidth + 1;
  };
  // Another page, another trail: measure the whole of it, before it is painted.
  $effect(() => {
    void [items, collapse];
    folded = false;
    open = false;
    queueMicrotask(fit);
  });
  onMount(() => {
    if (typeof ResizeObserver !== "function") return;
    let frame = 0;
    const resized = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    resized.observe(list);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
    };
  });

  return (
    <nav {...rest} class={["afw-ui-breadcrumbs", rest.class]} aria-label={label ?? uiText("breadcrumbs")}>
      <ol ref={list} class={["afw-ui-breadcrumbs-list", classes?.list]}>
        {shown.map((item) => (
          <li key={item.hidden ? "…" : items.indexOf(item)} class={["afw-ui-breadcrumbs-item", classes?.item]}>
            {item.hidden ? (
              <Popover open={open} onOpenChange={(next) => (open = next)}>
                <PopoverTrigger class={["afw-ui-breadcrumbs-more", classes?.more]} aria-label={uiText("hiddenPages")}>…</PopoverTrigger>
                <PopoverContent class={["afw-ui-breadcrumbs-hidden", classes?.hidden]}>
                  <ol class={["afw-ui-breadcrumbs-hidden-list", classes?.hiddenList]}>
                    {item.hidden.map((page) => (
                      <li key={items.indexOf(page)}>
                        <a
                          href={localizePath(page.href)}
                          class={["afw-ui-breadcrumbs-hidden-link", classes?.hiddenLink]}
                          onclick={(e) => {
                            open = false;
                            navigateOnClick(e);
                          }}
                        >
                          {page.label}
                        </a>
                      </li>
                    ))}
                  </ol>
                </PopoverContent>
              </Popover>
            ) : (
              <a
                href={localizePath(item.href)}
                class={["afw-ui-breadcrumbs-link", classes?.link]}
                aria-current={item === items[items.length - 1] ? "page" : undefined}
                onclick={navigateOnClick}
              >
                {item.label}
              </a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The page numbers to show around `page` of `count`, `siblings` either side, with the
 * first and last always present and `"…"` for each gap: `[1, "…", 4, 5, 6, "…", 12]`.
 */
export function pageRange(page, count, siblings = 1) {
  if (count <= 0) return [];
  const pages = new Set([1, count]);
  for (let p = page - siblings; p <= page + siblings; p++) if (p >= 1 && p <= count) pages.add(p);
  const sorted = [...pages].sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => {
    if (i > 0) {
      const gap = p - sorted[i - 1];
      if (gap === 2) out.push(p - 1); // one hidden page: show it instead of "…"
      else if (gap > 2) out.push("…");
    }
    out.push(p);
  });
  return out;
}

// One control of the pagination, a component of its own so a page change updates it in
// place: a button that was replaced instead would drop the keyboard focus on it. An end
// that leads nowhere is `aria-disabled`, not `disabled`, for the same reason: it is where
// the focus is after paging to the last page.
function PageControl({ to, text, name, current = false, href, onGo, classes }) {
  return href ? (
    <a
      href={to == null ? undefined : localizePath(href(to))}
      class={["afw-ui-pagination-link", classes?.link]}
      aria-disabled={to == null ? "true" : undefined}
      aria-current={current ? "page" : undefined}
      aria-label={name}
      onclick={(e) => to != null && navigateOnClick(e)}
    >
      {text}
    </a>
  ) : (
    <button
      type="button"
      class={["afw-ui-pagination-link", classes?.link]}
      aria-disabled={to == null ? "true" : undefined}
      aria-current={current ? "page" : undefined}
      aria-label={name}
      onclick={() => to != null && onGo?.(to)}
    >
      {text}
    </button>
  );
}

// With `href(page)` the pages are links (a crawlable, shareable URL per page); otherwise
// buttons that call `onPageChange(page)`.
// With `pageSize` it also offers how many rows a page has. `onPageSizeChange(size, page)` gets
// the page that keeps the first row in view.
export function Pagination({
  page = 1,
  pageCount = 1,
  onPageChange,
  href,
  siblings = 1,
  pageSize,
  pageSizes = [10, 25, 50, 100],
  onPageSizeChange,
  pageSizeLabel,
  label,
  previousLabel,
  nextLabel,
  pageLabel,
  classes,
  ...rest
}) {
  // Keyed by page number, so a page that stays in view keeps its control.
  const items = $derived(
    pageRange(page, pageCount, siblings).map((p, i) => (p === "…" ? { key: i === 1 ? "gap-start" : "gap-end" } : { key: p, page: p })),
  );
  const go = (p) => onPageChange?.(p);
  const sizeId = $id();
  const sizes = $derived([...new Set([...pageSizes, Number(pageSize)])].filter(Boolean).sort((a, b) => a - b));
  const resize = (size) => onPageSizeChange?.(size, Math.floor(((page - 1) * pageSize) / size) + 1);
  return (
    <nav {...rest} class={["afw-ui-pagination", rest.class]} aria-label={label ?? uiText("pagination")}>
      {pageSize ? (
        <div class={["afw-ui-pagination-size", classes?.size]}>
          <label for={sizeId}>{pageSizeLabel ?? uiText("rowsPerPage")}</label>
          <Select id={sizeId} value={String(pageSize)} onValueChange={(size) => resize(Number(size))}>
            {sizes.map((size) => <option key={size} value={String(size)}>{size}</option>)}
          </Select>
        </div>
      ) : null}
      <ul class={["afw-ui-pagination-list", classes?.list]}>
        <li class={["afw-ui-pagination-prev", classes?.prev]}>
          <PageControl classes={classes} to={page > 1 ? page - 1 : null} text={previousLabel ?? uiText("previous")} href={href} onGo={go} />
        </li>
        {items.map((item) => (
          <li key={item.key}>
            {item.page === undefined ? (
              <span class={["afw-ui-pagination-gap", classes?.gap]} aria-hidden="true">
                …
              </span>
            ) : (
              <PageControl classes={classes} to={item.page} text={String(item.page)} name={pageLabel?.(item.page) ?? uiText("page", { page: item.page })} current={item.page === page} href={href} onGo={go} />
            )}
          </li>
        ))}
        <li class={["afw-ui-pagination-next", classes?.next]}>
          <PageControl classes={classes} to={page < pageCount ? page + 1 : null} text={nextLabel ?? uiText("next")} href={href} onGo={go} />
        </li>
      </ul>
    </nav>
  );
}
