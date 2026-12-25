// VirtualList — a long list that draws only the rows near what is in view.
//
//   <VirtualList
//     label="Messages"
//     items={messages}
//     itemKey="id"
//     height="24rem"
//     renderItem={(message) => <Message {...message} />}
//     loading={loading}
//     onEndReached={loadMore}
//   />
//
// - Rows can have any height. They are measured as they show; `estimateSize` (px) stands in
//   until then, so a good guess keeps the scrollbar steady.
// - Your place is kept: a row above that changes size, or items added before it, don't move
//   what you are reading.
// - The row with the focus stays, also when it is scrolled away. Any other state inside a row
//   is gone once the row is: keep it in your data.
// - Screen readers get a list, with each row's position in the whole.
// - Rows that aren't drawn can't be found with the browser's own search, and the server
//   renders the first `initialCount`. Below a few hundred rows, a plain list is better.
// - `children` come after the rows: "That's all", or a "Try again" button.

import { Offsets } from "../internal/offsets.js";
import { uiText } from "../internal/texts.js";
import { Spinner } from "./Status.jsx";

export function VirtualList({
  items = [],
  itemKey,
  renderItem,
  label,
  height = "24rem",
  estimateSize = 48,
  initialCount = 20,
  showIndex,
  loading = false,
  onEndReached,
  children,
  ...rest
}) {
  const scroller = $ref();
  const inner = $ref();
  const measured = new Map(); // key → px
  const drawn = new Map(); // key → the row object, the same one while nothing about it changes
  let range = $state({ from: 0, to: initialCount });
  let sizes = $state(0); // goes up when a measured size changes a position
  let pinned = $state(null); // the key of the row with the focus
  let anchor = null; // the first row in view, and how far into it
  let askedAt = -1; // how many items there were when more were asked for
  let sizing = null; // the ResizeObserver

  const keyOf = (item, i) => (typeof itemKey === "function" ? itemKey(item, i) : itemKey ? item[itemKey] : i);
  const build = (list) => {
    const keys = list.map(keyOf);
    const guess = Number(estimateSize) || 48;
    return { list, keys, index: new Map(keys.map((k, i) => [k, i])), offsets: new Offsets(keys.map((k) => measured.get(k) ?? guess)) };
  };
  const model = $derived(build(items ?? []));

  const pick = (m, { from, to }, pin) => {
    const wanted = [];
    for (let i = from; i < Math.min(to, m.list.length); i++) wanted.push(i);
    const p = pin == null ? undefined : m.index.get(pin);
    if (p !== undefined && p < from) wanted.unshift(p);
    else if (p !== undefined && p >= to) wanted.push(p);
    const rows = wanted.map((i) => {
      const old = drawn.get(m.keys[i]);
      return old && old.item === m.list[i] && old.index === i ? old : { key: m.keys[i], item: m.list[i], index: i };
    });
    drawn.clear();
    for (const row of rows) drawn.set(row.key, row);
    return rows;
  };
  const rows = $derived(pick(model, range, pinned));
  const startOf = (m, index, _sizes) => m.offsets.start(index);

  // What to draw for where it is scrolled: the view, and half of it on either side.
  const look = () => {
    if (!scroller) return;
    const { offsets, keys, list } = model;
    const top = scroller.scrollTop;
    const view = scroller.clientHeight;
    if (!view) return; // not shown
    const first = offsets.at(top);
    anchor = list.length ? { key: keys[first], into: top - offsets.start(first) } : null;
    const from = offsets.at(Math.max(0, top - view / 2));
    const to = offsets.at(top + view * 1.5) + 1;
    if (from !== range.from || to !== range.to) range = { from, to };
    const near = offsets.total - (top + view) < view;
    if (!near) askedAt = -1;
    else if (!loading && askedAt !== list.length) {
      askedAt = list.length;
      onEndReached?.();
    }
  };
  // Put the row that was first in view back where it was.
  const hold = (at) => {
    const index = at && model.index.get(at.key);
    if (index === undefined || index === null) return;
    const top = model.offsets.start(index) + at.into;
    if (Math.abs(scroller.scrollTop - top) > 0.5) scroller.scrollTop = top;
  };

  const onSizes = (entries) => {
    let changed = false;
    const top = scroller.scrollTop;
    const first = model.offsets.at(top);
    const at = top > 0 && model.keys.length ? { key: model.keys[first], into: top - model.offsets.start(first) } : null;
    for (const { target } of entries) {
      const index = Number(target.dataset.index);
      if (!target.isConnected || !(index < model.keys.length)) continue;
      const size = target.getBoundingClientRect().height;
      measured.set(model.keys[index], size);
      if (model.offsets.set(index, size)) changed = true;
    }
    if (!changed) return;
    sizes++;
    queueMicrotask(() => {
      if (at) hold(at);
      look();
    });
  };

  // New rows are measured, and rows that went are let go.
  const watched = new Set();
  $effect(() => {
    void rows;
    queueMicrotask(() => {
      if (!sizing || !inner) return;
      const now = new Set(inner.querySelectorAll(":scope > .afw-ui-virtual-row"));
      for (const el of watched) if (!now.has(el)) sizing.unobserve(el), watched.delete(el);
      for (const el of now) if (!watched.has(el)) sizing.observe(el), watched.add(el);
    });
  });
  // Other items: stay at the row being read.
  $effect(() => {
    void model;
    const at = anchor;
    queueMicrotask(() => {
      if (!scroller) return;
      if (at && scroller.scrollTop > 0) hold(at);
      look();
    });
  });
  $effect(() => {
    if (!loading) queueMicrotask(look);
  });

  // Bring a row into view. Rows on the way are only guessed, so look again as they are measured.
  $effect(() => {
    const index = showIndex;
    if (index == null || !scroller) return;
    let tries = 0;
    let frame = 0;
    const show = () => {
      if (!scroller || !(index >= 0 && index < model.keys.length)) return;
      const start = model.offsets.start(index);
      const end = start + model.offsets.sizes[index];
      const top = scroller.scrollTop;
      const next = start < top ? start : end > top + scroller.clientHeight ? Math.min(start, end - scroller.clientHeight) : top;
      if (Math.abs(next - top) > 0.5) scroller.scrollTop = next;
      if (tries++ < 6) frame = requestAnimationFrame(show);
    };
    queueMicrotask(show);
    return () => cancelAnimationFrame(frame);
  });

  onMount(() => {
    if (typeof ResizeObserver !== "function") return;
    sizing = new ResizeObserver(onSizes);
    const room = new ResizeObserver(() => look());
    room.observe(scroller);
    for (const el of inner.querySelectorAll(":scope > .afw-ui-virtual-row")) sizing.observe(el), watched.add(el);
    return () => {
      sizing.disconnect();
      room.disconnect();
    };
  });

  const onFocusOut = () =>
    queueMicrotask(() => {
      if (!inner?.contains(document.activeElement)) pinned = null;
    });

  return (
    <div
      style={{ "--afw-ui-virtual-h": height }}
      {...rest}
      ref={scroller}
      role="region"
      tabindex="0"
      aria-label={label}
      class={["afw-ui-virtual", rest.class]}
      onscroll={(e) => {
        look();
        rest.onscroll?.(e);
      }}
    >
      <div
        ref={inner}
        role="list"
        aria-label={label}
        aria-busy={loading ? "true" : undefined}
        class="afw-ui-virtual-rows"
        style={`block-size:${startOf(model, model.list.length, sizes)}px`}
        onfocusin={(e) => (pinned = model.keys[Number(e.target.closest(".afw-ui-virtual-row")?.dataset.index)] ?? null)}
        onfocusout={onFocusOut}
      >
        {rows.map((row) => (
          <div
            key={row.key}
            role="listitem"
            class="afw-ui-virtual-row"
            data-index={row.index}
            aria-posinset={row.index + 1}
            aria-setsize={model.list.length}
            style={`inset-block-start:${startOf(model, row.index, sizes)}px`}
          >
            {renderItem(row.item, row.index)}
          </div>
        ))}
      </div>
      {loading ? <div class="afw-ui-virtual-more"><Spinner label={uiText("loading")} /></div> : null}
      {children}
    </div>
  );
}
