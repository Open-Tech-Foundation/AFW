// Breadcrumb trail for the current page, derived from the nav tree + router path.

import { Link, RawHtml, router } from "@opentf/afw";

import { sectionTree } from "./nav-source.js";

// Structured data for crawlers: the visible trail above as a BreadcrumbList.
// Emitted beside the nav (JSON-LD is discovered wherever it sits). `siteUrl`
// (optional site origin) absolutizes the item URLs; without it they stay
// route-relative. `<` is escaped so the payload can't break out of the script.
// Only crumbs with a page are listed: a sidebar group without its own page has no
// URL, and Google rejects a ListItem without `item` ("Missing field 'item'").
// Positions count the listed crumbs, so they stay 1, 2, 3…
function breadcrumbJsonLd(trail, siteUrl) {
  const pages = trail.filter((it) => it.path);
  if (!pages.length) return "";
  const base = (siteUrl || "").replace(/\/+$/, "");
  const items = pages.map((it, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: it.title,
    item: base + it.path,
  }));
  const json = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items,
  }).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${json}</script>`;
}

export default function Breadcrumbs(props) {
  const nav = $derived(sectionTree(props.nav, router.pathname));
  const siteUrl = props.siteUrl || "";

  const findTrail = (items, path, trail) => {
    for (const it of items) {
      const next = trail.concat(it);
      if (it.path === path) return next;
      if (it.items) {
        const found = findTrail(it.items, path, next);
        if (found) return found;
      }
    }
    return null;
  };

  // Direct-child `.map` (not wrapped in a `{() => …}` thunk) so the compiler
  // lowers it to a reactive list whose item renderer receives `it`/`i`. The
  // source re-runs on `router.pathname`, so the trail tracks navigation.
  // `data-afw-search-meta="breadcrumb"` exposes this trail to the search index, so each
  // result can show which page (and section) it belongs to.
  // The JSON-LD trail below re-reads the same source (a second subscription, kept
  // out of the list so the lowering above is untouched).
  return (
    <nav class="afwd-breadcrumbs" aria-label="Breadcrumb" data-afw-search-meta="breadcrumb">
      <RawHtml
        html={breadcrumbJsonLd(findTrail(nav, router.pathname, []) || [], siteUrl)}
      />
      {(findTrail(nav, router.pathname, []) || []).map((it, i) => (
        <span class="afwd-crumb">
          {i > 0 ? <span class="afwd-crumb-sep">/</span> : null}
          {it.path ? (
            <Link href={it.path} class="afwd-crumb-link">
              {it.title}
            </Link>
          ) : (
            <span class="afwd-crumb-text">{it.title}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
