const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { serializeAdminTask } = require('../services/deliveryTask.service');
const { getHebronDayStart } = require('../services/deliveryBoard.service');
const { createPaymentAccount } = require('../services/paymentAccount.service');

describe('Delivery Board & Admin Serialization', () => {
    it('serializeAdminTask returns codeUnavailable: true instead of throwing 409 on broken code', () => {
        const brokenTask = {
            _id: '660000000000000000000001',
            type: 'COLLECTING',
            status: 'assigned',
            verificationCodes: [
                {
                    orderGroupId: null,
                    encryptedCode: '',
                    encryptionIv: '',
                    encryptionTag: '',
                    usedAt: null,
                },
            ],
        };
        const result = serializeAdminTask(brokenTask);
        assert.equal(result.codeUnavailable, true);
        assert.equal(result.verificationCode, undefined);
    });

    it('getHebronDayStart returns a valid Date before or equal to now', () => {
        const now = new Date('2026-12-13T12:00:00.000Z');
        const start = getHebronDayStart(now);
        assert.ok(start instanceof Date);
        assert.ok(start.getTime() <= now.getTime());
        assert.ok(now.getTime() - start.getTime() < 24 * 60 * 60 * 1000);
    });
});

describe('PaymentAccount validation', () => {
    it('rejects missing required fields and invalid provider with 400', async () => {
        await assert.rejects(
            () => createPaymentAccount({ provider: 'invalid', code: 'TEST' }),
            (err) => err.statusCode === 400
        );
    });
});
