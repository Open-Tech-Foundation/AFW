//! Central error reporting for the AFW runtime.
//
// Render, effect, lifecycle, and event errors are funneled here instead of being
// thrown into the void. Userland (and the dev overlay) subscribe via `onError`;
// in the browser every report is also dispatched as an `afw:error` window event
// so a fully decoupled listener (e.g. the dev server's injected overlay) can show
// it without importing the bundle.

const handlers = new Set();
const isBrowser = typeof window !== "undefined";

/**
 * Subscribe to runtime errors. `handler(error, context)` is called for every
 * `reportError`. Returns a disposer that unsubscribes.
 */
export function onError(handler) {
  handlers.add(handler);
  return () => handlers.delete(handler);
}

/**
 * Report a caught error. `context` carries where it happened
 * (`{ phase: "render" | "effect" | "mount" | "cleanup" | "event" | "route" | "guard" | "server-render", … }`).
 * Notifies subscribers, emits the `afw:error` window event, and — if nobody is
 * listening — logs to the console so errors are never silently swallowed.
 */
export function reportError(error, context = {}) {
  if (error?.expected === true && context.phase === "hydrate") return; // see `HiddenContent`
  for (const handler of handlers) {
    try {
      handler(error, context);
    } catch {
      // A failing handler must not mask the original error.
    }
  }
  if (isBrowser) {
    window.dispatchEvent(new CustomEvent("afw:error", { detail: { error, context } }));
  }
  if (handlers.size === 0) {
    const { phase, component, route } = context;
    const where = `${component ? ` <${component}>` : ""}${route ? ` at ${route}` : ""}`;
    console.error(`[afw${phase ? `:${phase}` : ""}]${where}`, error);
  }
}

/**
 * Run a view's cleanups. Each runs even when an earlier one throws: a skipped one is a timer,
 * a listener or a subscription that outlives the view. Failures are reported.
 */
export function runCleanups(cleanups, context) {
  for (const cleanup of cleanups ?? []) {
    try {
      cleanup();
    } catch (error) {
      reportError(error, { phase: "cleanup", ...context });
    }
  }
}

/** Signal that the error condition has cleared (e.g. a successful navigation). */
export function clearError(context = {}) {
  if (isBrowser) {
    window.dispatchEvent(new CustomEvent("afw:error-clear", { detail: context }));
  }
}
