import test from 'node:test';
import assert from 'node:assert/strict';
import { activateWaitingWorker, fetchVersion } from './appUpdate.ts';

test('requests an uncached version and rejects offline or malformed responses', async t => {
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/app-version');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'omit');
    return Response.json({ version: 'release-a' });
  });
  assert.equal(await fetchVersion(), 'release-a');
  request.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(fetchVersion());
  request.mock.mockImplementation(async () => Response.error());
  await assert.rejects(fetchVersion());
});

test('a frontend-only update does not require a worker change', async () => {
  await activateWaitingWorker(null);
});

test('activation waits for the selected worker and fails if superseded', async () => {
  for (const state of ['activated', 'redundant']) {
    const worker = new EventTarget();
    worker.state = 'installed';
    worker.postMessage = message => assert.deepEqual(message, { type: 'SKIP_WAITING' });
    const pending = activateWaitingWorker(worker);
    worker.state = state;
    worker.dispatchEvent(new Event('statechange'));
    if (state === 'activated') await pending;
    else await assert.rejects(pending);
  }
});
