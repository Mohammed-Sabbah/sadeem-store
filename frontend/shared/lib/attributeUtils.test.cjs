const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, 'attributeUtils.ts'), 'utf8');
const helperExports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: helperExports });
const { normalizeAttributeType, withNormalizedAttributeType, coerceAttributeValueForSave, coerceAttributesForSave } = helperExports;

test('normalizeAttributeType canonicalizes legacy capitalized types', () => {
  assert.equal(normalizeAttributeType('String'), 'string');
  assert.equal(normalizeAttributeType(' STRING '), 'string');
  assert.equal(normalizeAttributeType('Number'), 'number');
  assert.equal(normalizeAttributeType('BOOLEAN'), 'boolean');
  assert.equal(normalizeAttributeType('number'), 'number');
  assert.equal(normalizeAttributeType(undefined), 'string');
  assert.equal(normalizeAttributeType(''), 'string');
  assert.equal(normalizeAttributeType('unknown'), 'string');
});

test('withNormalizedAttributeType rewrites only the type field', () => {
  const sourceAttribute = { key: 'color', name: 'اللون', type: 'String', values: ['أسود'] };
  const attribute = withNormalizedAttributeType(sourceAttribute);
  // vm-loaded objects live in another realm; compare structurally via JSON
  assert.deepEqual(JSON.parse(JSON.stringify(attribute)), { key: 'color', name: 'اللون', type: 'string', values: ['أسود'] });
  assert.equal(sourceAttribute.type, 'String');
});

test('coerceAttributeValueForSave sends typed JSON values for number/boolean attributes', () => {
  assert.equal(coerceAttributeValueForSave('42', 'number'), 42);
  assert.equal(coerceAttributeValueForSave('10.5', 'Number'), 10.5);
  assert.equal(coerceAttributeValueForSave('true', 'boolean'), true);
  assert.equal(coerceAttributeValueForSave('نعم', 'boolean'), true);
  assert.equal(coerceAttributeValueForSave('لا', 'boolean'), false);
  assert.equal(coerceAttributeValueForSave('أسود', 'String'), 'أسود');
});

test('coerceAttributeValueForSave leaves unconvertible values unchanged for the API to reject clearly', () => {
  assert.equal(coerceAttributeValueForSave('600W', 'number'), '600W');
  assert.equal(coerceAttributeValueForSave('yes', 'boolean'), 'yes');
});

test('coerceAttributesForSave maps values by attribute type (case-insensitive keys)', () => {
  const result = coerceAttributesForSave(
    { color: 'أسود', capacity: '1200', giftWrap: 'true' },
    { color: 'String', Capacity: 'number', giftWrap: 'boolean' }
  );
  assert.equal(result.color, 'أسود');
  assert.equal(result.capacity, 1200);
  assert.equal(result.giftWrap, true);
});
