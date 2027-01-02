const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const { buildHebronCreatedAtFilter, getHebronMidnightUtc } = require("../utils/dateRange");
const {
    TRANSACTION_STATUS,
    TRANSACTION_TYPE,
    ORDER_STATUS,
    STORE_TYPE,
    STATUS,
    APPROVE_STATUS,
    RETURN_REQUEST_TYPE,
    RETURN_FAULT_PARTY,
} = require("../constants/enums");
const Store = require("../models/Store");
const Order = require("../models/order.model");
const OrderGroup = require("../models/OrderGroup.model");
const Transaction = require("../models/Transaction.model");
const ReturnRequest = require("../models/ReturnRequest.model");
const PlatformSetting = require("../models/PlatformSetting.model");
const AdminAuditLog = require("../models/AdminAuditLog.model");
const Product = require("../models/Product");
const Category = require("../models/Category");
const User = require("../models/User");
const Variant = require("../models/Variant");

const { reverseProcessedStoreEarning } = require("../services/storeBalance.service");
const { executeAdminSettlement } = require("../services/returnRequest.service");
const {
    MAX_HERO_SLIDER_ITEMS,
    getPublicHeroSlider,
    updateAdminHeroSlider,
} = require("../services/heroSlider.service");

function makeSession() {
    const session = {
        withTransaction: async (fn) => fn(session),
        endSession: async () => {},
    };
    return session;
}

test("dateRange converts YYYY-MM-DD filters to Asia/Hebron UTC boundaries across DST", () => {
    const winterMidnight = getHebronMidnightUtc(2026, 1, 15);
    assert.equal(winterMidnight.toISOString(), "2026-01-14T22:00:00.000Z");

    const summerMidnight = getHebronMidnightUtc(2026, 7, 15);
    assert.equal(summerMidnight.toISOString(), "2026-07-14T21:00:00.000Z");

    const singleDay = buildHebronCreatedAtFilter("2026-01-15", "2026-01-15");
    assert.equal(singleDay.invalid, undefined);
    assert.equal(singleDay.filter.$gte.toISOString(), "2026-01-14T22:00:00.000Z");
    assert.equal(singleDay.filter.$lt.toISOString(), "2026-01-15T22:00:00.000Z");

    const inverted = buildHebronCreatedAtFilter("2026-01-16", "2026-01-15");
    assert.equal(inverted.invalid, "range");
});

test("F04: reverseProcessedStoreEarning uses snapshot delta so split partial refunds never drift into 0.01 debt", async (t) => {
    const storeId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const storeState = { available: 18.07, debt: 0 };
    const createdTxns = [];

    const order = {
        _id: orderId,
        storeId,
        financialSnapshot: {
            financiallyProcessedAt: new Date("2026-01-15T10:00:00.000Z"),
            grossEligibleAmount: 20.08,
            commissionPercentage: 10,
            commissionAmount: 2.01,
            storeNetEarnings: 18.07,
            refundedEligibleAmount: 0,
        },
        save: async () => {},
    };

    const earningDoc = { status: TRANSACTION_STATUS.COMPLETED, save: async () => {} };
    const commissionDoc = { status: TRANSACTION_STATUS.COMPLETED, save: async () => {} };

    t.mock.method(Transaction, "exists", () => ({
        session: async () => null,
    }));
    t.mock.method(Transaction, "create", async (docs) => {
        const list = Array.isArray(docs) ? docs : [docs];
        createdTxns.push(...list);
        return docs;
    });
    t.mock.method(Transaction, "findOne", ({ type }) => ({
        session: async () => (type === TRANSACTION_TYPE.STORE_EARNING ? earningDoc : commissionDoc),
    }));

    t.mock.method(Store, "findOne", () => ({
        select: () => ({
            session: async () => ({
                _id: storeId,
                ownerId,
                balance: { ...storeState },
            }),
        }),
    }));
    t.mock.method(Store.collection, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Store, "updateOne", async (filter, update) => {
        if (update?.$set?.balance) return { matchedCount: 1 };
        const inc = update?.$inc || {};
        if (inc["balance.available"]) {
            const required = -inc["balance.available"];
            if (storeState.available < required) return { matchedCount: 0 };
            storeState.available = Number((storeState.available - required).toFixed(2));
        }
        if (inc["balance.debt"]) {
            storeState.debt = Number((storeState.debt + inc["balance.debt"]).toFixed(2));
        }
        return { matchedCount: 1 };
    });

    const session = makeSession();
    const first = await reverseProcessedStoreEarning({
        order,
        refundedEligibleAmount: 10.04,
        nextGrossEligibleAmount: 10.04,
        session,
    });
    const second = await reverseProcessedStoreEarning({
        order,
        refundedEligibleAmount: 10.04,
        nextGrossEligibleAmount: 0,
        session,
    });

    assert.equal(Number((first.netRefund + second.netRefund).toFixed(2)), 18.07);
    assert.equal(Number((first.commissionRefund + second.commissionRefund).toFixed(2)), 2.01);
    assert.equal(storeState.available, 0);
    assert.equal(storeState.debt, 0);
    assert.equal(earningDoc.status, TRANSACTION_STATUS.REFUNDED);
    assert.equal(commissionDoc.status, TRANSACTION_STATUS.REFUNDED);
    assert.equal(createdTxns.length, 4);
});

