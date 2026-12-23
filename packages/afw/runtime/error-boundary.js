//! ErrorBoundary — catch render/mount errors from descendant components and show
//! a fallback instead of letting the broken subtree (or its siblings) take the
//! page down.
//
//   <ErrorBoundary fallback={(error, reset) => `Oops: ${error.message}`}>
//     <Risky/>
//   </ErrorBoundary>
//
// A descendant component's connectedCallback funnels a thrown error through
// `handleError(this, …)` (emitted by the compiler): it reports the error (dev
// overlay / logging) and walks up the DOM — hopping across portals, like
// `readContext` — to the nearest `afw-internal-error-boundary`, which swaps its children
// for the fallback. `reset()` rebuilds the original subtree (snapshotted before it
// ran) to retry. Only synchronous render/mount errors are caught; later
// effect/event errors still go to global reporting (as with React boundaries).

import { reportError } from "../core/errors.js";
import { routeErrorHandler } from "./route-errors.js";
import { toNodes } from "./dom.js";

/**
 * Report a caught render/mount error and route it to the nearest enclosing
 * `<ErrorBoundary>`. Called from a throwing component's connectedCallback catch.
 */
export function handleError(el, error, context = {}) {
  reportError(error, context); // always log / surface in the dev overlay
  let node = el;
  while (node) {
    const boundary = node.closest ? node.closest("afw-internal-error-boundary") : null;
    if (boundary) {
      boundary.catch(error, context);
      return;
    }
    const portal = node.closest ? node.closest("[data-afw-portal]") : null;
    node = portal ? portal.__portalHost : null;
  }
  // No boundary: the router's `error.jsx` is the boundary of last resort.
  routeErrorHandler()?.(el, error, context);
}

// A self-contained fallback (inline-styled so it reads fine without any app CSS).
function defaultFallback(message, reset) {
  const box = document.createElement("div");
  box.setAttribute("role", "alert");
  box.setAttribute("data-afw-fallback", "");
  // An opaque background: the text has to be readable on a light or a dark page.
  box.style.cssText =
    "display:flex;align-items:center;gap:.75rem;padding:.75rem 1rem;border:1px solid #ef4444;" +
    "border-radius:.5rem;background:#fef2f2;color:#991b1b;font:14px system-ui,sans-serif";
  const text = document.createElement("span");
  text.textContent = message;
  box.appendChild(text);
  const retry = document.createElement("button");
  retry.textContent = "Retry";
  retry.style.cssText =
    "margin-left:auto;padding:.25rem .75rem;border-radius:.375rem;border:none;cursor:pointer;" +
    "background:#b91c1c;color:#fff;font:inherit";
  retry.addEventListener("click", reset);
  box.appendChild(retry);
  return box;
}

export class ErrorBoundaryElement extends HTMLElement {
  set fallback(fn) {
    this._fallback = fn;
  }
  get fallback() {
    return this._fallback;
  }

  connectedCallback() {
    if (this._mounted) return;
    this._mounted = true;
    // Hold the *live* child nodes — not clones. reset() re-inserts these same
    // nodes, which is what lets a rebuilt subtree see the fix: the parent's
    // reactive prop bindings target these exact elements, so any prop written
    // after the failure is already on them. A clone is a different element, cut
    // off from those bindings — and on an SSR page it still carries `data-h`, so
    // it would re-read its *server-time* props from the hydration payload and
    // throw on the same stale value forever.
    this._blueprint = Array.from(this.childNodes);
  }

  // Invoked by handleError when a descendant throws during render/mount. Deferred
  // to a microtask so we never mutate the tree mid-connectedCallback (re-entrancy).
  // `context.retry` (a failed `<Pending>` resource) is called on reset, after the
  // subtree is back: a resource created outside the boundary is not rebuilt with it,
  // so it has to be refetched explicitly.
  catch(error, context = {}) {
    if (typeof context.retry === "function") (this._retries ??= []).push(context.retry);
    if (this._failed) return; // first error wins; ignore the cascade
    this._failed = true;
    queueMicrotask(() => this.#renderFallback(error));
  }

  #renderFallback(error) {
    this.replaceChildren(); // tear the broken subtree down (runs disconnect cleanups)
    const reset = () => this.reset();
    let view = null;
    try {
      view = this._fallback ? this._fallback(error, reset) : null;
    } catch (e) {
      reportError(e, { phase: "fallback" });
    }
    // A string reads as the message inside the built-in fallback. Anything else renders
    // the way a JSX hole would: a node, an array or fragment, or a compiled JSX value
    // (`hydratableNode`, what a server-rendered page's build emits for
    // `fallback={(error, reset) => <div>…</div>}`).
    const nodes = typeof view === "string" ? [] : toNodes(view);
    if (nodes.length) {
      this.append(...nodes);
      return;
    }
    const message = typeof view === "string" ? view : (error && error.message) || "Something went wrong";
    this.appendChild(defaultFallback(message, reset));
  }

  reset() {
    if (!this._failed) return;
    this._failed = false;
    // Deferred for the same reason the fallback swap is: tearing the broken
    // subtree down queued each child's disconnect teardown on the microtask
    // queue, and those must run (clearing `_mounted`) before the nodes go back
    // in — otherwise a re-inserted child is treated as a move and never renders.
    // Microtask order guarantees it: the teardowns were queued first.
    queueMicrotask(() => {
      if (this._failed) return; // failed again before the retry landed
      // Re-insert the original nodes: each child reconnects and renders afresh,
      // now reading whatever props it currently holds — it may throw again
      // (→ catch) or render cleanly if the cause is gone.
      this.replaceChildren(...this._blueprint);
      const retries = this._retries ?? [];
      this._retries = [];
      for (const retry of retries) retry();
    });
  }
}

// Exported so `import { ErrorBoundary } from "@opentf/afw"` resolves; the import
// side effect registers the element (JSX uses the `afw-internal-error-boundary` tag).
export const ErrorBoundary = ErrorBoundaryElement;
if (typeof customElements !== "undefined" && !customElements.get("afw-internal-error-boundary")) {
  customElements.define("afw-internal-error-boundary", ErrorBoundaryElement);
}
