import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';

function harness(products) {
  const state = [];
  let cursor = 0;
  const modules = {
    'react/jsx-runtime': jsx,
    react: {
      useMemo: fn => fn(),
      useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
      },
    },
    'next/link': { default: 'a' },
    'lucide-react': {},
    './BudgetDealsSection.module.css': { default: new Proxy({}, { get: (_, key) => key }) },
    './BudgetDealsSlider': { BudgetDealsSlider: 'budget-slider' },
    './BudgetPrice': { BudgetPrice: 'budget-price' },
    '@/shared/lib/productImages': { productImageUrl: path => path },
    '@/components/home/HomeCartAction': { HomeCartAction: 'cart-action' },
    '@/features/store/utils/restaurantHours': { isRestaurantStore: vendor => vendor?.storeType === 'restaurant' },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL('./BudgetDealsSection.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: key => modules[key] });
  return (props = {}) => {
    cursor = 0;
    return exports.BudgetDealsSection({ products, ...props });
  };
}

function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return [node, ...nodes(node.props?.children)];
}
function choose(tree, group, index) {
  const control = nodes(tree).find(node => node.props?.['aria-label'] === group);
  nodes(control).filter(node => node.type === 'button')[index].props.onClick();
}
const cards = tree => nodes(tree).filter(node => node.type === 'article').map(node => node.key);
const product = (id, price, storeType = 'general', inStock = true) => ({
  id, title: id, price, inStock, variants: [{ price, stock: storeType === 'restaurant' ? 0 : 1 }], vendor: { storeType },
});

test('slider includes matching products beyond the former four-card limit and resets for filters', () => {
  const render = harness(Array.from({ length: 7 }, (_, i) => product(`meal-${i}`, 20 + i, 'restaurant')));
  const tree = render();
  assert.equal(cards(tree).length, 7);
  const slider = nodes(tree).find(node => node.type === 'budget-slider');
  choose(tree, 'تصفية حسب الميزانية', 1);
  assert.notEqual(nodes(render()).find(node => node.type === 'budget-slider').key, slider.key);
});

test('category controls change the theme and filter meals independently of retail stock', () => {
  const render = harness([product('meal', 25, 'restaurant'), product('retail', 30), product('unavailable', 20, 'general', false)]);
  let tree = render();
  const categories = nodes(tree).find(node => node.props?.['aria-label'] === 'تصفية حسب نوع المنتجات');
  assert.equal(nodes(categories).filter(node => node.type === 'button').length, 2);
  assert.equal(tree.props['data-category'], 'food');
  assert.deepEqual(cards(tree), ['meal']);
  choose(tree, 'تصفية حسب نوع المنتجات', 1);
  tree = render();
  assert.equal(tree.props['data-category'], 'products');
  assert.deepEqual(cards(tree), ['retail']);
});

test('explicit inclusive cap persists across categories and empty results can reset', () => {
  const render = harness([product('meal', 75, 'restaurant'), product('retail', 30)]);
  let tree = render();
  choose(tree, 'تصفية حسب نوع المنتجات', 1);
  tree = render();
  choose(tree, 'تصفية حسب الميزانية', 0);
  choose(tree, 'تصفية حسب نوع المنتجات', 0);
  tree = render();
  assert.deepEqual(cards(tree), []);
  const reset = nodes(tree).find(node => node.type === 'button' && node.props.children === 'عرض كل الأسعار');
  assert.ok(reset);
  reset.props.onClick();
  tree = render();
  assert.equal(tree.props['data-category'], 'food');
  assert.deepEqual(cards(tree), ['meal']);
  choose(tree, 'تصفية حسب الميزانية', 1);
  assert.deepEqual(cards(render()), ['meal']);
});

test('automatic cap adapts to category, loading is announced and empty catalog is hidden', () => {
  const render = harness([product('meal', 75, 'restaurant'), product('retail', 30)]);
  choose(render(), 'تصفية حسب نوع المنتجات', 1);
  assert.deepEqual(cards(render()), ['retail']);
  choose(render(), 'تصفية حسب نوع المنتجات', 0);
  assert.deepEqual(cards(render()), ['meal']);
  const empty = harness([]);
  assert.equal(empty(), null);
  assert.ok(nodes(empty({ isLoading: true })).some(node => node.props?.['aria-busy'] === 'true'));
});

test('empty category can switch to the other category without combining products', () => {
  const render = harness([product('retail', 30)]);
  const switchCategory = nodes(render()).find(node => node.type === 'button' && node.props.children === 'شوف التصنيف الثاني');
  switchCategory.props.onClick();
  const tree = render();
  assert.equal(tree.props['data-category'], 'products');
  assert.deepEqual(cards(tree), ['retail']);
});
