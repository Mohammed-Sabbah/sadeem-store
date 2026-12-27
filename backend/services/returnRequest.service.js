const mongoose = require("mongoose");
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
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
} = require("../constants/enums");
const { createTransaction } = require("./transaction.service");
const {
    updatePendingStoreEarning,
    reverseProcessedStoreEarning,
    deductStoreReturnDeliveryCharge,
    ensureStoreBalanceObject,
} = require("./storeBalance.service");
const { createNotification } = require("./notification.service");
const { calculateStoreCommission } = require("./platformCommission.service");

const OPEN_RETURN_STATUSES = [
    RETURN_REQUEST_STATUS.REQUESTED,
    RETURN_REQUEST_STATUS.MERCHANT_APPROVED,
    RETURN_REQUEST_STATUS.MERCHANT_DISPUTED,
    RETURN_REQUEST_STATUS.APPROVED,
    RETURN_REQUEST_STATUS.PICKUP_IN_PROGRESS,
    RETURN_REQUEST_STATUS.INSPECTED,
];

const getPlatformSettings = async () => {
    let settings = await PlatformSetting.findOne({ key: "global" }).lean();
    if (!settings) {
        settings = await PlatformSetting.create({
            key: "global",
            returnsEnabled: true,
            returnWindowHours: 24,
            driverDeliverySharePercentage: 70,
        });
        settings = settings.toObject();
    }
    return settings;
};

const updatePlatformSettings = async ({ adminId, returnsEnabled, returnWindowHours }) => {
    const update = { updatedBy: adminId };
    if (typeof returnsEnabled === "boolean") {
        update.returnsEnabled = returnsEnabled;
    }
    if (returnWindowHours !== undefined) {
        const parsedHours = Number(returnWindowHours);
        if (!Number.isInteger(parsedHours) || parsedHours < 1 || parsedHours > 720) {
            throw error("مدة السماح للترجيع يجب أن تكون رقماً صحيحاً بين 1 و 720 ساعة.", 400);
        }
        update.returnWindowHours = parsedHours;
    }

    return PlatformSetting.findOneAndUpdate(
        { key: "global" },
        { $set: update, $setOnInsert: { key: "global", driverDeliverySharePercentage: 70 } },
        { new: true, upsert: true }
    ).lean();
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
    faultParty,
    netPaidItemsAmount,
    grossItemsAmount,
    baseDeliveryFee,
    exchangeNewItemsAmount = 0,
    driverSharePercentage = 70,
    commissionPercentage = 7,
    refundTarget = "storeCredit",
}) => {
    const safeFee = roundMoney(Math.max(0, Number(baseDeliveryFee) || 0));
    const driverDeliveryShare = roundMoney(safeFee * (driverSharePercentage / 100));
    const isMerchantFault = faultParty === RETURN_FAULT_PARTY.MERCHANT;

    // When merchant is at fault, Sadeem waives its 30% delivery cut; merchant pays only driver's 70% share.
    const platformDeliveryShare = isMerchantFault ? 0 : roundMoney(safeFee - driverDeliveryShare);
    const customerDeliveryDeduction = isMerchantFault ? 0 : safeFee;
    const merchantDeliveryDeduction = isMerchantFault ? driverDeliveryShare : 0;

    const exchangeNewTotal = type === RETURN_REQUEST_TYPE.EXCHANGE
        ? roundMoney(Math.max(0, Number(exchangeNewItemsAmount) || 0))
        : 0;
    const exchangePriceDifference = type === RETURN_REQUEST_TYPE.EXCHANGE
        ? roundMoney(exchangeNewTotal - netPaidItemsAmount)
        : 0;

    let customerRefundAmount = 0;
    if (type === RETURN_REQUEST_TYPE.RETURN) {
        customerRefundAmount = Math.max(0, roundMoney(netPaidItemsAmount - customerDeliveryDeduction));
    } else if (exchangePriceDifference < 0) {
        customerRefundAmount = Math.max(0, roundMoney(Math.abs(exchangePriceDifference) - customerDeliveryDeduction));
    }

    const commissionCalc = calculateStoreCommission({
        grossEligibleAmount: grossItemsAmount,
        commissionPercentage,
    });

    return {
        grossItemsAmount: roundMoney(grossItemsAmount),
        netPaidItemsAmount: roundMoney(netPaidItemsAmount),
        baseDeliveryFee: safeFee,
        driverDeliveryShare,
        platformDeliveryShare,
        customerDeliveryDeduction,
        merchantDeliveryDeduction,
        exchangeNewItemsAmount: exchangeNewTotal,
        exchangePriceDifference,
        customerRefundAmount,
        storeNetDeduction: roundMoney(commissionCalc.storeNetEarnings + merchantDeliveryDeduction),
        platformCommissionReversed: roundMoney(commissionCalc.commissionAmount),
        refundTarget,
    };
};

