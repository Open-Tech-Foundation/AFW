import { expect, test } from 'runtime:test';
import {
  cleanup, fireEvent, render, screen, userEvent, waitFor, waitForElementToBeRemoved, within,
} from '../index.js';
import Panel from './fixtures/Panel.jsx';
import Icons, { Moon, Star } from './fixtures/Values.jsx';
import Counter from './fixtures/Counter.jsx';
import Cleanups from './fixtures/Cleanups.jsx';
import { onError } from '@opentf/afw';
test('renders a compiled component with initial props and drives a click', async () => {
  const { getByRole } = render(Counter, { initial: 2 });
  const button = getByRole('button', { name: 'Count: 2' });
  await userEvent.click(button);
  expect(button.textContent).toBe('Count: 3');
});

test('unmount disposes component lifecycle once', async () => {
  let disposed = 0;
  const { container, unmount } = render(Counter, { onDispose: () => disposed++ });
  unmount(); unmount(); cleanup();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(container.isConnected).toBe(false);
  expect(disposed).toBe(1);
});

test('a cleanup that throws is reported, and the element can be mounted again', async () => {
  const ran = [], errors = [];
  const off = onError((error, context) => errors.push([error.message, context.phase, context.component]));
  const { container, getByRole } = render(Cleanups, { ran });
  const host = getByRole('button').parentElement;
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  host.remove();
  await settle();
  expect(ran).toEqual(['first', 'last']);
  expect(errors).toEqual([['cleanup failed', 'cleanup', 'Cleanups']]);
  expect(host.childNodes.length).toBe(0);
  container.append(host);
  await userEvent.click(getByRole('button', { name: 'Count: 0' }));
  expect(getByRole('button').textContent).toBe('Count: 1');
  off();
  cleanup();
  await settle();
});

test('mounts factory pages with props and runs their mount and cleanup lifecycle', async () => {
  const { default: Page } = await import('./fixtures/page.jsx');
  let started = 0, disposed = 0;
  const { getByRole, unmount } = render(Page, { name: 'Ada', onStart: () => started++, onDispose: () => disposed++ });
  expect(getByRole('heading').textContent).toBe('Hello Ada');
  expect(started).toBe(1);
  unmount(); cleanup();
  expect(disposed).toBe(1);
});

test('invalid component input leaves no container behind', () => {
  const before = document.body.childElementCount;
  expect(() => render({})).toThrow('invalid component');
  expect(document.body.childElementCount).toBe(before);
});


test('rerender sets new props in one update and keeps component state', async () => {
  const seen = [];
  const { rerender, getByRole, unmount } = render(Panel, { first: 'Ada', last: 'Lovelace', log: (v) => seen.push(v) });
  await userEvent.click(getByRole('button', { name: 'Open' }));
  rerender({ first: 'Grace', last: 'Hopper' });
  expect(getByRole('heading').textContent).toBe('Grace Hopper');
  expect(getByRole('button').textContent).toBe('Close'); // its own state
  expect(seen).toEqual(['Ada Lovelace', 'Grace Hopper']); // never "Grace Lovelace"
  rerender({ last: 'Kelly' }); // `first` keeps its value
  expect(getByRole('heading').textContent).toBe('Grace Kelly');
  unmount();
  expect(() => rerender({ last: 'x' })).toThrow('unmounted');
});

test('rerender refuses a page, which reads its props once', async () => {
  const { default: Page } = await import('./fixtures/page.jsx');
  const { rerender } = render(Page, { name: 'Ada', onStart() {}, onDispose() {} });
  expect(() => rerender({ name: 'Grace' })).toThrow('reads its props once');
  cleanup();
});

test('Testing Library helpers are exported', async () => {
  const { container, rerender } = render(Panel, { first: 'Ada', last: 'L', log() {} });
  expect(within(container).getByRole('heading')).toBe(screen.getByRole('heading'));
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  setTimeout(() => rerender({ last: 'Byron' }), 5);
  await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Ada Byron'));
  setTimeout(cleanup, 5);
  await waitForElementToBeRemoved(() => screen.queryByRole('heading'));
});

test('a component used as a value in its own module renders and can be exported', () => {
  const { container } = render(Icons, { kind: 'star' });
  expect(container.textContent).toBe('starmoon');
  expect(render(Star).container.textContent).toBe('star');
  expect(render(Moon).container.textContent).toBe('moon');
  cleanup();
});
