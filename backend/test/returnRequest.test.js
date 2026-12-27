const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
    calculateFinancialBreakdown,
    createReturnRequest,
} = require("../services/returnRequest.service");
const {
    RETURN_REQUEST_TYPE,
    RETURN_FAULT_PARTY,
    RETURN_REASON,
    STORE_TYPE,
    ORDER_STATUS,
} = require("../constants/enums");
const PlatformSetting = require("../models/PlatformSetting.model");
const Order = require("../models/order.model");

test("merchant-fault return waives Sadeem 30% delivery cut and charges merchant only 70% driver share", () => {
    const breakdown = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.RETURN,
        faultParty: RETURN_FAULT_PARTY.MERCHANT,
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

test("merchant-fault exchange keeps customer delivery deduction at 0 and charges merchant 70% driver share", () => {
    const breakdown = calculateFinancialBreakdown({
        type: RETURN_REQUEST_TYPE.EXCHANGE,
        faultParty: RETURN_FAULT_PARTY.MERCHANT,
        netPaidItemsAmount: 100,
        grossItemsAmount: 100,
        baseDeliveryFee: 15,
        exchangeNewItemsAmount: 120,
        driverSharePercentage: 70,
        commissionPercentage: 7,
    });

    assert.equal(breakdown.exchangePriceDifference, 20);
    assert.equal(breakdown.customerDeliveryDeduction, 0);
    assert.equal(breakdown.merchantDeliveryDeduction, 10.5);
    assert.equal(breakdown.platformDeliveryShare, 0);
    assert.equal(breakdown.customerRefundAmount, 0);
});

test("createReturnRequest rejects restaurant orders", async (t) => {
    const origFindSetting = PlatformSetting.findOne;
    const origFindOrder = Order.findOne;
    t.after(() => {
        PlatformSetting.findOne = origFindSetting;
        Order.findOne = origFindOrder;
    });

    PlatformSetting.findOne = () => ({
        lean: async () => ({ returnsEnabled: true, returnWindowHours: 24, driverDeliverySharePercentage: 70 }),
    });
    Order.findOne = () => ({
        lean: async () => ({
            _id: "507f1f77bcf86cd799439011",
            storeType: STORE_TYPE.RESTAURANT,
            status: ORDER_STATUS.DELIVERED,
            deliveredAt: new Date(),
            items: [{ _id: "507f1f77bcf86cd799439012" }],
        }),
    });

    await assert.rejects(
        () => createReturnRequest({
            userId: "507f1f77bcf86cd799439013",
            orderId: "507f1f77bcf86cd799439011",
            type: RETURN_REQUEST_TYPE.RETURN,
            reason: RETURN_REASON.DAMAGED,
            items: [{ orderItemId: "507f1f77bcf86cd799439012", quantity: 1 }],
        }),
        /المطاعم/
    );
});

test("createReturnRequest rejects general orders delivered more than 24 hours ago", async (t) => {
    const origFindSetting = PlatformSetting.findOne;
    const origFindOrder = Order.findOne;
    t.after(() => {
        PlatformSetting.findOne = origFindSetting;
        Order.findOne = origFindOrder;
    });

    PlatformSetting.findOne = () => ({
        lean: async () => ({ returnsEnabled: true, returnWindowHours: 24, driverDeliverySharePercentage: 70 }),
    });
    Order.findOne = () => ({
        lean: async () => ({
            _id: "507f1f77bcf86cd799439011",
            storeType: STORE_TYPE.GENERAL,
            status: ORDER_STATUS.DELIVERED,
            deliveredAt: new Date(Date.now() - 25 * 3600 * 1000),
            items: [{ _id: "507f1f77bcf86cd799439012" }],
        }),
    });

    await assert.rejects(
        () => createReturnRequest({
            userId: "507f1f77bcf86cd799439013",
            orderId: "507f1f77bcf86cd799439011",
            type: RETURN_REQUEST_TYPE.RETURN,
            reason: RETURN_REASON.DAMAGED,
            items: [{ orderItemId: "507f1f77bcf86cd799439012", quantity: 1 }],
        }),
        /24 ساعة/
    );
});
