import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolvePostAuthDestination } from '../auth/utils/authRedirect.ts';

const asset = path => readFileSync(new URL('../../public' + path, import.meta.url));
const manifest = JSON.parse(asset('/manifest.webmanifest'));

test('one standalone app starts at the session-aware launch route', () => {
  assert.equal(manifest.id, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.start_url, '/launch');
  assert.equal(manifest.display, 'standalone');
  for (const [role, url] of [[null, '/'], ['user', '/'], ['merchant', '/merchant/dashboard'],
    ['courier', '/driver'], ['admin', '/admin']]) {
    assert.equal(resolvePostAuthDestination(role), url);
  }
});

test('declared install and Apple icon dimensions match the PNG files', () => {
  for (const icon of [...manifest.icons, { src: '/icons/apple-touch-icon.png', sizes: '180x180' }]) {
    const png = asset(icon.src);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(icon.sizes, png.readUInt32BE(16) + 'x' + png.readUInt32BE(20));
  }
});
