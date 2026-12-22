// Prev / next page links, derived from a depth-first flatten of the nav tree.

import { Link, router } from "@opentf/afw";

import { sectionTree } from "./nav-source.js";

export default function Pagination(props) {
  const flatten = (items, out = []) => {
    for (const it of items) {
      if (it.path) out.push(it);
      if (it.items) flatten(it.items, out);
    }
    return out;
  };
  // Recomputed only when the section changes: `sectionTree` returns the same tree within one.
  const nav = $derived(sectionTree(props.nav, router.pathname));
  const flat = $derived(flatten(nav));

  const adjacent = (path) => {
    const i = flat.findIndex((x) => x.path === path);
    return {
      prev: i > 0 ? flat[i - 1] : null,
      next: i >= 0 && i < flat.length - 1 ? flat[i + 1] : null,
    };
  };

  // A single reactive signal (not a `{() => …}` thunk): `pos` is in scope for the
  // hoisted branch builders, and recomputes on `router.pathname`.
  const pos = $derived(adjacent(router.pathname));

  return (
    <nav class="afwd-pagination" aria-label="Pagination">
      {pos.prev ? (
        <Link href={pos.prev?.path} class="afwd-page-link afwd-page-prev">
          <span class="afwd-page-dir">← Previous</span>
          <span class="afwd-page-title">{pos.prev?.title}</span>
        </Link>
      ) : (
        <span class="afwd-page-spacer" />
      )}
      {pos.next ? (
        <Link href={pos.next?.path} class="afwd-page-link afwd-page-next">
          <span class="afwd-page-dir">Next →</span>
          <span class="afwd-page-title">{pos.next?.title}</span>
        </Link>
      ) : (
        <span class="afwd-page-spacer" />
      )}
    </nav>
  );
}
