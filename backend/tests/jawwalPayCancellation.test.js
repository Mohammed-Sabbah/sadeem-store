const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const JawwalPayment = require("../models/JawwalPayment.model");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/Transaction.model");
const jawwalPayProvider = require("../services/jawwalPayProvider.service");
const jawwalPayPayment = require("../services/jawwalPayPayment.service");
const { translateErrorMessage } = require("../utils/errorMessages");
const { TRANSACTION_TYPE, TRANSACTION_STATUS } = require("../constants/enums");

test("jawwalPayProvider captures data.error and data.provider_message on 422 ErrorResponse", async (t) => {
    const prevAuthMode = process.env.JAWAL_PAY_AUTH_MODE;
    const prevUser = process.env.JAWAL_PAY_USERNAME;
    const prevPass = process.env.JAWAL_PAY_PASSWORD;
    const prevKey = process.env.JAWAL_PAY_PRIVATE_KEY;

    process.env.JAWAL_PAY_AUTH_MODE = "BASIC";
    process.env.JAWAL_PAY_USERNAME = "api@client.com";
    process.env.JAWAL_PAY_PASSWORD = "secret";
    process.env.JAWAL_PAY_PRIVATE_KEY = "private-key";

    t.mock.method(global, "fetch", async () => ({
        ok: false,
        status: 422,
        json: async () => ({
            error: "payment_confirm_failed",
            message: "Provider failed to confirm payment",
            request_id: "req-123",
            provider_message: "Insufficient balance in customer wallet",
        }),
    }));

    try {
        await assert.rejects(
            () => jawwalPayProvider.confirmPayment("PAY-123", "12345"),
            (err) => {
                assert.equal(err.statusCode, 422);
                assert.equal(err.providerCode, "payment_confirm_failed");
                assert.equal(err.providerMessage, "Insufficient balance in customer wallet");
                return true;
            }
        );
    } finally {
        process.env.JAWAL_PAY_AUTH_MODE = prevAuthMode;
        process.env.JAWAL_PAY_USERNAME = prevUser;
        process.env.JAWAL_PAY_PASSWORD = prevPass;
        process.env.JAWAL_PAY_PRIVATE_KEY = prevKey;
    }
});

test("confirmCheckoutPayment maps insufficient balance provider_message to translated 422 error", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    t.mock.method(JawwalPayment, "findOne", async () => ({
        _id: paymentId,
        userId,
        status: "otp_sent",
        paymentReference: "PAY-ABC",
        confirmClaimExpiresAt: null,
    }));
    t.mock.method(JawwalPayment, "findOneAndUpdate", async () => ({
        _id: paymentId,
        userId,
        status: "otp_sent",
        paymentReference: "PAY-ABC",
    }));
    t.mock.method(JawwalPayment, "updateOne", async () => ({ acknowledged: true }));

    const err = new Error("Provider failed to confirm payment");
    err.statusCode = 422;
    err.providerCode = "payment_confirm_failed";
    err.providerMessage = "Insufficient balance";
    t.mock.method(jawwalPayProvider, "confirmPayment", async () => {
        throw err;
    });

    await assert.rejects(
        () => jawwalPayPayment.confirmCheckoutPayment({ paymentId, userId, otp: "12345" }),
        (thrown) => {
            assert.equal(thrown.statusCode, 422);
            assert.equal(thrown.message, "Insufficient Jawwal Pay balance");
            assert.equal(
                translateErrorMessage(thrown.message),
                "رصيد محفظة جوال باي غير كافٍ لإتمام العملية."
            );
            return true;
        }
    );
});

test("refundJawwalOrder credits full paid amount to customer storeCreditBalance after OTP payment", async (t) => {
    const orderGroupId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();

    let walletStoreCredit = 0;
    const createdTransactions = [];

    t.mock.method(JawwalPayment, "findOne", () => ({
        session: async () => ({
            _id: new mongoose.Types.ObjectId(),
            orderGroupId,
            userId,
            status: "paid",
            amount: 125.5,
        }),
    }));

    t.mock.method(Wallet, "findOneAndUpdate", async () => ({
        _id: walletId,
        userId,
        storeCreditBalance: walletStoreCredit,
        withdrawableBalance: 0,
    }));

    t.mock.method(WalletTransaction, "find", () => ({
        select: () => ({
            session: () => ({
                lean: async () => [],
            }),
        }),
    }));

    t.mock.method(Wallet, "updateOne", async (filter, update) => {
        assert.equal(String(filter.userId), String(userId));
        walletStoreCredit += update.$inc.storeCreditBalance;
        assert.equal(update.$inc.withdrawableBalance, 0);
        return { matchedCount: 1 };
    });

    t.mock.method(WalletTransaction, "create", async (docs) => {
        const doc = Array.isArray(docs) ? docs[0] : docs;
        createdTransactions.push(doc);
        return Array.isArray(docs) ? [doc] : doc;
    });

    await jawwalPayPayment.refundJawwalOrder(
        { orderGroupId, userId, idempotencyKey: "cancel-1" },
        {}
    );

    assert.equal(walletStoreCredit, 125.5);
    assert.equal(createdTransactions.length, 1);
    assert.equal(createdTransactions[0].type, TRANSACTION_TYPE.REFUND);
    assert.equal(createdTransactions[0].status, TRANSACTION_STATUS.APPROVED);
    assert.equal(createdTransactions[0].amount, 125.5);
    assert.deepEqual(createdTransactions[0].allocations, {
        storeCreditBalance: 125.5,
        withdrawableBalance: 0,
    });
});

