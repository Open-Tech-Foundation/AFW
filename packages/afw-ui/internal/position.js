// Tether a top-layer overlay (menu, tooltip, popover, select list) to its trigger.
//
// Native: CSS anchor positioning against the implicit anchor the invoker sets
// (`commandfor`, `interestfor`, `showPopover({ source })`), with flip fallbacks. The
// styles are inline, so tethering is behavior the headless component owns, not a theme
// concern; a theme spaces the overlay with `--afw-ui-offset`.
//
// Fallback (no anchor positioning): `position: fixed` coordinates computed on open, and
// again on scroll and resize while open — below/above (or beside) the trigger, flipping to
// the other side when it does not fit, then clamped into the viewport. Never the UA's
// centered popover placement, which detaches the overlay from its trigger.

import { supportsAnchor } from "./support.js";

/** placement → [position-area, side, align]. `start`/`end` follow the writing direction. */
const PLACEMENTS = {
  "bottom-start": ["block-end span-inline-end", "bottom", "start"],
  bottom: ["block-end", "bottom", "center"],
  "bottom-end": ["block-end span-inline-start", "bottom", "end"],
  "top-start": ["block-start span-inline-end", "top", "start"],
  top: ["block-start", "top", "center"],
  "top-end": ["block-start span-inline-start", "top", "end"],
  "right-start": ["inline-end span-block-end", "right", "start"],
  right: ["inline-end", "right", "center"],
  "left-start": ["inline-start span-block-end", "left", "start"],
  left: ["inline-start", "left", "center"],
};

const GUTTER = 8; // keep an overlay this far from the viewport edge, unless its anchor is nearer
let anchors = 0; // anchor-name suffix for an overlay without an id

// With room on neither side of the anchor: centered on it, and moved as far as the gutter asks.
// Not against an edge: a browser keeps the fallback it used for as long as that fits, and there
// the overlay would stay behind when its anchor moves. Only a stylesheet can hold the rule, and
// a theme may be left out.
let ruled = false;
function addCentered() {
  if (ruled) return;
  ruled = true;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`@position-try --afw-ui-centered { position-area: block-end; inset: auto ${GUTTER}px; }`);
  document.adoptedStyleSheets.push(sheet);
}

function parse(placement) {
  return PLACEMENTS[placement] ?? PLACEMENTS["bottom-start"];
}

/** The offset between trigger and overlay, from `--afw-ui-offset` (px), default 4. */
function offsetOf(floating) {
  const raw = getComputedStyle(floating).getPropertyValue("--afw-ui-offset").trim();
  const px = Number.parseFloat(raw);
  return Number.isFinite(px) ? px : 4;
}

/**
 * Where to put `floating` (its size `f`) for an anchor rect `a`, in a `vw`×`vh` viewport:
 * `{ left, top, side }`. Exported for the unit tests; `side` is where it ended up.
 */
export function computePosition(a, f, { placement = "bottom-start", offset = 4, vw, vh, rtl = false } = {}) {
  let [, side, align] = parse(placement);
  if (rtl && align !== "center") align = align === "start" ? "end" : "start";
  // Beside its anchor with no room on either side: below it, rather than over it.
  if (side === "left" || side === "right") {
    const room = Math.max(vw - a.right, a.left) - offset;
    if (f.width > room) [side, align] = ["bottom", rtl ? "end" : "start"];
  }
  const vertical = side === "top" || side === "bottom";

  // Flip to the opposite side when the preferred one is too small and the other fits better.
  if (vertical) {
    const below = vh - a.bottom - offset;
    const above = a.top - offset;
    if (side === "bottom" && f.height > below && above > below) side = "top";
    else if (side === "top" && f.height > above && below > above) side = "bottom";
  } else {
    const right = vw - a.right - offset;
    const left = a.left - offset;
    const wantRight = rtl ? side === "left" : side === "right";
    const physical = wantRight ? "right" : "left";
    side = physical;
    if (side === "right" && f.width > right && left > right) side = "left";
    else if (side === "left" && f.width > left && right > left) side = "right";
  }

  let left;
  let top;
  if (vertical) {
    top = side === "bottom" ? a.bottom + offset : a.top - offset - f.height;
    left = align === "start" ? a.left : align === "end" ? a.right - f.width : a.left + (a.width - f.width) / 2;
  } else {
    left = side === "right" ? a.right + offset : a.left - offset - f.width;
    top = align === "start" ? a.top : align === "end" ? a.bottom - f.height : a.top + (a.height - f.height) / 2;
  }
  const clamp = (v, size, max) => Math.max(GUTTER, Math.min(v, max - size - GUTTER));
  return { left: clamp(left, f.width, vw), top: clamp(top, f.height, vh), side };
}

