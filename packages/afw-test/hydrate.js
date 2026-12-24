// Server-render a component or page, then let the browser half adopt that HTML, as a first
// page load does. Needs modules compiled with the plugin's `target: "test"`, which holds
// both halves. An entry of its own: other tests don't load the server renderer.

import {
  HiddenContent, __setResourceServer, beginHydration, buildScopedView, cursor, endHydration, runBuild, runCleanup, runMount, slotThunk,
} from '@opentf/afw/runtime';
import { collectRenderFailures, hasServerRenderer, ssgComponent } from '@opentf/afw/server';

import { assignProps, track } from './mounted.js';

const NEEDS_TARGET = 'compile the tests with the AFW plugin option `target: "test"` (and an @opentf/afw-compiler that has it)';

/**
 * Render on the server, adopt in the browser. `target` is a component, or a page's module
 * (`import * as page from "./page.jsx"`); `layouts` are layout modules, outermost first.
 * Throws when the server render fails or the browser could not adopt its HTML.
 */
export function hydrate(target, props = {}, { layouts = [] } = {}) {
  if (typeof document === 'undefined') {
    throw new Error('hydrate() needs a DOM: run esdev test with --dom (or --browser), or set a Vitest DOM environment');
  }
  const Component = isElementClass(target) ? target : isElementClass(target?.default) ? target.default : null;
  const views = Component ? [] : [...layouts, target];
  if (Component && layouts.length) throw new Error('hydrate(): `layouts` wrap a page, not a component');
  if (Component && !hasServerRenderer(Component.tag)) {
    throw new Error(`hydrate(): <${Component.tag}> has no server renderer; ${NEEDS_TARGET}`);
  }
  for (const view of views) checkView(view);

  const serverHTML = renderOnServer(() => {
    if (Component) return ssgComponent(Component.tag, props);
    return views.reduceRight((children, view) => view.__afwServerRender(children === null ? props : { ...props, children }), null);
  });

  const container = document.createElement('div');
  // Parses the declarative shadow roots of <Pending> and lazy components, as a page load does.
  if (container.setHTMLUnsafe) container.setHTMLUnsafe(serverHTML);
  else container.innerHTML = serverHTML;
  // Rendering defined the elements, so construct them all before any connects: a parent
  // then sets its children's props before they adopt.
  customElements.upgrade(container);
  const host = Component ? container.firstElementChild : null;

  const problems = [];
  const onProblem = ({ detail }) => {
    if (detail.context?.phase === 'hydrate' || detail.context?.phase === 'hydration') problems.push(detail.error);
  };
  const nodes = [];
  const dispose = () => { for (const node of nodes) runCleanup(node); };
  window.addEventListener('afw:error', onProblem);
  beginHydration();
  try {
    if (host) {
      assignProps(host, props);
      document.body.appendChild(container);
    } else {
      connect(container, () => adopt(views, props, container, nodes));
      if (nodes.length < views.length) throw new HiddenContent('a layout starts without its page');
    }
    for (const node of nodes) runMount(node);
  } catch (error) {
    // Content that starts hidden is not in the HTML: the browser builds the page, as the
    // router does.
    if (error instanceof HiddenContent) build(views, props, container, nodes);
    else problems.push(error);
  } finally {
    endHydration();
    window.removeEventListener('afw:error', onProblem);
  }
  const result = track(container, { host, dispose });
  if (problems.length) {
    result.unmount();
    throw new Error(`hydrate(): the browser could not adopt the server's HTML: ${problems[0]?.message ?? problems[0]}\n\n${serverHTML}`, { cause: problems[0] });
  }
  return { ...result, serverHTML };
}

function isElementClass(value) {
  return typeof value === 'function' && value.prototype instanceof HTMLElement;
}

function checkView(view) {
  if (typeof view === 'function') {
    throw new Error('hydrate(): pass a page or layout as its module: import * as page from "./page.jsx"');
  }
  if (typeof view?.default !== 'function') throw new Error('hydrate(): expected a component, or a page module');
  if (typeof view.__afwServerRender !== 'function') throw new Error(`hydrate(): the page has no server renderer; ${NEEDS_TARGET}`);
  if (typeof view.hydrateAt !== 'function') {
    throw new Error("hydrate(): the browser cannot adopt this page, so it would be rebuilt on load; see the compiler's warning for its file");
  }
}

function renderOnServer(render) {
  __setResourceServer(true);
  let out;
  try {
    out = collectRenderFailures(render);
  } catch (error) {
    out = { failures: [{ component: 'the page', error }] };
  } finally {
    __setResourceServer(null);
  }
  const [failure] = out.failures;
  if (failure) {
    throw new Error(`hydrate(): ${failure.component} failed to render on the server: ${failure.error?.message ?? failure.error}`, { cause: failure.error });
  }
  return out.html;
}

/**
 * Adopt a page before connecting it, so its components see the props and context values it
 * sets. Elements the page built meanwhile are not the server's: they connect as builds.
 */
function connect(container, adoptPage) {
  const served = new WeakSet(container.querySelectorAll('*'));
  adoptPage();
  const built = [...container.querySelectorAll('*')]
    .filter((el) => !served.has(el) && (el.parentNode === container || served.has(el.parentNode)))
    .map((el) => {
      const place = document.createComment('');
      el.replaceWith(place);
      return [place, el];
    });
  document.body.appendChild(container);
  runBuild(() => { for (const [place, el] of built) place.replaceWith(el); });
}

/** Build a page the browser cannot adopt, in its layouts, in place of the server's HTML. */
function build(views, props, container, nodes) {
  for (const node of nodes.splice(0)) runCleanup(node);
  runBuild(() => {
    const root = views.reduceRight((children, view) => {
      const node = buildScopedView(() => view.default(children ? { ...props, children } : props));
      nodes.push(node);
      return node;
    }, null);
    container.replaceChildren(root);
    if (!container.isConnected) document.body.appendChild(container);
  });
  for (const node of nodes) runMount(node);
}

/** Thread one cursor through the layouts down to the page, as the router does. */
function adopt(views, props, container, nodes) {
  const claim = views.reduceRight((children, view) => (cur) => {
    const node = buildScopedView(() => view.hydrateAt(cur, children ? { ...props, children: slotThunk(children) } : props));
    nodes.push(node);
    return node;
  }, null);
  claim(cursor(container));
}
