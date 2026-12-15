const test = require('node:test');
const assert = require('node:assert/strict');
const Store = require('../models/Store');
const { validatePayoutAccounts } = require('../schemas/storeSchema');
const { getPayoutAccounts, updatePayoutAccounts } = require('../controllers/storeController');
const { validationResult } = require('express-validator');

const storeId = '111111111111111111111111';
const account = { transferProvider: 'palestine', accountNumber: 'AB 123', accountName: 'Example' };
const res = () => ({
    set(key, value) { this[key] = value; },
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; },
});
const unexpected = err => { throw err; };

test('payout accounts are excluded from normal store reads, including populated profiles', () => {
    assert.equal(Store.schema.path('payoutAccounts').options.select, false);
    assert.equal(Store.schema.path('payoutAccountsRevision').options.select, false);
});

test('validate payout account edits, removal, provider and normalized duplicates', async () => {
    const valid = async (accounts, revision = 0) => {
        const req = { body: { storeId, accounts, revision } };
        for (const validator of validatePayoutAccounts.slice(0, -1)) await validator.run(req);
        return validationResult(req).isEmpty();
    };
    assert.equal(await valid([account]), true);
    assert.equal(await valid([]), true);
    assert.equal(await valid([account], -1), false);
    assert.equal(await valid([account, { ...account, accountNumber: 'ab123' }]), false);
    assert.equal(await valid([{ ...account, transferProvider: 'unknown' }]), false);
    assert.equal(await valid([{ ...account, accountName: '  ' }]), false);
});

test('owner and admin reads are scoped, uncached and support older stores', async t => {
    const ids = [];
    t.mock.method(Store, 'findOne', filter => {
        ids.push(filter._id);
        return { select: () => ({ lean: async () => ({ _id: filter._id }) }) };
    });
    for (const req of [{ params: {}, store: { _id: storeId } }, { params: { id: 'admin-target' } }]) {
        const result = res();
        await getPayoutAccounts(req, result, unexpected);
        assert.equal(result['Cache-Control'], 'private, no-store');
        assert.deepEqual(result.data, { storeId: ids.at(-1), revision: 0, accounts: [] });
    }
    assert.deepEqual(ids, [storeId, 'admin-target']);
});

test('saving binds the signed-in store and owner, rejects stale writes and never changes balances', async t => {
    let revision = 0;
    t.mock.method(Store, 'findOneAndUpdate', (filter, update, options) => {
        assert.equal(filter.ownerId, 'seller');
        assert.equal(filter._id, storeId);
        assert.equal(filter.isDeleted, false);
        assert.equal(options.runValidators, true);
        assert.deepEqual(update, { $set: { payoutAccounts: [account] }, $inc: { payoutAccountsRevision: 1 } });
        const matches = filter.payoutAccountsRevision.$in?.includes(revision) || filter.payoutAccountsRevision === revision;
        return { select: () => ({ lean: async () => matches
            ? { _id: storeId, payoutAccounts: [account], payoutAccountsRevision: ++revision } : null }) };
    });
    const req = { store: { _id: storeId }, user: { _id: 'seller' }, body: { storeId, revision: 0, accounts: [account] } };
    const result = res();
    await updatePayoutAccounts(req, result, unexpected);
    assert.equal(result.data.revision, 1);
    await updatePayoutAccounts(req, result, unexpected);
    assert.equal(result.code, 409);
    req.body = { ...req.body, storeId: 'other', revision: 1 };
    await updatePayoutAccounts(req, result, unexpected);
    assert.equal(result.code, 409);
    assert.equal(revision, 1);
});
