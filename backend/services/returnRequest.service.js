const mongoose = require("mongoose");
const CouponUsage = require('../models/CouponUsage.model');
const { settleReturn } = require('./coupon.service');
const { agora } = require('../utils/coupon');
const ReturnRequest = require("../models/ReturnRequest.model");
const PlatformSetting = require("../models/PlatformSetting.model");
const Order = require("../models/order.model");
const OrderGroup = require("../models/OrderGroup.model");
const Store = require("../models/Store");
const Variant = require("../models/Variant");
const Wallet = require("../models/Wallet");
const Transaction = require("../models/Transaction.model");
const User = require("../models/User");
const error = require("../utils/error");
const { roundMoney } = require("../utils/wallet");
const {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    STORE_TYPE,
    ORDER_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    BALANCE_TYPE,
    WALLET_STATUS,
    RETURN_REQUEST_TYPE,
    RETURN_REQUEST_STATUS,
    RETURN_FAULT_PARTY,
    RETURN_REASON_VALUES,
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
} = require("../constants/enums");
const { withMongoTransaction } = require("../config/db");
const { createTransaction } = require("./transaction.service");
const {
    updatePendingStoreEarning,
    reverseProcessedStoreEarning,
    deductStoreChargeWithDebt,
    creditStoreAvailableWithDebtOffset,
    releaseEligibleStoreEarnings,
    ensureStoreBalanceObject,
} = require("./storeBalance.service");
const { createNotification } = require("./notification.service");
const { calculateStoreCommission } = require("./platformCommission.service");
const { escapeRegex } = require("../utils");

const OPEN_RETURN_STATUSES = [
    RETURN_REQUEST_STATUS.REQUESTED,
    RETURN_REQUEST_STATUS.MERCHANT_APPROVED,
    RETURN_REQUEST_STATUS.MERCHANT_DISPUTED,
    RETURN_REQUEST_STATUS.APPROVED,
    RETURN_REQUEST_STATUS.PICKUP_IN_PROGRESS,
    RETURN_REQUEST_STATUS.INSPECTED,
];

const getOrderItemKey = (item) => String(item?._id || item?.variantId || "");

const getPlatformSettings = async () => {
    let settings = await PlatformSetting.findOne({ key: "global" }).lean();
    if (!settings) {
        settings = await PlatformSetting.create({
            key: "global",
            returnsEnabled: true,
            returnWindowHours: 24,
            earningHoldHours: 36,
            driverDeliverySharePercentage: 70,
        });
        settings = settings.toObject();
    }
    return {
        returnsEnabled: settings.returnsEnabled ?? true,
        returnWindowHours: settings.returnWindowHours ?? 24,
        earningHoldHours: settings.earningHoldHours ?? 36,
        driverDeliverySharePercentage: settings.driverDeliverySharePercentage ?? 70,
    };
};

const updatePlatformSettings = async ({
    adminId,
    returnsEnabled,
    returnWindowHours,
    earningHoldHours,
}) => {
    const update = { updatedBy: adminId };
    if (typeof returnsEnabled === "boolean") {
        update.returnsEnabled = returnsEnabled;
    }
    if (returnWindowHours !== undefined) {
        const parsedHours = Number(returnWindowHours);
        if (!Number.isInteger(parsedHours) || parsedHours < 1 || parsedHours > 720) {
            throw error("مدة السماح للترجيع والاستبدال للزبون يجب أن تكون رقماً صحيحاً بين 1 و 720 ساعة.", 400);
        }
        update.returnWindowHours = parsedHours;
    }
    if (earningHoldHours !== undefined) {
        const parsedHold = Number(earningHoldHours);
        if (!Number.isInteger(parsedHold) || parsedHold < 0 || parsedHold > 720) {
            throw error("مدة حجز أرباح المتاجر يجب أن تكون رقماً صحيحاً بين 0 و 720 ساعة.", 400);
        }
        update.earningHoldHours = parsedHold;
    }

    const saved = await PlatformSetting.findOneAndUpdate(
        { key: "global" },
        {
            $set: update,
            $setOnInsert: {
                key: "global",
                driverDeliverySharePercentage: 70,
                earningHoldHours: 36,
            },
        },
        { new: true, upsert: true }
    ).lean();

    return {
        returnsEnabled: saved.returnsEnabled ?? true,
        returnWindowHours: saved.returnWindowHours ?? 24,
        earningHoldHours: saved.earningHoldHours ?? 36,
        driverDeliverySharePercentage: saved.driverDeliverySharePercentage ?? 70,
    };
};

const generateReturnNumber = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
    return `RET-${y}${m}${d}-${rand}`;
};

