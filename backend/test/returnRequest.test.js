const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const {
    calculateFinancialBreakdown,
    executeAdminSettlement,
} = require("../services/returnRequest.service");
const {
    completeStoreEarnings,
    deductStoreChargeWithDebt,
    creditStoreAvailableWithDebtOffset,
} = require("../services/storeBalance.service");
const {
    RETURN_REQUEST_TYPE,
    RETURN_FAULT_PARTY,
    STORE_TYPE,
    ORDER_STATUS,
    TRANSACTION_STATUS,
    TRANSACTION_TYPE,
} = require("../constants/enums");
const PlatformSetting = require("../models/PlatformSetting.model");
const Order = require("../models/order.model");
const Store = require("../models/Store");
const Transaction = require("../models/Transaction.model");

test("merchant-fault return waives Sadeem 30% delivery cut and charges merchant only 70% driver share", () => {
    const breakdown = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.RETURN,
        faultParty: RETURN_FAULT_PARTY.MERCHANT,
        liabilityParty: "merchant",
        netPaidItemsAmount: 100,
        grossItemsAmount: 100,
        baseDeliveryFee: 15,
        driverSharePercentage: 70,
        commissionPercentage: 7,
    });

    assert.equal(breakdown.customerDeliveryDeduction, 0);
    assert.equal(breakdown.customerRefundAmount, 100);
    assert.equal(breakdown.driverDeliveryShare, 10.5);
    assert.equal(breakdown.platformDeliveryShare, 0);
    assert.equal(breakdown.merchantDeliveryDeduction, 10.5);
    assert.equal(breakdown.storeNetDeduction, 103.5);
    assert.equal(breakdown.platformCommissionReversed, 7);
});

test("customer-fault return deducts 100% delivery fee from customer and 0 from merchant", () => {
    const breakdown = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.RETURN,
        faultParty: RETURN_FAULT_PARTY.CUSTOMER,
        liabilityParty: "merchant",
        netPaidItemsAmount: 100,
        grossItemsAmount: 100,
        baseDeliveryFee: 15,
        driverSharePercentage: 70,
        commissionPercentage: 7,
    });

    assert.equal(breakdown.customerDeliveryDeduction, 15);
    assert.equal(breakdown.customerRefundAmount, 85);
    assert.equal(breakdown.driverDeliveryShare, 10.5);
    assert.equal(breakdown.platformDeliveryShare, 4.5);
    assert.equal(breakdown.merchantDeliveryDeduction, 0);
    assert.equal(breakdown.storeNetDeduction, 93);
});

test("platform-funded return and platform delivery fault leave storeNetDeduction at 0", () => {
    const breakdown = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.RETURN,
        faultParty: RETURN_FAULT_PARTY.PLATFORM,
        liabilityParty: "platform",
        netPaidItemsAmount: 68,
        grossItemsAmount: 80,
        baseDeliveryFee: 15,
        driverSharePercentage: 70,
        commissionPercentage: 7,
    });

    assert.equal(breakdown.customerRefundAmount, 68);
    assert.equal(breakdown.customerDeliveryDeduction, 0);
    assert.equal(breakdown.merchantDeliveryDeduction, 0);
    assert.equal(breakdown.storeNetDeduction, 0);
    assert.equal(breakdown.platformCommissionReversed, 0);
});

test("compensation supports merchant-funded or platform-funded wallet credits", () => {
    const merchantFunded = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.COMPENSATION,
        liabilityParty: "merchant",
        compensationAmount: 25,
    });
    assert.equal(merchantFunded.customerRefundAmount, 25);
    assert.equal(merchantFunded.storeNetDeduction, 25);
    assert.equal(merchantFunded.driverDeliveryShare, 0);

    const platformFunded = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.COMPENSATION,
        liabilityParty: "platform",
        compensationAmount: 25,
    });
    assert.equal(platformFunded.customerRefundAmount, 25);
    assert.equal(platformFunded.storeNetDeduction, 0);
});

test("customer-fault exchange offsets negative price difference against delivery fee", () => {
    const breakdown = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.EXCHANGE,
        faultParty: RETURN_FAULT_PARTY.CUSTOMER,
        netPaidItemsAmount: 100,
        grossItemsAmount: 100,
        baseDeliveryFee: 15,
        exchangeNewItemsAmount: 90,
        driverSharePercentage: 70,
        commissionPercentage: 7,
    });

    assert.equal(breakdown.exchangePriceDifference, -10);
    assert.equal(breakdown.customerDeliveryDeduction, 15);
    assert.equal(breakdown.customerRefundAmount, 0);
    assert.equal(Math.max(0, breakdown.exchangePriceDifference + breakdown.customerDeliveryDeduction), 5);
});