/**
 * The rect of `el` at rest. A theme may shrink a button while it is pressed, and the press
 * opens the overlay: placed against the button mid-way back, it would stay a little off.
 */
export function restingRect(el) {
  const r = el.getBoundingClientRect();
  if (!el.getAnimations?.().some((a) => a.transitionProperty === "scale" || a.transitionProperty === "transform")) return r;
  const width = el.offsetWidth, height = el.offsetHeight;
  const left = r.left + (r.width - width) / 2, top = r.top + (r.height - height) / 2;
  return { left, top, width, height, right: left + width, bottom: top + height };
}

/**
 * Tether `floating` (a `[popover]`) to `anchor` at `placement`. Call once on mount;
 * returns a cleanup. Re-reads `placement` from `data-placement` on each open, so a
 * component can change it reactively.
 */
export function tether(floating, anchor, placement = "bottom-start") {
  const current = () => floating.getAttribute("data-placement") || placement;

  if (supportsAnchor()) {
    // An explicit anchor pair: not every invoker sets an implicit anchor (a `commandfor`
    // trigger does not in every engine), and a missing anchor strands the overlay at 0,0.
    // Added to any anchor names the trigger already has.
    const name = `--afw-ui-anchor-${floating.id || ++anchors}`;
    const existing = getComputedStyle(anchor).getPropertyValue("anchor-name").trim();
    if (!existing.split(/\s*,\s*/).includes(name)) {
      anchor.style.setProperty("anchor-name", existing && existing !== "none" ? `${existing}, ${name}` : name);
    }
    // In `position-area`, start and end are those of the page. In a part of it that is written
    // the other way, they change places.
    const own = (area) =>
      getComputedStyle(anchor).direction === getComputedStyle(document.documentElement).direction
        ? area
        : area.replace(/inline-(start|end)/, (_, edge) => (edge === "start" ? "inline-end" : "inline-start"));
    addCentered();
    const apply = () => {
      const s = floating.style;
      s.setProperty("position-anchor", name);
      // The gap sits on the placement's axis only: below/above → block margins, beside →
      // inline margins (flips keep the same axis).
      // Centered beside it, the gap is on all sides: it may end up below (see the fallbacks).
      const [, side, align] = parse(current());
      const vertical = side === "top" || side === "bottom";
      // The edge it grows towards. The inset on the other side is 0, not `auto`: with one `auto`
      // the overlay sticks to the edge that has a length. A flip turns the two around.
      const toRight = (align === "start") === (getComputedStyle(anchor).direction !== "rtl");
      s.setProperty("inset", !vertical ? "auto" : align === "center" ? `auto ${GUTTER}px` : toRight ? `auto ${GUTTER}px auto 0` : `auto 0 auto ${GUTTER}px`);
      s.setProperty("margin", vertical ? "var(--afw-ui-offset, 4px) 0" : align === "center" ? "var(--afw-ui-offset, 4px)" : "0 var(--afw-ui-offset, 4px)");
      s.setProperty("position-area", own(parse(current())[0]));
      // Beside its anchor with no room on either side: below it, or above, rather than over it.
      s.setProperty("position-try-fallbacks", `flip-block, flip-inline, flip-block flip-inline${vertical ? (align === "center" ? "" : ", --afw-ui-centered, --afw-ui-centered flip-block") : `, ${own("block-end span-inline-end")}, block-end, block-start`}`);
    };
    apply();
    const onToggle = (event) => event.newState === "open" && apply();
    floating.addEventListener("beforetoggle", onToggle);
    return () => floating.removeEventListener("beforetoggle", onToggle);
  }

  let frame = 0;
  const place = () => {
    frame = 0;
    if (!floating.matches(":popover-open")) return;
    const a = restingRect(anchor);
    const f = floating.getBoundingClientRect();
    const rtl = getComputedStyle(anchor).direction === "rtl";
    const pos = computePosition(a, f, {
      placement: current(),
      offset: offsetOf(floating),
      vw: document.documentElement.clientWidth,
      vh: document.documentElement.clientHeight,
      rtl,
    });
    const s = floating.style;
    s.setProperty("position", "fixed");
    s.setProperty("inset", "auto");
    s.setProperty("margin", "0");
    s.setProperty("left", `${pos.left}px`);
    s.setProperty("top", `${pos.top}px`);
    floating.setAttribute("data-side", pos.side);
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(place);
  };
  const onToggle = (event) => {
    if (event.newState === "open") {
      place();
      addEventListener("scroll", schedule, { capture: true, passive: true });
      addEventListener("resize", schedule, { passive: true });
    } else {
      removeEventListener("scroll", schedule, { capture: true });
      removeEventListener("resize", schedule);
    }
  };
  floating.addEventListener("toggle", onToggle);
  return () => {
    floating.removeEventListener("toggle", onToggle);
    removeEventListener("scroll", schedule, { capture: true });
    removeEventListener("resize", schedule);
    if (frame) cancelAnimationFrame(frame);
  };
}

