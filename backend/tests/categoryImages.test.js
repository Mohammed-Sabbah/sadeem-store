const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Writable } = require('node:stream');
const { once, EventEmitter } = require('node:events');
const express = require('express');
const mongoose = require('mongoose');
const sharp = require('sharp');
const cloudinary = require('../config/cloudinary');
const Category = require('../models/Category');
const { validateCategory } = require('../schemas/categorySchema');
const { validationResult } = require('express-validator');
const { cleanupCategoryImage } = require('../services/cloudinary.service');

test('category validation allows image-only edits and rejects ambiguous or malformed uploads', async () => {
    async function validate(body, file = true) {
        const req = { body, file, is: () => true };
        for (const rule of validateCategory(true).slice(0, -1)) await rule.run(req);
        return validationResult(req).isEmpty();
    }
    assert.equal(await validate({}), true);
    assert.equal(await validate({}, false), false);
    assert.equal(await validate({ image: '' }), false);
    assert.equal(await validate({ image: '' }, false), true);
    assert.equal(await validate({ image: 'javascript:alert(1)' }, false), false);
    assert.equal(await validate({ variantAttributes: '{bad' }), false);
    assert.equal(await validate({ variantAttributes: '[{"key":"color"}]' }), false);
});

test('cleanup never destroys foreign or unmanaged assets', async t => {
    t.mock.method(cloudinary, 'config', () => ({ cloud_name: 'test' }));
    const destroy = t.mock.method(cloudinary.uploader, 'destroy', async () => ({ result: 'ok' }));
    await cleanupCategoryImage('https://res.cloudinary.com/other/image/upload/v1/categories/a.webp', 'categories/a');
    await cleanupCategoryImage('https://res.cloudinary.com/test/image/upload/v1/products/a.webp', 'products/a');
    await cleanupCategoryImage('https://res.cloudinary.com/test/image/upload/v1/categories/a.webp', undefined);
    assert.equal(destroy.mock.callCount(), 0);
});

test('local HTTP lifecycle with isolated MongoDB and stubbed Cloudinary', {
    skip: process.env.TEST_CATEGORY_IMAGES !== '1',
}, async t => {
    const dbName = 'test_category_images_' + randomUUID().replaceAll('-', '');
    await mongoose.connect('mongodb://127.0.0.1:27017/' + dbName, {
        directConnection: true, serverSelectionTimeoutMS: 5000,
    });
    assert.equal(mongoose.connection.name, dbName);
    t.after(async () => {
        try {
            if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
        } finally { await mongoose.disconnect(); }
    });
    process.env.JWT_SECRET = randomUUID();
    const auth = require('../middleware/auth');
    const pass = (_req, _res, next) => next();
    t.mock.method(auth, 'authenticate', pass);
    t.mock.method(auth, 'authorize', () => pass);
    t.mock.method(cloudinary, 'config', () => ({ cloud_name: 'test' }));
    const deleted = [];
    const events = new EventEmitter();
    t.mock.method(cloudinary.uploader, 'destroy', async id => {
        deleted.push(id);
        events.emit('deleted', id);
        return { result: 'ok' };
    });
    let uploads = 0;
    t.mock.method(cloudinary.uploader, 'upload_stream', ({ folder }, done) => {
        assert.equal(folder, 'categories');
        const id = folder + '/test' + (++uploads);
        return new Writable({
            write(chunk, enc, next) { next(); },
            final(next) {
                done(null, { public_id: id, secure_url: 'https://res.cloudinary.com/test/image/upload/v1/' + id + '.webp' });
                next();
            },
        });
    });
    const app = express();
    app.use(express.json());
    app.use('/api/categories', require('../routes/categoryRoutes'));
    app.use(require('../middleware/errorHandler'));
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + '/api/categories';
    const image = await sharp({ create: { width: 10, height: 10, channels: 4, background: '#fff0' } }).png().toBuffer();
    const attrs = [{ key: 'size', name: 'المقاس', type: 'string', values: ['M'] }];
    function form(title) {
        const data = new FormData();
        if (title) {
            data.append('title', title);
            data.append('variantAttributes', JSON.stringify(attrs));
        }
        data.append('image', new Blob([image], { type: 'image/png' }), 'category.png');
        return data;
    }
    async function request(method, path, body, status) {
        const multipart = body instanceof FormData;
        const result = await fetch(base + path, {
            method, headers: multipart ? {} : { 'Content-Type': 'application/json' },
            body: multipart ? body : JSON.stringify(body),
        });
        const data = await result.json();
        assert.equal(result.status, status, JSON.stringify(data));
        return data.category;
    }
    const malformed = form('فئة تجريبية');
    malformed.set('variantAttributes', 'not-json');
    await request('POST', '', malformed, 400);
    assert.equal(uploads, 0);
    const first = await request('POST', '', form('أحذية'), 201);
    assert.match(first.image, /test1.webp$/);
    assert.equal(first.imagePublicId, undefined);
    assert.deepEqual(first.variantAttributes, attrs);
    const path = '/' + first._id;
    assert.equal((await request('PATCH', path, { title: 'أحذية رجالية' }, 200)).image, first.image);
    const replaced = await request('PATCH', path, form(), 200);
    assert.match(replaced.image, /test2.webp$/);
    const list = await (await fetch(base)).json();
    assert.equal(list.categories[0].image, replaced.image);
    assert.equal(list.categories[0].imagePublicId, undefined);
    assert.deepEqual(deleted, ['categories/test1']);
    await Category.create({ title: 'مشتركة', slug: 'shared', image: replaced.image });
    assert.equal((await request('PATCH', path, { image: '' }, 200)).image, '');
    assert.deepEqual(deleted, ['categories/test1']);
    const cleaned = once(events, 'deleted', { signal: AbortSignal.timeout(5000) });
    await request('POST', '', form('أحذية رجالية'), 409);
    assert.deepEqual(await cleaned, ['categories/test3']);
    await request('PATCH', path, form(), 200);
    await request('DELETE', path, undefined, 200);
    assert.deepEqual(deleted, ['categories/test1', 'categories/test3', 'categories/test4']);
});