test("completeStoreEarnings holds general store earnings via earningReleaseAt instead of promoting immediately", async (t) => {
    const deliveredAt = new Date("2026-12-28T10:00:00.000Z");
    const orderId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    let capturedUpdate = null;

    t.mock.method(Transaction, "findOne", () => ({
        session: async () => ({ _id: new mongoose.Types.ObjectId(), status: TRANSACTION_STATUS.PENDING, amount: 93 }),
    }));
    t.mock.method(PlatformSetting, "findOne", () => ({
        select: () => ({
            session: () => ({
                lean: async () => ({ earningHoldHours: 36 }),
            }),
        }),
    }));
    t.mock.method(Order, "updateOne", async (_filter, update) => {
        capturedUpdate = update;
        return { matchedCount: 1 };
    });

    await completeStoreEarnings({
        orders: [{
            _id: orderId,
            storeId,
            storeType: STORE_TYPE.GENERAL,
            deliveredAt,
            financialSnapshot: { storeNetEarnings: 93, commissionAmount: 7 },
        }],
        session: {},
    });

    assert.ok(capturedUpdate?.$set?.["financialSnapshot.earningReleaseAt"] instanceof Date);
    assert.equal(
        capturedUpdate.$set["financialSnapshot.earningReleaseAt"].getTime(),
        deliveredAt.getTime() + 36 * 3600 * 1000
    );
});

test("deductStoreChargeWithDebt records debt when available balance is insufficient instead of throwing 409", async (t) => {
    const storeId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    let capturedInc = null;
    let capturedTx = null;

    t.mock.method(Transaction, "findOne", () => ({ session: async () => null }));
    t.mock.method(Store.collection, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Store, "findOne", () => ({
        select: () => ({
            session: async () => ({
                _id: storeId,
                ownerId,
                balance: { pending: 50, available: 4, debt: 0 },
            }),
        }),
    }));
    t.mock.method(Store, "updateOne", async (_filter, update) => {
        capturedInc = update.$inc;
        return { matchedCount: 1 };
    });
    t.mock.method(Transaction, "create", async (docs) => {
        capturedTx = Array.isArray(docs) ? docs[0] : docs;
        return [capturedTx];
    });

    await deductStoreChargeWithDebt({
        storeId,
        amount: 10.5,
        transactionType: TRANSACTION_TYPE.RETURN_DELIVERY_CHARGE,
        returnRequestId: "ret-123",
        idempotencyKey: "return-merchant-delivery:ret-123",
        note: "توصيل إرجاع",
        session: {},
    });

    assert.equal(capturedInc["balance.available"], -4);
    assert.equal(capturedInc["balance.debt"], 6.5);
    assert.equal(capturedInc["balance.pending"], undefined);
    assert.equal(capturedTx.type, TRANSACTION_TYPE.RETURN_DELIVERY_CHARGE);
    assert.equal(capturedTx.amount, 10.5);
});

test("creditStoreAvailableWithDebtOffset clears store debt first and credits remainder to available", async (t) => {
    const storeId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    let capturedInc = null;
    let capturedTx = null;

    t.mock.method(Store.collection, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Store, "findOne", () => ({
        select: () => ({
            session: async () => ({
                _id: storeId,
                ownerId,
                balance: { pending: 50, available: 0, debt: 10.5 },
            }),
        }),
    }));
    t.mock.method(Store, "updateOne", async (_filter, update) => {
        capturedInc = update.$inc;
        return { matchedCount: 1 };
    });
    t.mock.method(Transaction, "exists", () => ({ session: async () => false }));
    t.mock.method(Transaction, "create", async (docs) => {
        capturedTx = Array.isArray(docs) ? docs[0] : docs;
        return [capturedTx];
    });

    const res = await creditStoreAvailableWithDebtOffset({
        storeId,
        amount: 50,
        pendingDecrement: 50,
        referenceId: "ord-999",
        idempotencyKey: "store-debt-settlement:ord-999",
        session: {},
    });

    assert.equal(res.debtPaid, 10.5);
    assert.equal(res.netAvailableCredit, 39.5);
    assert.equal(capturedInc["balance.pending"], -50);
    assert.equal(capturedInc["balance.debt"], -10.5);
    assert.equal(capturedInc["balance.available"], 39.5);
    assert.equal(capturedTx.type, TRANSACTION_TYPE.STORE_DEBT_SETTLEMENT);
    assert.equal(capturedTx.amount, 10.5);
});

test("executeAdminSettlement rejects restaurant orders", async (t) => {
    const fakeSession = {
        async withTransaction(fn) {
            return fn();
        },
        async endSession() {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    t.mock.method(Order, "findById", () => ({
        session: async () => ({
            _id: "507f1f77bcf86cd799439011",
            storeType: STORE_TYPE.RESTAURANT,
            status: ORDER_STATUS.DELIVERED,
        }),
    }));

    await assert.rejects(
        () => executeAdminSettlement({
            adminId: "507f1f77bcf86cd799439099",
            type: RETURN_REQUEST_TYPE.RETURN,
            orderId: "507f1f77bcf86cd799439011",
            items: [{ orderItemId: "507f1f77bcf86cd799439012", quantity: 1 }],
        }),
        /المطاعم/
    );
});
