import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, hours) {
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: () => hours, Date, Intl });
  return exports;
}
const timing = load('./orderTiming.ts', load('../store/utils/restaurantHours.ts'));
const now = Date.parse('2026-12-28T12:00:00Z');
const store = { storeType: 'restaurant', openingTime: '10:00', closingTime: '02:00', isOpen: true };
const selection = { restaurantId: 'one', date: '2026-12-30', time: '14:00' };

test('Gaza picker independent of device zone, displays actual date and clears both fields on immediate', () => {
  const original = process.env.TZ;
  try {
    for (const zone of ['America/Los_Angeles', 'Asia/Tokyo', 'UTC']) {
      process.env.TZ = zone;
      const { payload } = timing.checkoutTiming(store, selection, now);
      assert.equal(payload.scheduledAt, new Date(now + 48 * 3600000).toISOString());
      assert.match(timing.timingLabel(payload), /طلب مجدول.*30.*ديسمبر.*2:00/);
      assert.equal(timing.scheduleDateRange(now).max, '2026-12-30');
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
  for (const vendor of [store, null]) assert.equal(Object.keys(timing.checkoutTiming(vendor, null, now).payload).length, 0);
  assert.equal(timing.timingLabel({}), 'طلب فوري');
});

test('invalid selection, closed hours despite current isOpen, overnight hours and exact limit', () => {
  const check = (time, date = selection.date) => timing.checkoutTiming(store, { ...selection, time, date }, now);
  assert.match(check('').error, /تحديد/);
  assert.match(check('14:01').error, /48/);
  assert.match(check('14:00', '2026-12-28').error, /المستقبل/);
  assert.match(check('02:00').error, /خارج/);
  assert.equal(check('01:59').payload.orderTiming, 'scheduled');
  assert.match(timing.checkoutTiming({ storeType: 'general' }, selection, now).error, /المطاعم/);
});

test('DST gaps are rejected and repeated times choose the earliest future occurrence', () => {
  assert.equal(timing.gazaInstant('2026-03-28', '02:30', Date.parse('2026-03-27T18:00Z')), null);
  const first = Date.parse('2026-10-23T22:30Z');
  assert.equal(timing.gazaInstant('2026-10-24', '01:30', first - 1), first);
  assert.equal(timing.gazaInstant('2026-10-24', '01:30', first + 1), first + 3600000);
});