const createReturnRequest = async ({
    userId,
    orderId,
    type,
    reason,
    customerNote = "",
    items = [],
    exchangeItems = [],
    images = [],
}) => {
    const settings = await getPlatformSettings();
    if (!settings.returnsEnabled) {
        throw error("خدمة الترجيع والاستبدال متوقفة حالياً من الإدارة.", 403);
    }

    if (!mongoose.Types.ObjectId.isValid(String(orderId))) {
        throw error("معرّف الطلب غير صالح.", 400);
    }
    if (!Array.isArray(items) || items.length === 0) {
        throw error("يجب تحديد صنف واحد على الأقل للترجيع أو الاستبدال.", 400);
    }

    const order = await Order.findOne({ _id: orderId, userId }).lean();
    if (!order) {
        throw error("الطلب غير موجود.", 404);
    }
    if (order.storeType === STORE_TYPE.RESTAURANT) {
        throw error("طلبات المطاعم والأطعمة لا تخضع للترجيع أو الاستبدال أو التعويض بعد التسليم.", 400);
    }
    if (order.status !== ORDER_STATUS.DELIVERED || !order.deliveredAt) {
        throw error("يمكن تقديم طلب الترجيع أو الاستبدال فقط بعد تسليم الطلب.", 400);
    }

    const windowMs = (settings.returnWindowHours || 24) * 3600 * 1000;
    const elapsedMs = Date.now() - new Date(order.deliveredAt).getTime();
    if (elapsedMs > windowMs) {
        throw error(`انتهت مهلة الـ ${settings.returnWindowHours || 24} ساعة المسموحة لطلب الترجيع أو الاستبدال.`, 400);
    }

    const orderGroup = await OrderGroup.findById(order.orderGroupId).lean();
    if (!orderGroup) {
        throw error("مجموعة الطلب غير موجودة.", 404);
    }

    // Proportional coupon discount ratio across the order group
    const groupSubtotal = Number(orderGroup.subtotal || 0);
    const couponDiscount = Number(orderGroup.couponDiscountAmount || 0);
    const discountRatio = groupSubtotal > 0 && couponDiscount > 0
        ? Math.min(1, couponDiscount / groupSubtotal)
        : 0;

    const existingOpen = await ReturnRequest.find({
        orderId: order._id,
        status: { $in: OPEN_RETURN_STATUSES },
    }).lean();
    const openItemIds = new Set(
        existingOpen.flatMap((req) => req.items.map((it) => String(it.orderItemId)))
    );

    const resolvedItems = [];
    let grossItemsAmount = 0;
    let netPaidItemsAmount = 0;

    for (const reqItem of items) {
        const orderItem = order.items.find(
            (oi) => String(oi._id) === String(reqItem.orderItemId) && oi.status === STATUS.ACTIVE
        );
        if (!orderItem) {
            throw error("أحد الأصناف المحددة غير موجود أو ملغى.", 400);
        }
        if (openItemIds.has(String(orderItem._id))) {
            throw error("يوجد طلب ترجيع أو استبدال مفتوح مسبقاً على هذا الصنف.", 409);
        }

        const qty = Number(reqItem.quantity || orderItem.quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > orderItem.quantity) {
            throw error("كمية الترجيع غير صالحة.", 400);
        }

        const gross = roundMoney(orderItem.unitPrice * qty);
        const netPaid = roundMoney(gross * (1 - discountRatio));
        grossItemsAmount = roundMoney(grossItemsAmount + gross);
        netPaidItemsAmount = roundMoney(netPaidItemsAmount + netPaid);

        resolvedItems.push({
            orderItemId: orderItem._id,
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

    const resolvedExchangeItems = [];
    let exchangeNewItemsAmount = 0;
    if (type === RETURN_REQUEST_TYPE.EXCHANGE) {
        if (!Array.isArray(exchangeItems) || exchangeItems.length === 0) {
            throw error("يجب تحديد الصنف البديل عند طلب الاستبدال.", 400);
        }
        for (const ex of exchangeItems) {
            const variant = await Variant.findOne({
                _id: ex.variantId,
                isDeleted: false,
                status: STATUS.ACTIVE,
            }).populate("productId", "title storeId status approveStatus isDeleted").lean();
            if (!variant || !variant.productId || variant.productId.isDeleted) {
                throw error("الصنف البديل غير متاح.", 404);
            }
            if (String(variant.productId.storeId) !== String(order.storeId)) {
                throw error("يجب أن يكون الصنف البديل من نفس المتجر.", 400);
            }
            const exQty = Number(ex.quantity || 1);
            if (!Number.isInteger(exQty) || exQty < 1 || variant.stock < exQty) {
                throw error("الكمية المطلوبة من الصنف البديل غير متوفرة في المخزون.", 409);
            }
            const exSubtotal = roundMoney(variant.price * exQty);
            exchangeNewItemsAmount = roundMoney(exchangeNewItemsAmount + exSubtotal);
            resolvedExchangeItems.push({
                productId: variant.productId._id,
                variantId: variant._id,
                productTitle: variant.productId.title,
                variantDetails: ex.variantDetails || "",
                quantity: exQty,
                unitPrice: variant.price,
                subtotal: exSubtotal,
            });
        }
    }

    const store = await Store.findById(order.storeId).select("ownerId").lean();
    const commissionPct = order.financialSnapshot?.commissionPercentage ?? 7;

    const previewBreakdown = calculateFinancialBreakdown({
        type,
        faultParty: RETURN_FAULT_PARTY.CUSTOMER,
        netPaidItemsAmount,
        grossItemsAmount,
        baseDeliveryFee: Number(orderGroup.deliveryFee || 0),
        exchangeNewItemsAmount,
        driverSharePercentage: settings.driverDeliverySharePercentage || 70,
        commissionPercentage: commissionPct,
    });

    const created = await ReturnRequest.create({
        returnNumber: generateReturnNumber(),
        orderId: order._id,
        orderGroupId: order.orderGroupId,
        storeId: order.storeId,
        userId,
        type,
        status: RETURN_REQUEST_STATUS.REQUESTED,
        reason,
        customerNote: String(customerNote || "").trim(),
        images: Array.isArray(images) ? images.slice(0, 5) : [],
        items: resolvedItems,
        exchangeItems: resolvedExchangeItems,
        financialBreakdown: previewBreakdown,
        deliveredAtSnapshot: order.deliveredAt,
    });

    if (store?.ownerId) {
        await createNotification({
            recipientId: store.ownerId,
            recipientRole: ROLE.SELLER,
            type: NOTIFICATION_TYPE.RETURN_REQUEST_CREATED,
            reference: { model: NOTIFICATION_REFERENCE_MODEL.RETURN_REQUEST, id: created._id },
            eventKey: `RETURN_REQUEST_CREATED:${created._id}`,
        }).catch(() => null);
    }

    return created;
};

const respondToReturnRequest = async ({ sellerId, returnRequestId, decision, note = "" }) => {
    const store = await Store.findOne({ ownerId: sellerId, isDeleted: false }).select("_id").lean();
    if (!store) throw error("المتجر غير موجود.", 404);

    const request = await ReturnRequest.findOne({ _id: returnRequestId, storeId: store._id });
    if (!request) throw error("طلب الترجيع غير موجود.", 404);

    if (request.status !== RETURN_REQUEST_STATUS.REQUESTED) {
        throw error("لا يمكن تعديل رد المتجر في هذه المرحلة.", 409);
    }
    if (!["approved", "disputed"].includes(decision)) {
        throw error("قرار المتجر غير صالح.", 400);
    }

    request.merchantResponse = {
        status: decision,
        note: String(note || "").trim(),
        respondedAt: new Date(),
        respondedBy: sellerId,
    };
    request.status = decision === "approved"
        ? RETURN_REQUEST_STATUS.MERCHANT_APPROVED
        : RETURN_REQUEST_STATUS.MERCHANT_DISPUTED;

    await request.save();
    return request;
};

const confirmReturnInspection = async ({ actorId, actorRole, returnRequestId, passed, note = "" }) => {
    const query = { _id: returnRequestId };
    if (actorRole === ROLE.SELLER) {
        const store = await Store.findOne({ ownerId: actorId, isDeleted: false }).select("_id").lean();
        if (!store) throw error("المتجر غير موجود.", 404);
        query.storeId = store._id;
    }

    const request = await ReturnRequest.findOne(query);
    if (!request) throw error("طلب الترجيع غير موجود.", 404);

    if (![RETURN_REQUEST_STATUS.APPROVED, RETURN_REQUEST_STATUS.PICKUP_IN_PROGRESS].includes(request.status)) {
        throw error("لا يمكن تسجيل الفحص في الحالة الحالية للطلب.", 409);
    }

    request.inspection = {
        status: passed ? "passed" : "failed",
        note: String(note || "").trim(),
        inspectedAt: new Date(),
        inspectedBy: actorId,
    };
    if (passed) {
        request.status = RETURN_REQUEST_STATUS.INSPECTED;
    }
    await request.save();
    return request;
};

const reviewReturnRequest = async ({
    adminId,
    returnRequestId,
    action,
    faultParty,
    baseDeliveryFee,
    driverId = null,
    refundTarget = "storeCredit",
    note = "",
}) => {
    const request = await ReturnRequest.findById(returnRequestId);
    if (!request) throw error("طلب الترجيع غير موجود.", 404);

    if (![
        RETURN_REQUEST_STATUS.REQUESTED,
        RETURN_REQUEST_STATUS.MERCHANT_APPROVED,
        RETURN_REQUEST_STATUS.MERCHANT_DISPUTED,
    ].includes(request.status)) {
        throw error("لا يمكن مراجعة الطلب في حالته الحالية.", 409);
    }

    if (action === "reject") {
        request.status = RETURN_REQUEST_STATUS.REJECTED;
        request.adminDecision = {
            faultParty: faultParty || null,
            note: String(note || "").trim(),
            decidedAt: new Date(),
            decidedBy: adminId,
        };
        await request.save();

        await createNotification({
            recipientId: request.userId,
            recipientRole: ROLE.USER,
            type: NOTIFICATION_TYPE.RETURN_REQUEST_REJECTED,
            reference: { model: NOTIFICATION_REFERENCE_MODEL.RETURN_REQUEST, id: request._id },
            eventKey: `RETURN_REQUEST_REJECTED:${request._id}`,
        }).catch(() => null);

        return request;
    }

    if (action !== "approve") {
        throw error("إجراء المراجعة غير صالح.", 400);
    }
    if (![RETURN_FAULT_PARTY.MERCHANT, RETURN_FAULT_PARTY.CUSTOMER].includes(faultParty)) {
        throw error("يجب تحديد الطرف المسؤول (المتجر أو الزبون).", 400);
    }

    if (driverId) {
        const driver = await User.findOne({ _id: driverId, role: ROLE.DRIVER, status: STATUS.ACTIVE }).lean();
        if (!driver) throw error("السائق المحدد غير موجود أو غير نشط.", 404);
        request.driverId = driver._id;
    }

    const order = await Order.findById(request.orderId).lean();
    const settings = await getPlatformSettings();
    const commissionPct = order?.financialSnapshot?.commissionPercentage ?? 7;

    request.financialBreakdown = calculateFinancialBreakdown({
        type: request.type,
        faultParty,
        netPaidItemsAmount: request.financialBreakdown.netPaidItemsAmount,
        grossItemsAmount: request.financialBreakdown.grossItemsAmount,
        baseDeliveryFee: baseDeliveryFee !== undefined ? baseDeliveryFee : request.financialBreakdown.baseDeliveryFee,
        exchangeNewItemsAmount: request.financialBreakdown.exchangeNewItemsAmount,
        driverSharePercentage: settings.driverDeliverySharePercentage || 70,
        commissionPercentage: commissionPct,
        refundTarget,
    });

    request.adminDecision = {
        faultParty,
        note: String(note || "").trim(),
        decidedAt: new Date(),
        decidedBy: adminId,
    };
    request.status = request.driverId
        ? RETURN_REQUEST_STATUS.PICKUP_IN_PROGRESS
        : RETURN_REQUEST_STATUS.APPROVED;

    await request.save();

    await createNotification({
        recipientId: request.userId,
        recipientRole: ROLE.USER,
        type: NOTIFICATION_TYPE.RETURN_REQUEST_UPDATED,
        reference: { model: NOTIFICATION_REFERENCE_MODEL.RETURN_REQUEST, id: request._id },
        eventKey: `RETURN_REQUEST_APPROVED:${request._id}`,
    }).catch(() => null);

    return request;
};

const completeReturnRequest = async ({ adminId, returnRequestId }) => {
    const session = await mongoose.startSession();
    let resultRequest;

    try {
        await session.withTransaction(async () => {
            const request = await ReturnRequest.findById(returnRequestId).session(session);
            if (!request) throw error("طلب الترجيع غير موجود.", 404);

            if (request.status === RETURN_REQUEST_STATUS.COMPLETED && request.settledAt) {
                resultRequest = request;
                return;
            }
            if (![
                RETURN_REQUEST_STATUS.APPROVED,
                RETURN_REQUEST_STATUS.PICKUP_IN_PROGRESS,
                RETURN_REQUEST_STATUS.INSPECTED,
            ].includes(request.status)) {
                throw error("الطلب غير جاهز للاعتماد المالي.", 409);
            }

            const order = await Order.findById(request.orderId).session(session);
            if (!order) throw error("الطلب الأصلي غير موجود.", 404);

            const fb = request.financialBreakdown;

            // 1. Customer wallet settlement
            if (fb.customerRefundAmount > 0) {
                const wallet = await Wallet.findOne({ userId: request.userId }).session(session);
                if (!wallet) throw error("محفظة الزبون غير موجودة.", 404);

                const targetField = fb.refundTarget === "withdrawable" ? "withdrawableBalance" : "storeCreditBalance";
                const balanceType = fb.refundTarget === "withdrawable" ? BALANCE_TYPE.WITHDRAWABLE : BALANCE_TYPE.STORE_CREDIT;
                await Wallet.updateOne(
                    { _id: wallet._id },
                    { $inc: { [targetField]: fb.customerRefundAmount } },
                    { session }
                );

                const refundTxKey = `return-refund:${request._id}`;
                if (!await Transaction.exists({ idempotencyKey: refundTxKey }).session(session)) {
                    await createTransaction({
                        walletId: wallet._id,
                        userId: request.userId,
                        amount: fb.customerRefundAmount,
                        type: TRANSACTION_TYPE.REFUND,
                        balanceType,
                        status: TRANSACTION_STATUS.APPROVED,
                        createdBy: adminId,
                        referenceId: request._id.toString(),
                        idempotencyKey: refundTxKey,
                    }, session);
                }
            }

            // If exchange and customer owes difference + delivery fee
            const customerOwes = request.type === RETURN_REQUEST_TYPE.EXCHANGE
                ? roundMoney(Math.max(0, fb.exchangePriceDifference) + fb.customerDeliveryDeduction)
                : 0;
            if (customerOwes > 0) {
                const wallet = await Wallet.findOne({
                    userId: request.userId,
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

                const purchaseTxKey = `return-exchange-diff:${request._id}`;
                if (!await Transaction.exists({ idempotencyKey: purchaseTxKey }).session(session)) {
                    await createTransaction({
                        walletId: wallet._id,
                        userId: request.userId,
                        amount: customerOwes,
                        type: TRANSACTION_TYPE.PURCHASE,
                        status: TRANSACTION_STATUS.APPROVED,
                        createdBy: adminId,
                        referenceId: request._id.toString(),
                        idempotencyKey: purchaseTxKey,
                        allocations: {
                            storeCreditBalance: fromCredit,
                            withdrawableBalance: fromWithdrawable,
                        },
                    }, session);
                }
            }

            // 2. Store earning reversal for returned items
            const snapshot = order.financialSnapshot;
            const currentGross = roundMoney(snapshot?.grossEligibleAmount ?? order.subtotal);
            const nextGross = Math.max(0, roundMoney(currentGross - fb.grossItemsAmount));
            const storeRefundKey = `return-store-refund:${request._id}`;
            const commissionRefundKey = `return-commission-refund:${request._id}`;

            if (!snapshot?.financiallyProcessedAt) {
                await updatePendingStoreEarning({
                    order,
                    nextGrossEligibleAmount: nextGross,
                    refundedGrossAmount: fb.grossItemsAmount,
                    storeRefundIdempotencyKey: storeRefundKey,
                    commissionRefundIdempotencyKey: commissionRefundKey,
                    session,
                });
            } else {
                await reverseProcessedStoreEarning({
                    order,
                    refundGrossAmount: fb.grossItemsAmount,
                    nextGrossEligibleAmount: nextGross,
                    storeRefundIdempotencyKey: storeRefundKey,
                    commissionRefundIdempotencyKey: commissionRefundKey,
                    session,
                });
            }

            // For exchange, credit store pending balance for the new replacement items
            if (request.type === RETURN_REQUEST_TYPE.EXCHANGE && fb.exchangeNewItemsAmount > 0) {
                const store = await Store.findById(order.storeId).select("ownerId").session(session);
                await ensureStoreBalanceObject(order.storeId, session);
                const pct = snapshot?.commissionPercentage ?? 7;
                const newCalc = calculateStoreCommission({
                    grossEligibleAmount: fb.exchangeNewItemsAmount,
                    commissionPercentage: pct,
                });
                if (newCalc.storeNetEarnings > 0) {
                    await Store.updateOne(
                        { _id: order.storeId },
                        { $inc: { "balance.pending": newCalc.storeNetEarnings } },
                        { session }
                    );
                    const exEarningKey = `return-exchange-earning:${request._id}`;
                    if (!await Transaction.exists({ idempotencyKey: exEarningKey }).session(session)) {
                        await createTransaction({
                            userId: store.ownerId,
                            storeId: order.storeId,
                            amount: newCalc.storeNetEarnings,
                            type: TRANSACTION_TYPE.STORE_EARNING,
                            status: TRANSACTION_STATUS.PENDING,
                            referenceId: order._id.toString(),
                            idempotencyKey: exEarningKey,
                            commissionPercentage: pct,
                            grossEligibleAmount: fb.exchangeNewItemsAmount,
                            commissionAmount: newCalc.commissionAmount,
                            storeNetEarnings: newCalc.storeNetEarnings,
                        }, session);
                    }
                }
            }

            // 3. Deduct 70% driver delivery share from merchant if merchant is at fault
            if (fb.merchantDeliveryDeduction > 0) {
                await deductStoreReturnDeliveryCharge({
                    storeId: order.storeId,
                    amount: fb.merchantDeliveryDeduction,
                    returnRequestId: request._id,
                    idempotencyKey: `return-merchant-delivery:${request._id}`,
                    session,
                });
            }

            // 4. Credit driver earning (70% share) if a driver was assigned
            if (request.driverId && fb.driverDeliveryShare > 0) {
                const driverTxKey = `return-driver-earning:${request._id}`;
                if (!await Transaction.exists({ idempotencyKey: driverTxKey }).session(session)) {
                    await createTransaction({
                        userId: request.driverId,
                        amount: fb.driverDeliveryShare,
                        type: TRANSACTION_TYPE.DRIVER_EARNING,
                        status: TRANSACTION_STATUS.APPROVED,
                        createdBy: adminId,
                        referenceId: request._id.toString(),
                        idempotencyKey: driverTxKey,
                    }, session);
                }
            }

            // 5. Restore stock for returned items (and deduct stock for exchange items)
            for (const item of request.items) {
                await Variant.updateOne(
                    { _id: item.variantId },
                    { $inc: { stock: item.quantity } },
                    { session }
                );
            }
            if (request.type === RETURN_REQUEST_TYPE.EXCHANGE) {
                for (const exItem of request.exchangeItems) {
                    const dec = await Variant.updateOne(
                        { _id: exItem.variantId, stock: { $gte: exItem.quantity } },
                        { $inc: { stock: -exItem.quantity } },
                        { session }
                    );
                    if (dec.matchedCount !== 1) {
                        throw error("المخزون غير كافٍ للصنف البديل.", 409);
                    }
                }
            }

            request.status = RETURN_REQUEST_STATUS.COMPLETED;
            request.settledAt = new Date();
            await request.save({ session });

            await createNotification({
                recipientId: request.userId,
                recipientRole: ROLE.USER,
                type: NOTIFICATION_TYPE.RETURN_REQUEST_COMPLETED,
                reference: { model: NOTIFICATION_REFERENCE_MODEL.RETURN_REQUEST, id: request._id },
                eventKey: `RETURN_REQUEST_COMPLETED:${request._id}`,
                session,
            });

            resultRequest = request;
        });
    } finally {
        await session.endSession();
    }

    return resultRequest;
};

const listReturnRequests = async ({ filter = {}, page = 1, limit = 20 }) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    const [requests, total] = await Promise.all([
        ReturnRequest.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(safeLimit)
            .populate("userId", "name phoneNumber")
            .populate("storeId", "name storeType")
            .populate("orderId", "orderNumber total subtotal deliveredAt")
            .populate("driverId", "name phoneNumber")
            .lean(),
        ReturnRequest.countDocuments(filter),
    ]);

    return {
        requests,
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
    createReturnRequest,
    respondToReturnRequest,
    confirmReturnInspection,
    reviewReturnRequest,
    completeReturnRequest,
    listReturnRequests,
};
