const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTiming, validateTiming, deliveryTimingBlock, timingSummary,
    timingMessage, deliveryWaitingSince } = require('../utils/orderTiming');

const now = new Date('2026-12-28T18:00:00Z');
const restaurant = { storeType: 'restaurant', openingTime: '18:00', closingTime: '02:00' };
const max = 48 * 3600000;
const scheduled = ms => ({ orderTiming: 'scheduled', scheduledAt: new Date(+now + ms).toISOString() });
const check = ms => validateTiming(normalizeTiming(scheduled(ms)), [restaurant], now);

test('admin order SMS preserves Gaza timing and fits 70 UTF-16 units without changing seller lines', async t => {
    const { queueOrderSms } = require('../services/orderSms.service');
    let name, jobs;
    t.mock.method(require('../models/User'), 'findById', () => ({
        select() { return this; }, session() { return this; }, lean() { return { name }; },
    }));
    t.mock.method(require('../models/OrderSms.model'), 'insertMany', async batch => { jobs = batch; });
    const store = 'مطعم و مطبخ الملكي';
    const buyer = 'تسنيم محمد جبر';
    const meal = 'لقيمات';
    const timing = { orderTiming: 'scheduled', scheduledAt: new Date('2026-12-31T12:30:00Z') };
    async function format(storeName = store, customer = buyer, titles = [meal], group = {}) {
        name = customer;
        const items = titles.map((productTitle, i) => ({ quantity: i + 1, productTitle }));
        await queueOrderSms(group, [{ storeName, items }]);
        const lines = items.map(item => item.quantity + ' × ' + item.productTitle.trim());
        assert.equal(jobs[0].message, ['طلب جديد من سديم:', ...lines, timingMessage(group)].join('\n'));
        const message = jobs[1].message;
        assert.equal(jobs[1].role, 'admin');
        assert.ok(Buffer.byteLength(message, 'utf16le') <= 140);
        assert.ok(message.isWellFormed());
        assert.doesNotMatch(message, /\s{2}|🍔|نوع الطلب/);
        return message;
    }
    const full = 'طلب فوري من مطعم و مطبخ الملكي للزبون تسنيم محمد جبر 1 × لقيمات';
    assert.equal(await format(), full);
    assert.equal(await format('الملكي', buyer, [meal, 'عصير', 'مياه']),
        'طلب فوري من الملكي للزبون تسنيم محمد جبر 1 × لقيمات 2 × عصير 3 × مياه');
    assert.equal(await format('مطعم الملكي', 'تسنيم', [meal], timing),
        'طلب مجدول 31/12 14:30 من مطعم الملكي للزبون تسنيم 1 × لقيمات');
    const longStore = 'مطعم الملكي ' + 'للمأكولات الشرقية '.repeat(8);
    const longName = 'تسنيم ' + 'محمد '.repeat(30);
    const special = '🍔 وجبة 𐐀 خاصة ' + 'بالجبنة '.repeat(10);
    assert.match(await format(longStore), /^طلب فوري من مطعم الملكي .*…$/);
    assert.equal(await format(store, longName), 'طلب فوري من مطعم و مطبخ الملكي للزبون تسنيم 1 × لقيمات');
    assert.match(await format(store, buyer, [special]), /1 × وجبة 𐐀 خاصة…$/);
    assert.match(await format(longStore, longName, [special, meal], timing), /^طلب مجدول 31\/12 14:30 من مطعم الملكي .*…$/);
    assert.equal(await format('س'.repeat(50)), 'طلب فوري من ' + 'س'.repeat(50) + ' تسنيم');
    for (const size of [69, 70, 71]) {
        const extra = 'م'.repeat(size - full.length);
        assert.equal(await format(store, buyer, [meal + extra]),
            size <= 70 ? full + extra : full + 'م'.repeat(69 - full.length) + '…');
    }
    await format(store, buyer, [meal + 'م'.repeat(5) + '𐐀𐐀']);
});

