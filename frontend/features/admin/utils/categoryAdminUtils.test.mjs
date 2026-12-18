import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryPayload, cleanAttributeKey, validateCategoryDraft } from './categoryAdminUtils.ts';

test('category form sends a single compressed file alongside JSON attributes', async () => {
  const image = new File(['source'], 'test.png', { type: 'image/png' });
  const variantAttributes = [{ key: 'color', name: 'اللون', values: ['وردي'] }];
  const form = await categoryPayload({ title: 'ملابس', image, variantAttributes }, async (file, kind) => {
    assert.equal(file, image);
    assert.equal(kind, 'logo');
    return new File(['compressed'], 'test.webp', { type: 'image/webp' });
  });
  assert.equal(form.get('title'), 'ملابس');
  assert.deepEqual(JSON.parse(form.get('variantAttributes')), variantAttributes);
  assert.equal(form.getAll('image').length, 1);
  assert.equal(form.get('image').name, 'test.webp');
});

test('ordinary edits omit image and explicit removal keeps the empty string', async () => {
  const unchanged = await categoryPayload({ title: 'ملابس', image: undefined }, assert.fail);
  assert.deepEqual(JSON.parse(JSON.stringify(unchanged)), { title: 'ملابس' });
  assert.deepEqual(await categoryPayload({ image: '' }, assert.fail), { image: '' });
});

test('cleanAttributeKey cleans raw strings into valid keys', () => {
  assert.equal(cleanAttributeKey('Color Size'), 'color_size');
  assert.equal(cleanAttributeKey('Weight-kg'), 'weight_kg');
  assert.equal(cleanAttributeKey('  volume__ml  '), 'volume_ml');
  assert.equal(cleanAttributeKey('اللون والمقاس'), 'اللون_والمقاس');
});

test('validateCategoryDraft validates title length', () => {
  assert.equal(validateCategoryDraft('', []).isValid, false);
  assert.equal(validateCategoryDraft('a', []).isValid, false);
  assert.equal(validateCategoryDraft('تمور ومؤونة', []).isValid, true);
});

test('validateCategoryDraft prevents duplicate or invalid attribute keys', () => {
  const invalidDuplicate = [
    { name: 'حجم العبوة', key: 'size', type: 'String' },
    { name: 'المقاس', key: 'size', type: 'String' },
  ];
  const result = validateCategoryDraft('ألبان وأجبان', invalidDuplicate);
  assert.equal(result.isValid, false);
  assert.match(result.error, /مكرر/);

  const validAttributes = [
    { name: 'حجم العبوة', key: 'volume', type: 'String' },
    { name: 'الوزن', key: 'weight', type: 'Number' },
  ];
  assert.equal(validateCategoryDraft('ألبان وأجبان', validAttributes).isValid, true);
});
