const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { Writable } = require('node:stream');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const mongoose = require('mongoose');
const sharp = require('sharp');
const { migrate } = require('../scripts/migrateRestaurantFood');
const { RESTAURANT_FOOD_SLUG } = require('../constants/enums');
const Product = require('../models/Product');
const Store = require('../models/Store');
const Variant = require('../models/Variant');
const Category = require('../models/Category');

test('local rs0: link and restore a legacy meal, then create two restaurant options via HTTP', {
    skip: process.env.TEST_RESTAURANT_FOOD !== '1',
}, async t => {
    const name = 'test_restaurant_food_' + randomUUID().replaceAll('-', '');
    await mongoose.connect('mongodb://127.0.0.1:27017/' + name, {
        directConnection: true, replicaSet: 'rs0', serverSelectionTimeoutMS: 5000,
    });
    const { db } = mongoose.connection;
    t.after(async () => {
        try {
            if (db.databaseName === name) await db.dropDatabase();
        } finally { await mongoose.disconnect(); }
    });
    assert.equal(db.databaseName, name);
    await Promise.all([Product.init(), Store.init(), Variant.init(), Category.init()]);
    const run = async (mode, snapshot) => {
        const result = await migrate(mongoose.connection.getClient(), db, { mode, snapshot });
        if (result.snapshot) t.after(() => {
            fs.unlinkSync(result.snapshot);
            fs.rmdirSync(path.dirname(result.snapshot));
        });
        return result;
    };
    const store = { _id: new mongoose.Types.ObjectId(), storeType: 'restaurant' };
    await Store.collection.insertOne(store);
    const legacy = await Product.create({ storeId: store._id, title: 'وجبة قديمة', images: ['cover'] });
    await Variant.create({ productId: legacy._id, price: 12, image: 'cover' });
    const readMeal = () => Product.findById(legacy._id).lean();
    const readVariant = () => Variant.findOne({ productId: legacy._id }).lean();
    const before = await readMeal();
    const variant = await readVariant();
    assert.deepEqual((await run('dry-run')).link, [legacy._id]);
    assert.equal(await Category.countDocuments(), 0);
    const linked = await run('apply');
    const food = await Category.findOne({ slug: RESTAURANT_FOOD_SLUG });
    assert.deepEqual(await readMeal(), { ...before, categoryId: food._id });
    assert.deepEqual(await readVariant(), variant);
    assert.deepEqual((await run('apply')).linked, [legacy._id]);
    assert.equal((await run('rollback', linked.snapshot)).restored, 1);
    assert.deepEqual(await readMeal(), before);
    assert.deepEqual(await readVariant(), variant);
    assert.equal(await Category.countDocuments(), 0);

    await run('init-only');
    assert.deepEqual(await readMeal(), before);
    const applied = await run('apply');
    await run('rollback', applied.snapshot);
    assert.equal(await Category.countDocuments(), 1);
    assert.deepEqual(await readMeal(), before);
    await run('apply');

    process.env.JWT_SECRET = randomUUID();
    const auth = require('../middleware/auth');
    const pass = (_req, _res, next) => next();
    t.mock.method(auth, 'authenticate', pass);
    t.mock.method(auth, 'authorize', () => pass);
    t.mock.method(auth, 'verifyActiveStore', (req, _res, next) => { req.store = store; next(); });
    const cloudinary = require('../config/cloudinary');
    t.mock.method(cloudinary.uploader, 'upload_stream', (_options, done) => new Writable({
        write(chunk, encoding, next) { next(); },
        final(next) { done(null, { public_id: 'products/meal', secure_url: 'https://example.test/meal.webp' }); next(); },
    }));
    t.mock.method(cloudinary.uploader, 'destroy', async () => ({ result: 'ok' }));
    const app = express();
    app.use(express.json());
    app.use('/api/products/:id/variants', require('../routes/variantRoutes'));
    app.use('/api/products', require('../routes/productRoutes'));
    app.use('/api/categories', require('../routes/categoryRoutes'));
    app.use(require('../middleware/errorHandler'));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    const lookup = await fetch(base + '/categories/' + RESTAURANT_FOOD_SLUG);
    assert.equal(lookup.status, 200);
    assert.deepEqual((await lookup.json()).category.variantAttributes.map(a => a.key), ['size', 'flavor', 'piece_count', 'weight']);
    const change = async (method, variants, status) => {
        const res = await fetch(base + '/products/' + legacy._id + '/variants', {
            method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(variants),
        });
        assert.equal(res.status, status, await res.text());
    };
    await change('PATCH', [{ variantId: variant._id, attributes: { size: 'صغير' } }], 200);
    await change('POST', [{ attributes: { size: 'كبير' }, price: 17 }], 201);
    const converted = await Variant.find({ productId: legacy._id }).sort({ price: 1 }).lean();
    assert.equal(converted.length, 2);
    assert.deepEqual(converted[0]._id, variant._id);
    assert.deepEqual(converted.map(v => [v.attributes.size, v.price, v.image, v.stock]), [
        ['صغير', 12, 'cover', undefined], ['كبير', 17, 'cover', undefined],
    ]);
    await change('PATCH', [{ variantId: variant._id, status: 'inActive' }], 200);
    assert.equal((await readMeal()).status, 'active');
    await change('PATCH', [{ variantId: converted[1]._id, status: 'inActive' }], 200);
    assert.equal((await readMeal()).status, 'inActive');
    const data = new FormData();
    const image = await sharp({ create: { width: 8, height: 8, channels: 4, background: '#fff' } }).png().toBuffer();
    data.append('images', new Blob([image], { type: 'image/png' }), 'cover.png');
    data.append('title', 'وجبة بخيارين');
    data.append('variants', JSON.stringify([
        { price: 10, attributes: { size: 'صغير', flavor: 'حار', piece_count: 3, weight: 'ربع كيلو' } },
        { price: 15, attributes: { size: 'كبير', flavor: 'عادي', piece_count: 8, weight: 'كيلو' } },
    ]));
    const response = await fetch(base + '/products', { method: 'POST', body: data });
    const body = await response.json();
    assert.equal(response.status, 201, JSON.stringify(body));
    const category = await Category.findOne({ slug: RESTAURANT_FOOD_SLUG }).select('+assignmentCount');
    assert.equal(category.assignmentCount, 0);
    assert.equal(body.product.categoryId, String(category._id));
    const rows = await Variant.find({ productId: body.product._id }).sort({ price: 1 }).lean();
    assert.deepEqual(rows.map(row => [row.price, row.attributes.size, row.attributes.flavor]), [[10, 'صغير', 'حار'], [15, 'كبير', 'عادي']]);
    assert.deepEqual(rows.map(row => row.attributes.piece_count), [3, 8]);
    assert.deepEqual(rows.map(row => row.attributes.weight), ['ربع كيلو', 'كيلو']);
    assert.ok(rows.every(row => row.stock === undefined && row.reservedStock === undefined));
});
