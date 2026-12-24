// `...rest` follows the parent, like a named prop does.
import { afterEach, beforeEach, describe, expect, test } from 'runtime:test';
import { cleanup, render } from '@opentf/afw-test';
import RestDemo, { Btn } from './fixtures/RestDemo.jsx';

const $ = (selector) => document.querySelector(selector);
const click = (id) => $(id).click();
let log;

describe('...rest after a change', () => {
  beforeEach(() => { log = []; render(RestDemo, { log }); });
  afterEach(() => cleanup());

  test('every kind of value arrives, on the element and not on the host', () => {
    const one = $('#one');
    expect(one.localName).toBe('button');
    expect([one.title, one.getAttribute('aria-label'), one.className, one.style.color, one.dataset.k, one.disabled, one.getAttribute('aria-pressed')])
      .toEqual(['title 1', 'aria 1', 'btn c1', 'blue', '1', false, 'false']);
    click('#next');
    expect($('#one')).toBe(one);
    expect([one.title, one.getAttribute('aria-label'), one.className, one.style.color, one.dataset.k, one.disabled, one.getAttribute('aria-pressed')])
      .toEqual(['title 2', 'aria 2', 'btn c2', 'red', '2', true, 'true']);
    const host = one.parentElement;
    expect(host.getAttributeNames()).toEqual(['class']);
    expect(host.classList.length).toBe(1); // its own styling hook
  });

  test('a value read as `rest.title`, in text and in a condition', () => {
    const one = $('#one');
    click('#next');
    expect([one.querySelector('i').textContent, !!one.querySelector('b')]).toEqual(['title 2', true]);
    click('#toggle');
    expect([one.hasAttribute('title'), one.querySelector('i').textContent, !!one.querySelector('u')]).toEqual([false, '', true]);
    click('#toggle');
    expect([one.title, !!one.querySelector('b')]).toEqual(['title 2', true]);
  });

  test('attributes keep their written order', () => {
    const one = $('#one');
    const seen = () => [one.getAttribute('type'), one.dataset.tone, one.dataset.last, one.dataset.label];
    expect(seen()).toEqual(['submit', 'mine', 'last-t1', 'l-x1']);
    click('#next'); // the component's own values change: rest still wins over those before it
    expect(seen()).toEqual(['submit', 'mine', 'last-t2', 'l-x2']);
    click('#toggle'); // rest has them no more: the component's own show again
    expect(seen()).toEqual(['button', 't2', 'last-t2', 'l-x2']);
    click('#next');
    expect(seen()).toEqual(['button', 't3', 'last-t3', 'l-x3']);
    click('#toggle');
    expect(seen()).toEqual(['submit', 'mine', 'last-t3', 'l-x3']);
  });

  test('through a component that passes its rest on', () => {
    click('#next');
    const two = $('#two');
    expect([two.localName, two.title, two.dataset.k, two.dataset.last]).toEqual(['button', 'deep 2', '2', 'last-wrapped']);
  });

  test('typed text stays when another prop changes', () => {
    const entry = $('#entry');
    expect([entry.value, entry.placeholder, entry.dataset.role, entry.required]).toEqual(['start', 'hint 1', 'textbox', false]);
    entry.value = 'typed';
    click('#next');
    expect([entry.value, entry.placeholder, entry.dataset.role, entry.required]).toEqual(['typed', 'hint 2', 'searchbox', true]);
  });

  test('a select follows its value', () => {
    expect($('#pick').value).toBe('a');
    click('#next');
    expect($('#pick').value).toBe('b');
  });

  test('a spread of any object: later attributes win, and dropped keys go', () => {
    const p = $('p');
    expect([p.title, p.className, p.lang, p.dataset.x]).toEqual(['a1', 'field', 'ta', '1']);
    click('#attrs');
    expect([p.title, p.className, p.hasAttribute('lang'), p.dataset.x]).toEqual(['a2', 'field', false, '1']);
    click('#bare');
    expect([p.title, p.className]).toEqual(['base', 'field']);
  });

  test('an effect runs again only for the value it reads', () => {
    expect(log).toEqual(['note', 'mount']);
    click('#next');
    expect($('#mounted').dataset.k).toBe('2');
    expect(log).toEqual(['note', 'mount']); // `data-k` changed, `role` did not
    click('#here');
    expect($('#mounted')).toBe(null);
  });
});

describe('...rest on a host', () => {
  afterEach(() => cleanup());

  test('rerender() passes undeclared props too', () => {
    const { container, rerender } = render(Btn, { tone: 'a', title: 'one', 'data-k': 1 });
    const button = container.querySelector('button');
    rerender({ title: 'two', tone: 'b', 'data-k': 2 });
    expect([button.title, button.dataset.k, button.dataset.tone]).toEqual(['two', '2', 'b']);
    expect(button.parentElement.hasAttribute('title')).toBe(false);
  });

  test('taken out and put back later, it has its attributes', async () => {
    const { container } = render(Btn, { tone: 'a', title: 'kept', name: 'n' });
    const host = container.querySelector('button').parentElement;
    host.remove();
    await new Promise((resolve) => setTimeout(resolve, 20));
    container.append(host);
    const button = container.querySelector('button');
    expect([button.title, button.name]).toEqual(['kept', 'n']);
  });

  test('an absent value is no attribute', () => {
    const { container } = render(Btn, { tone: 'a', title: undefined, id: null });
    expect(container.querySelector('button').getAttributeNames().sort()).toEqual(['class', 'data-label', 'data-last', 'data-tone', 'type']);
  });
});
