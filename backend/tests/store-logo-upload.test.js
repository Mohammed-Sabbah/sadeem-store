const test = require('node:test');
const assert = require('node:assert/strict');
const router = require('../routes/storeRoutes');
const { uploadStoreLogo } = require('../controllers/storeController');

const fakeRes = () => ({
  status(code) { this.code = code; return this; },
  json(body) { this.body = body; return this; },
});

test('seller logo upload route is registered before the admin-only section', () => {
  const layers = router.stack.filter((layer) => layer.route);
  const logoIndex = layers.findIndex((layer) => layer.route.path === '/me/logo' && layer.route.methods.post);
  const payoutIndex = layers.findIndex((layer) => layer.route.path === '/:id/payouts');
  assert.notEqual(logoIndex, -1);
  assert.ok(logoIndex < payoutIndex);
});

test('uploadStoreLogo returns the uploaded url and rejects missing images', async () => {
  const okRes = fakeRes();
  await uploadStoreLogo({ uploadedImages: ['https://cdn.example/store-logos/logo.png'] }, okRes, () => {});
  assert.equal(okRes.code, 200);
  assert.deepEqual(okRes.body, { logo: 'https://cdn.example/store-logos/logo.png' });

  const missingRes = fakeRes();
  await uploadStoreLogo({}, missingRes, () => {});
  assert.equal(missingRes.code, 400);
  assert.equal(missingRes.body.status, 'fail');
});
