const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const {
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    TRANSFER_PROVIDER_VALUES,
} = require("../constants/enums");
const Transaction = require("../models/Transaction.model");
const Wallet = require("../models/Wallet");
const WalletIdempotency = require("../models/WalletIdempotency");
const User = require("../models/User");
const { getArabicErrorMessage } = require("../utils/responses");
const { createDeposit } = require("../services/deposit.service");
const { createWithdrawal } = require("../services/withdrawal.service");
const { ensureNoPendingDeposit } = require("../controllers/deposit.controller");

function mockSessionAndIdempotency(t) {
    const session = {
        withTransaction: async (fn) => fn(session),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => session);
    t.mock.method(WalletIdempotency, "findOne", () => ({
        session: () => ({ lean: async () => null }),
    }));
    t.mock.method(WalletIdempotency, "create", async (docs) => docs);
    t.mock.method(User, "find", () => ({
        select: () => ({ session: () => ({ lean: async () => [] }) }),
    }));
    return session;
}

test("Transaction schema declares partial unique index for pending deposit and withdrawal per user", () => {
    const indexes = Transaction.schema.indexes();
    const pendingIndex = indexes.find(([fields, options]) =>
        fields.userId === 1 &&
        fields.type === 1 &&
        options?.unique === true &&
        options?.partialFilterExpression?.status === TRANSACTION_STATUS.PENDING
    );
    assert.ok(pendingIndex, "Expected partial unique index on { userId: 1, type: 1 } for pending requests");
    assert.deepEqual(
        pendingIndex[1].partialFilterExpression.type.$in,
        [TRANSACTION_TYPE.DEPOSIT, TRANSACTION_TYPE.WITHDRAWAL]
    );
});

test("pending deposit and withdrawal conflicts resolve to localized Arabic messages", () => {
    assert.match(
        getArabicErrorMessage(409, "You already have a pending deposit request"),
        /طلب شحن معلق/
    );
    assert.match(
        getArabicErrorMessage(409, "You already have a pending withdrawal request"),
        /طلب سحب معلق/
    );
});

test("createDeposit rejects when user already has a pending deposit and skips transaction creation", async (t) => {
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();
    mockSessionAndIdempotency(t);

    t.mock.method(Wallet, "findOne", () => ({
        session: async () => ({ _id: walletId, userId }),
    }));
    t.mock.method(Transaction, "findOne", () => ({
        session: async () => ({ _id: new mongoose.Types.ObjectId() }),
    }));
    const createTxMock = t.mock.method(Transaction, "create", async () => {
        throw new Error("should not create transaction");
    });

    await assert.rejects(
        () => createDeposit({
            userId,
            amount: 50,
            transferProvider: TRANSFER_PROVIDER_VALUES[0],
            proofImage: "https://example.com/receipt.jpg",
            idempotencyKey: "key-12345678",
        }),
        (err) => err.statusCode === 409 && err.message === "You already have a pending deposit request"
    );

    assert.equal(createTxMock.mock.callCount(), 0);
});

test("createDeposit maps MongoDB 11000 duplicate pending index error to 409", async (t) => {
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();
    mockSessionAndIdempotency(t);

    t.mock.method(Wallet, "findOne", () => ({
        session: async () => ({ _id: walletId, userId }),
    }));
    t.mock.method(Transaction, "findOne", () => ({ session: async () => null }));
    t.mock.method(Transaction, "create", async () => {
        const dupErr = new Error("E11000 duplicate key error");
        dupErr.code = 11000;
        dupErr.keyPattern = { userId: 1, type: 1 };
        throw dupErr;
    });

    await assert.rejects(
        () => createDeposit({
            userId,
            amount: 50,
            transferProvider: TRANSFER_PROVIDER_VALUES[0],
            proofImage: "https://example.com/receipt.jpg",
            idempotencyKey: "key-12345678",
        }),
        (err) => err.statusCode === 409 && err.message === "You already have a pending deposit request"
    );
});

