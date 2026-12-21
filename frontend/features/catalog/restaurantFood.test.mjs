import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { RESTAURANT_FOOD_SLUG } from '../../shared/lib/restaurantCategory.ts';
import { formatOrderVariant, formatVariantOptions } from '../../shared/lib/variantDisplay.ts';
import { cartItems, cartOptions } from '../cart/cart.types.ts';
import * as attributes from '../../shared/lib/attributeUtils.ts';
import * as hours from '../store/utils/restaurantHours.ts';

const food = {
  _id: 'food', slug: RESTAURANT_FOOD_SLUG, title: 'وجبات المطاعم',
  variantAttributes: [{ key: 'size', name: 'الحجم' }, { key: 'flavor', name: 'النكهة' }],
};
const deps = {
  '@/shared/lib/restaurantCategory': { RESTAURANT_FOOD_SLUG },
  '@/shared/lib/attributeUtils': attributes,
  '@/features/store/utils/restaurantHours': hours,
  '@/shared/lib/formatters': { formatCity: () => '' },
  '@/shared/lib/coreApi': { getRequest: async () => ({ success: true, data: { categories: [food, { slug: 'other' }] } }) },
};
const source = readFileSync(new URL('./catalog.service.ts', import.meta.url), 'utf8');
const catalog = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports: catalog, require: name => deps[name] });
const meal = { _id: 'meal', storeId: { _id: 'shop', storeType: 'restaurant', isOpen: true }, categoryId: food };

test('hide the protected category even for admin visitors and keep simple meals simple', async () => {
  assert.deepEqual(await catalog.catalogService.getCategories(), [{ slug: 'other' }]);
  const product = catalog.mapCatalogProduct({ ...meal, variants: [{ _id: 'plain', price: 10, attributes: {} }] });
  assert.equal(product.categoryId, '');
  assert.equal(product.isSimple, true);
  assert.equal(product.inStock, true);
  assert.equal(product.variantId, 'plain');
});

test('public meals derive choices and minimum price from enabled options without stock', () => {
  const product = catalog.mapCatalogProduct({ ...meal, variants: [
    { _id: 'a', price: 20, compareAtPrice: 25, attributes: { size: 'كبير', flavor: 'حار' }, image: 'large' },
    { _id: 'b', price: 12, attributes: { size: 'وسط', flavor: 'عادي' }, image: 'medium' },
    { _id: 'c', price: 5, attributes: { size: 'صغير' }, status: 'inActive' },
  ] });
  assert.equal(product.price, 12);
  assert.equal(product.originalPrice, undefined);
  assert.equal(product.discountAmount, undefined);
  assert.equal(product.isSimple, false);
  assert.deepEqual(Array.from(product.variantDefinitions, d => d.name), ['الحجم', 'النكهة']);
  assert.deepEqual(Array.from(product.variants, v => v._id), ['a', 'b']);
  assert.ok(product.gallery.includes('medium'));
  const general = catalog.mapCatalogProduct({ ...meal, storeId: { storeType: 'general' }, categoryId: null, variants: [{ price: 12, stock: 0 }] });
  assert.equal(general.inStock, false);
});

test('cart and order snapshots show the same meal choices and preserve legacy text', () => {
  const attrs = { size: 'وسط', flavor: 'حار', piece_count: 6, weight: 'نصف كيلو' };
  const [item] = cartItems({ items: [{ variantId: 'chosen', quantity: 2, product: { variantAttributes: attrs } }] });
  assert.equal(item.selectedVariantId, 'chosen');
  const label = 'الحجم: وسط · النكهة: حار · عدد القطع: 6 · الوزن: نصف كيلو';
  assert.equal(formatVariantOptions(cartOptions(item), 'restaurant'), label);
  assert.equal(formatOrderVariant(JSON.stringify(attrs), 'restaurant'), label);
  assert.equal(formatOrderVariant('{}', 'restaurant'), '');
  assert.equal(formatOrderVariant('قديم', 'restaurant'), 'قديم');
  assert.equal(formatOrderVariant('{"size":"M"}', 'general'), '{"size":"M"}');
});