test("F01: executeAdminSettlement blocks duplicate item rows exceeding ordered quantity and inactive exchange variants", async (t) => {
    const orderId = new mongoose.Types.ObjectId();
    const orderGroupId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const orderItemId = new mongoose.Types.ObjectId();
    const variantId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    const exchangeVariantId = new mongoose.Types.ObjectId();

    const session = makeSession();
    t.mock.method(mongoose, "startSession", async () => session);
    t.mock.method(Order, "findById", () => ({
        session: async () => ({
            _id: orderId,
            orderGroupId,
            storeId,
            userId,
            storeType: STORE_TYPE.GENERAL,
            status: ORDER_STATUS.DELIVERED,
            items: [
                {
                    _id: orderItemId,
                    productId,
                    variantId,
                    productTitle: "صنف اختبار",
                    quantity: 1,
                    unitPrice: 50,
                    status: STATUS.ACTIVE,
                },
            ],
            financialSnapshot: { commissionPercentage: 10 },
        }),
    }));
    t.mock.method(OrderGroup, "findById", () => ({
        session: () => ({
            lean: async () => ({ _id: orderGroupId, subtotal: 50, couponDiscountAmount: 0 }),
        }),
    }));
    t.mock.method(PlatformSetting, "findOne", () => ({
        lean: async () => ({
            key: "global",
            returnsEnabled: true,
            returnWindowHours: 24,
            earningHoldHours: 36,
            driverDeliverySharePercentage: 70,
        }),
    }));
    t.mock.method(ReturnRequest, "find", () => ({
        session: () => ({ lean: async () => [] }),
    }));

    await assert.rejects(
        () =>
            executeAdminSettlement({
                adminId,
                orderId: orderId.toString(),
                type: RETURN_REQUEST_TYPE.RETURN,
                faultParty: RETURN_FAULT_PARTY.MERCHANT,
                liabilityParty: RETURN_FAULT_PARTY.MERCHANT,
                items: [
                    { orderItemId: orderItemId.toString(), quantity: 1 },
                    { orderItemId: variantId.toString(), quantity: 1 },
                ],
                restoreStock: false,
            }),
        { statusCode: 400 }
    );

    t.mock.method(Variant, "findOne", () => ({
        populate: () => ({
            session: () => ({
                lean: async () => ({
                    _id: exchangeVariantId,
                    price: 50,
                    stock: 2,
                    reservedStock: 1,
                    productId: {
                        _id: productId,
                        title: "بديل",
                        storeId,
                        status: STATUS.ACTIVE,
                        approveStatus: APPROVE_STATUS.APPROVED,
                        isDeleted: false,
                    },
                }),
            }),
        }),
    }));

    await assert.rejects(
        () =>
            executeAdminSettlement({
                adminId,
                orderId: orderId.toString(),
                type: RETURN_REQUEST_TYPE.EXCHANGE,
                faultParty: RETURN_FAULT_PARTY.MERCHANT,
                liabilityParty: RETURN_FAULT_PARTY.MERCHANT,
                items: [{ orderItemId: orderItemId.toString(), quantity: 1 }],
                exchangeItems: [
                    { variantId: exchangeVariantId.toString(), quantity: 1 },
                    { variantId: exchangeVariantId.toString(), quantity: 1 },
                ],
                restoreStock: false,
            }),
        { statusCode: 409 }
    );
});

