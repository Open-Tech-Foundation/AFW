import { getQueriesForElement, queries } from '@testing-library/dom';

import { setProp } from '@opentf/afw/runtime';
import { batch } from '@opentf/afw/signals';

// What `render()` and `hydrate()` mounted: one list, so `cleanup()` ends both.
const mountedComponents = new Map();

/**
 * Set `props` on a component's element as its parent's JSX would: one it does not declare
 * reaches its `...rest`. Functions and objects stay properties, for a hand-written element.
 */
export function assignProps(host, props) {
  for (const [name, value] of Object.entries(props)) {
    if (value !== null && (typeof value === 'object' || typeof value === 'function') && !(name in host)) host[name] = value;
    else setProp(host, name, value);
  }
}

/** The result object for a view mounted in `container`; `host` is a component's element. */
export function track(container, { host, dispose }) {
  const unmount = () => {
    if (!mountedComponents.has(container)) return;
    mountedComponents.delete(container);
    try { dispose(); } finally { container.remove(); }
  };
  const rerender = (next = {}) => {
    if (!mountedComponents.has(container)) throw new Error('rerender(): the component is unmounted');
    if (!host) {
      throw new Error('rerender(): a page or layout reads its props once, when it mounts; unmount() it and mount it again with the new props');
    }
    // One update, as a parent's would be: nothing sees half of the new props.
    batch(() => assignProps(host, next));
  };
  mountedComponents.set(container, unmount);
  return { container, unmount, rerender, ...getQueriesForElement(container, queries) };
}

export function unmountAll() {
  for (const unmount of [...mountedComponents.values()]) unmount();
}
