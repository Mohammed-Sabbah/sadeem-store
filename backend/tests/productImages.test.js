const test = require('node:test');
const assert = require('node:assert/strict');
const { validationResult } = require('express-validator');
const { validateCreateProduct } = require('../schemas/productSchema');
const { validateCreateVariant, validateVariantPatch } = require('../schemas/variantSchema');
const { prepareProductVariants, parseVariantPayload, getRequestVariants } = require('../utils/variant');
const { resolveVariantImages } = require('../utils/images');
const { updateProduct, lockProductImages } = require('../services/product.service');
const Variant = require('../models/Variant');
const Product = require('../models/Product');
const cloudinary = require('../config/cloudinary');
const { updateProduct: updateProductController } = require('../controllers/productController');
const { createVariants, updateVariants } = require('../controllers/variantController');

const id = 'a'.repeat(24);
const gallery = ['cover', 'red'];
const row = { price: 10, stock: 3, attributes: {} };

async function validate(schema, body, fileCount) {
    const req = { body, files: Array.from({ length: fileCount }, () => ({})) };
    for (const validator of schema.slice(0, -1)) await validator.run(req);
    return validationResult(req).array();
}

test('product creation resolves a gallery index or defaults to the cover', async () => {
    const check = (imageIndex) => validate(validateCreateProduct, {
        title: 'Product', categoryId: id, variants: JSON.stringify([{ ...row, imageIndex }]),
    }, gallery.length);
    assert.deepEqual(await check(1), []);
    for (const index of [2, -1, 0.5, null, '1']) {
        assert.ok((await check(index)).some(({ path }) => path === 'variants[0].imageIndex'));
    }
    for (const index of [undefined, 0, 1]) {
        const result = prepareProductVariants([{ ...row, imageIndex: index }], null, true, gallery);
        assert.equal(result.variantsToCreate[0].image, gallery[index ?? 0]);
    }
});

test('variant create and edit can share a file, but reject ambiguous or missing mappings', async () => {
    for (const [schema, fields] of [[validateCreateVariant, row], [validateVariantPatch, { variantId: id }]]) {
        const check = (rows, count) => validate(schema, rows.map((image) => ({ ...fields, ...image })), count);
        assert.deepEqual(await check([{ imageRef: 'red' }], 0), []);
        assert.deepEqual(await check([{ uploadIndex: 0 }, { uploadIndex: 0 }], 1), []);
        assert.deepEqual(await check([{}], 1), []);
        for (const invalid of [{ uploadIndex: 1 }, { uploadIndex: '0' }, { imageRef: 'red' },
            { imageRef: 'red', uploadIndex: 0 }, { image: 'red', uploadIndex: 0 }]) {
            assert.ok((await check([invalid], 1)).length);
        }
    }
});

test('variant references use only this product’s gallery and live variants, preserving legacy file order', () => {
    const resolve = (rows) => resolveVariantImages(rows, ['new'], gallery, [{ image: 'blue' }]);
    assert.deepEqual(resolve([{ imageRef: 'red' }, { uploadIndex: 0 }, {}, { imageRef: 'blue' }, { uploadIndex: 0 }]),
        ['red', 'new', undefined, 'blue', 'new']);
    assert.throws(() => resolve([{ imageRef: 'foreign' }]), { statusCode: 400 });
    assert.deepEqual(resolve([{ image: 'red' }, {}, {}]), [undefined, 'new', undefined]);
});

test('gallery removal fails before writing if a nondeleted variant references the image', async (t) => {
    t.mock.method(Variant, 'exists', async (filter) => {
        assert.deepEqual(filter, { productId: id, isDeleted: { $ne: true }, image: { $in: ['red'] } });
        return { _id: id };
    });
    const product = { _id: id, images: gallery };
    await assert.rejects(updateProduct(product, { existingImages: ['cover'] }), { statusCode: 409 });
    assert.deepEqual(product.images, gallery);
});

test('concurrent variant and gallery writes cannot both use the previous product snapshot', async t => {
    const updatedAt = new Date();
    const product = Product.hydrate({ _id: id, storeId: id, title: 'Item', images: gallery, updatedAt });
    const session = {};
    let current = updatedAt;
    t.mock.method(Product, 'updateOne', async (filter, update, options) => {
        assert.equal(options.session, session);
        assert.equal(options.timestamps, false);
        assert.deepEqual(filter.updatedAt, updatedAt);
        assert.ok(update.$set.updatedAt > updatedAt);
        if (filter.updatedAt.getTime() !== current.getTime()) return { matchedCount: 0 };
        current = update.$set.updatedAt;
        return { matchedCount: 1 };
    });
    await lockProductImages(product, session);
    await assert.rejects(lockProductImages(product, session), { statusCode: 409 });
    t.mock.method(Variant, 'exists', async () => null);
    const save = t.mock.method(Product.collection, 'updateOne', async (filter, update) => {
        assert.deepEqual(filter.updatedAt, updatedAt);
        assert.equal(filter.isDeleted, false);
        assert.ok(update.$set.updatedAt > updatedAt);
        return { matchedCount: 0 };
    });
    await assert.rejects(updateProduct(product, { existingImages: ['cover'] }), { statusCode: 409 });
    assert.equal(save.mock.callCount(), 1);
});

test('multipart parsing preserves indexed rows after upload middleware adds its URLs', () => {
    const req = { body: { variants: JSON.stringify([{ uploadIndex: 0 }, { uploadIndex: 0 }]) } };
    parseVariantPayload(req, {}, assert.ifError);
    req.body.uploadedImages = req.uploadedImages = ['shared'];
    assert.deepEqual(resolveVariantImages(getRequestVariants(req), req.uploadedImages, gallery, []), ['shared', 'shared']);
});

test('missing products clean unreferenced uploads on all edit paths', async (t) => {
    t.mock.method(Product, 'findOne', () => ({ populate: async () => null, then: (resolve) => resolve(null) }));
    t.mock.method(Product, 'exists', async () => null);
    t.mock.method(Variant, 'exists', async () => null);
    t.mock.method(cloudinary, 'config', () => ({ cloud_name: 'demo' }));
    const destroy = t.mock.method(cloudinary.uploader, 'destroy', async () => ({ result: 'ok' }));
    const uploadedImages = ['https://res.cloudinary.com/demo/image/upload/v1/variants/new.webp'];
    for (const handler of [updateProductController, createVariants, updateVariants]) {
        const req = { params: { id }, store: { _id: id }, uploadedImages };
        const res = { status(code) { assert.equal(code, 404); return this; }, json() {} };
        await handler(req, res, assert.fail);
    }
    assert.deepEqual(destroy.mock.calls.map(({ arguments: args }) => args[0]), Array(3).fill('variants/new'));
});
