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

import { uiText } from "../internal/texts.js";
import { createWindow, indexesOf, modelOf } from "../internal/virtual.js";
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
  classes,
  ...rest
}) {
  const scroller = $ref();
  const inner = $ref();
  const measured = new Map(); // key → px
  const drawn = new Map(); // key → the row object, the same one while nothing about it changes
  let range = $state({ from: 0, to: initialCount });
  let sizes = $state(0); // goes up when a measured size changes a position
  let pinned = $state(null); // the key of the row with the focus
  let askedAt = -1; // how many items there were when more were asked for

  const keyOf = (item, i) => (typeof itemKey === "function" ? itemKey(item, i) : itemKey ? item[itemKey] : i);
  const model = $derived(modelOf(items ?? [], keyOf, measured, Number(estimateSize) || 48));

  const pick = (m, area, pin) => {
    const rows = indexesOf(m, area, pin).map((i) => {
      const old = drawn.get(m.keys[i]);
      return old && old.item === m.list[i] && old.index === i ? old : { key: m.keys[i], item: m.list[i], index: i };
    });
    drawn.clear();
    for (const row of rows) drawn.set(row.key, row);
    return rows;
  };
  const rows = $derived(pick(model, range, pinned));
  const startOf = (m, index, _sizes) => m.offsets.start(index);

  const view = createWindow({
    model: () => model,
    range: () => range,
    setRange: (next) => (range = next),
    resized: () => sizes++,
    box: () => scroller,
    rows: () => inner?.querySelectorAll(":scope > .afw-ui-virtual-row") ?? [],
    indexOf: (el) => Number(el.dataset.index),
    measured,
    onLook: ({ left, view: height }) => {
      const count = model.list.length;
      if (left >= height) askedAt = -1;
      else if (!loading && askedAt !== count) {
        askedAt = count;
        onEndReached?.();
      }
    },
  });

  $effect(() => {
    void rows;
    queueMicrotask(view.drawn);
  });
  $effect(() => {
    void model;
    view.replaced();
  });
  $effect(() => {
    if (!loading) queueMicrotask(view.look);
  });
  $effect(() => {
    const index = showIndex;
    if (index != null && scroller) return view.show(index);
  });
  onMount(() => view.start());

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
        view.look();
        rest.onscroll?.(e);
      }}
    >
      <div
        ref={inner}
        role="list"
        aria-label={label}
        aria-busy={loading ? "true" : undefined}
        class={["afw-ui-virtual-rows", classes?.rows]}
        style={`block-size:${startOf(model, model.list.length, sizes)}px`}
        onfocusin={(e) => (pinned = model.keys[Number(e.target.closest(".afw-ui-virtual-row")?.dataset.index)] ?? null)}
        onfocusout={onFocusOut}
      >
        {rows.map((row) => (
          <div
            key={row.key}
            role="listitem"
            class={["afw-ui-virtual-row", classes?.row]}
            data-index={row.index}
            aria-posinset={row.index + 1}
            aria-setsize={model.list.length}
            style={`inset-block-start:${startOf(model, row.index, sizes)}px`}
          >
            {renderItem(row.item, row.index)}
          </div>
        ))}
      </div>
      {loading ? <div class={["afw-ui-virtual-more", classes?.more]}><Spinner label={uiText("loading")} /></div> : null}
      {children}
    </div>
  );
}
