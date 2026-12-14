const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
    roundMoney,
    isMoneyAmount,
    parsePositiveMoney,
    parseNonNegativeMoney,
} = require('../utils/wallet');
const errorHandler = require('../middleware/errorHandler');
const { getCookieOptions } = require('../config/cookies');
const { normalizePalestinianPhone, isValidPalestinianPhone } = require('../utils/phone');
const { escapeRegex } = require('../utils/index');
const { getSignature } = require('../services/jawwalPaySignature.service');
const {
    calculateCommission,
    validateProviderResponse,
} = require('../services/jawwalPayPayment.service');

function createMockRes() {
    const res = {
        statusCode: 200,
        body: null,
        headersSent: false,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
    };
    return res;
}

describe('Wallet money parsing & rounding', () => {
    it('rounds floating-point sums to two decimal places', () => {
        assert.equal(roundMoney(0.1 + 0.2), 0.3);
        assert.equal(roundMoney(19.995), 20);
        assert.equal(isMoneyAmount(12.34), true);
        assert.equal(isMoneyAmount(12.345), false);
    });

    it('parsePositiveMoney rejects 0, negative, and >2 decimals with 400', () => {
        assert.throws(() => parsePositiveMoney(0, 'Deposit amount'), (err) => err.statusCode === 400);
        assert.throws(() => parsePositiveMoney(-5, 'Deposit amount'), (err) => err.statusCode === 400);
        assert.throws(() => parsePositiveMoney(10.123, 'Deposit amount'), (err) => err.statusCode === 400);
        assert.throws(() => parsePositiveMoney('', 'Deposit amount'), (err) => err.statusCode === 400);
        assert.equal(parsePositiveMoney('25.50', 'Deposit amount'), 25.5);
    });

    it('parseNonNegativeMoney allows 0 for split wallet buckets and rejects negatives', () => {
        assert.equal(parseNonNegativeMoney(0, 'Store credit'), 0);
        assert.equal(parseNonNegativeMoney(15.25, 'Withdrawable'), 15.25);
        assert.throws(() => parseNonNegativeMoney(-0.01, 'Store credit'), (err) => err.statusCode === 400);
    });
});

describe('Error handler security & upload error mapping', () => {
    it('maps MulterError to 400 instead of 500', () => {
        const res = createMockRes();
        const err = new Error('File too large');
        err.name = 'MulterError';
        const origConsoleError = console.error;
        console.error = () => {};
        try {
            errorHandler(err, {}, res, () => {});
        } finally {
            console.error = origConsoleError;
        }
        assert.equal(res.statusCode, 400);
        assert.equal(res.body.msg, 'File too large');
    });

    it('hides internal error messages on 500', () => {
        const res = createMockRes();
        const err = new Error('MongoNetworkError: internal topology details');
        const origConsoleError = console.error;
        console.error = () => {};
        try {
            errorHandler(err, {}, res, () => {});
        } finally {
            console.error = origConsoleError;
        }
        assert.equal(res.statusCode, 500);
        assert.equal(res.body.msg, 'Something went wrong');
    });
});

describe('Cookie options', () => {
    it('sets httpOnly, sameSite lax, and millisecond maxAge', () => {
        const opts = getCookieOptions(900);
        assert.equal(opts.httpOnly, true);
        assert.equal(opts.sameSite, 'lax');
        assert.equal(opts.maxAge, 900000);
    });
});

describe('Phone normalization & regex escaping', () => {
    it('normalizes valid Palestinian mobile numbers and rejects invalid ones', () => {
        assert.equal(normalizePalestinianPhone('+970591234567'), '0591234567');
        assert.equal(normalizePalestinianPhone('00970 56-123-4567'), '0561234567');
        assert.equal(normalizePalestinianPhone('591234567'), '0591234567');
        assert.equal(isValidPalestinianPhone('0591234567'), true);
        assert.equal(isValidPalestinianPhone('0521234567'), false);
        assert.equal(normalizePalestinianPhone('invalid'), null);
    });

    it('escapes regex metacharacters to prevent ReDoS/injection', () => {
        const escaped = escapeRegex('a.*+?^${}()|[]\\b');
        assert.doesNotThrow(() => new RegExp(escaped));
        assert.equal(new RegExp(`^${escaped}$`).test('a.*+?^${}()|[]\\b'), true);
        assert.equal(new RegExp(`^${escaped}$`).test('axxxb'), false);
    });
});

describe('Jawwal Pay signing and commission', () => {
    it('uses an empty body hash for bodyless signed requests', () => {
        const signature = getSignature({
            method: 'GET',
            path: '/v1/payments/example',
            timestamp: '1700000000',
            body: null,
            privateKey: 'test-private-key',
        });
        assert.equal(typeof signature, 'string');
        assert.equal(signature.length, 64);
    });

    it('calculates one commission ILS per 100 ILS or fraction', () => {
        assert.equal(calculateCommission(50), 1);
        assert.equal(calculateCommission(70), 1);
        assert.equal(calculateCommission(100), 1);
        assert.equal(calculateCommission(101), 2);
        assert.equal(calculateCommission(145), 2);
        assert.equal(calculateCommission(250), 3);
    });

    it('accepts a fully matching paid provider response', () => {
        const payment = {
            paymentReference: 'pay-123',
            externalReference: 'checkout-key-123',
            amount: 145,
        };
        const result = validateProviderResponse(payment, {
            status: 'paid',
            outcome: 'PAID',
            payment_reference: 'pay-123',
            amount: 145,
            currency: 'ILS',
            external_reference: 'checkout-key-123',
            provider_transaction_id: 'provider-transaction-123',
            payment_provider_reference: 'gateway-reference-123',
        }, { requirePaid: true });
        assert.equal(result.status, 'paid');
    });

    it('rejects mismatched paid amount, currency, and external reference', () => {
        const payment = {
            paymentReference: 'pay-123',
            externalReference: 'checkout-key-123',
            amount: 145,
        };
        const base = {
            status: 'paid',
            outcome: 'PAID',
            payment_reference: 'pay-123',
            amount: 145,
            currency: 'ILS',
            external_reference: 'checkout-key-123',
            provider_transaction_id: 'provider-transaction-123',
            payment_provider_reference: 'gateway-reference-123',
        };
        assert.throws(
            () => validateProviderResponse(payment, { ...base, amount: 146 }, { requirePaid: true }),
            (err) => err.statusCode === 409
        );
        assert.throws(
            () => validateProviderResponse(payment, { ...base, currency: 'USD' }, { requirePaid: true }),
            (err) => err.statusCode === 409
        );
        assert.throws(
            () => validateProviderResponse(payment, { ...base, external_reference: 'other-key' }, { requirePaid: true }),
            (err) => err.statusCode === 409
        );
    });

    it('rejects paid responses missing required provider fields', () => {
        const payment = {
            paymentReference: 'pay-123',
            externalReference: 'checkout-key-123',
            amount: 145,
        };
        assert.throws(
            () => validateProviderResponse(payment, {
                status: 'paid',
                payment_reference: 'pay-123',
                amount: 145,
                currency: 'ILS',
            }, { requirePaid: true }),
            (err) => err.statusCode === 502
        );
    });
});
