import assert from 'node:assert/strict';
import test from 'node:test';
import { homeSettled, schedulePwaStartup } from './startup.ts';

function setup(t, pathname = '/') {
  const timers = new Map();
  let calls = 0;
  const win = Object.assign(new EventTarget(), {
    location: { pathname },
    setTimeout(fn, ms) { timers.set(ms, fn); return ms; },
    clearTimeout(id) { timers.delete(id); },
    requestIdleCallback(fn, options) { timers.set(options.timeout, fn); return options.timeout; },
    cancelIdleCallback(id) { timers.delete(id); },
  });
  globalThis.window = win;
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const cancel = schedulePwaStartup(() => { calls++; });
  return { timers, cancel, calls: () => calls, settle: () => win.dispatchEvent(new Event(homeSettled)) };
}

test('home waits for the catalog and an idle slot, then starts exactly once', t => {
  const run = setup(t);
  const deadline = run.timers.get(4000);
  assert.equal(run.calls(), 0);
  run.settle();
  assert.equal(run.calls(), 0);
  run.timers.get(750)();
  run.settle();
  deadline();
  assert.equal(run.calls(), 1);
  assert.equal(run.timers.size, 0);
});

test('a stalled launch cannot prevent offline installation', t => {
  const run = setup(t, '/launch');
  run.timers.get(4000)();
  run.settle();
  assert.equal(run.calls(), 1);
  assert.equal(run.timers.size, 0);
});

test('browsers without idle callbacks start when the first render settles', t => {
  const run = setup(t);
  delete window.requestIdleCallback;
  run.settle();
  assert.equal(run.calls(), 1);
});

test('leaving the foreground starts early and cancels outstanding idle work', t => {
  const run = setup(t);
  run.settle();
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(run.calls(), 1);
  assert.equal(run.timers.size, 0);
});

test('unmount cancels pending startup and listeners', t => {
  const run = setup(t);
  run.settle();
  run.cancel();
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(run.calls(), 0);
  assert.equal(run.timers.size, 0);
});

for (const path of ['/driver', '/merchant/dashboard', '/account', '/offline-view']) {
  test('immediate registration on ' + path, t => {
    const run = setup(t, path);
    assert.equal(run.calls(), 1);
    assert.equal(run.timers.size, 0);
  });
}