/**
 * Where an arrow goes on an overlay with rect `f`, for the anchor rect `a`: the overlay's
 * `side` that faces the anchor, and how far along it (`at`), kept off the corners. `null`
 * when the two overlap, as there is nothing to point at then. Exported for the unit tests.
 */
export function arrowPlace(a, f, inset = 14) {
  const side = f.top >= a.bottom - 1 ? "top" : f.bottom <= a.top + 1 ? "bottom" : f.left >= a.right - 1 ? "left" : f.right <= a.left + 1 ? "right" : null;
  if (!side) return null;
  const [middle, from, length] = side === "top" || side === "bottom" ? [(a.left + a.right) / 2, f.left, f.right - f.left] : [(a.top + a.bottom) / 2, f.top, f.bottom - f.top];
  const near = Math.min(inset, length / 2);
  return { side, at: Math.max(near, Math.min(middle - from, length - near)) };
}

/**
 * Keep `arrow` (a child of the tethered `floating`) pointing at `anchorOf()`, asked for on
 * each open: the trigger may render after the overlay does. Measured, not
 * styled: CSS can say which fallback was used in one engine only, and never where the anchor
 * is along the edge. Sets `data-side` and `--afw-ui-arrow-at`; a theme draws it.
 */
export function trackArrow(floating, anchorOf, arrow) {
  let frame = 0;
  const place = () => {
    frame = 0;
    const anchor = anchorOf();
    if (!anchor || !floating.matches(":popover-open")) return;
    const r = floating.getBoundingClientRect();
    // Without the slide it may be in the middle of.
    const [dx = 0, dy = 0] = (getComputedStyle(floating).translate || "").split(" ").map((v) => Number.parseFloat(v) || 0);
    const f = { left: r.left - dx, right: r.right - dx, top: r.top - dy, bottom: r.bottom - dy };
    const found = arrowPlace(restingRect(anchor), f);
    if (!found) return arrow.removeAttribute("data-side");
    const border = found.side === "top" || found.side === "bottom" ? floating.clientLeft : floating.clientTop;
    arrow.style.setProperty("--afw-ui-arrow-at", `${Math.round((found.at - border) * 10) / 10}px`);
    arrow.setAttribute("data-side", found.side);
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(place);
  };
  const resized = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
  const stop = () => {
    removeEventListener("scroll", schedule, { capture: true });
    removeEventListener("resize", schedule);
    resized?.disconnect();
  };
  const onToggle = (e) => {
    if (e.type === "beforetoggle") {
      if (e.newState === "open") schedule(); // shown by then, and not painted yet
      return;
    }
    stop();
    if (e.newState !== "open") return;
    place();
    addEventListener("scroll", schedule, { capture: true, passive: true });
    addEventListener("resize", schedule, { passive: true });
    resized?.observe(floating);
  };
  floating.addEventListener("beforetoggle", onToggle);
  floating.addEventListener("toggle", onToggle);
  return () => {
    floating.removeEventListener("beforetoggle", onToggle);
    floating.removeEventListener("toggle", onToggle);
    stop();
    if (frame) cancelAnimationFrame(frame);
  };
}
