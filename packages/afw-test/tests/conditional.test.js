// A `? :` / `&&` region in a compiled component keeps its branch while the condition's
// result holds: adding an item does not rebuild the list (typed text survives), and
// replacing the object an `&&` tests keeps the child component's state.
import { expect, test } from 'runtime:test';
import { cleanup, render, userEvent } from '../index.js';
import Conditional from './fixtures/Conditional.jsx';
import Guard from './fixtures/Guard.jsx';
import Icons from './fixtures/Icons.jsx';
import Star from './fixtures/Star.jsx';

const click = (view, name) => userEvent.click(view.getByRole('button', { name }));

test('adding an item keeps the list and the text typed into its rows', async () => {
  const { container, getByRole } = render(Conditional);
  const ul = container.querySelector('ul');
  await userEvent.type(getByRole('textbox', { name: 'edit a' }), 'draft');
  await userEvent.click(getByRole('button', { name: 'Add' }));
  expect(container.querySelector('ul')).toBe(ul);
  expect(container.querySelectorAll('li').length).toBe(3);
  expect(getByRole('textbox', { name: 'edit a' }).value).toBe('draft');
  await userEvent.click(getByRole('button', { name: 'Clear' }));
  expect(container.querySelector('p').textContent).toBe('Empty');
  cleanup();
});

test('a child keeps its state while the && condition stays truthy', async () => {
  const { container, getByRole, queryByRole } = render(Conditional);
  await userEvent.click(getByRole('button', { name: 'Profile Ada' }));
  await userEvent.click(getByRole('button', { name: 'Bump' }));
  expect(getByRole('button', { name: 'Profile Ada' }).getAttribute('aria-expanded')).toBe('true');
  expect(container.querySelector('.body').textContent).toBe('v2');
  await userEvent.click(getByRole('button', { name: 'Sign out' }));
  expect(queryByRole('button', { name: 'Profile Ada' })).toBe(null);
  cleanup();
});

test('a nested condition is read only when its branch is reached', async () => {
  const view = render(Guard, { log: (v) => v });
  const section = view.container.querySelector('section');
  expect(section.textContent).toBe('loading'); // `rows` is null: `rows.length` must not run
  await click(view, 'load');
  expect(section.textContent).toBe('1');
  await click(view, 'unload');
  expect(section.textContent).toBe('loading');
  cleanup();
});

test('losing a condition disposes the branch before its bindings read the lost value', async () => {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args.join(' '));
  try {
    const view = render(Guard, { log: (v) => v });
    await click(view, 'n'); // re-runs the condition with the same result, keeping the branch
    await click(view, 'logout');
    expect(view.container.querySelector('header').textContent).toBe('');
  } finally {
    console.error = original;
  }
  expect(errors).toEqual([]);
  cleanup();
});

test('a region and a list nested in a branch stop updating once it is swapped out', async () => {
  const seen = [];
  const view = render(Guard, { log: (v) => { seen.push(v); return v; } });
  await click(view, 'show');
  seen.length = 0;
  await click(view, 'tick');
  expect(seen).toEqual([]);
  cleanup();
});

test('a plain local that holds a component renders it', () => {
  const { container } = render(Icons, { items: [{ id: 1, icon: Star }] });
  expect(container.querySelectorAll('s').length).toBe(2);
  cleanup();
});
