// Swipe a drawer back to the edge it came from. Touch only: a mouse and the keyboard have
// the close button, Esc and the backdrop, and those stay for a finger too (WCAG 2.5.7).
//
// The panel follows the finger through an inline `translate`. Let go, the inline styles are
// taken off, so the theme's own transition brings it back or slides it out from there.
// `--afw-ui-swiped` (0 to 1) is how far it is, for the backdrop.

const SIGN = { left: -1, up: -1, right: 1, down: 1 };
const FAR = 0.4; // of its size: let go past this closes it
const FAST = 0.5; // px per ms: so does a flick

/** What letting go does. Exported for the unit tests. */
export const swipedAway = (moved, size, speed) => moved > size * FAR || (speed > FAST && moved > 16);

// Something between the finger and the panel that wants the movement: a scroller with room
// left that way, or a control with a drag of its own.
function taken(from, panel, sideways, sign) {
  for (let el = from; el; el = el.parentElement) {
    const s = getComputedStyle(el);
    if (el.matches('input[type="range"]') || s.touchAction === "none" || s.touchAction === (sideways ? "pan-y" : "pan-x")) return true;
    const room = sideways ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
    if (room > 1 && /auto|scroll/.test(sideways ? s.overflowX : s.overflowY)) {
      const raw = sideways ? el.scrollLeft : el.scrollTop;
      const at = sideways && s.direction === "rtl" ? raw + room : raw;
      if (sign > 0 ? at > 1 : at < room - 1) return true;
    }
    if (el === panel) break;
  }
  return false;
}

/**
 * `toward()` is the way out ("left", "right", "up", "down"), or null for not now. `close()`
 * asks to close; whoever refuses leaves the panel open, and it goes back. Returns a cleanup.
 */
export function swipeAway(panel, { toward, close }) {
  let start = null; // { x, y, target, way }
  let dragging = false;
  let moved = 0;
  let size = 1;
  let trail = [];

  const settle = () => {
    for (const name of ["translate", "transition", "--afw-ui-swiped"]) panel.style.removeProperty(name);
    start = null;
    dragging = false;
  };
  const onStart = (e) => {
    if (dragging) settle();
    start = null;
    const way = toward();
    // Zoomed in, a finger moves the page.
    if (!way || e.touches.length !== 1 || (globalThis.visualViewport?.scale ?? 1) > 1.01) return;
    const { clientX: x, clientY: y } = e.touches[0];
    const r = panel.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return; // the backdrop
    size = way === "left" || way === "right" ? r.width : r.height;
    start = { x, y, target: e.target, way };
  };
  const onMove = (e) => {
    if (!start) return;
    if (e.touches.length !== 1) return settle();
    const { clientX: x, clientY: y } = e.touches[0];
    const sideways = start.way === "left" || start.way === "right";
    const sign = SIGN[start.way];
    if (!dragging) {
      const dx = x - start.x, dy = y - start.y;
      if (!dx && !dy) return;
      const [along, across] = sideways ? [dx, dy] : [dy, dx];
      // The first move decides whose it is: after it the browser scrolls and can't be stopped.
      if (along * sign <= Math.abs(across) || !e.cancelable || taken(start.target, panel, sideways, sign)) {
        start = null;
        return;
      }
      dragging = true;
      Object.assign(start, { x, y });
      trail = [];
      panel.style.setProperty("transition", "none");
    }
    e.preventDefault();
    moved = Math.max(0, (sideways ? x - start.x : y - start.y) * sign);
    trail = [...trail.filter((p) => e.timeStamp - p.t < 100), { t: e.timeStamp, moved }];
    panel.style.setProperty("translate", sideways ? `${moved * sign}px 0` : `0 ${moved * sign}px`);
    panel.style.setProperty("--afw-ui-swiped", String(Math.min(1, moved / size)));
  };
  const onEnd = (e) => {
    if (!dragging) return void (start = null);
    const first = trail.find((p) => e.timeStamp - p.t < 100);
    const speed = first ? (moved - first.moved) / Math.max(1, e.timeStamp - first.t) : 0;
    if (e.type === "touchend" && swipedAway(moved, size, speed)) close();
    settle();
  };

  panel.addEventListener("touchstart", onStart, { passive: true });
  panel.addEventListener("touchmove", onMove, { passive: false });
  panel.addEventListener("touchend", onEnd);
  panel.addEventListener("touchcancel", onEnd);
  return () => {
    panel.removeEventListener("touchstart", onStart);
    panel.removeEventListener("touchmove", onMove);
    panel.removeEventListener("touchend", onEnd);
    panel.removeEventListener("touchcancel", onEnd);
  };
}