const calculateFinancialBreakdown = ({
    type,
    faultParty = RETURN_FAULT_PARTY.MERCHANT,
    liabilityParty = "merchant",
    netPaidItemsAmount = 0,
    grossItemsAmount = 0,
    baseDeliveryFee = 0,
    exchangeNewItemsAmount = 0,
    compensationAmount = 0,
    customRefundAmount = undefined,
    driverSharePercentage = 70,
    commissionPercentage = 7,
    refundTarget = "storeCredit",
}) => {
    const safeFee = type === RETURN_REQUEST_TYPE.COMPENSATION
        ? 0
        : roundMoney(Math.max(0, Number(baseDeliveryFee) || 0));
    const driverDeliveryShare = roundMoney(safeFee * (driverSharePercentage / 100));

    let platformDeliveryShare = 0;
    let customerDeliveryDeduction = 0;
    let merchantDeliveryDeduction = 0;

    if (faultParty === RETURN_FAULT_PARTY.MERCHANT) {
        // Store at fault: Sadeem waives 30% delivery cut; store pays driver's 70% share.
        platformDeliveryShare = 0;
        customerDeliveryDeduction = 0;
        merchantDeliveryDeduction = driverDeliveryShare;
    } else if (faultParty === RETURN_FAULT_PARTY.CUSTOMER) {
        // Customer at fault: customer pays 100% delivery (70% driver + 30% platform).
        platformDeliveryShare = roundMoney(safeFee - driverDeliveryShare);
        customerDeliveryDeduction = safeFee;
        merchantDeliveryDeduction = 0;
    } else {
        // Platform absorbs delivery cost.
        platformDeliveryShare = 0;
        customerDeliveryDeduction = 0;
        merchantDeliveryDeduction = 0;
    }

    if (type === RETURN_REQUEST_TYPE.COMPENSATION) {
        const safeComp = roundMoney(Math.max(0, Number(compensationAmount) || 0));
        return {
            grossItemsAmount: 0,
            netPaidItemsAmount: 0,
            baseDeliveryFee: 0,
            driverDeliveryShare: 0,
            platformDeliveryShare: 0,
            customerDeliveryDeduction: 0,
            merchantDeliveryDeduction: 0,
            exchangeNewItemsAmount: 0,
            exchangePriceDifference: 0,
            customerRefundAmount: safeComp,
            storeNetDeduction: liabilityParty === "merchant" ? safeComp : 0,
            platformCommissionReversed: 0,
            refundTarget,
        };
    }

    const safeGross = roundMoney(Math.max(0, Number(grossItemsAmount) || 0));
    const safeNet = roundMoney(Math.max(0, Number(netPaidItemsAmount) || 0));
    const exchangeNewTotal = type === RETURN_REQUEST_TYPE.EXCHANGE
        ? roundMoney(Math.max(0, Number(exchangeNewItemsAmount) || 0))
        : 0;
    const exchangePriceDifference = type === RETURN_REQUEST_TYPE.EXCHANGE
        ? roundMoney(exchangeNewTotal - safeNet)
        : 0;

    let customerRefundAmount = 0;
    if (type === RETURN_REQUEST_TYPE.RETURN) {
        customerRefundAmount =
            customRefundAmount !== undefined && customRefundAmount !== null && customRefundAmount !== ""
                ? roundMoney(Math.max(0, Number(customRefundAmount) || 0))
                : Math.max(0, roundMoney(safeNet - customerDeliveryDeduction));
    } else if (exchangePriceDifference < 0) {
        customerRefundAmount = Math.max(
            0,
            roundMoney(Math.abs(exchangePriceDifference) - customerDeliveryDeduction)
        );
    }

    const commissionCalc = calculateStoreCommission({
        grossEligibleAmount: safeGross,
        commissionPercentage,
    });
    const reverseStoreItemEarnings =
        type === RETURN_REQUEST_TYPE.EXCHANGE || liabilityParty === "merchant";

    return {
        grossItemsAmount: safeGross,
        netPaidItemsAmount: safeNet,
        baseDeliveryFee: safeFee,
        driverDeliveryShare,
        platformDeliveryShare,
        customerDeliveryDeduction,
        merchantDeliveryDeduction,
        exchangeNewItemsAmount: exchangeNewTotal,
        exchangePriceDifference,
        customerRefundAmount,
        storeNetDeduction: roundMoney(
            (reverseStoreItemEarnings ? commissionCalc.storeNetEarnings : 0) +
                merchantDeliveryDeduction
        ),
        platformCommissionReversed: reverseStoreItemEarnings
            ? roundMoney(commissionCalc.commissionAmount)
            : 0,
        refundTarget,
    };
};

