// What a component starts must stop when the page removes it: a condition that turns false,
// or an item dropped from a list. In a real browser, where custom elements disconnect for
// real, and without unmounting the whole tree.
import { expect, test } from 'runtime:test';
import { render } from '@opentf/afw-test';
import CleanupDemo from './fixtures/CleanupDemo.jsx';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const live = () => [...window.__live].sort().join();

test('effects, mounts and cleanups stop when a condition or a list removes the component', async () => {
  window.__live = new Set();
  window.__cleaned = [];
  const { getByTestId, container, unmount } = render(CleanupDemo);
  await tick();
  expect(live()).toBe('effect a,effect b,effect c,effect nested,mount a,mount b,mount c,mount nested');

  getByTestId('toggle').click();
  await tick();
  expect(live()).toBe('effect a,effect b,effect c,mount a,mount b,mount c');
  expect(window.__cleaned.join()).toBe('nested');

  // Repeating it leaves nothing behind.
  for (let i = 0; i < 10; i++) {
    getByTestId('toggle').click();
    await tick();
  }
  expect(live()).toBe('effect a,effect b,effect c,mount a,mount b,mount c');
  expect(window.__cleaned.length).toBe(6);

  // A dropped item stops; one that only moves keeps running.
  window.__cleaned = [];
  getByTestId('drop').click();
  await tick();
  expect([...container.querySelectorAll('.timer')].map((el) => el.textContent).join()).toBe('c,a');
  expect(live()).toBe('effect a,effect c,mount a,mount c');
  expect(window.__cleaned.join()).toBe('b');

  unmount();
  await tick();
  expect(live()).toBe('');
});
