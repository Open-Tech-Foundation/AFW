// What a failure must not do to a page in a real browser: freeze the bindings that read a
// derived value, or run the error's text as markup.
import { afterEach, expect, test } from 'runtime:test';
import { mountApp, navigate, onError } from '@opentf/afw';
import { render } from '@opentf/afw-test';
import RecoverDemo from './fixtures/RecoverDemo.jsx';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
let stop;
afterEach(() => stop?.());

test('a binding shows the value again after its $derived threw', async () => {
  const phases = [];
  stop = onError((_error, context) => phases.push(context.phase));
  const { getByTestId, unmount } = render(RecoverDemo);
  getByTestId('out').click();
  await tick();
  expect(phases).toEqual(['effect']);
  getByTestId('in').click();
  await tick();
  expect(getByTestId('name').textContent).toBe('BOB');
  unmount();
});

test('an error message holding markup is shown as text and runs nothing', async () => {
  stop = onError(() => {});
  window.__ran = false;
  const target = document.createElement('div');
  document.body.append(target);
  const url = location.href;
  mountApp({
    target,
    pages: {
      '/app/page.jsx': { default: () => document.createElement('p') },
      '/app/report/page.jsx': { default: () => { throw new Error('No report named <img src=x onerror="window.__ran = true">'); } },
    },
  });
  await navigate('/report');
  await tick(200);
  expect(target.querySelector('img')).toBe(null);
  expect(target.textContent).toContain('<img src=x');
  expect(window.__ran).toBe(false);
  target.remove();
  history.replaceState(null, '', url);
});
