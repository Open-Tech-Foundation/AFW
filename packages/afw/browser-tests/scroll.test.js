// Scroll restoration and view transitions with the real router, history and layout.
// One app is mounted for the whole file (mountApp wires popstate once per mount).
import { expect, test } from 'runtime:test';
import { mountApp, navigate } from '@opentf/afw';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await tick(20);
  }
  return check();
}

const block = (id, height) => () => {
  const el = document.createElement('section');
  el.id = id;
  el.style.height = `${height}px`;
  el.textContent = id;
  return el;
};
// A page whose content arrives later, as with loader data or a resource.
// Short until the test calls `grow`: on a timer, a busy machine could grow it too early.
let grow;
const growing = () => {
  const el = document.createElement('section');
  el.id = 'grow';
  el.style.height = '100px';
  grow = () => (el.style.height = '6000px');
  return el;
};

const app = document.createElement('div');
document.body.appendChild(app);
const startedAt = location.pathname + location.search;
let transitions = 0;
const realStart = document.startViewTransition?.bind(document);
if (realStart) document.startViewTransition = (cb) => (transitions++, realStart(cb));
history.replaceState({}, '', '/');
await mountApp({
  target: app,
  viewTransitions: true,
  pages: {
    '/t/app/page.jsx': { default: block('home', 200) },
    '/t/app/long/page.jsx': { default: block('long', 6000) },
    '/t/app/other/page.jsx': { default: block('other', 6000) },
    '/t/app/grow/page.jsx': { default: growing },
  },
});

async function back() {
  history.back();
  await tick(50);
}

/** Go back and wait until the router has asked for `y` on the page `id`, however busy the machine. */
async function backAndRestore(id, y) {
  const scrollTo = window.scrollTo;
  let asked = false;
  window.scrollTo = (left, top) => {
    asked ||= top === y && !!document.getElementById(id);
    scrollTo.call(window, left, top);
  };
  try {
    history.back();
    expect(await until(() => asked)).toBe(true);
  } finally {
    window.scrollTo = scrollTo;
  }
}

test('back restores the scroll position of the page you left', async () => {
  await navigate('/long');
  window.scrollTo(0, 1500);
  await navigate('/other');
  expect(window.scrollY).toBe(0); // a new page starts at the top
  await back();
  expect(await until(() => document.getElementById('long') && Math.abs(window.scrollY - 1500) < 2)).toBe(true);
});

test('forward restores too, and each entry keeps its own position', async () => {
  await navigate('/long');
  window.scrollTo(0, 800);
  await navigate('/other');
  window.scrollTo(0, 2400);
  await back();
  expect(await until(() => document.getElementById('long') && Math.abs(window.scrollY - 800) < 2)).toBe(true);
  history.forward();
  expect(await until(() => document.getElementById('other') && Math.abs(window.scrollY - 2400) < 2)).toBe(true);
});

test('a page that grows after rendering is scrolled once it is tall enough', async () => {
  await navigate('/grow');
  await until(() => document.getElementById('grow'));
  grow();
  window.scrollTo(0, 3000);
  await navigate('/other');
  await backAndRestore('grow', 3000);
  expect(window.scrollY).toBeLessThan(3000); // the page is short again at first
  grow();
  expect(await until(() => Math.abs(window.scrollY - 3000) < 2)).toBe(true);
});

test('user input stops a pending restore', async () => {
  await navigate('/grow');
  await until(() => document.getElementById('grow'));
  grow();
  window.scrollTo(0, 3000);
  await navigate('/other');
  await backAndRestore('grow', 3000);
  window.dispatchEvent(new WheelEvent('wheel', { deltaY: 10 }));
  grow();
  await tick(200);
  expect(window.scrollY).toBeLessThan(3000);
});

test('client navigations run inside a view transition', async () => {
  if (!realStart) return; // browser without the View Transitions API
  const before = transitions;
  await navigate('/long');
  expect(transitions).toBe(before + 1);
  expect(document.getElementById('long')).not.toBe(null);
  history.replaceState({}, '', startedAt);
});
