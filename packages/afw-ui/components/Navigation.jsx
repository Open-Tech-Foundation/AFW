// Navigation: SideNav, PageHeader, Breadcrumbs, Pagination.
//
//   <SideNav label="Main">
//     <SideNavItem href="/">Overview</SideNavItem>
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
import { uiText } from "../internal/texts.js";
import { Select } from "./Choice.jsx";
import { Heading } from "./Typography.jsx";

// Roles rather than <ul>/<li>: each entry is a component, whose host element would sit
// between the two, and a <ul> may hold only <li>.
export function SideNav({ label, children, ...rest }) {
  return (
    <nav {...rest} class={["afw-ui-sidenav", rest.class]} aria-label={label ?? uiText("mainNavigation")}>
      <div role="list" class="afw-ui-sidenav-list">{children}</div>
    </nav>
  );
}

// `exact`: current only on this path, not on pages below it (use for "/" and overviews).
export function SideNavItem({ href, exact = false, children, ...rest }) {
  const current = $derived(isCurrentPath(router.pathname, href, exact));
  return (
    <div role="listitem" class="afw-ui-sidenav-entry">
      <a
        {...rest}
        href={localizePath(href)}
        class={["afw-ui-sidenav-item", rest.class]}
        aria-current={current ? "page" : undefined}
        onclick={navigateOnClick}
      >
        {children}
      </a>
    </div>
  );
}

// A collapsible group on <details>; it opens itself when it holds the current page.
export function SideNavGroup({ label, open = false, children, ...rest }) {
  const details = $ref();
  $effect(() => {
    router.pathname; // re-check after each navigation
    if (details) queueMicrotask(() => details.querySelector('[aria-current="page"]') && (details.open = true));
  });
  return (
    <div role="listitem" class="afw-ui-sidenav-entry">
      <details {...rest} ref={details} class={["afw-ui-sidenav-group", rest.class]} open={open || undefined}>
        <summary class="afw-ui-sidenav-group-label">{label}</summary>
        <div role="list" class="afw-ui-sidenav-list">{children}</div>
      </details>
    </div>
  );
}

// The page's title row: heading, an optional description, and actions (its children).
export function PageHeader({ title, description, children, ...rest }) {
  return (
    <div {...rest} class={["afw-ui-page-header", rest.class]}>
      <div class="afw-ui-page-header-text">
        <Heading level={1} size="2xl" class="afw-ui-page-title">
          {title}
        </Heading>
        {description ? <p class="afw-ui-page-description">{description}</p> : null}
      </div>
      <div class="afw-ui-page-actions">{children}</div>
    </div>
  );
}

// `items`: `{ label, href }` from the root to the current page (the last item). Separators
// are drawn by CSS and hidden from screen readers.
export function Breadcrumbs({ items = [], label, ...rest }) {
  return (
    <nav {...rest} class={["afw-ui-breadcrumbs", rest.class]} aria-label={label ?? uiText("breadcrumbs")}>
      <ol class="afw-ui-breadcrumbs-list">
        {items.map((item, i) => (
          <li key={item.href ?? i} class="afw-ui-breadcrumbs-item">
            <a
              href={localizePath(item.href)}
              class="afw-ui-breadcrumbs-link"
              aria-current={i === items.length - 1 ? "page" : undefined}
              onclick={navigateOnClick}
            >
              {item.label}
            </a>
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
function PageControl({ to, text, name, current = false, href, onGo }) {
  return href ? (
    <a
      href={to == null ? undefined : localizePath(href(to))}
      class="afw-ui-pagination-link"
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
      class="afw-ui-pagination-link"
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
        <div class="afw-ui-pagination-size">
          <label for={sizeId}>{pageSizeLabel ?? uiText("rowsPerPage")}</label>
          <Select id={sizeId} value={String(pageSize)} onValueChange={(size) => resize(Number(size))}>
            {sizes.map((size) => <option key={size} value={String(size)}>{size}</option>)}
          </Select>
        </div>
      ) : null}
      <ul class="afw-ui-pagination-list">
        <li class="afw-ui-pagination-prev">
          <PageControl to={page > 1 ? page - 1 : null} text={previousLabel ?? uiText("previous")} href={href} onGo={go} />
        </li>
        {items.map((item) => (
          <li key={item.key}>
            {item.page === undefined ? (
              <span class="afw-ui-pagination-gap" aria-hidden="true">
                …
              </span>
            ) : (
              <PageControl to={item.page} text={String(item.page)} name={pageLabel?.(item.page) ?? uiText("page", { page: item.page })} current={item.page === page} href={href} onGo={go} />
            )}
          </li>
        ))}
        <li class="afw-ui-pagination-next">
          <PageControl to={page < pageCount ? page + 1 : null} text={nextLabel ?? uiText("next")} href={href} onGo={go} />
        </li>
      </ul>
    </nav>
  );
}
