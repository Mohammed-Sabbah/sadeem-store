import assert from 'node:assert/strict';
import test from 'node:test';
import { copyInstallUrl, installMode, isPublicInstallPage, publicInstallUrl } from './install.ts';

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const safari = iphone + ' Version/18.0 Mobile/15E148 Safari/604.1';
for (const [ua, expected] of [
  [safari, 'safari'],
  [iphone + ' CriOS/130.0 Mobile/15E148 Safari/604.1', 'ios'],
  [iphone + ' Instagram 350', 'embedded-ios'],
  [iphone + ' [FBAN/FBIOS;FBAV/400]', 'embedded-ios'],
  [iphone + ' Telegram', 'embedded-ios'],
  ['Android Chrome/130 Mobile Safari/537.36', 'android'],
  ['Android; wv) Chrome/130', 'embedded-android'],
  ['Android [FB_IAB/Messenger]', 'embedded-android'],
  ['Android TikTok', 'embedded-android'],
  ['WhatsApp/2', 'embedded'],
  ['Unknown', 'browser'],
]) {
  test(`${ua} → ${expected}`, () => assert.equal(installMode({ userAgent: ua }, false), expected));
}

test('desktop-like iPadOS and both standalone signals', () => {
  const ipad = { userAgent: 'Macintosh Version/18.0 Safari/605', platform: 'MacIntel', maxTouchPoints: 5 };
  assert.equal(installMode(ipad, false), 'safari');
  assert.equal(installMode({ ...ipad, maxTouchPoints: 0 }, false), 'browser');
  assert.equal(installMode(ipad, true), 'installed');
  assert.equal(installMode({ ...ipad, standalone: true }, false), 'installed');
});

const origin = 'https://shop.example';
const id = '1234567890abcdef12345678';
const share = path => publicInstallUrl(new URL(path, origin), origin);

test('guest product and restaurant links keep catalog IDs, campaigns and section anchors', () => {
  for (const path of ['/', '/product/' + id, '/store/' + id, '/explore']) {
    assert.ok(isPublicInstallPage(path));
    assert.equal(share(path + '?utm_campaign=summer-26&token=secret'), origin + path + '?utm_campaign=summer-26');
  }
  const restaurant = '/store/' + id + '#store-section-' + id;
  assert.equal(share(restaurant), origin + restaurant);
});

test('only allowlisted filters and safe fragments reach the configured origin', () => {
  const filters = '/explore?tab=stores&type=restaurant&category=food&deals=1&q=pizza';
  assert.equal(share('https://other.example' + filters + '&otp=123&paymentId=x&redirect=x#token=y'), origin + filters);
  assert.equal(share('/?utm_source=https%3A%2F%2Fother.example&password=x#main-content'), origin + '/#main-content');
});

test('private, transactional and unknown routes have no header entry and share only home', () => {
  for (const path of ['/account', '/checkout', '/order-success', '/tracking', '/orders/' + id,
    '/auth/verify-phone', '/payment/callback', '/store/invalid', '/unknown']) {
    assert.equal(isPublicInstallPage(path), false);
    assert.equal(share(path + '?utm_medium=email'), origin + '/');
  }
});

test('clipboard success, permission rejection and missing API', async t => {
  const clipboard = { writeText: t.mock.fn(async () => {}) };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
  t.after(() => { delete navigator.clipboard; });
  assert.equal(await copyInstallUrl(origin), 'copied');
  assert.deepEqual(clipboard.writeText.mock.calls[0].arguments, [origin]);
  clipboard.writeText = async () => { throw new Error('denied'); };
  assert.equal(await copyInstallUrl(origin), 'manual');
  delete navigator.clipboard;
  assert.equal(await copyInstallUrl(origin), 'manual');
});
