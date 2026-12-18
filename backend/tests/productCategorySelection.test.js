const test = require('node:test');
const assert = require('node:assert/strict');
const { STORE_TYPE } = require('../constants/enums');
const service = require('../services/product.service');
const Variant = require('../models/Variant');
const { createProduct } = require('../controllers/productController');

const storeCategory = '6ad272d11340fa558ca45dca';
const selected = '6ad272d11340fa558ca45dcb';

async function submit(t, body, storeType = STORE_TYPE.GENERAL) {
    const reserve = t.mock.method(service, 'reserveActiveCategory', async id => {
        if (id === selected) return { _id: id, variantAttributes: [{ key: 'color' }, { key: 'size' }] };
        if (id === storeCategory) return { _id: id, variantAttributes: [{ key: 'اللون' }] };
        return null;
    });
    const release = t.mock.method(service, 'releaseCategoryReservation', async () => {});
    const save = t.mock.method(service, 'createProductWithVariants', async product => product);
    t.mock.method(Variant, 'find', async () => []);
    const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
    await createProduct({
        store: { _id: 'store', storeType, categoryId: storeCategory },
        body: { title: 'قميص', price: 50, stock: 1, ...body },
        uploadedImages: ['test-image'],
    }, res, error => { throw error; });
    return { res, reserve: reserve.mock.calls, release: release.mock.calls, save: save.mock.calls };
}

test('create validates, saves and releases the selected category even with a different store default', async t => {
    const attributes = { color: 'شفاف', size: 'M' };
    const { res, save, release } = await submit(t, {
        categoryId: selected, variants: [{ attributes, price: 50, stock: 1 }],
    });
    assert.equal(res.code, 201, res.data.msg);
    assert.equal(save[0].arguments[0].categoryId, selected);
    assert.deepEqual({ ...save[0].arguments[1][0].attributes }, attributes);
    assert.deepEqual(release[0].arguments, [selected]);
});

test('create falls back to the store category when omitted', async t => {
    const { res, save } = await submit(t, {});
    assert.equal(res.code, 201);
    assert.equal(save[0].arguments[0].categoryId, storeCategory);
});

test('an unavailable selection cannot silently fall back to the store default', async t => {
    const { res, save, reserve } = await submit(t, { categoryId: '6ad272d11340fa558ca45dcc' });
    assert.equal(res.code, 400);
    assert.equal(reserve.length, 1);
    assert.equal(save.length, 0);
});

test('restaurant products still reject a category', async t => {
    const { res, reserve } = await submit(t, { categoryId: selected }, STORE_TYPE.RESTAURANT);
    assert.equal(res.code, 400);
    assert.equal(reserve.length, 0);
});
