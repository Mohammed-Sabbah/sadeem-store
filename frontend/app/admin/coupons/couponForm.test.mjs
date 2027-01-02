import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
function load(file, imports, expose = '') {
  const text = readFileSync(new URL(file, import.meta.url), 'utf8');
  const code = ts.transpileModule(text + expose, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  }}).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: id => imports[id] ?? require(id), Date, Intl });
  return exports;
}
const timing = load('../../../features/orders/orderTiming.ts', {
  '../store/utils/restaurantHours': { BUSINESS_TIME_ZONE: 'Asia/Gaza' },
});
function render(coupon) {
  let submit;
  const { CouponForm } = load('./page.tsx', {
    '@/features/orders/orderTiming': timing,
    '@/features/regions/hooks/useRegionCatalog': { useRegionCatalog: () => {
      const regions = [{ id: 'central', name: 'الوسطى', cities: [{ id: 'nuseirat', name: 'النصيرات' }] }];
      return { regions, activeRegions: regions };
    } },
    '@/features/regions/utils/regionUtils': load('../../../features/regions/utils/regionUtils.ts', {}),
    '@/components/ui/BottomSheet': {},
    '@/features/influencer/InfluencerDashboard': { Pages: () => null },
    '@/features/admin/services/admin.service': {},
    '@/shared/lib/coreApi': { patchOrThrow: (_, data) => data },
    '@tanstack/react-query': {
      useQueryClient: () => ({}), useQuery: () => ({}),
      useMutation: options => { submit = options.mutationFn; return {}; },
    },
  }, '\nexport { CouponForm };');
  const html = renderToStaticMarkup(createElement(CouponForm, { coupon: { _id: 'id', code: 'SAVE', type: 'general', ...coupon } }));
  return { html, payload: submit(new FormData()) };
}

test('free delivery has no value input and cleared restrictions send null', () => {
  const { html, payload } = render({ discountMethod: 'free_delivery', maximumDiscountAmount: 4 });
  assert.doesNotMatch(html, /قيمة الخصم \(/);
  assert.equal(payload.maximumDiscountAmount, 4);
  assert.equal(payload.minimumOrderAmount, null);
  assert.ok(!('usageLimitPerUser' in payload));
  assert.match(html, /مرة واحدة لكل زبون/);
  assert.equal(payload.deliveryArea, null);
  assert.equal(payload.expiresAt, null);
  assert.ok(!('discountAmount' in payload));
});

test('store targeting displays four choices and submits only the chosen scope', () => {
  for (const storeScope of ['all', 'restaurants', 'stores']) {
    const { html, payload } = render({ storeScope, discountPercentage: 10 });
    assert.equal(html.match(/name="storeScope"/g).length, 4);
    assert.equal(payload.storeScope, storeScope);
    assert.equal(payload.storeIds.length, 0);
    assert.doesNotMatch(html, /ابحث باسم المتجر/);
  }
});

test('edit preserves Gaza instant, selected stores and recent segment', () => {
  const startsAt = '2026-12-11T10:00:37.000Z';
  const { html, payload } = render({ deliveryArea: { region: 'central', city: 'nuseirat' }, startsAt, discountMethod: 'fixed', discountAmount: 5,
    storeScope: 'selected', storeIds: [{ _id: 'a', name: 'مطعم' }, { _id: 'b', name: 'متجر' }],
    customerEligibility: 'recent', registrationDays: 30 });
  assert.match(html, /2026-12-11T12:00/);
  assert.match(html, /مطعم، متجر/);
  assert.match(html, /الوسطى · النصيرات/);
  assert.equal(payload.deliveryArea.city, 'nuseirat');
  assert.equal(payload.deliveryArea.region, 'central');
  assert.equal(payload.startsAt, startsAt);
  assert.equal(payload.storeIds.join(','), 'a,b');
  assert.equal(payload.registrationDays, 30);
  assert.equal(payload.discountAmount, 5);
});
