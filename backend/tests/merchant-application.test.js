const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { login } = require('../controllers/authController');
const User = require('../models/User');
const Store = require('../models/Store');

test('login discloses pending/rejected only after seller verification, without setting session cookies', async t => {
    const user = { role: 'seller', _id: 'owner', status: 'pendingApproval', isPhoneVerified: true };
    const store = { approveStatus: 'pending', status: 'active' };
    t.mock.method(User, 'findOne', () => ({ select: async () => user }));
    t.mock.method(Store, 'findOne', async () => store);
    t.mock.method(bcrypt, 'compare', async password => password === 'correct');
    const attempt = async password => {
        const res = {
            status(code) { this.code = code; return this; },
            json(data) { this.data = data; },
        };
        await login({ body: { password } }, res, assert.ifError);
        return [res.code, res.data.merchantApprovalStatus];
    };
    assert.deepEqual(await attempt('wrong'), [401, undefined]);
    assert.deepEqual(await attempt('correct'), [403, 'pending']);
    store.approveStatus = 'rejected';
    store.status = 'inActive';
    assert.deepEqual(await attempt('correct'), [403, 'rejected']);
    store.isDeleted = true;
    assert.deepEqual(await attempt('correct'), [403, undefined]);
});
