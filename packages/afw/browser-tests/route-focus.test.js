// Where the focus goes when a page opens. One app is mounted for the whole file.
import { expect, test } from 'runtime:test';
import { mountApp, navigate } from '@opentf/afw';

const page = (title, extra = '') => () => {
  const el = document.createElement('section');
  el.innerHTML = `<h1 ${extra}>${title}</h1><input aria-label="Name">`;
  return el;
};

const app = document.createElement('div');
document.body.append(app);
const startedAt = location.pathname + location.search;
history.replaceState({}, '', '/');
const field = document.createElement('input'); // as with `autofocus`
document.body.prepend(field);
field.focus();
await mountApp({
  target: app,
  pages: {
    '/t/app/page.jsx': { default: page('Home') },
    '/t/app/about/page.jsx': { default: page('About') },
    '/t/app/own/page.jsx': { default: page('Own', 'tabindex="0"') },
  },
});

test('the first page leaves the focus where it is', () => {
  expect(app.querySelector('h1').textContent).toBe('Home');
  expect(document.activeElement).toBe(field);
  expect(app.querySelector('h1').hasAttribute('tabindex')).toBe(false);
});

test('the next page has it on its heading, without a ring', async () => {
  await navigate('/about');
  const h1 = app.querySelector('h1');
  expect([h1.textContent, document.activeElement === h1, h1.tabIndex]).toEqual(['About', true, -1]);
  // The browser would draw one here, as after a key press.
  expect(h1.matches(':focus-visible')).toBe(true);
  expect(getComputedStyle(h1).outlineStyle).toBe('none');
});

test('a heading that is a Tab stop of its own keeps its ring', async () => {
  await navigate('/own');
  const h1 = app.querySelector('h1');
  expect([document.activeElement === h1, h1.tabIndex]).toEqual([true, 0]);
  expect(getComputedStyle(h1).outlineStyle).not.toBe('none');
  history.replaceState({}, '', startedAt);
});
