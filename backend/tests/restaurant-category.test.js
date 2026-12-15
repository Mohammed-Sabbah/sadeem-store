const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const { validateSellerStore } = require('../schemas/storeSchema');
const { validateCreateProduct, validateUpdateProduct } = require('../schemas/productSchema');
const { STORE_TYPE } = require('../constants/enums');

async function runValidators(validators, req) {
    for (const middleware of validators) {
        if (typeof middleware !== 'function') continue;
        await new Promise((resolve, reject) => {
            const res = {
                statusCode: 200,
                body: null,
                status(code) {
                    this.statusCode = code;
                    return this;
                },
                json(payload) {
                    this.body = payload;
                    resolve();
                    return this;
                },
            };
            Promise.resolve(middleware(req, res, (err) => {
                if (err) reject(err);
                else resolve();
            })).catch(reject);
        });
    }
}

test('Product model allows null categoryId for restaurant products', () => {
    const doc = new Product({
        storeId: '507f1f77bcf86cd799439011',
        title: 'وجبة شاورما',
        categoryId: null,
    });
    const validationError = doc.validateSync();
    assert.equal(validationError, undefined);
    assert.equal(doc.categoryId, null);
});

test('validateCreateProduct and validateUpdateProduct reject categoryId for restaurant stores', async () => {
    const createReq = {
        body: {
            title: 'وجبة برجر',
            categoryId: '507f1f77bcf86cd799439012',
            price: 25,
            stock: 10,
        },
        files: [{ originalname: 'meal.jpg' }],
        store: { _id: '507f1f77bcf86cd799439011', storeType: STORE_TYPE.RESTAURANT },
    };

    let createStatus = null;
    await runValidators(validateCreateProduct.slice(0, -1), createReq);
    await new Promise((resolve) => {
        const res = {
            status(code) { createStatus = code; return this; },
            json() { resolve(); return this; },
        };
        validateCreateProduct[validateCreateProduct.length - 1](createReq, res, resolve);
    });
    assert.equal(createStatus, 400);

    const validRestaurantCreateReq = {
        body: {
            title: 'وجبة برجر',
            price: 25,
            stock: 10,
        },
        files: [{ originalname: 'meal.jpg' }],
        store: { _id: '507f1f77bcf86cd799439011', storeType: STORE_TYPE.RESTAURANT },
    };
    let validCreateStatus = 200;
    await runValidators(validateCreateProduct.slice(0, -1), validRestaurantCreateReq);
    await new Promise((resolve) => {
        const res = {
            status(code) { validCreateStatus = code; return this; },
            json() { resolve(); return this; },
        };
        validateCreateProduct[validateCreateProduct.length - 1](validRestaurantCreateReq, res, resolve);
    });
    assert.equal(validCreateStatus, 200);

    const updateReq = {
        body: {
            categoryId: '507f1f77bcf86cd799439012',
        },
        files: [],
        store: { _id: '507f1f77bcf86cd799439011', storeType: STORE_TYPE.RESTAURANT },
    };
    let updateStatus = null;
    await runValidators(validateUpdateProduct.slice(0, -1), updateReq);
    await new Promise((resolve) => {
        const res = {
            status(code) { updateStatus = code; return this; },
            json() { resolve(); return this; },
        };
        validateUpdateProduct[validateUpdateProduct.length - 1](updateReq, res, resolve);
    });
    assert.equal(updateStatus, 400);
});

test('validateSellerStore rejects categoryId when storeType is restaurant', async () => {
    const req = {
        body: {
            user: { phoneNumber: '0591234567' },
            store: {
                name: 'مطعم السعادة',
                storeType: STORE_TYPE.RESTAURANT,
                categoryId: '507f1f77bcf86cd799439012',
                openingTime: '09:00',
                closingTime: '23:00',
                address: {
                    region: 'gaza',
                    city: 'gaza-city',
                    detailedAddress: 'شارع عمر المختار، بجانب الساحة',
                    coordinates: { lat: 31.5, lng: 34.46 },
                },
            },
        },
    };
    let status = null;
    let body = null;
    await runValidators([validateSellerStore[8]], req);
    await new Promise((resolve) => {
        const res = {
            status(code) { status = code; return this; },
            json(payload) { body = payload; resolve(); return this; },
        };
        validateSellerStore[validateSellerStore.length - 1](req, res, resolve);
    });
    assert.equal(status, 400);
    assert.match(JSON.stringify(body), /Store category cannot be set for restaurant stores/);
});
