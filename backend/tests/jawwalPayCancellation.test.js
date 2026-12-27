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

test("confirmCheckoutPayment falls back to translated 422 message on unrecognized payment_confirm_failed", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    t.mock.method(JawwalPayment, "findOne", async () => ({
        _id: paymentId,
        userId,
        status: "otp_sent",
        paymentReference: "PAY-ABC2",
        confirmClaimExpiresAt: null,
    }));
    t.mock.method(JawwalPayment, "findOneAndUpdate", async () => ({
        _id: paymentId,
        userId,
        status: "otp_sent",
        paymentReference: "PAY-ABC2",
    }));
    t.mock.method(JawwalPayment, "updateOne", async () => ({ acknowledged: true }));

    const err = new Error("Provider failed to confirm payment");
    err.statusCode = 422;
    err.providerCode = "payment_confirm_failed";
    err.providerMessage = "ERR_901_UNKNOWN_GATEWAY_REASON";
    t.mock.method(jawwalPayProvider, "confirmPayment", async () => {
        throw err;
    });

    await assert.rejects(
        () => jawwalPayPayment.confirmCheckoutPayment({ paymentId, userId, otp: "12345" }),
        (thrown) => {
            assert.equal(thrown.statusCode, 422);
            assert.equal(thrown.message, "Jawwal Pay confirmation failed");
            assert.equal(
                translateErrorMessage(thrown.message),
                "تعذر إتمام الدفع عبر جوال باي. يرجى التأكد من توفر رصيد كافٍ في محفظتك والمحاولة مرة أخرى."
            );
            return true;
        }
    );
});

test("initiateCheckoutPayment and reconcileUnknownPayments recover unreferenced unknown payments using providerIdempotencyKey", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const unknownPayment = {
        _id: paymentId,
        userId,
        status: "unknown",
        providerStatus: "unknown",
        paymentReference: null,
        providerIdempotencyKey: "idemp-unknown-1",
        externalReference: "idemp-unknown-1",
        amount: 60,
        mobile: "0591234567",
        confirmClaimExpiresAt: null,
        reservationReleasedAt: null,
        reservationConvertedAt: null,
    };

    t.mock.method(JawwalPayment, "find", () => ({
        sort: () => ({
            limit: () => ({
                lean: async () => [unknownPayment],
            }),
        }),
    }));
    t.mock.method(JawwalPayment, "findById", async () => unknownPayment);

    let claimedFilter = null;
    t.mock.method(JawwalPayment, "findOneAndUpdate", async (filter, update) => {
        if (filter?.status?.$in) {
            claimedFilter = filter;
            return { ...unknownPayment, confirmClaimExpiresAt: update.$set.confirmClaimExpiresAt };
        }
        return {
            ...unknownPayment,
            status: "otp_sent",
            providerStatus: "otp_sent",
            paymentReference: "PAY-RECOVERED-1",
        };
    });
    t.mock.method(JawwalPayment, "updateOne", async () => ({ acknowledged: true }));
    t.mock.method(jawwalPayProvider, "createPayment", async ({ idempotencyKey }) => {
        assert.equal(idempotencyKey, "idemp-unknown-1");
        return {
            status: "otp_sent",
            payment_reference: "PAY-RECOVERED-1",
            remaining_otp_attempts: 3,
        };
    });

    const reconciled = await jawwalPayPayment.reconcileUnknownPayments({ limit: 10 });
    assert.ok(claimedFilter.status.$in.includes("unknown"));
    assert.equal(reconciled.length, 1);
    assert.equal(reconciled[0].status, "otp_sent");
    assert.equal(reconciled[0].paymentReference, "PAY-RECOVERED-1");
});

