import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('./useProductCategories.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;

function editor() {
  let chosen, query;
  const general = [{ _id: 'general', variantAttributes: [{ key: 'color' }] }];
  const food = [{ _id: 'food', variantAttributes: [{ key: 'size' }, { key: 'flavor' }] }];
  const exports = {};
  const deps = {
    react: { useState: () => [chosen, value => { chosen = value; }], useMemo: fn => fn(), useContext: () => null },
    '@tanstack/react-query': { useQuery(options) {
      query = options;
      return { data: options.queryKey.at(-1) === 'restaurant-food' ? food : general };
    } },
    '@/features/store/services/taxonomy.service': { taxonomyService: {} },
    '@/shared/lib/restaurantCategory': { RESTAURANT_FOOD_SLUG: 'restaurant-food' },
    '@/shared/lib/attributeUtils': { withNormalizedAttributeType: value => value },
    '../queries/merchant.keys': { merchantKeys: { productCategories: () => ['categories'] } },
    '../queries/merchantPublicClient': {},
  };
  vm.runInNewContext(code, { exports, require: name => deps[name] });
  return { render: exports.useProductCategories, query: () => query };
}

test('a cached general category is never selected before a restaurant profile loads', () => {
  const { render, query } = editor();
  assert.equal(render(undefined, true).categoryId, '');
  assert.equal(query().enabled, false);
  const meal = render('restaurant', true);
  assert.equal(meal.categoryId, 'food');
  assert.deepEqual(meal.categoryAttributes.map(a => a.key), ['size', 'flavor']);
  assert.equal(editor().render('general', true).categoryId, 'general');
});

test('only meals already linked to the protected category can add options in edit mode', () => {
  const { render } = editor();
  const current = () => render('restaurant', false);
  assert.equal(current().categorySupportsVariants, false);
  current().setCategoryId('general');
  assert.equal(current().categorySupportsVariants, false);
  current().setCategoryId('food');
  assert.equal(current().categorySupportsVariants, true);
});
