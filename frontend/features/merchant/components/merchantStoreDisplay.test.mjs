import test from 'node:test';
import assert from 'node:assert/strict';
import { StoreProfileSchema } from '../schemas/merchant.schemas.ts';
import {
  STORE_LOGO_MAX_BYTES,
  isStoreAddressDirty,
  isStoreInfoDirty,
  normalizedStoreAddress,
  storeCityLabel,
  storeInitial,
  storeRegionLabel,
  suggestedStoreAddress,
  validateAddressAgainstCatalog,
  validateStoreAddress,
  validateStoreInfo,
  validateStoreLogoFile,
} from './merchantStoreDisplay.ts';

test('legacy profiles never invent a pickup pin when coordinates are absent or incomplete', () => {
  for (const coordinates of [undefined, null, { lat: 31.5 }]) {
    const profile = StoreProfileSchema.parse({
      _id: 'store', name: 'Store', categoryId: null, approveStatus: 'approved', status: 'active',
      address: { governorate: 'gaza', city: 'rimal', coordinates },
    });
    const address = normalizedStoreAddress(profile.address);
    assert.equal(address.region, 'gaza');
    assert.equal(address.coordinates, undefined);
  }
});

test('address normalization prefers region and only keeps complete coordinates', () => {
  assert.deepEqual(
    normalizedStoreAddress({ governorate: 'khan_younis', city: 'qarara', detailedAddress: 'شارع x' }),
    { region: 'khan_younis', city: 'qarara', detailedAddress: 'شارع x' },
  );
  assert.deepEqual(
    normalizedStoreAddress({ region: 'gaza', city: 'rimal', detailedAddress: 'عمارة النور', coordinates: { lat: 31.5, lng: 34.4 } }),
    { region: 'gaza', city: 'rimal', detailedAddress: 'عمارة النور', coordinates: { lat: 31.5, lng: 34.4 } },
  );
  assert.equal('coordinates' in normalizedStoreAddress({ region: 'gaza', city: 'rimal', detailedAddress: 'x', coordinates: { lat: 31.5 } }), false);
  assert.deepEqual(normalizedStoreAddress(undefined), { region: '', city: '', detailedAddress: '' });
});

test('region and city labels use Arabic maps with id fallback', () => {
  assert.equal(storeRegionLabel('gaza'), 'مدينة غزة');
  assert.equal(storeCityLabel('rimal'), 'الرمال وتل الهوا');
  assert.equal(storeRegionLabel('unknown-region'), 'unknown-region');
  assert.equal(storeRegionLabel(''), '—');
});

test('store info validation mirrors backend limits', () => {
  assert.equal(validateStoreInfo('', ''), 'أدخل اسم المتجر.');
  assert.match(validateStoreInfo('س', ''), /بين حرفين/);
  assert.equal(validateStoreInfo('متجر سَدِيم', 'وصف'), null);
  assert.match(validateStoreInfo('متجر سَدِيم', 'x'.repeat(3001)), /طويل/);
  assert.equal(isStoreInfoDirty({ name: 'متجر', description: '' }, ' متجر ', ' '), false);
  assert.equal(isStoreInfoDirty({ name: 'متجر', description: '' }, 'متجر آخر', ''), true);
});

test('address validation and dirty checks include coordinates', () => {
  assert.equal(validateStoreAddress({ region: '', city: 'rimal', detailedAddress: 'شارع النور ١٢' }), 'اختر المحافظة.');
  assert.equal(validateStoreAddress({ region: 'gaza', city: '', detailedAddress: 'شارع النور ١٢' }), 'اختر المدينة أو المخيم.');
  assert.match(validateStoreAddress({ region: 'gaza', city: 'rimal', detailedAddress: 'abc' }), /5 أحرف/);
  const current = { region: 'gaza', city: 'rimal', detailedAddress: 'شارع النور', coordinates: { lat: 31.5, lng: 34.4 } };
  assert.match(validateStoreAddress({ ...current, coordinates: undefined }), /نقطة استلام/);
  assert.match(validateStoreAddress({ ...current, coordinates: { lat: 31, lng: 34.4 } }), /نطاق غزة/);
  assert.equal(validateStoreAddress(current), null);
  assert.equal(isStoreAddressDirty(current, { ...current }), false);
  assert.equal(isStoreAddressDirty(current, { ...current, coordinates: { lat: 31.6, lng: 34.4 } }), true);
  assert.equal(isStoreAddressDirty(current, { region: 'gaza', city: 'rimal', detailedAddress: 'شارع النور' }), true);
});

test('store initial falls back to meem', () => {
  assert.equal(storeInitial('مطعم سَدِيم'), 'م');
  assert.equal(storeInitial('  '), 'م');
});

test('catalog validation requires active region and member city', () => {
  const catalog = [
    { id: 'central', cities: [{ id: 'deir_albalah' }, { id: 'nuseirat' }] },
    { id: 'gaza', cities: [{ id: 'rimal' }] },
  ];
  assert.equal(validateAddressAgainstCatalog({ region: 'central', city: 'deir_albalah' }, catalog), null);
  assert.match(validateAddressAgainstCatalog({ region: 'rafah', city: 'rafah_city' }, catalog), /غير نشطة/);
  assert.match(validateAddressAgainstCatalog({ region: 'central', city: 'rimal' }, catalog), /لا تنتمي/);
  assert.match(validateAddressAgainstCatalog({ region: 'gaza', city: 'rimal' }, null), /تعذر التحقق/);
  assert.match(validateAddressAgainstCatalog({ region: 'gaza', city: 'rimal' }, []), /تعذر التحقق/);
  const manual = { region: 'gaza', city: 'rimal' };
  assert.deepEqual(suggestedStoreAddress(manual, { suggestedGovernorateId: 'central', suggestedCityId: 'nuseirat' }, catalog), { region: 'central', city: 'nuseirat' });
  assert.deepEqual(suggestedStoreAddress(manual, { suggestedGovernorateId: 'rafah', suggestedCityId: 'rafah_city' }, catalog), manual);
  assert.deepEqual(suggestedStoreAddress(manual, { suggestedGovernorateId: 'central', suggestedCityId: 'rimal' }, catalog), manual);
  assert.equal(validateAddressAgainstCatalog(manual, catalog), null); // manual correction remains valid
});

test('logo file validation accepts supported images up to 10 MB', () => {
  assert.equal(STORE_LOGO_MAX_BYTES, 10 * 1024 * 1024);
  assert.equal(validateStoreLogoFile({ type: 'image/png', size: 1200 }), null);
  assert.equal(validateStoreLogoFile({ type: 'image/webp', size: STORE_LOGO_MAX_BYTES }), null);
  assert.match(validateStoreLogoFile({ type: 'image/gif', size: 10 }), /PNG أو JPEG أو WebP/);
  assert.match(validateStoreLogoFile({ type: 'image/jpeg', size: STORE_LOGO_MAX_BYTES + 1 }), /10 ميغابايت/);
});
