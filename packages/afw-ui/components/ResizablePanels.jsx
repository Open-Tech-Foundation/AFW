// ResizablePanels — areas side by side, or stacked, with lines between them that can be moved.
//
//   <ResizablePanels style="block-size: 30rem" onSizesChange={(sizes) => save(sizes)}>
//     <ResizablePanel defaultSize={25} minSize="12rem" collapsible label="Files">…</ResizablePanel>
//     <ResizeHandle />
//     <ResizablePanel minSize={30}>…</ResizablePanel>
//   </ResizablePanels>
//
// - Sizes: a number is a percentage, a string any CSS length. A panel without `defaultSize`
//   takes what is left. Panels keep their proportions when the group changes size, and never
//   go below `minSize`.
// - A handle moves room between the panels beside it; the others stay as they are. Drag it, use
//   the arrow keys (Shift for bigger steps, Home and End for the ends), or tap it for − and +
//   buttons (WCAG 2.5.7: nothing needs a drag). Double-click: the sizes it started with.
// - `collapsible`: made much smaller than its minimum, a panel closes; Enter on the handle
//   closes and opens it. Closed, nothing in it can be focused.
// - It stores nothing. `onSizesChange` gives the percentages at the end of a change: give them
//   back as `defaultSize` (0 is closed), and the server renders them.
// - Stacked, the group needs a height.

import { ContextProvider, createContext } from "@opentf/afw";
import { uiText } from "../internal/texts.js";

const STEP = 16;
const FOCUSABLE = "a[href], button, input, select, textarea, summary, [tabindex]";
const PanelsContext = createContext(null);
const css = (v) => (typeof v === "number" ? `${v}%` : v);