const lookupOrdersForSettlement = async ({ query = "" } = {}) => {
    const trimmed = String(query || "").trim();
    const filter = {
        status: ORDER_STATUS.DELIVERED,
        storeType: { $ne: STORE_TYPE.RESTAURANT },
    };

    if (trimmed) {
        const cleaned = trimmed.replace(/^#/, "").trim();
        const orClauses = [{ orderNumber: new RegExp(cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }];
        if (mongoose.Types.ObjectId.isValid(cleaned)) {
            orClauses.push({ _id: cleaned });
            orClauses.push({ orderGroupId: cleaned });
        } else if (/^[a-f0-9]{4,24}$/i.test(cleaned)) {
            orClauses.push({
                $expr: {
                    $regexMatch: {
                        input: { $toString: "$orderGroupId" },
                        regex: `${cleaned}$`,
                        options: "i",
                    },
                },
            });
            orClauses.push({
                $expr: {
                    $regexMatch: {
                        input: { $toString: "$_id" },
                        regex: `${cleaned}$`,
                        options: "i",
                    },
                },
            });
        }
        filter.$or = orClauses;
    }

    const orders = await Order.find(filter)
        .sort({ deliveredAt: -1, createdAt: -1 })
        .limit(trimmed ? 15 : 20)
        .populate("userId", "name phoneNumber")
        .populate("storeId", "name storeType balance")
        .lean();

    if (orders.length === 0) return [];

    const orderIds = orders.map((o) => o._id);
    const groupIds = [...new Set(orders.map((o) => String(o.orderGroupId)).filter(Boolean))];

    const [groups, existingRequests] = await Promise.all([
        OrderGroup.find({ _id: { $in: groupIds } })
            .select("subtotal deliveryFee totalAmount couponCode couponDiscountAmount")
            .lean(),
        ReturnRequest.find({
            orderId: { $in: orderIds },
            status: { $in: [...OPEN_RETURN_STATUSES, RETURN_REQUEST_STATUS.COMPLETED] },
        })
            .select("orderId returnNumber type status items financialBreakdown createdAt settledAt")
            .lean(),
    ]);

    const usageRows = await CouponUsage.find({ orderGroupId: { $in: groups.filter(g => g.couponCode).map(g => g._id) } })
        .select('orderGroupId snapshot.allocations').lean();
    const shares = new Map(usageRows.map(u => [String(u.orderGroupId),
        new Map(u.snapshot.allocations.map(row => [String(row.variantId), row.discountAmount]))]));
    const groupMap = new Map(groups.map((g) => [String(g._id), g]));
    const settlementsByOrder = new Map();
    for (const req of existingRequests) {
        const key = String(req.orderId);
        if (!settlementsByOrder.has(key)) settlementsByOrder.set(key, []);
        settlementsByOrder.get(key).push(req);
    }

    return orders.map((order) => {
        const settlements = settlementsByOrder.get(String(order._id)) || [];
        const claimedQtyMap = new Map();
        for (const s of settlements) {
            for (const it of s.items || []) {
                const keys = [...new Set([it.orderItemId, it.variantId].filter(Boolean).map(String))];
                for (const k of keys) {
                    claimedQtyMap.set(k, (claimedQtyMap.get(k) || 0) + (Number(it.quantity) || 0));
                }
            }
        }

        const itemQuotas = (order.items || [])
            .filter((it) => it.status !== STATUS.IN_ACTIVE && Boolean(it._id || it.variantId))
            .map((it) => {
                const itemId = getOrderItemKey(it);
                const lookupKeys = [...new Set([it._id, it.variantId].filter(Boolean).map(String))];
                const alreadyClaimedQty =
                    lookupKeys.map((k) => claimedQtyMap.get(k)).find((v) => v !== undefined) || 0;
                const remainingEligibleQty = Math.max(0, Number(it.quantity || 0) - alreadyClaimedQty);
                return {
                    itemId,
                    productId: it.productId,
                    variantId: it.variantId,
                    productTitle: it.productTitle,
                    variantDetails: it.variantDetails || "",
                    image: it.image || null,
                    unitPrice: it.unitPrice,
                    couponShare: shares.get(String(order.orderGroupId))?.get(String(it.variantId)),
                    purchasedQty: it.quantity,
                    alreadyClaimedQty,
                    remainingEligibleQty,
                };
            });

        return {
            ...order,
            orderGroup: groupMap.get(String(order.orderGroupId)) || null,
            existingSettlements: settlements,
            itemQuotas,
        };
    });
};

const toggleOrderEarningHold = async ({ adminId, orderId, frozen, reason = "" }) => {
    if (!mongoose.Types.ObjectId.isValid(String(orderId))) {
        throw error("معرّف الطلب غير صالح.", 400);
    }
    const order = await Order.findById(orderId);
    if (!order) throw error("الطلب غير موجود.", 404);
    if (order.status !== ORDER_STATUS.DELIVERED) {
        throw error("يمكن تجميد حجز أرباح الطلبات المسلمة فقط.", 400);
    }
    if (order.financialSnapshot?.financiallyProcessedAt) {
        throw error("تم تحرير أرباح هذا الطلب مسبقاً إلى الرصيد المتاح.", 409);
    }

    order.financialSnapshot = {
        ...(order.financialSnapshot?.toObject?.() || order.financialSnapshot || {}),
        earningHoldFrozen: Boolean(frozen),
        earningHoldReason: Boolean(frozen)
            ? String(reason || "مراجعة طلب عبر الواتساب من الإدارة").trim()
            : "",
    };
    await order.save();

    if (!frozen && order.financialSnapshot?.earningReleaseAt && new Date(order.financialSnapshot.earningReleaseAt) <= new Date()) {
        await releaseEligibleStoreEarnings({ storeId: order.storeId, limit: 20 }).catch(() => null);
    }

    const updated = await Order.findById(order._id)
        .select("_id orderNumber storeId financialSnapshot")
        .lean();
    return { order: updated, updatedBy: adminId };
};

const executeAdminSettlement = async ({
    adminId,
    type,
    orderId,
    reason = null,
    items = [],
    exchangeItems = [],
    restoreStock = true,
    liabilityParty = "merchant",
    faultParty = RETURN_FAULT_PARTY.MERCHANT,
    baseDeliveryFee = 0,
    driverId = null,
    refundTarget = "storeCredit",
    customRefundAmount = undefined,
    compensationAmount = 0,
    note = "",
    idempotencyKey = "",
}) => {
    if (![RETURN_REQUEST_TYPE.RETURN, RETURN_REQUEST_TYPE.EXCHANGE, RETURN_REQUEST_TYPE.COMPENSATION].includes(type)) {
        throw error("نوع التسوية غير صالح (ترجيع أو استبدال أو تعويض).", 400);
    }
    if (!mongoose.Types.ObjectId.isValid(String(orderId))) {
        throw error("معرّف الطلب غير صالح.", 400);
    }
    if (![RETURN_FAULT_PARTY.MERCHANT, RETURN_FAULT_PARTY.CUSTOMER, RETURN_FAULT_PARTY.PLATFORM].includes(faultParty)) {
        throw error("تحديد الطرف المسؤول غير صالح.", 400);
    }
    if (!["merchant", "platform"].includes(liabilityParty)) {
        throw error("جهة التحمل المالي غير صالحة.", 400);
    }
    if (!["storeCredit", "withdrawable"].includes(refundTarget)) {
        throw error("جهة الاسترداد للمحفظة غير صالحة.", 400);
    }

    const cleanIdemp = String(idempotencyKey || "").trim() || null;
    if (cleanIdemp) {
        const existingByKey = await ReturnRequest.findOne({ idempotencyKey: cleanIdemp }).lean();
        if (existingByKey) return existingByKey;
    }

    const session = await mongoose.startSession();
    let settledDoc;

    try {
        await session.withTransaction(async () => {
            if (cleanIdemp) {
                const insideTxExisting = await ReturnRequest.findOne({ idempotencyKey: cleanIdemp }).session(session);
                if (insideTxExisting) {
                    settledDoc = insideTxExisting;
                    return;
                }
            }

            const order = await Order.findById(orderId).session(session);
            if (!order) throw error("الطلب غير موجود.", 404);
            if (order.storeType === STORE_TYPE.RESTAURANT) {
                throw error("طلبات المطاعم والأطعمة لا تخضع للترجيع أو الاستبدال أو التعويض بعد التسليم.", 400);
            }
            if (order.status !== ORDER_STATUS.DELIVERED) {
                throw error("يمكن تنفيذ التسوية فقط للطلبات المسلمة.", 400);
            }

            const orderGroup = await OrderGroup.findById(order.orderGroupId).session(session).lean();
            if (!orderGroup) throw error("مجموعة الطلب غير موجودة.", 404);

            if (driverId) {
                const driver = await User.findOne({
                    _id: driverId,
                    role: ROLE.DRIVER,
                    status: STATUS.ACTIVE,
                }).session(session).lean();
                if (!driver) throw error("السائق المحدد غير موجود أو غير نشط.", 404);
            }

            const settings = await getPlatformSettings();
            const commissionPct = order.financialSnapshot?.commissionPercentage ?? 7;

            const usage = orderGroup.couponUsageId && type !== RETURN_REQUEST_TYPE.COMPENSATION
                ? await CouponUsage.findOne({ _id: orderGroup.couponUsageId, orderGroupId: orderGroup._id }).session(session)
                : null;
            let resolvedItems = [];
            let grossItemsAmount = 0;
            let netPaidItemsAmount = 0;
            let resolvedExchangeItems = [];
            let exchangeNewItemsAmount = 0;

            if (type !== RETURN_REQUEST_TYPE.COMPENSATION) {
                if (!Array.isArray(items) || items.length === 0) {
                    throw error("يجب تحديد صنف واحد على الأقل للتنفيذ.", 400);
                }

                const existingClaimed = await ReturnRequest.find({
                    orderId: order._id,
                    status: { $in: [...OPEN_RETURN_STATUSES, RETURN_REQUEST_STATUS.COMPLETED] },
                }).session(session).lean();

                const openItemIds = new Set();
                const claimedQtyByItemId = new Map();
                for (const req of existingClaimed) {
                    const isOpen = OPEN_RETURN_STATUSES.includes(req.status);
                    for (const it of req.items || []) {
                        const keys = [...new Set([it.orderItemId, it.variantId].filter(Boolean).map(String))];
                        for (const key of keys) {
                            if (isOpen) openItemIds.add(key);
                            claimedQtyByItemId.set(key, (claimedQtyByItemId.get(key) || 0) + (Number(it.quantity) || 0));
                        }
                    }
                }

                const seen = new Set();
                const shares = new Map(usage?.snapshot.allocations.map(row => [String(row.variantId), row]));

                const resolvedItemsList = [];
                for (const reqItem of items) {
                    const targetId = String(reqItem.orderItemId || reqItem.variantId || "");
                    const orderItem = order.items.find(
                        (oi) =>
                            oi.status === STATUS.ACTIVE &&
                            Boolean(targetId) &&
                            (String(oi._id || "") === targetId || String(oi.variantId || "") === targetId)
                    );
                    if (!orderItem) throw error("أحد الأصناف المحددة غير موجود أو ملغى.", 400);

                    const itemKey = getOrderItemKey(orderItem);
                    if (seen.has(itemKey)) {
                        throw error("الصنف مكرر في التسوية.", 400);
                    }
                    seen.add(itemKey);

                    if (openItemIds.has(itemKey)) {
                        throw error("يوجد طلب مفتوح مسبقاً على هذا الصنف.", 409);
                    }
                    const lookupKeys = [...new Set([orderItem._id, orderItem.variantId].filter(Boolean).map(String))];
                    const alreadyClaimed = lookupKeys.reduce(
                        (max, key) => Math.max(max, claimedQtyByItemId.get(key) || 0),
                        0
                    );
                    const remainingQty = Math.max(0, orderItem.quantity - alreadyClaimed);
                    if (remainingQty <= 0) {
                        throw error("تم إرجاع أو استبدال كامل كمية هذا الصنف مسبقاً.", 409);
                    }

                    const qty = Number(reqItem.quantity ?? remainingQty);
                    if (!Number.isInteger(qty) || qty < 1 || qty > remainingQty) {
                        throw error("الكمية المحددة غير صالحة أو تتجاوز المتبقي من الصنف.", 400);
                    }

                    for (const key of lookupKeys) {
                        claimedQtyByItemId.set(key, alreadyClaimed + qty);
                    }

                    const gross = roundMoney(orderItem.unitPrice * qty);
                    const share = shares.get(String(orderItem.variantId));
                    if (orderGroup.couponCode && (!share || share.quantity !== orderItem.quantity)) {
                        throw error("تعذر مطابقة حصة الخصم مع الطلب.", 409);
                    }
                    // Cumulative rounding keeps split quantity refunds exact.
                    const discountAt = (n) => Math.round((agora(share?.discountAmount ?? 0) * n) / orderItem.quantity);
                    const netPaid = (agora(gross) - discountAt(alreadyClaimed + qty) + discountAt(alreadyClaimed)) / 100;
                    grossItemsAmount = roundMoney(grossItemsAmount + gross);
                    netPaidItemsAmount = roundMoney(netPaidItemsAmount + netPaid);

                    resolvedItemsList.push({
                        orderItemId: orderItem._id || orderItem.variantId,
                        productId: orderItem.productId,
                        variantId: orderItem.variantId,
                        productTitle: orderItem.productTitle,
                        variantDetails: orderItem.variantDetails || "",
                        image: orderItem.image || null,
                        quantity: qty,
                        unitPrice: orderItem.unitPrice,
                        grossAmount: gross,
                        netPaidAmount: netPaid,
                    });
                }
                resolvedItems = resolvedItemsList;
            }

            if (type === RETURN_REQUEST_TYPE.EXCHANGE) {
                if (!Array.isArray(exchangeItems) || exchangeItems.length === 0) {
                    throw error("يجب تحديد الصنف البديل عند تنفيذ الاستبدال.", 400);
                }
                const aggregatedExchange = new Map();
                for (const ex of exchangeItems) {
                    const vId = String(ex.variantId || "").trim();
                    if (!mongoose.Types.ObjectId.isValid(vId)) {
                        throw error("معرّف الصنف البديل غير صالح.", 400);
                    }
                    const exQty = Number(ex.quantity ?? 1);
                    if (!Number.isInteger(exQty) || exQty < 1) {
                        throw error("كمية الصنف البديل يجب أن تكون رقماً صحيحاً موجباً.", 400);
                    }
                    const prev = aggregatedExchange.get(vId);
                    aggregatedExchange.set(vId, {
                        variantId: vId,
                        quantity: (prev?.quantity || 0) + exQty,
                        variantDetails: prev?.variantDetails || ex.variantDetails || "",
                    });
                }

                for (const ex of aggregatedExchange.values()) {
                    const variant = await Variant.findOne({
                        _id: ex.variantId,
                        isDeleted: false,
                        status: STATUS.ACTIVE,
                        approveStatus: APPROVE_STATUS.APPROVED,
                    }).populate("productId", "title storeId status approveStatus isDeleted").session(session).lean();

                    if (
                        !variant ||
                        !variant.productId ||
                        variant.productId.isDeleted ||
                        variant.productId.status !== STATUS.ACTIVE ||
                        variant.productId.approveStatus !== APPROVE_STATUS.APPROVED
                    ) {
                        throw error("الصنف البديل غير متاح أو غير معتمد.", 404);
                    }
                    if (String(variant.productId.storeId) !== String(order.storeId)) {
                        throw error("يجب أن يكون الصنف البديل من نفس المتجر.", 400);
                    }
                    const availableStock = Math.max(0, Number(variant.stock || 0) - Number(variant.reservedStock || 0));
                    if (availableStock < ex.quantity) {
                        throw error(`الكمية المطلوبة من الصنف البديل (${variant.productId.title}) غير متوفرة بالمخزون.`, 409);
                    }
                    const exSubtotal = roundMoney(variant.price * ex.quantity);
                    exchangeNewItemsAmount = roundMoney(exchangeNewItemsAmount + exSubtotal);
                    resolvedExchangeItems.push({
                        productId: variant.productId._id,
                        variantId: variant._id,
                        productTitle: variant.productId.title,
                        variantDetails: ex.variantDetails || "",
                        quantity: ex.quantity,
                        unitPrice: variant.price,
                        subtotal: exSubtotal,
                    });
                }
            }

            if (type === RETURN_REQUEST_TYPE.COMPENSATION) {
                const parsedComp = roundMoney(Number(compensationAmount) || 0);
                if (parsedComp <= 0) {
                    throw error("مبلغ التعويض يجب أن يكون أكبر من صفر.", 400);
                }
            }

            const breakdown = calculateFinancialBreakdown({
                type,
                faultParty,
                liabilityParty,
                netPaidItemsAmount,
                grossItemsAmount,
                baseDeliveryFee,
                exchangeNewItemsAmount,
                compensationAmount,
                customRefundAmount,
                driverSharePercentage: settings.driverDeliverySharePercentage || 70,
                commissionPercentage: commissionPct,
                refundTarget,
            });

            if (usage && breakdown.customerRefundAmount > netPaidItemsAmount) {
                throw error('مبلغ الاسترداد يتجاوز المدفوع للأصناف بعد الخصم.', 409);
            }
            const normalizedReason = RETURN_REASON_VALUES.includes(reason) ? reason : null;
            const now = new Date();
            const createdArr = await ReturnRequest.create(
                [{
                    returnNumber: generateReturnNumber(),
                    orderId: order._id,
                    orderGroupId: order.orderGroupId,
                    storeId: order.storeId,
                    userId: order.userId,
                    driverId: driverId || null,
                    type,
                    status: RETURN_REQUEST_STATUS.COMPLETED,
                    reason: normalizedReason,
                    customerNote: "",
                    items: resolvedItems,
                    exchangeItems: resolvedExchangeItems,
                    restoreStock: Boolean(restoreStock),
                    liabilityParty,
                    adminDecision: {
                        faultParty: type === RETURN_REQUEST_TYPE.COMPENSATION ? null : faultParty,
                        note: String(note || "").trim(),
                        decidedAt: now,
                        decidedBy: adminId,
                    },
                    financialBreakdown: breakdown,
                    settledAt: now,
                    deliveredAtSnapshot: order.deliveredAt || now,
                    idempotencyKey: cleanIdemp,
                }],
                { session }
            );
            const settlement = createdArr[0];
            if (usage) await settleReturn(usage, adminId, session);

            // 1. Customer wallet credit / debit
            if (breakdown.customerRefundAmount > 0) {
                const wallet = await Wallet.findOne({ userId: order.userId }).session(session);
                if (!wallet) throw error("محفظة الزبون غير موجودة.", 404);

                const targetField = refundTarget === "withdrawable" ? "withdrawableBalance" : "storeCreditBalance";
                const balanceType = refundTarget === "withdrawable" ? BALANCE_TYPE.WITHDRAWABLE : BALANCE_TYPE.STORE_CREDIT;
                await Wallet.updateOne(
                    { _id: wallet._id },
                    { $inc: { [targetField]: breakdown.customerRefundAmount } },
                    { session }
                );
                await createTransaction({
                    walletId: wallet._id,
                    userId: order.userId,
                    amount: breakdown.customerRefundAmount,
                    type: TRANSACTION_TYPE.REFUND,
                    balanceType,
                    status: TRANSACTION_STATUS.APPROVED,
                    createdBy: adminId,
                    referenceId: settlement._id.toString(),
                    idempotencyKey: `return-refund:${settlement._id}`,
                }, session);
            }

            const customerOwes = type === RETURN_REQUEST_TYPE.EXCHANGE
                ? roundMoney(Math.max(0, breakdown.exchangePriceDifference + breakdown.customerDeliveryDeduction))
                : 0;
            if (customerOwes > 0) {
                const wallet = await Wallet.findOne({
                    userId: order.userId,
                    status: WALLET_STATUS.ACTIVE,
                    isFrozen: false,
                }).session(session);
                if (!wallet || roundMoney((wallet.storeCreditBalance || 0) + (wallet.withdrawableBalance || 0)) < customerOwes) {
                    throw error("رصيد محفظة الزبون غير كافٍ لتغطية فرق الاستبدال ورسوم التوصيل.", 409);
                }
                const fromCredit = roundMoney(Math.min(customerOwes, wallet.storeCreditBalance || 0));
                const fromWithdrawable = roundMoney(customerOwes - fromCredit);

                const deductRes = await Wallet.updateOne(
                    {
                        _id: wallet._id,
                        storeCreditBalance: { $gte: fromCredit },
                        withdrawableBalance: { $gte: fromWithdrawable },
                    },
                    {
                        $inc: {
                            storeCreditBalance: -fromCredit,
                            withdrawableBalance: -fromWithdrawable,
                        },
                    },
                    { session }
                );
                if (deductRes.matchedCount !== 1) {
                    throw error("تعذر خصم فرق الاستبدال من محفظة الزبون.", 409);
                }
                await createTransaction({
                    walletId: wallet._id,
                    userId: order.userId,
                    amount: customerOwes,
                    type: TRANSACTION_TYPE.PURCHASE,
                    status: TRANSACTION_STATUS.APPROVED,
                    createdBy: adminId,
                    referenceId: settlement._id.toString(),
                    idempotencyKey: `return-exchange-diff:${settlement._id}`,
                    allocations: {
                        storeCreditBalance: fromCredit,
                        withdrawableBalance: fromWithdrawable,
                    },
                }, session);
            }

            // 2. Store balance settlements
            const shouldReverseStoreItems =
                (type === RETURN_REQUEST_TYPE.EXCHANGE ||
                    (type === RETURN_REQUEST_TYPE.RETURN && liabilityParty === "merchant")) &&
                breakdown.grossItemsAmount > 0;

            if (shouldReverseStoreItems) {
                const snapshot = order.financialSnapshot;
                const currentGross = roundMoney(snapshot?.grossEligibleAmount ?? order.subtotal);
                const alreadyRefunded = roundMoney(snapshot?.refundedEligibleAmount || 0);
                const remainingGross = Math.max(0, roundMoney(currentGross - alreadyRefunded));
                const nextGross = Math.max(0, roundMoney(remainingGross - breakdown.grossItemsAmount));

                if (!snapshot?.financiallyProcessedAt) {
                    await updatePendingStoreEarning({
                        order,
                        nextGrossEligibleAmount: nextGross,
                        session,
                    });
                    if (nextGross === 0) {
                        order.financialSnapshot.financiallyProcessedAt = now;
                    }
                } else {
                    await reverseProcessedStoreEarning({
                        order,
                        refundedEligibleAmount: breakdown.grossItemsAmount,
                        nextGrossEligibleAmount: nextGross,
                        session,
                    });
                }
            }

            // Credit replacement item earnings to Store (settling any debt first, remainder to available)
            if (type === RETURN_REQUEST_TYPE.EXCHANGE && breakdown.exchangeNewItemsAmount > 0) {
                const store = await Store.findById(order.storeId).select("ownerId").session(session);
                await ensureStoreBalanceObject(order.storeId, session);
                const newCalc = calculateStoreCommission({
                    grossEligibleAmount: breakdown.exchangeNewItemsAmount,
                    commissionPercentage: commissionPct,
                });
                if (newCalc.storeNetEarnings > 0) {
                    await creditStoreAvailableWithDebtOffset({
                        storeId: order.storeId,
                        amount: newCalc.storeNetEarnings,
                        pendingDecrement: 0,
                        referenceId: settlement._id.toString(),
                        idempotencyKey: `return-exchange-debt-offset:${settlement._id}`,
                        note: `تسوية ذمم تلقائية من صافي أرباح البديل (${settlement.returnNumber})`,
                        session,
                    });
                    await createTransaction({
                        userId: store.ownerId,
                        storeId: order.storeId,
                        amount: newCalc.storeNetEarnings,
                        type: TRANSACTION_TYPE.STORE_EARNING,
                        status: TRANSACTION_STATUS.APPROVED,
                        referenceId: order._id.toString(),
                        idempotencyKey: `return-exchange-earning:${settlement._id}`,
                        commissionPercentage: commissionPct,
                        grossEligibleAmount: breakdown.exchangeNewItemsAmount,
                        commissionAmount: newCalc.commissionAmount,
                        storeNetEarnings: newCalc.storeNetEarnings,
                        payoutNotes: `أرباح بديل استبدال (${settlement.returnNumber})`,
                    }, session);
                }
            }

            // Compensation charge on merchant (with automatic debt fallback)
            if (type === RETURN_REQUEST_TYPE.COMPENSATION && liabilityParty === "merchant" && breakdown.customerRefundAmount > 0) {
                await deductStoreChargeWithDebt({
                    storeId: order.storeId,
                    amount: breakdown.customerRefundAmount,
                    transactionType: TRANSACTION_TYPE.STORE_COMPENSATION_CHARGE,
                    returnRequestId: settlement._id,
                    idempotencyKey: `return-compensation-charge:${settlement._id}`,
                    note: String(note || "").trim() || `تعويض للزبون عن الطلب ${order.orderNumber || order._id}`,
                    session,
                });
            }

            // Return / exchange delivery charge on merchant (with automatic debt fallback)
            if (breakdown.merchantDeliveryDeduction > 0) {
                await deductStoreChargeWithDebt({
                    storeId: order.storeId,
                    amount: breakdown.merchantDeliveryDeduction,
                    transactionType: TRANSACTION_TYPE.RETURN_DELIVERY_CHARGE,
                    returnRequestId: settlement._id,
                    idempotencyKey: `return-merchant-delivery:${settlement._id}`,
                    note: String(note || "").trim() || `رسوم توصيل (${settlement.returnNumber})`,
                    session,
                });
            }

            // 3. Driver earning credit if driver assigned
            if (driverId && breakdown.driverDeliveryShare > 0) {
                await createTransaction({
                    userId: driverId,
                    amount: breakdown.driverDeliveryShare,
                    type: TRANSACTION_TYPE.DRIVER_EARNING,
                    status: TRANSACTION_STATUS.APPROVED,
                    createdBy: adminId,
                    referenceId: settlement._id.toString(),
                    idempotencyKey: `return-driver-earning:${settlement._id}`,
                }, session);
            }

            // 4. Stock updates
            if (restoreStock && type !== RETURN_REQUEST_TYPE.COMPENSATION) {
                for (const item of resolvedItems) {
                    await Variant.updateOne(
                        { _id: item.variantId },
                        { $inc: { stock: item.quantity } },
                        { session }
                    );
                }
            }
            if (type === RETURN_REQUEST_TYPE.EXCHANGE) {
                for (const exItem of resolvedExchangeItems) {
                    const dec = await Variant.updateOne(
                        {
                            _id: exItem.variantId,
                            $expr: {
                                $gte: [
                                    { $subtract: ["$stock", { $ifNull: ["$reservedStock", 0] }] },
                                    exItem.quantity,
                                ],
                            },
                        },
                        { $inc: { stock: -exItem.quantity } },
                        { session }
                    );
                    if (dec.matchedCount !== 1) {
                        throw error("المخزون غير كافٍ للصنف البديل.", 409);
                    }
                }
            }

            // Unfreeze hold on the order after settlement if no open legacy returns remain
            if (order.financialSnapshot?.earningHoldFrozen) {
                order.financialSnapshot.earningHoldFrozen = false;
                order.financialSnapshot.earningHoldReason = "";
            }
            await order.save({ session });

            await createNotification({
                recipientId: order.userId,
                recipientRole: ROLE.USER,
                type: NOTIFICATION_TYPE.RETURN_REQUEST_COMPLETED,
                reference: { model: NOTIFICATION_REFERENCE_MODEL.RETURN_REQUEST, id: settlement._id },
                eventKey: `RETURN_REQUEST_COMPLETED:${settlement._id}`,
                session,
            }).catch(() => null);

            settledDoc = settlement;
        });
    } finally {
        await session.endSession();
    }

    return settledDoc;
};

const closeLegacyReturnRequest = async ({ adminId, returnRequestId, note = "" }) => {
    const request = await ReturnRequest.findById(returnRequestId);
    if (!request) throw error("السجل غير موجود.", 404);
    if (!OPEN_RETURN_STATUSES.includes(request.status)) {
        throw error("لا يمكن إغلاق هذا السجل في حالته الحالية.", 409);
    }

    request.status = RETURN_REQUEST_STATUS.REJECTED;
    request.adminDecision = {
        faultParty: request.adminDecision?.faultParty || null,
        note: String(note || "").trim() || "تم الإغلاق من الإدارة",
        decidedAt: new Date(),
        decidedBy: adminId,
    };
    await request.save();

    await Order.updateOne(
        { _id: request.orderId, "financialSnapshot.earningHoldFrozen": true },
        {
            $set: {
                "financialSnapshot.earningHoldFrozen": false,
                "financialSnapshot.earningHoldReason": "",
            },
        }
    ).catch(() => null);

    await releaseEligibleStoreEarnings({ storeId: request.storeId, limit: 20 }).catch(() => null);
    return request;
};

const listReturnRequests = async ({ filter = {}, search = "", page = 1, limit = 20 }) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    const queryFilter = { ...filter };
    const trimmedSearch = String(search || "").trim();
    if (trimmedSearch) {
        const regex = new RegExp(escapeRegex(trimmedSearch), "i");
        const [matchingUserIds, matchingStoreIds, matchingOrderIds] = await Promise.all([
            User.find({ $or: [{ name: regex }, { phoneNumber: regex }] }).distinct("_id"),
            Store.find({ name: regex }).distinct("_id"),
            Order.find({ orderNumber: regex }).distinct("_id"),
        ]);
        const orClauses = [
            { returnNumber: regex },
            { "items.productTitle": regex },
        ];
        if (matchingUserIds.length) orClauses.push({ userId: { $in: matchingUserIds } });
        if (matchingStoreIds.length) orClauses.push({ storeId: { $in: matchingStoreIds } });
        if (matchingOrderIds.length) orClauses.push({ orderId: { $in: matchingOrderIds } });
        queryFilter.$or = orClauses;
    }

    const baseSummaryFilter = { ...queryFilter };
    delete baseSummaryFilter.type;

    const [requests, total, summaryAgg] = await Promise.all([
        ReturnRequest.find(queryFilter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(safeLimit)
            .populate("userId", "name phoneNumber")
            .populate("storeId", "name storeType balance")
            .populate("orderId", "orderNumber total subtotal deliveredAt financialSnapshot")
            .populate("driverId", "name phoneNumber")
            .lean(),
        ReturnRequest.countDocuments(queryFilter),
        ReturnRequest.aggregate([
            { $match: baseSummaryFilter },
            {
                $group: {
                    _id: "$type",
                    count: { $sum: 1 },
                    completed: {
                        $sum: {
                            $cond: [{ $eq: ["$status", RETURN_REQUEST_STATUS.COMPLETED] }, 1, 0],
                        },
                    },
                },
            },
        ]),
    ]);

    const summary = {
        total: 0,
        exchanges: 0,
        returns: 0,
        compensations: 0,
        completed: 0,
    };
    for (const row of summaryAgg) {
        summary.total += row.count;
        summary.completed += row.completed;
        if (row._id === RETURN_REQUEST_TYPE.EXCHANGE) summary.exchanges = row.count;
        if (row._id === RETURN_REQUEST_TYPE.RETURN) summary.returns = row.count;
        if (row._id === RETURN_REQUEST_TYPE.COMPENSATION) summary.compensations = row.count;
    }

    return {
        requests,
        summary,
        pagination: {
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        },
    };
};

module.exports = {
    OPEN_RETURN_STATUSES,
    getPlatformSettings,
    updatePlatformSettings,
    calculateFinancialBreakdown,
    lookupOrdersForSettlement,
    toggleOrderEarningHold,
    executeAdminSettlement,
    closeLegacyReturnRequest,
    listReturnRequests,
};
