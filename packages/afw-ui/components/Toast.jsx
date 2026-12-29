// Toast — short status messages in one named region, announced without moving focus.
//
//   // once, in the root layout:
//   <Toaster label="Notifications" position="top-center" />
//
//   // anywhere:
//   import { toast } from "@opentf/afw-ui";
//   toast("Project saved");
//   toast("Upload failed", { tone: "danger", title: "Report.pdf" });
//   toast("Copied", { duration: 4000 });
//
// - The region is a `popover="manual"` (it stays up while you work, and is never light
//   dismissed) with `role="region"` and a name, so assistive tech can find it again.
// - `position`: "bottom-end" (default), "bottom-center", "bottom-start", "top-end",
//   "top-center" or "top-start". The theme places it, by reading direction. A new toast goes
//   below the others everywhere, so the order on screen is the order of Tab.
// - Each message is announced (`ariaNotify`, or a live region), text only.
// - Persistent by default: a toast stays until its Close button. `duration` dismisses it
//   after that many ms — paused while the pointer or focus is inside the region.
// - Closing the focused toast moves focus to the next one, or back where it came from.
// - A closed toast is gone at once for the keyboard and assistive tech; an inert copy of it
//   fades out, and the others slide to their new places. The theme's `transition` on
//   `.afw-ui-toast` sets the motion: without one (reduced motion), nothing moves.
// - While a modal <dialog> is open, new toasts wait: the page behind it is inert, so the
//   message would be missed. They show when the dialog closes.
// Never put the only copy of important information in a toast.

import { signal } from "@opentf/afw";
import { announce } from "../internal/announce.js";
import { uiText } from "../internal/texts.js";

const toasts = signal([]);
let nextId = 0;
const waiting = [];
let watchingModal = false;
// Each mounted Toaster notes where its toasts are, just before the list changes.
const beforeChange = new Set();

function setToasts(next) {
  for (const note of beforeChange) note();
  toasts.value = next;
}

const modalOpen = () => typeof document !== "undefined" && Boolean(document.querySelector("dialog:modal"));

function flushWhenModalCloses() {
  if (watchingModal) return;
  watchingModal = true;
  const onClose = () => {
    // `close` fires before `:modal` updates in some engines; check on the next task.
    setTimeout(() => {
      if (modalOpen()) return;
      document.removeEventListener("close", onClose, true);
      watchingModal = false;
      for (const t of waiting.splice(0)) show(t);
    });
  };
  document.addEventListener("close", onClose, true);
}

function show(t) {
  setToasts([...toasts.value, t]);
  announce([t.title, t.message].filter(Boolean).join(". "), { priority: t.tone === "danger" ? "high" : "normal" });
}

/**
 * Show a toast. Returns its id (for `dismissToast`). Options: `title`, `tone`
 * ("info" | "success" | "warning" | "danger"), `duration` (ms; default: until closed).
 */
export function toast(message, { title, tone = "info", duration, class: className } = {}) {
  const t = { id: ++nextId, message, title, tone, duration, class: className };
  if (modalOpen()) {
    waiting.push(t);
    flushWhenModalCloses();
  } else show(t);
  return t.id;
}

/** Remove a toast by id. */
export function dismissToast(id) {
  setToasts(toasts.value.filter((t) => t.id !== id));
}

/** Remove every toast (tests, sign-out). */
export function clearToasts() {
  waiting.length = 0;
  setToasts([]);
}

