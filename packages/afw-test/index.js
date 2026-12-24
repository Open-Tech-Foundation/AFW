import {
  fireEvent, screen, waitFor, waitForElementToBeRemoved, within,
} from '@testing-library/dom';
import userEvent from '@testing-library/user-event';

import { mount, runCleanup } from '@opentf/afw/runtime';

import { assignProps, track, unmountAll } from './mounted.js';

/** Mount a registered component, page factory, or tag and bind DOM queries to it. */
export function render(Component, props = {}) {
  if (typeof document === 'undefined') {
    throw new Error('render() needs a DOM: run esdev test with --dom (or --browser), or set a Vitest DOM environment');
  }
  const container = document.createElement('div');
  let dispose = () => {};
  let host = null;
  try {
    if (typeof Component === 'string' ||
        (typeof Component === 'function' && Component.prototype instanceof HTMLElement)) {
      const tag = typeof Component === 'string' ? Component : Component.tag;
      if (!tag) throw new Error('render(): custom element must expose its registered .tag');
      const element = document.createElement(tag);
      assignProps(element, props);
      host = element;
      container.appendChild(element);
      document.body.appendChild(container);
    } else if (typeof Component === 'function') {
      // Factory pages need the same reactive scope and lifecycle as app mounting.
      document.body.appendChild(container);
      let element;
      mount(() => {
        element = Component(props);
        if (!(element instanceof Node)) throw new Error('render(): component function must return a DOM node');
        return element;
      }, container);
      dispose = () => runCleanup(element);
    } else {
      throw new Error('render(): invalid component type');
    }
  } catch (error) {
    container.remove();
    throw error;
  }
  return track(container, { host, dispose });
}

export { fireEvent, screen, userEvent, waitFor, waitForElementToBeRemoved, within };

/**
 * Cleans up all mounted components. Automatically called after each test if supported.
 */
export function cleanup() {
  unmountAll();
}
