import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';
import * as hours from '../../features/store/utils/restaurantHours.ts';

// Exercise the rendered controls without a running Next server or customer session.
function loadComponent(name, dependencies, globals = {}) {
  const source = readFileSync(new URL(`./${name}.tsx`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports = {};
  const modules = {
    'react/jsx-runtime': jsx,
    'next/link': { default: 'a' },
    '@/components/ui/icons': {},
    ...dependencies,
  };
  vm.runInNewContext(outputText, { exports, require: key => modules[key], ...globals });
  return exports[name];
}

for (const placement of ['meal', 'budget']) {
  test(`${placement}: only a simple available item can be added directly`, async () => {
    const calls = [];
    const Action = loadComponent('HomeCartAction', {
      react: { useState: value => [value, () => {}] },
      '@/features/store/utils/restaurantHours': hours,
      '@/components/ui/toast': { useToast: () => ({ success() {}, error() {} }) },
      '@/context/CartContext': { useCart: () => ({
        async addToCart(product, quantity) {
          calls.push([product.variantId, quantity]);
          return { success: true };
        },
      }) },
    });
    const product = {
      id: 'item', title: 'صنف', price: 25, inStock: true, isSimple: false,
      vendor: { storeType: placement === 'meal' ? 'restaurant' : 'general', isOpen: true },
      variantId: 'large',
      variants: [{ _id: 'large', price: 55 }, { _id: 'small', price: 25 }],
    };
    const render = overrides => Action({ placement, product: { ...product, ...overrides } });
    assert.equal(render({}).props.href, '/product/item');
    assert.equal(render({ isSimple: true }).props.href, '/product/item');
    const simple = { isSimple: true, variants: [product.variants[1]], variantId: 'small' };
    assert.equal(render({ ...simple, variantId: undefined }).props.href, '/product/item');
    await render({ ...simple, inStock: false }).props.onClick();
    await render({ ...simple, vendor: { storeType: 'restaurant', isOpen: false } }).props.onClick();
    assert.deepEqual(calls, []);
    await render(simple).props.onClick();
    assert.deepEqual(calls, [['small', 1]]);
  });
}

test('hero keeps arrow keys in search and handles arrows on slide controls', () => {
  class HTMLInputElement {}
  const changes = [];
  const Hero = loadComponent('HeroSlider', {
    react: {
      useState: value => [value, next => changes.push(next)],
      useRef: current => ({ current }),
      useEffect() {},
      useMemo: fn => fn(),
      useCallback: fn => fn,
    },
    'next/navigation': { useRouter: () => ({}) },
    '@/config/siteConfig': { HOME_HERO_SLIDES: [] },
    '@/components/layout/Header': {},
  }, { HTMLInputElement, setTimeout() {} });
  const { onKeyDown } = Hero({}).props;
  for (const key of ['ArrowLeft', 'ArrowRight']) {
    onKeyDown({ key, target: new HTMLInputElement(), preventDefault: assert.fail });
  }
  assert.deepEqual(changes, []);
  onKeyDown({ key: 'ArrowLeft', target: {}, preventDefault() {} });
  assert.deepEqual(changes, [1]);
});
