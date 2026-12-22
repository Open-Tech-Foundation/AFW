// Mounting a factory-style view (pages/layouts compile to factory functions;
// SPEC §2.2). Components compile to Custom Elements and mount via the DOM.

import { reportError } from "../core/errors.js";
import { scope } from "../core/signals.js";

// Keep partial builds owned too: scope() only returns a disposer when its
// callback finishes, so capture an error until we can dispose and rethrow it.
function ownedScope(fn) {
  let failed = false, failure;
  const owned = scope(() => {
    try { return fn(); }
    catch (error) { failed = true; failure = error; }
  });
  if (failed) {
    try { owned.dispose(); } catch (error) { console.error(error); }
    throw failure;
  }
  return owned;
}

/** Build a factory view and attach its reactive scope to the node's teardown. */
export function buildScopedView(view) {
  const owned = ownedScope(view);
  const node = owned.result;
  try {
    const lc = (node.__lifecycle ??= { mounts: [], cleanups: [] });
    lc.cleanups.push(owned.dispose);
    // A fragment root (an MDX page, a `<>…</>` view) is empty once inserted. Keep the
    // nodes it held, so the router can still find the view to replace or re-parent.
    if (node.nodeType === 11) node.__afwNodes = Array.from(node.childNodes);
    return node;
  } catch (error) {
    try { owned.dispose(); } catch (cleanupError) { console.error(cleanupError); }
    throw error;
  }
}

/**
 * Mount a view into `target`. `view` is either a factory function returning a
 * DOM node or an already-built node. Returns the mounted node.
 *
 * Page/layout factories may attach a `__lifecycle` record (`{ mounts, cleanups }`)
 * built from `onMount`/`onCleanup`. After insertion we run the `onMount` callbacks,
 * collecting any returned disposer into `cleanups` so a caller (e.g. the router)
 * can tear the page down on navigation.
 *
 * A factory build runs inside a reactive `scope`, and the scope's disposer joins
 * the cleanups: teardown (router navigation) stops every binding effect the page
 * created, so a replaced page's subscriptions don't outlive it.
 */
export function mount(view, target) {
  const node = typeof view === "function" ? buildScopedView(view) : view;
  target.appendChild(node);
  runMount(node);
  return node;
}

/** Run a node's `onMount` callbacks, collecting returned disposers as cleanups. */
export function runMount(node) {
  const lc = node && node.__lifecycle;
  if (!lc) return;
  for (const cb of lc.mounts) {
    try {
      const owned = ownedScope(cb);
      lc.cleanups.push(owned.dispose);
      const disposer = owned.result;
      if (typeof disposer === "function") lc.cleanups.push(disposer);
    } catch (e) {
      reportError(e, { phase: "mount" });
    }
  }
  lc.mounts = [];
}

/** Run a node's collected `onCleanup`/disposer teardown (idempotent). */
export function runCleanup(node) {
  const lc = node && node.__lifecycle;
  if (!lc) return;
  for (const cb of lc.cleanups) {
    try {
      cb();
    } catch (e) {
      console.error(e);
    }
  }
  lc.cleanups = [];
}

/**
 * The nodes a route view occupies in the document: the element itself, or the nodes a
 * fragment root held (see {@link buildScopedView}). A bracketed one (`buildLayer` in
 * router.js) is read from the document, so nodes that came or went since it was built are
 * counted right.
 */
export function viewNodes(node) {
  if (!node) return [];
  if (node.nodeType !== 11) return [node];
  const [start, end] = node.__afwRange ?? [];
  if (!start?.parentNode || start.parentNode !== end.parentNode) return node.__afwNodes ?? [];
  const nodes = [];
  for (let n = start; n; n = n === end ? null : n.nextSibling) nodes.push(n);
  return nodes;
}

/**
 * The node to insert for a page's or layout's `children`, each time it is shown. A fragment
 * is empty once inserted, so it is refilled with the nodes it held. While hydrating,
 * `children` is the thunk that claims the view (see {@link slotThunk}): it answers with the
 * view it claimed.
 */
export function slotView(children) {
  const view = typeof children === "function" ? children.view : children;
  if (view?.nodeType !== 11) return view ?? document.createDocumentFragment();
  if (view.firstChild) return view;
  const frag = document.createDocumentFragment();
  for (const n of viewNodes(view)) frag.appendChild(n);
  return frag;
}

/** A layout's `children` while hydrating: `claim(cursor)` adopts the view inside it, which
 * is kept so the layout can take it out and put it back. */
export function slotThunk(claim) {
  const thunk = (cur) => {
    const first = cur.node;
    const parent = first?.parentNode;
    thunk.view = claim(cur);
    bracketAdopted(thunk.view, first, cur, parent);
    return thunk.view;
  };
  return thunk;
}

/** Bracket an adopted fragment view, whose nodes sit in `parent` from `first` up to the
 * cursor, so it can be found again: the fragment itself is empty. */
export function bracketAdopted(view, first, cur, parent) {
  if (view?.nodeType !== 11 || view.__afwRange || !parent || cur.node === first) return;
  const range = [document.createComment(""), document.createComment("")];
  parent.insertBefore(range[0], first);
  parent.insertBefore(range[1], cur.node);
  view.__afwRange = range;
}