test("heroSlider enforces max 5 products, promo badge length, uniqueness, and eligibility", async (t) => {
    const adminId = new mongoose.Types.ObjectId();
    const ids = Array.from({ length: 6 }, () => new mongoose.Types.ObjectId());

    await assert.rejects(
        () =>
            updateAdminHeroSlider({
                adminId,
                items: ids.map((id) => ({ productId: id.toString(), badge: "عرض" })),
            }),
        { message: `الحد الأقصى لمنتجات السلايدر هو ${MAX_HERO_SLIDER_ITEMS} منتجات.`, statusCode: 400 }
    );

    await assert.rejects(
        () =>
            updateAdminHeroSlider({
                adminId,
                items: [
                    { productId: ids[0].toString(), badge: "عرض 1" },
                    { productId: ids[0].toString(), badge: "عرض 2" },
                ],
            }),
        { message: "لا يمكن تكرار نفس المنتج في السلايدر.", statusCode: 400 }
    );

    await assert.rejects(
        () =>
            updateAdminHeroSlider({
                adminId,
                items: [{ productId: ids[0].toString(), badge: "أ".repeat(61) }],
            }),
        { message: "الشارة الترويجية يجب ألا تتجاوز 60 حرفاً.", statusCode: 400 }
    );

    const storeId = new mongoose.Types.ObjectId();
    const sellerId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const validIds = ids.slice(0, 2);
    let storedItems = [];
    const auditLogs = [];

    t.mock.method(User, "find", () => ({
        distinct: async () => [sellerId],
    }));
    t.mock.method(Store, "find", () => ({
        select: () => ({
            lean: async () => [{ _id: storeId, storeType: STORE_TYPE.GENERAL }],
        }),
    }));
    t.mock.method(Category, "find", () => ({
        distinct: async () => [categoryId],
    }));
    t.mock.method(Product, "find", (query) => {
        if (query?.storeId) {
            return {
                select: () => ({
                    lean: async () => validIds.map((pid) => ({ _id: pid, storeId, categoryId })),
                }),
            };
        }
        return {
            populate: () => ({
                populate: async () =>
                    validIds.map((pid, idx) => ({
                        _id: pid,
                        title: `منتج ${idx + 1}`,
                        status: STATUS.ACTIVE,
                        approveStatus: APPROVE_STATUS.APPROVED,
                        isDeleted: false,
                        storeId: {
                            _id: storeId,
                            name: "متجر سديم",
                            storeType: STORE_TYPE.GENERAL,
                            status: STATUS.ACTIVE,
                            approveStatus: APPROVE_STATUS.APPROVED,
                            isDeleted: false,
                        },
                        categoryId: { _id: categoryId, title: "تصنيف" },
                    })),
            }),
        };
    });
    t.mock.method(Variant, "distinct", async () => validIds);
    t.mock.method(Variant, "find", () => ({
        sort: async () =>
            validIds.map((pid) => ({
                _id: new mongoose.Types.ObjectId(),
                productId: pid,
                price: 99,
                stock: 5,
                reservedStock: 0,
                attributes: {},
            })),
    }));
    t.mock.method(PlatformSetting, "findOneAndUpdate", async (_filter, update) => {
        storedItems = update.$set.heroSliderItems;
        return { key: "global", heroSliderItems: storedItems };
    });
    t.mock.method(PlatformSetting, "findOne", () => ({
        select: () => ({
            lean: async () => ({ heroSliderItems: storedItems }),
        }),
    }));
    t.mock.method(AdminAuditLog, "create", async (entry) => {
        auditLogs.push(entry);
        return entry;
    });

    const updated = await updateAdminHeroSlider({
        adminId,
        items: [
            { productId: validIds[0].toString(), badge: "  خصم 25%  " },
            { productId: validIds[1].toString(), badge: "" },
        ],
    });

    assert.equal(updated.length, 2);
    assert.equal(updated[0].badge, "خصم 25%");
    assert.equal(updated[0].isEligible, true);
    assert.equal(updated[1].badge, "");
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].action, "hero_slider_updated");

    const publicSlides = await getPublicHeroSlider();
    assert.equal(publicSlides.length, 2);
    assert.equal(publicSlides[0].badge, "خصم 25%");
    assert.equal(publicSlides[1].badge, "");
});
