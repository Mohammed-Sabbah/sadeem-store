const test = require('node:test');
const assert = require('node:assert/strict');
const Region = require('../models/Region');
const { GAZA_REGIONS } = require('../constants/gaza-regions');
const { createRegion } = require('../controllers/regionController');
const { assertRegionsAreActive } = require('../services/region.service');
const { validateSellerStore, validateUpdateMyStore } = require('../schemas/storeSchema');

const address = {
    region: 'central',
    city: 'deir_albalah',
    detailedAddress: '  Main street  ',
    coordinates: { lat: '31.4', lng: '34.35' },
};

function mockRegions(t) {
    return t.mock.method(Region, 'find', filter => ({
        select() { return this; },
        async lean() {
            assert.equal(filter.isActive, true);
            return filter.id.$in.includes('central')
                ? [{ id: 'central', cities: [{ id: 'deir_albalah' }] }]
                : [];
        },
    }));
}

async function validate(schema, body) {
    const req = { body: structuredClone(body) };
    const res = {
        status(code) { this.code = code; return this; },
        json(data) { this.data = data; },
    };
    for (const validator of schema) {
        if (validator.run) await validator.run(req);
        else await validator(req, res, err => { if (err) throw err; });
        if (res.code) break;
    }
    return { status: res.code || 200, body: req.body };
}

for (const [name, submit] of [
    ['registration', value => validate(validateSellerStore, { store: { name: 'Shop', address: value } })],
    ['profile edit', value => validate(validateUpdateMyStore, { address: value })],
]) {
    test(name + ' requires a complete store address in an active region and matching city', async t => {
        mockRegions(t);
        for (const invalid of [null, {}, { detailedAddress: 'Main street' }, { ...address, region: 'inactive' },
            { ...address, city: 'unknown' }, { ...address, detailedAddress: '  ab  ' },
            { ...address, coordinates: undefined }]) {
            assert.equal((await submit(invalid)).status, 400, JSON.stringify(invalid));
        }
        const result = await submit(address);
        assert.equal(result.status, 200);
        const saved = (result.body.store || result.body).address;
        assert.equal(saved.detailedAddress, 'Main street');
        assert.deepEqual(saved.coordinates, { lat: 31.4, lng: 34.35 });
    });

    test(name + ' checks both Gaza coordinate limits and rejects nonscalar values', async t => {
        mockRegions(t);
        for (const [lat, lng] of [[31.18, 34.15], [31.62, 34.60]]) {
            assert.equal((await submit({ ...address, coordinates: { lat, lng } })).status, 200);
        }
        for (const [lat, lng] of [[31.17, 34.35], [31.63, 34.35], [31.4, 34.14], [31.4, 34.61],
            [[31.4], 34.35], [31.4, [34.35]], [true, 34.35], [31.4, undefined]]) {
            assert.equal((await submit({ ...address, coordinates: { lat, lng } })).status, 400);
        }
    });
}

test('profile edits skip absent addresses and propagate region lookup failures', async t => {
    const find = t.mock.method(Region, 'find', () => { throw new Error('Region query failed'); });
    assert.equal((await validate(validateUpdateMyStore, { name: 'Shop', isTemporarilyPaused: true })).status, 200);
    assert.equal(find.mock.callCount(), 0);
    await assert.rejects(validate(validateUpdateMyStore, { address }), /Region query failed/);
});

test('new regions default to central only and respect explicit admin choices', async t => {
    t.mock.method(Region, 'create', async data => new Region(data));
    async function create(id, isActive) {
        const res = { status() { return this; }, json(body) { return body.region; } };
        return createRegion({ body: { id, isActive } }, res, err => { throw err; });
    }
    for (const { id } of GAZA_REGIONS) {
        assert.equal((await create(id)).isActive, id === 'central', id);
    }
    assert.equal((await create('central', false)).isActive, false);
    assert.equal((await create('khan_younis', true)).isActive, true);
});

test('admin activation controls seller signup independently of customer destinations', async t => {
    const region = structuredClone(GAZA_REGIONS.find(item => item.id === 'khan_younis'));
    region.isActive = false;
    t.mock.method(Region, 'find', filter => ({
        select() { return this; },
        async lean() { return filter.isActive && !region.isActive ? [] : [region]; },
    }));
    const signup = () => validate(validateSellerStore, { store: {
        name: 'Restaurant', storeType: 'restaurant', openingTime: '09:00', closingTime: '20:00',
        address: { ...address, region: region.id, city: region.cities[0].id, coordinates: region.center },
    } });
    assert.equal((await signup()).status, 400);
    await assertRegionsAreActive([region.id]);
    region.isActive = true;
    assert.equal((await signup()).status, 200);
});