test("cancelCheckoutPayment cancels payments in otp_rejected state and releases reservation", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const variantId = new mongoose.Types.ObjectId();

    let currentStatus = "otp_rejected";
    let released = false;
    const makePayment = () => ({
        _id: paymentId,
        userId,
        status: currentStatus,
        providerStatus: currentStatus,
        paymentReference: "PAY-OTP-REJ-1",
        reservationItems: [{ variantId, productId: new mongoose.Types.ObjectId(), quantity: 1 }],
        reservationReleasedAt: released ? new Date() : null,
        reservationConvertedAt: null,
        async save() {
            return this;
        },
    });

    t.mock.method(JawwalPayment, "findOne", (filter) => {
        if (filter?._id && Object.keys(filter).length === 1) {
            return { session: async () => makePayment() };
        }
        return Promise.resolve(makePayment());
    });
    t.mock.method(JawwalPayment, "findById", () => ({
        lean: async () => makePayment(),
    }));
    t.mock.method(jawwalPayProvider, "getPayment", async () => ({
        status: currentStatus,
        payment_reference: "PAY-OTP-REJ-1",
    }));
    t.mock.method(jawwalPayProvider, "cancelPayment", async () => {
        currentStatus = "cancelled";
        return { status: "cancelled", payment_reference: "PAY-OTP-REJ-1" };
    });
    t.mock.method(JawwalPayment, "findOneAndUpdate", async (_filter, update) => {
        if (update?.$set?.status) currentStatus = update.$set.status;
        return makePayment();
    });
    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    const Variant = require("../models/Variant");
    t.mock.method(Variant, "findOneAndUpdate", async () => {
        released = true;
        return {};
    });

    const cancelled = await jawwalPayPayment.cancelCheckoutPayment({ paymentId, userId });
    assert.equal(cancelled.status, "cancelled");
    assert.equal(released, true);
});

test("releaseExpiredJawwalReservations keeps payment unknown and preserves reservation when provider cancelPayment fails", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const variantId = new mongoose.Types.ObjectId();

    let paymentState = {
        _id: paymentId,
        userId,
        status: "otp_sent",
        providerStatus: "otp_sent",
        paymentReference: "PAY-EXP-FAIL-1",
        reservationItems: [{ variantId, productId: new mongoose.Types.ObjectId(), quantity: 2 }],
        reservationExpiresAt: new Date(Date.now() - 60_000),
        reservationReleasedAt: null,
        reservationConvertedAt: null,
    };
    let released = false;

    t.mock.method(JawwalPayment, "find", () => ({
        sort: () => ({
            limit: () => ({
                lean: async () => [paymentState],
            }),
        }),
    }));
    t.mock.method(jawwalPayProvider, "getPayment", async () => ({
        status: "otp_sent",
        payment_reference: "PAY-EXP-FAIL-1",
    }));
    t.mock.method(JawwalPayment, "findOneAndUpdate", async (_filter, update) => {
        if (update?.$set) {
            paymentState = { ...paymentState, ...update.$set };
        }
        return paymentState;
    });
    t.mock.method(jawwalPayProvider, "cancelPayment", async () => {
        const err = new Error("Gateway unavailable");
        err.statusCode = 502;
        throw err;
    });
    t.mock.method(JawwalPayment, "updateOne", async (_filter, update) => {
        if (update?.$set) {
            paymentState = { ...paymentState, ...update.$set };
        }
        return { acknowledged: true };
    });
    const Variant = require("../models/Variant");
    t.mock.method(Variant, "findOneAndUpdate", async () => {
        released = true;
        return {};
    });

    const releasedIds = await jawwalPayPayment.releaseExpiredJawwalReservations({ limit: 10 });
    assert.deepEqual(releasedIds, []);
    assert.equal(paymentState.status, "unknown");
    assert.equal(released, false);
});

test("initiateCheckoutPayment marks payment unknown on network or 5xx error instead of leaving it to fail prematurely", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    let paymentState = {
        _id: paymentId,
        userId,
        status: "pending",
        providerStatus: null,
        paymentReference: null,
        providerIdempotencyKey: "idemp-net-1",
        externalReference: "idemp-net-1",
        amount: 45,
        mobile: "0591234567",
        confirmClaimExpiresAt: null,
    };

    t.mock.method(JawwalPayment, "findById", (id) => {
        if (String(id) !== String(paymentId)) return null;
        return {
            lean: async () => paymentState,
            ...paymentState,
        };
    });
    t.mock.method(JawwalPayment, "findOneAndUpdate", async () => paymentState);
    t.mock.method(JawwalPayment, "updateOne", async (_filter, update) => {
        if (update?.$set) paymentState = { ...paymentState, ...update.$set };
        return { acknowledged: true };
    });
    t.mock.method(jawwalPayProvider, "createPayment", async () => {
        throw new TypeError("fetch failed");
    });

    const result = await jawwalPayPayment.initiateCheckoutPayment(paymentId);
    assert.equal(result.status, "unknown");
    assert.equal(result.providerStatus, "unknown");
});
