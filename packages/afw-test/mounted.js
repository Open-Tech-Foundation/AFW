import { getQueriesForElement, queries } from '@testing-library/dom';

import { batch } from '@opentf/afw/signals';

// What `render()` and `hydrate()` mounted: one list, so `cleanup()` ends both.
const mountedComponents = new Map();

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
    batch(() => Object.assign(host, next));
  };
  mountedComponents.set(container, unmount);
  return { container, unmount, rerender, ...getQueriesForElement(container, queries) };
}

export function unmountAll() {
  for (const unmount of [...mountedComponents.values()]) unmount();
}
