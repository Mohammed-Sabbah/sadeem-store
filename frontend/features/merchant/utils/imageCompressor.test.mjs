import test from 'node:test';
import assert from 'node:assert/strict';
import { compressImage } from './imageCompressor.ts';

function mockCanvas(t, width, height, output) {
  const canvas = {
    getContext: () => ({ drawImage: t.mock.fn() }),
    toBlob: t.mock.fn((done) => done(output)),
  };
  globalThis.document = { createElement: () => canvas };
  globalThis.Image = class {
    naturalWidth = width;
    naturalHeight = height;
    async decode() {}
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Image;
  });
  return canvas;
}

const source = new File(['0123456789'], 'item.photo.jpg', { type: 'image/jpeg' });
const webp = new Blob(['small'], { type: 'image/webp' });

test('produces a WebP File for upload at product and logo sizes', async t => {
  const canvas = mockCanvas(t, 1200, 2400, webp);
  const revoke = t.mock.method(URL, 'revokeObjectURL');
  const result = await compressImage(source);
  assert.ok(result instanceof File);
  assert.equal(result.name, 'item.photo.webp');
  assert.equal(result.type, webp.type);
  assert.equal(result.size, webp.size);
  assert.deepEqual([canvas.width, canvas.height], [800, 1600]);
  assert.deepEqual(canvas.toBlob.mock.calls[0].arguments.slice(1), ['image/webp', 0.82]);
  await compressImage(source, 'logo');
  assert.deepEqual([canvas.width, canvas.height], [256, 512]);
  assert.equal(revoke.mock.callCount(), 2);
});

test('leaves unsupported encoding to Sharp and avoids upscaling or recompressing small WebP', async t => {
  const canvas = mockCanvas(t, 120, 80, new Blob(['png'], { type: 'image/png' }));
  assert.equal(await compressImage(source), source);
  assert.deepEqual([canvas.width, canvas.height], [120, 80]);
  const file = new File([webp], 'image.webp', { type: webp.type });
  assert.equal(await compressImage(file), file);
  assert.equal(canvas.toBlob.mock.callCount(), 1);
});