export function Toaster({ label, closeLabel, position = "bottom-end", classes, ...rest }) {
  const region = $ref();
  // The module store as a component signal, so the list below re-renders from it.
  const list = $derived(toasts.value);
  let returnFocus = null;
  let paused = false;
  const timers = new Map();

  const schedule = (t) => {
    if (!t.duration || timers.has(t.id)) return;
    timers.set(t.id, { left: t.duration, start: Date.now(), handle: setTimeout(() => dismissToast(t.id), t.duration) });
  };
  const pause = () => {
    if (paused) return;
    paused = true;
    for (const timer of timers.values()) {
      clearTimeout(timer.handle);
      timer.left -= Date.now() - timer.start;
    }
  };
  const resume = () => {
    if (!paused || region.matches(":hover") || region.contains(document.activeElement)) return;
    paused = false;
    for (const [id, timer] of timers) {
      timer.start = Date.now();
      timer.handle = setTimeout(() => dismissToast(id), Math.max(0, timer.left));
    }
  };

  // Motion: where each toast was painted, noted before the list changes, and once the DOM has
  // changed (before the next paint) the closed ones fade there and the others slide from there.
  let places = null;
  const notePlaces = () => {
    if (places || !region) return;
    places = new Map();
    for (const el of region.querySelectorAll(".afw-ui-toast:not([data-leaving])")) {
      places.set(el, { rect: el.getBoundingClientRect(), opacity: getComputedStyle(el).opacity });
    }
    queueMicrotask(settle);
  };
  const settle = () => {
    const were = places;
    places = null;
    if (!region?.isConnected) return;
    const kept = [];
    for (const [el, place] of were) {
      if (el.isConnected) kept.push([el, place.rect.top]);
      else fadeOut(el, place);
    }
    // Only `translate` is held back: a toast still fading in keeps fading.
    for (const [el] of kept) {
      el.style.transitionProperty = "opacity";
      el.style.translate = "none";
    }
    const moved = kept.map(([el, top]) => [el, top - el.getBoundingClientRect().top]);
    for (const [el, by] of moved) el.style.translate = `0 ${by}px`;
    if (moved.length) void region.offsetHeight;
    for (const [el] of moved) {
      el.style.transitionProperty = "";
      el.style.translate = "";
    }
    hideWhenEmpty();
  };
  const fadeOut = (el, { rect, opacity }) => {
    const copy = document.createElement("div");
    copy.className = el.className;
    copy.dataset.tone = el.dataset.tone;
    copy.dataset.leaving = "";
    copy.inert = true;
    copy.setAttribute("aria-hidden", "true");
    copy.append(...el.cloneNode(true).childNodes);
    Object.assign(copy.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    copy.style.setProperty("--afw-ui-toast-shown", opacity);
    region.append(copy);
    // A theme that doesn't place it, or has no motion: gone now, as it is without a theme.
    const running = getComputedStyle(copy).position === "fixed" ? (copy.getAnimations?.() ?? []) : [];
    if (!running.length) return copy.remove();
    Promise.allSettled(running.map((a) => a.finished)).then(() => {
      copy.remove();
      hideWhenEmpty();
    });
  };
  const hideWhenEmpty = () => {
    if (!toasts.peek().length && !region.querySelector("[data-leaving]") && region.matches(":popover-open")) region.hidePopover();
  };

  // Show the region while it has toasts; time the ones with a duration.
  $effect(() => {
    const current = list;
    if (!region) return;
    for (const id of [...timers.keys()]) {
      if (!current.some((t) => t.id === id)) {
        clearTimeout(timers.get(id).handle);
        timers.delete(id);
      }
    }
    if (!paused) current.forEach(schedule);
    if (current.length && !region.matches(":popover-open")) region.showPopover();
  });

  onMount(() => {
    beforeChange.add(notePlaces);
    // Where focus was before it entered the region: the last element focused outside it.
    const onDocFocusIn = (e) => {
      if (!region.contains(e.target)) returnFocus = e.target;
    };
    const onFocusIn = () => pause();
    document.addEventListener("focusin", onDocFocusIn, true);
    region.addEventListener("focusin", onFocusIn);
    region.addEventListener("pointerenter", pause);
    region.addEventListener("pointerleave", resume);
    region.addEventListener("focusout", () => queueMicrotask(resume));
    return () => {
      beforeChange.delete(notePlaces);
      for (const timer of timers.values()) clearTimeout(timer.handle);
      document.removeEventListener("focusin", onDocFocusIn, true);
      region.removeEventListener("focusin", onFocusIn);
    };
  });

  // Close one; if it held focus, move to the next toast's Close, else back where it came from.
  const close = (id, event) => {
    const own = event.currentTarget;
    const had = own === document.activeElement || event.detail === 0;
    dismissToast(id);
    if (!had) return;
    queueMicrotask(() => {
      const next = [...region.querySelectorAll(".afw-ui-toast:not([data-leaving]) .afw-ui-toast-close")].find((b) => b !== own && b.isConnected);
      if (next) next.focus();
      else if (returnFocus?.isConnected) returnFocus.focus();
    });
  };

  return (
    <div ref={region} popover="manual" role="region" aria-label={label ?? uiText("notifications")} class={["afw-ui-toaster", rest.class]} data-position={position}>
      <ol class={["afw-ui-toast-list", classes?.list]}>
        {list.map((t) => (
          <li key={t.id} class={["afw-ui-toast", classes?.toast, t.class]} data-tone={t.tone}>
            <div class={["afw-ui-toast-body", classes?.body]}>
              {t.title ? <p class={["afw-ui-toast-title", classes?.title]}>{t.title}</p> : null}
              <p class={["afw-ui-toast-message", classes?.message]}>{t.message}</p>
            </div>
            <button type="button" class={["afw-ui-toast-close", classes?.close]} aria-label={closeLabel ?? uiText("close")} onclick={(e) => close(t.id, e)}>
              ×
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