test("createDeposit succeeds when user has no pending deposit", async (t) => {
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();
    const txId = new mongoose.Types.ObjectId();
    mockSessionAndIdempotency(t);

    t.mock.method(Wallet, "findOne", () => ({
        session: async () => ({ _id: walletId, userId }),
    }));
    t.mock.method(Transaction, "findOne", (filter) => {
        assert.equal(filter.userId, userId);
        assert.equal(filter.type, TRANSACTION_TYPE.DEPOSIT);
        assert.equal(filter.status, TRANSACTION_STATUS.PENDING);
        return { session: async () => null };
    });
    const createTxMock = t.mock.method(Transaction, "create", async ([data]) => ([{
        _id: txId,
        ...data,
    }]));

    const result = await createDeposit({
        userId,
        amount: 75,
        transferProvider: TRANSFER_PROVIDER_VALUES[0],
        proofImage: "https://example.com/receipt.jpg",
        idempotencyKey: "key-12345678",
    });

    assert.equal(result._id, txId);
    assert.equal(createTxMock.mock.callCount(), 1);
});

test("createWithdrawal rejects when user already has a pending withdrawal before deducting balance", async (t) => {
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();
    mockSessionAndIdempotency(t);

    t.mock.method(Wallet, "findOne", () => ({
        session: async () => ({
            _id: walletId,
            userId,
            withdrawableBalance: 200,
        }),
    }));
    t.mock.method(Transaction, "findOne", (filter) => {
        assert.equal(filter.type, TRANSACTION_TYPE.WITHDRAWAL);
        assert.equal(filter.status, TRANSACTION_STATUS.PENDING);
        return { session: async () => ({ _id: new mongoose.Types.ObjectId() }) };
    });
    const decreaseMock = t.mock.method(Wallet, "updateOne", async () => {
        throw new Error("should not deduct balance");
    });
    const createTxMock = t.mock.method(Transaction, "create", async () => {
        throw new Error("should not create transaction");
    });

    await assert.rejects(
        () => createWithdrawal({
            userId,
            amount: 50,
            payoutDetails: {
                transferProvider: TRANSFER_PROVIDER_VALUES[0],
                accountNumber: "0599000000",
                accountName: "Test User",
            },
            idempotencyKey: "key-12345678",
        }),
        (err) => err.statusCode === 409 && err.message === "You already have a pending withdrawal request"
    );

    assert.equal(decreaseMock.mock.callCount(), 0);
    assert.equal(createTxMock.mock.callCount(), 0);
});

test("createWithdrawal maps MongoDB 11000 duplicate pending index error to 409", async (t) => {
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();
    mockSessionAndIdempotency(t);

    t.mock.method(Wallet, "findOne", () => ({
        session: async () => ({
            _id: walletId,
            userId,
            withdrawableBalance: 200,
        }),
    }));
    t.mock.method(Transaction, "findOne", () => ({ session: async () => null }));
    t.mock.method(Wallet, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Transaction, "create", async () => {
        const dupErr = new Error("E11000 duplicate key error");
        dupErr.code = 11000;
        dupErr.keyPattern = { userId: 1, type: 1 };
        throw dupErr;
    });

    await assert.rejects(
        () => createWithdrawal({
            userId,
            amount: 50,
            payoutDetails: {
                transferProvider: TRANSFER_PROVIDER_VALUES[0],
                accountNumber: "0599000000",
                accountName: "Test User",
            },
            idempotencyKey: "key-12345678",
        }),
        (err) => err.statusCode === 409 && err.message === "You already have a pending withdrawal request"
    );
});

test("ensureNoPendingDeposit blocks fresh request with pending deposit before upload but allows idempotent replay", async (t) => {
    const userId = new mongoose.Types.ObjectId();

    t.mock.method(WalletIdempotency, "exists", async () => null);
    t.mock.method(Transaction, "findOne", async () => ({ _id: new mongoose.Types.ObjectId() }));

    let forwardedErr = null;
    await ensureNoPendingDeposit(
        { user: { _id: userId }, get: () => "fresh-key-1234" },
        {},
        (err) => { forwardedErr = err || null; }
    );
    assert.equal(forwardedErr?.statusCode, 409);
    assert.equal(forwardedErr?.message, "You already have a pending deposit request");

    t.mock.method(WalletIdempotency, "exists", async () => ({ _id: new mongoose.Types.ObjectId() }));
    let replayErr = null;
    let calledNext = false;
    await ensureNoPendingDeposit(
        { user: { _id: userId }, get: () => "replay-key-1234" },
        {},
        (err) => {
            calledNext = true;
            replayErr = err || null;
        }
    );
    assert.equal(calledNext, true);
    assert.equal(replayErr, null);
});
