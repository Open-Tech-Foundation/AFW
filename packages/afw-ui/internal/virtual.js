// What VirtualList and a virtual DataTable share: which rows to draw for where a box is
// scrolled, and keeping the place while rows are measured, added or resized.

import { Offsets } from "./offsets.js";

/** The rows with their keys and where each starts. `measured`: key → px, `guess` for the rest. */
export function modelOf(list, keyOf, measured, guess) {
  const keys = list.map(keyOf);
  return { list, keys, index: new Map(keys.map((k, i) => [k, i])), offsets: new Offsets(keys.map((k) => measured.get(k) ?? guess)) };
}

/** The indexes to draw, in order: a range, and the row that must stay (it has the focus). */
export function indexesOf(model, { from, to }, pinned) {
  const wanted = [];
  for (let i = from; i < Math.min(to, model.list.length); i++) wanted.push(i);
  const p = pinned == null ? undefined : model.index.get(pinned);
  if (p !== undefined && p < from) wanted.unshift(p);
  else if (p !== undefined && p >= to) wanted.push(p);
  return wanted;
}

/**
 * Follows a scrolling box. Everything that changes is asked for when needed:
 * - `model()`, `range()`, `setRange(range)`, `resized()` (a size changed a position)
 * - `box()`: the element that scrolls; `rows()`: the row elements drawn; `indexOf(el)`
 * - `lead()`: px before the first row that scroll away; `cover()`: px a sticky header covers
 * - `onLook({ left, view })`: after each look, with the px left below the view
 */
export function createWindow({ model, range, setRange, resized, box, rows, indexOf, measured, lead = () => 0, cover = () => 0, onLook }) {
  let anchor = null; // the first row in view, and how far into it
  let observer = null;
  const watched = new Set();

  const topOf = () => Math.max(0, box().scrollTop - lead());
  const viewOf = () => box().clientHeight - cover();
  const scrollTo = (top) => {
    if (Math.abs(topOf() - top) > 0.5) box().scrollTop = top + lead();
  };
  const at = (top) => {
    const { keys, offsets } = model();
    if (!keys.length) return null;
    const first = offsets.at(top);
    return { key: keys[first], into: top - offsets.start(first) };
  };

  // What to draw for where it is scrolled: the view, and half of it on either side.
  const look = () => {
    if (!box() || !box().clientHeight) return; // not shown
    const { offsets } = model();
    const top = topOf();
    const view = viewOf();
    anchor = at(top);
    const from = offsets.at(Math.max(0, top - view / 2));
    const to = offsets.at(top + view * 1.5) + 1;
    if (from !== range().from || to !== range().to) setRange({ from, to });
    onLook?.({ left: offsets.total - (top + view), view });
  };

  // Put the row that was first in view back where it was.
  const hold = (place) => {
    const index = place ? model().index.get(place.key) : undefined;
    if (index !== undefined) scrollTo(model().offsets.start(index) + place.into);
  };

  const onSizes = (entries) => {
    let changed = false;
    const { keys, offsets } = model();
    const place = box().scrollTop > 0 ? at(topOf()) : null;
    for (const { target } of entries) {
      const index = indexOf(target);
      if (!target.isConnected || !(index < keys.length)) continue;
      const size = target.getBoundingClientRect().height;
      measured.set(keys[index], size);
      if (offsets.set(index, size)) changed = true;
    }
    if (!changed) return;
    resized();
    // The place now, before this frame is painted. More rows in the next one: drawn here, they
    // would be measured in the observer's own turn, which the browser reports as a loop.
    queueMicrotask(() => box() && hold(place));
    requestAnimationFrame(look);
  };

  return {
    look,
    /** Other rows were drawn: measure the new ones, let go of those that went. */
    drawn() {
      if (!observer) return;
      const now = new Set(rows());
      for (const el of watched) if (!now.has(el)) observer.unobserve(el), watched.delete(el);
      for (const el of now) if (!watched.has(el)) observer.observe(el), watched.add(el);
    },
    /** Other items: stay at the row being read, or with `keep` false where it is scrolled. */
    replaced(keep = true) {
      const place = anchor;
      queueMicrotask(() => {
        if (!box()) return;
        if (keep && box().scrollTop > 0) hold(place);
        look();
      });
    },
    /** Bring a row into view. Rows on the way are only guessed, so it looks again as they are measured. */
    show(index) {
      let tries = 0;
      let frame = 0;
      const go = () => {
        const { keys, offsets } = model();
        if (!box() || !(index >= 0 && index < keys.length)) return;
        const start = offsets.start(index);
        const end = start + offsets.sizes[index];
        const top = topOf();
        const view = viewOf();
        scrollTo(start < top ? start : end > top + view ? Math.min(start, end - view) : top);
        if (tries++ < 6) frame = requestAnimationFrame(go);
      };
      queueMicrotask(go);
      return () => cancelAnimationFrame(frame);
    },
    /** On mount; returns what to do on unmount. */
    start(onRoom) {
      if (typeof ResizeObserver !== "function") return undefined;
      observer = new ResizeObserver(onSizes);
      const room = new ResizeObserver(() => {
        onRoom?.();
        look();
      });
      room.observe(box());
      this.drawn();
      return () => {
        observer.disconnect();
        room.disconnect();
        observer = null;
        watched.clear();
      };
    },
  };
}