test("refundJawwalItemsCancellation and subsequent refundJawwalOrder only refund remaining paid balance", async (t) => {
    const orderGroupId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();

    let walletStoreCredit = 0;
    const approvedRefunds = [];

    t.mock.method(JawwalPayment, "findOne", () => ({
        session: async () => ({
            _id: new mongoose.Types.ObjectId(),
            orderGroupId,
            userId,
            status: "paid",
            amount: 100,
        }),
    }));

    t.mock.method(Wallet, "findOneAndUpdate", async () => ({
        _id: walletId,
        userId,
    }));

    t.mock.method(WalletTransaction, "find", () => ({
        select: () => ({
            session: () => ({
                lean: async () => [...approvedRefunds],
            }),
        }),
    }));

    t.mock.method(Wallet, "updateOne", async (_filter, update) => {
        walletStoreCredit += update.$inc.storeCreditBalance;
        return { matchedCount: 1 };
    });

    t.mock.method(WalletTransaction, "create", async (docs) => {
        const doc = Array.isArray(docs) ? docs[0] : docs;
        approvedRefunds.push({ amount: doc.amount });
        return Array.isArray(docs) ? [doc] : doc;
    });

    await jawwalPayPayment.refundJawwalItemsCancellation(
        { orderGroupId, userId, amount: 30, idempotencyKey: "item-1" },
        {}
    );
    await jawwalPayPayment.refundJawwalOrder(
        { orderGroupId, userId, idempotencyKey: "cancel-rest" },
        {}
    );

    assert.equal(walletStoreCredit, 100);
    assert.deepEqual(approvedRefunds, [{ amount: 30 }, { amount: 70 }]);
});

test("refundJawwalOrder falls back to externalPaymentReference and links orderGroupId", async (t) => {
    const orderGroupId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();

    let walletStoreCredit = 0;
    let savedPayment = false;
    const paymentDoc = {
        _id: new mongoose.Types.ObjectId(),
        orderGroupId: null,
        userId,
        status: "paid_pending_order",
        providerStatus: "paid",
        externalReference: "ext-ref-25",
        amount: 25,
        save: async () => {
            savedPayment = true;
        },
    };

    let findCall = 0;
    t.mock.method(JawwalPayment, "findOne", () => ({
        session: async () => {
            findCall += 1;
            return findCall === 1 ? null : paymentDoc;
        },
    }));
    t.mock.method(Wallet, "findOneAndUpdate", async () => ({ _id: walletId, userId }));
    t.mock.method(WalletTransaction, "find", () => ({
        select: () => ({ session: () => ({ lean: async () => [] }) }),
    }));
    t.mock.method(Wallet, "updateOne", async (_filter, update) => {
        walletStoreCredit += update.$inc.storeCreditBalance;
        return { matchedCount: 1 };
    });
    t.mock.method(WalletTransaction, "create", async (docs) => docs);

    await jawwalPayPayment.refundJawwalOrder(
        { orderGroupId, userId, externalPaymentReference: "ext-ref-25", idempotencyKey: "cancel-ext" },
        {}
    );

    assert.equal(savedPayment, true);
    assert.equal(String(paymentDoc.orderGroupId), String(orderGroupId));
    assert.equal(walletStoreCredit, 25);
});

test("refundJawwalOrder throws 404 instead of silently skipping when paid JawwalPayment is missing", async (t) => {
    const orderGroupId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    t.mock.method(JawwalPayment, "findOne", () => ({
        session: async () => null,
    }));

    await assert.rejects(
        () => jawwalPayPayment.refundJawwalOrder({ orderGroupId, userId }, {}),
        (err) => {
            assert.equal(err.statusCode, 404);
            assert.equal(err.message, "Jawwal Pay payment not found");
            return true;
        }
    );
});