export function ResizablePanels({ direction = "row", onSizesChange, children, ...rest }) {
  const root = $ref();
  const panels = new Map(); // id → { id, el, min, max, collapsible, label, initial }
  const before = new Map(); // id → its share when it was closed
  let shares = $state(null); // id → flex-grow, once something was resized
  let seen = $state({}); // id → percentage, for the handles

  const row = () => direction !== "column";
  const sizeOf = (p) => p.el.getBoundingClientRect()[row() ? "width" : "height"];
  const inOrder = () => [...panels.values()].sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
  const total = () => inOrder().reduce((sum, p) => sum + sizeOf(p), 0);
  // A limit in pixels. Percentages are of the group, lines included, as in CSS.
  const px = (v) => {
    if (v == null) return null;
    if (typeof v === "number") return (v / 100) * (row() ? root.clientWidth : root.clientHeight);
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;${row() ? "width" : "height"}:${v}`;
    root.append(probe);
    const size = probe.getBoundingClientRect()[row() ? "width" : "height"];
    probe.remove();
    return size;
  };

  const measure = () => {
    const whole = total() || 1;
    const next = {};
    for (const p of panels.values()) {
      next[p.id] = (sizeOf(p) / whole) * 100;
      // Text that scrolls needs the keyboard too; not every browser gives a scroller the focus.
      const body = p.el.firstElementChild;
      const scrolls = body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1;
      if (scrolls && !body.hasAttribute("tabindex") && !body.querySelector(FOCUSABLE)) body.tabIndex = 0;
    }
    seen = next;
  };
  const isClosed = (id, initial = panels.get(id)?.initial) => (shares && id in shares ? shares[id] === 0 : initial === 0);

  // The panels beside a handle, and how far the first of them can go.
  const pairAt = (handle) => {
    const list = inOrder();
    const at = list.findIndex((p) => handle.compareDocumentPosition(p.el) & 4);
    const a = list[at - 1];
    const b = list[at];
    if (!a || !b) return null;
    const whole = total();
    const both = sizeOf(a) + sizeOf(b);
    const minOf = (p) => Math.min(px(p.min) ?? 0, both);
    const maxOf = (p) => px(p.max) ?? Infinity;
    const lo = Math.max(minOf(a), both - maxOf(b));
    const hi = Math.max(lo, Math.min(maxOf(a), both - minOf(b)));
    return { a, b, both, lo, hi, size: sizeOf(a), whole };
  };
  // Give the first panel `want` px of what the two have. Past half its minimum, one closes.
  const give = (pair, want) => {
    const { a, b, both, lo, hi } = pair;
    let size = Math.min(hi, Math.max(lo, want));
    if (a.collapsible && want < lo / 2) size = 0;
    else if (b.collapsible && both - want < (both - hi) / 2) size = both;
    const next = Object.fromEntries(inOrder().map((p) => [p.id, shares && shares[p.id] === 0 ? 0 : sizeOf(p)]));
    if (size === 0 && next[a.id]) before.set(a.id, next[a.id]);
    if (size === both && next[b.id]) before.set(b.id, next[b.id]);
    shares = { ...next, [a.id]: size, [b.id]: both - size };
  };
  const report = () => {
    measure();
    onSizesChange?.(inOrder().map((p) => Math.round(seen[p.id] * 100) / 100));
  };

  const api = {
    row,
    register(panel) {
      panels.set(panel.id, panel);
      return () => panels.delete(panel.id);
    },
    styleOf(id, initial, min, max) {
      const flex = shares && id in shares ? `${shares[id]} 1 0px` : initial == null ? "1 1 0px" : `0 1 ${css(initial)}`;
      const side = row() ? "width" : "height";
      return `flex:${flex};min-${side}:${isClosed(id, initial) ? 0 : css(min ?? 0)}${max != null ? `;max-${side}:${css(max)}` : ""}`;
    },
    isClosed,
    pairAt,
    give,
    report,
    snapshot: () => shares,
    restore: (old) => (shares = old),
    reset() {
      shares = null;
      queueMicrotask(report);
    },
    toggle(handle) {
      const pair = pairAt(handle);
      const p = pair && [pair.a, pair.b].find((x) => x.collapsible);
      if (!p) return false;
      const first = p === pair.a;
      if (isClosed(p.id)) {
        const back = before.get(p.id) ?? px(p.initial || null) ?? px(p.min) ?? pair.both / 2;
        const open = Math.max(back, px(p.min) ?? 0);
        give(pair, first ? open : pair.both - open);
      } else give(pair, first ? -Infinity : Infinity);
      report();
      return true;
    },
    valuesAt(handle) {
      void seen;
      const pair = handle && pairAt(handle);
      if (!pair) return { now: 50, min: 0, max: 100 };
      const pct = (v) => Math.round((v / (pair.whole || 1)) * 100);
      return {
        now: pct(pair.size),
        min: pair.a.collapsible ? 0 : pct(pair.lo),
        max: pair.b.collapsible ? pct(pair.both) : pct(pair.hi),
        label: pair.a.label,
        controls: pair.a.id,
      };
    },
  };

  onMount(() => {
    measure();
    if (typeof ResizeObserver !== "function") return;
    let frame = 0;
    const resized = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    resized.observe(root);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
    };
  });

  return (
    <ContextProvider context={PanelsContext} value={api}>
      <div {...rest} ref={root} class={["afw-ui-panels", rest.class]} data-direction={direction}>
        {children}
      </div>
    </ContextProvider>
  );
}

// `label` names the handle after it ("Resize Files").
export function ResizablePanel({ defaultSize, minSize = 10, maxSize, collapsible = false, label, children, classes, ...rest }) {
  const group = $context(PanelsContext);
  const panelId = $id();
  const el = $ref();
  const closed = $derived(group ? group.isClosed(panelId, defaultSize) : false);
  onMount(() => group?.register({ id: panelId, el, min: minSize, max: maxSize, collapsible, label, initial: defaultSize }));
  // The size is on a box of its own, so a `style` here can't fight with it.
  return (
    <div ref={el} id={panelId} class={["afw-ui-panel", classes?.root]} style={group?.styleOf(panelId, defaultSize, minSize, maxSize)} data-closed={closed ? "" : undefined} inert={closed ? "" : undefined}>
      <div {...rest} class={["afw-ui-panel-body", rest.class]}>{children}</div>
    </div>
  );
}

// `grip` shows a small handle on the line, so that it can be moved is seen without pointing at it.
export function ResizeHandle({ label, grip = false, classes, ...rest }) {
  const group = $context(PanelsContext);
  const handle = $ref();
  let ready = $state(false);
  let tapped = $state(false); // a press without a drag: − and + buttons
  onMount(() => queueMicrotask(() => (ready = true))); // the panel after it registers first
  const values = $derived(group?.valuesAt(ready ? handle : null) ?? { now: 50, min: 0, max: 100 });

  const forward = () => (group.row() && getComputedStyle(handle).direction === "rtl" ? -1 : 1);
  const step = (by) => {
    const pair = group.pairAt(handle);
    if (!pair) return;
    // A closed panel opens with the first step.
    if (by > 0 && pair.size === 0 && pair.a.collapsible) return void group.toggle(handle);
    if (by < 0 && pair.size === pair.both && pair.b.collapsible) return void group.toggle(handle);
    group.give(pair, Math.min(pair.hi, Math.max(pair.lo, pair.size + by)));
    queueMicrotask(group.report);
  };

  // A drag ends when the pointer lifts, or is taken away (`pointercancel`), or on Esc, which
  // puts the sizes back.
  const start = (down) => {
    const pair = down.button === 0 ? group?.pairAt(handle) : null;
    if (!pair) return;
    const old = group.snapshot();
    const sign = forward();
    const at = (e) => (group.row() ? e.clientX : e.clientY);
    let moved = false;
    handle.setPointerCapture(down.pointerId);
    const move = (e) => {
      const by = (at(e) - at(down)) * sign;
      if (!moved && Math.abs(by) < 3) return; // a tap with an unsteady hand
      if (!moved) handle.toggleAttribute("data-dragging", (moved = true));
      tapped = false;
      group.give(pair, pair.size + by);
    };
    const end = (e) => {
      if (e.type === "keydown" && e.key !== "Escape") return;
      for (const [type, fn] of listeners) handle.removeEventListener(type, fn);
      handle.removeAttribute("data-dragging");
      if (e.type !== "pointerup") {
        if (e.type === "keydown") e.preventDefault();
        if (moved) group.restore(old);
      } else if (moved) group.report();
      else tapped = true;
    };
    const listeners = [["pointermove", move], ["pointerup", end], ["pointercancel", end], ["keydown", end]];
    for (const [type, fn] of listeners) handle.addEventListener(type, fn);
  };
  const onKey = (e) => {
    if (!group || e.altKey || e.ctrlKey || e.metaKey || handle.hasAttribute("data-dragging")) return;
    const by = STEP * (e.shiftKey ? 4 : 1);
    const [back, on] = group.row() ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    if (e.key === on) step(by * forward());
    else if (e.key === back) step(-by * forward());
    else if (e.key === "Home") step(-1e6);
    else if (e.key === "End") step(1e6);
    else if (e.key === "Escape" && tapped) tapped = false;
    else if (e.key !== "Enter" || !group.toggle(handle)) return;
    e.preventDefault();
  };

  return (
    <div class={["afw-ui-panels-divider", classes?.divider]}>
      <div
        {...rest}
        ref={handle}
        role="separator"
        tabindex="0"
        class={["afw-ui-panels-handle", rest.class]}
        aria-orientation={group?.row() === false ? "horizontal" : "vertical"}
        aria-label={label ?? (values.label ? uiText("resizePanel", { name: values.label }) : uiText("resizePanels"))}
        aria-controls={values.controls}
        aria-valuenow={values.now}
        aria-valuemin={values.min}
        aria-valuemax={values.max}
        aria-valuetext={`${values.now}%`}
        onpointerdown={start}
        ondblclick={() => {
          tapped = false;
          group?.reset();
        }}
        onkeydown={onKey}
        onblur={() => (tapped = false)}
        data-grip={grip ? "" : undefined}
      >
        {grip ? <span class={["afw-ui-panels-grip", classes?.grip]} aria-hidden="true"></span> : null}
      </div>
      {tapped ? (
        <span class={["afw-ui-panels-steps", classes?.steps]} onpointerdown={(e) => e.preventDefault()} onmousedown={(e) => e.preventDefault()}>
          <button type="button" tabindex="-1" aria-label={uiText("smaller")} onclick={() => step(-STEP * 2)}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8" /></svg>
          </button>
          <button type="button" tabindex="-1" aria-label={uiText("larger")} onclick={() => step(STEP * 2)}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8M8 4v8" /></svg>
          </button>
        </span>
      ) : null}
    </div>
  );
}