test('legacy, explicit immediate and historical reads default to immediate without a gate', () => {
    const immediate = { orderTiming: 'immediate', scheduledAt: null };
    assert.deepEqual(normalizeTiming({}), immediate);
    assert.deepEqual(normalizeTiming(immediate), immediate);
    assert.deepEqual(timingSummary({}), immediate);
    assert.equal(deliveryTimingBlock({}, now), null);
    assert.match(timingMessage({}), /فوري/);
    for (const store of [restaurant, { storeType: 'general' }]) validateTiming(immediate, [store], now);
});

test('absolute instants only, with no contradictory mode, rollover or implicit timezone', () => {
    for (const at of [null, undefined, '', 1, {}, false, 'invalid', '2026-02-30T15:00:00Z',
        '2026-02-01', '2026-01-01T12:00:00', '2026-01-01T24:00:00Z']) {
        assert.throws(() => normalizeTiming({ orderTiming: 'scheduled', scheduledAt: at }), { statusCode: 400 });
    }
    for (const orderTiming of [null, 'future', 'immediate', undefined, ['scheduled']]) {
        assert.throws(() => normalizeTiming({ ...scheduled(1000), orderTiming }), { statusCode: 400 });
    }
    assert.deepEqual(normalizeTiming({ orderTiming: 'scheduled', scheduledAt: '2026-12-28T20:00:01+02:00' }), scheduled(1000));
});

test('strictly future, inclusive 48 elapsed hours, no minimum delay, overnight close excluded', () => {
    for (const ms of [-1, 0]) assert.throws(() => check(ms), /المستقبل/);
    for (const ms of [1, 5 * 3600000, max]) check(ms);
    for (const ms of [max + 1, max + 1000]) assert.throws(() => check(ms), /48/);
    assert.throws(() => check(6 * 3600000), /خارج/);
    for (const stores of [[{}], [restaurant, {}], [restaurant, restaurant]]) {
        assert.throws(() => validateTiming(scheduled(1000), stores, now), /المطاعم/);
    }
});

test('invalid persisted data fails closed, exact due time is eligible and waiting starts at due time', () => {
    for (const scheduledAt of [undefined, null, 'wrong', new Date(NaN)]) {
        assert.equal(deliveryTimingBlock({ orderTiming: 'scheduled', scheduledAt }, now).code, 'INVALID_ORDER_SCHEDULE');
    }
    const group = { orderTiming: 'scheduled', scheduledAt: now };
    const early = new Date(+now - 1000);
    const late = new Date(+now + 1000);
    const block = deliveryTimingBlock(group, early);
    assert.equal(block.code, 'SCHEDULED_ORDER_NOT_DUE');
    assert.equal(block.details.scheduledAt, now.toISOString());
    assert.equal(deliveryTimingBlock(group, now), null);
    assert.equal(deliveryTimingBlock(group, late), null);
    assert.equal(deliveryWaitingSince({ updatedAt: early }, group), now);
    assert.equal(deliveryWaitingSince({ updatedAt: late }, group), late);
});

test('Arabic alerts use Gaza in winter and summer with safe malformed fallback', () => {
    const message = scheduledAt => timingMessage({ orderTiming: 'scheduled', scheduledAt });
    assert.match(message('2026-12-29T15:00:00Z'), /الثلاثاء.*29.*ديسمبر.*2026.*5:00/s);
    assert.match(message('2026-07-29T15:00:00Z'), /6:00/);
    for (const at of [undefined, null, 'bad']) assert.doesNotMatch(message(at), /null|Invalid|undefined/);
});

test('HTTP delivery conflict carries only the trusted schedule and error code', t => {
    const handler = require('../middleware/errorHandler');
    t.mock.method(console, 'error', () => {});
    const res = { status(code) { assert.equal(code, 409); return this; }, json(body) { return body; } };
    const group = { orderTiming: 'scheduled', scheduledAt: new Date(+now + 1000) };
    const body = handler(deliveryTimingBlock(group, now), {}, res);
    assert.equal(body.code, 'SCHEDULED_ORDER_NOT_DUE');
    assert.deepEqual(body.details, { scheduledAt: group.scheduledAt.toISOString() });
    assert.match(body.msg, /قبل الموعد/);
});
