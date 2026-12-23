// The "safe triangle" of a submenu: a pointer on its way from the submenu's trigger to the
// submenu crosses other items, which must not take over (and close it) meanwhile.

const SLACK = 5; // px around the starting point, so the first moves are inside the shape

/**
 * Whether a pointer that left the trigger at `from`, was at `last` and is now at `to` is
 * heading for the submenu's box `rect`. Points are `{ x, y }`.
 */
export function headingFor(rect, from, last, to) {
  // Which side the submenu is on; one below its trigger has no side edge to head for.
  const side = from.x <= rect.left ? 1 : from.x >= rect.right ? -1 : 0;
  if (!side) return false;
  if ((to.x - last.x) * side < 0) return false; // turned back
  const edge = side === 1 ? rect.left : rect.right;
  const apex = from.x - side * SLACK;
  // How far along the triangle the pointer is, and how tall the triangle is there.
  const t = (to.x - apex) / (edge - apex);
  if (t < 0 || t > 1) return false;
  const top = from.y - SLACK + (rect.top - from.y + SLACK) * t;
  const bottom = from.y + SLACK + (rect.bottom - from.y - SLACK) * t;
  return to.y >= top && to.y <= bottom;
}
