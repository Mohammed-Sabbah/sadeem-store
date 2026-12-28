const mongoose = require("mongoose");
const JawwalPayment = require("../models/JawwalPayment.model");
const OrderGroup = require("../models/OrderGroup.model");
const Order = require("../models/order.model");
const Store = require("../models/Store");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/Transaction.model");
const Variant = require("../models/Variant");
const coupons = require('./coupon.service');
const provider = require("./jawwalPayProvider.service");
const { withMongoTransaction } = require("../config/db");
const { createTransaction } = require("./transaction.service");
const { createNotification, notifyCustomer } = require("./notification.service");
const { createStoreEarning } = require("./storeBalance.service");
const { restoreWalletBalance } = require("./walletService");
const error = require("../utils/error");
const { translateErrorMessage } = require("../utils/errorMessages");
const { roundMoney, parsePositiveMoney } = require("../utils/wallet");
const { normalizePalestinianPhone } = require("../utils/phone");
const {
    PAYMENT_STATUS,
    ORDER_GROUP_STATUS,
    ORDER_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
    ROLE,
} = require("../constants/enums");

const PROVIDER_STATUSES = new Set(["pending", "otp_sent", "otp_rejected", "paid", "failed", "cancelled", "unknown"]);
const TERMINAL_STATUSES = new Set(["failed", "cancelled"]);
const PROVIDER_TERMINAL_FAILURE_CODES = new Set(["payment_confirm_failed", "otp_send_failed"]);
const INSUFFICIENT_BALANCE_PATTERN = /insufficient|not enough|low balance|رصيد.*غير كاف|غير كاف.*رصيد/i;

function mapProviderFailureError(providerError) {
    if (!providerError) return providerError;
    const providerText = [providerError.providerMessage, providerError.message]
        .filter((part) => typeof part === "string" && part.trim())
        .join(" ");
    if (INSUFFICIENT_BALANCE_PATTERN.test(providerText)) {
        return error("Insufficient Jawwal Pay balance", 422);
    }
    if (providerError.statusCode === 422 && providerError.providerCode === "payment_confirm_failed") {
        return error("Jawwal Pay confirmation failed", 422);
    }
    return providerError;
}

const providerStatusValue = (value) => String(value || "").toLowerCase();
const providerField = (data, ...names) => {
    for (const name of names) {
        if (data?.[name] !== undefined && data[name] !== null && data[name] !== "") return data[name];
    }
    return null;
};

const calculateCommission = (amount) => roundMoney(Math.ceil(roundMoney(amount) / 100));

function validateProviderResponse(payment, data, { requirePaid = false } = {}) {
    if (!data || typeof data !== "object") throw error("Jawwal Pay returned an invalid payment response", 502);
    const status = providerStatusValue(providerField(data, "status", "payment_status"));
    if (!PROVIDER_STATUSES.has(status)) throw error("Jawwal Pay returned an unsupported payment status", 502);

    const reference = providerField(data, "payment_reference", "paymentReference", "reference");
    if (payment.paymentReference && reference && String(reference) !== String(payment.paymentReference)) {
        throw error("Jawwal Pay payment reference does not match the payment attempt", 409);
    }

    if (requirePaid) {
        const outcome = providerField(data, "outcome");
        const amount = providerField(data, "amount", "total_amount", "charged_amount");
        const currency = providerField(data, "currency");
        const externalReference = providerField(data, "external_reference", "externalReference");
        const providerTransactionId = providerField(data, "provider_transaction_id", "providerTransactionId");
        const paymentProviderReference = providerField(data, "payment_provider_reference", "paymentProviderReference");
        if (status !== "paid") throw error("Jawwal Pay payment is not confirmed paid", 409);
        if (!reference || !amount || !currency || !externalReference || !providerTransactionId || !paymentProviderReference) {
            throw error("Jawwal Pay paid response is missing required verification fields", 502);
        }
        if (outcome && String(outcome).toUpperCase() !== "PAID") {
            throw error("Jawwal Pay paid outcome is invalid", 409);
        }
        if (roundMoney(Number(amount)) !== roundMoney(payment.amount)) {
            throw error("Provider payment amount does not match order total", 409);
        }
        if (String(currency).toUpperCase() !== "ILS") {
            throw error("Provider payment currency must be ILS", 409);
        }
        if (String(externalReference) !== String(payment.externalReference)) {
            throw error("Provider external reference does not match the payment attempt", 409);
        }
        if (payment.paymentReference && String(reference) !== String(payment.paymentReference)) {
            throw error("Provider payment reference does not match the payment attempt", 409);
        }
    }
    return { status, reference, data };
}

const createJawwalPayment = async ({
    userId,
    orderGroupId,
    amount,
    mobile,
    idempotencyKey,
    checkoutPayload,
    reservationItems = [],
    session,
}) => {
    const normalizedMobile = normalizePalestinianPhone(mobile);
    if (!normalizedMobile) throw error("A valid Palestinian mobile number (059/056) is required for Jawwal Pay", 400);

    for (const item of reservationItems) {
        const quantity = Number(item.quantity);
        const reserved = await Variant.findOneAndUpdate(
            {
                _id: item.variantId,
                productId: item.productId,
                status: "active",
                approveStatus: "approved",
                isDeleted: false,
                $expr: {
                    $gte: [
                        { $subtract: ["$stock", { $ifNull: ["$reservedStock", 0] }] },
                        quantity,
                    ],
                },
            },
            { $inc: { reservedStock: quantity } },
            { session, new: true }
        );
        if (!reserved) throw error("Insufficient available stock", 409);
    }

    const [payment] = await JawwalPayment.create([{
        userId,
        orderGroupId,
        providerIdempotencyKey: idempotencyKey,
        externalReference: idempotencyKey,
        amount: roundMoney(amount),
        currency: "ILS",
        mobile: normalizedMobile,
        checkoutPayload,
        reservationItems: reservationItems.map((item) => ({
            variantId: item.variantId,
            productId: item.productId,
            quantity: item.quantity,
        })),
        reservationExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
    }], { session });
    return payment;
};

const convertJawwalReservation = async ({
    paymentId,
    orderItems,
    skipInventory = false,
    session,
}) => {
    const payment = await JawwalPayment.findOne({ _id: paymentId }).session(session);
    if (!payment) throw error("Jawwal Pay payment not found", 404);
    if (payment.reservationConvertedAt) return payment;

    const alreadyReleased = Boolean(payment.reservationReleasedAt);
    if (skipInventory && !alreadyReleased) {
        for (const item of payment.reservationItems || []) {
            await Variant.findOneAndUpdate(
                {
                    _id: item.variantId,
                    reservedStock: { $gte: item.quantity },
                },
                { $inc: { reservedStock: -item.quantity } },
                { session }
            );
        }
    }
    for (const item of skipInventory ? [] : orderItems) {
        const filter = alreadyReleased
            ? {
                _id: item.variantId,
                productId: item.productId,
                status: "active",
                approveStatus: "approved",
                isDeleted: false,
                $expr: {
                    $gte: [
                        { $subtract: ["$stock", { $ifNull: ["$reservedStock", 0] }] },
                        item.quantity,
                    ],
                },
            }
            : {
                _id: item.variantId,
                productId: item.productId,
                status: "active",
                approveStatus: "approved",
                isDeleted: false,
                stock: { $gte: item.quantity },
                reservedStock: { $gte: item.quantity },
            };
        const inc = alreadyReleased
            ? { stock: -item.quantity }
            : { stock: -item.quantity, reservedStock: -item.quantity };

        const converted = await Variant.findOneAndUpdate(
            filter,
            { $inc: inc },
            { session, new: true }
        );
        if (!converted) throw error("Jawwal Pay reservation could not be converted", 409);
    }
    payment.reservationConvertedAt = new Date();
    await payment.save({ session });
    return payment;
};

const releaseJawwalReservation = async (paymentId, session, refunding = false) => {
    const payment = await JawwalPayment.findOne({ _id: paymentId }).session(session);
    if (!payment || payment.reservationReleasedAt || payment.reservationConvertedAt) return payment;
    if (payment.checkoutPayload?.couponCode) {
        if (!refunding && !TERMINAL_STATUSES.has(payment.status)) return payment;
        await coupons.release({ jawwalPaymentId: payment._id, orderGroupId: null }, session);
    }
    for (const item of payment.reservationItems || []) {
        await Variant.findOneAndUpdate(
            {
                _id: item.variantId,
                reservedStock: { $gte: item.quantity },
            },
            { $inc: { reservedStock: -item.quantity } },
            { session }
        );
    }
    payment.reservationReleasedAt = new Date();
    await payment.save({ session });
    return payment;
};

const applyTerminalProviderState = async (payment, status, session) => {
    if (payment.status === "paid_pending_order" || payment.status === "paid") return payment;
    if (payment.status === "failed" || payment.status === "cancelled") return payment;
    payment.providerStatus = status;
    if (status === "failed") payment.status = "failed";
    if (status === "cancelled") payment.status = "cancelled";
    if (TERMINAL_STATUSES.has(status)) await releaseJawwalReservation(payment._id, session);
    return payment.save({ session });
};

const updateProviderState = async (payment, data, { paidOnlyValidation = false } = {}) => {
    const { status, reference } = validateProviderResponse(payment, data, {
        requirePaid: statusFromData(data) === "paid" || paidOnlyValidation,
    });
    if (payment.settledAt || ["paid", "paid_pending_order"].includes(payment.status)) {
        return payment;
    }
    if (payment.failureCode === "settlement_unfulfillable" ||
        (payment.status === "cancelled" && status !== "paid") ||
        (payment.status === "failed" && status !== "paid")) {
        return payment;
    }

    const updates = { lastReconciledAt: new Date() };
    if (reference) updates.paymentReference = String(reference);
    updates.providerStatus = status;
    if (status === "otp_sent") updates.status = "otp_sent";
    if (status === "otp_rejected") updates.status = "otp_rejected";
    if (status === "pending") updates.status = "pending";
    if (status === "unknown") updates.status = "unknown";

    const remainingAttempts = providerField(data, "remaining_otp_attempts", "remainingOtpAttempts");
    if (remainingAttempts !== null && Number.isFinite(Number(remainingAttempts))) {
        updates.remainingOtpAttempts = Math.max(0, Number(remainingAttempts));
    }

    if (status === "failed" || status === "cancelled") {
        updates.status = status;
        if (status === "failed") {
            const failureCode = providerField(data, "error", "code", "error_code");
            const failureMessage = providerField(data, "provider_message", "message");
            if (failureCode) updates.failureCode = String(failureCode);
            if (failureMessage) updates.failureMessage = String(failureMessage);
        }
    }

    if (["failed", "otp_rejected", "unknown", "cancelled"].includes(status)) {
        console.warn("[jawwal-pay] provider state", {
            paymentId: String(payment._id),
            status,
            failureCode: updates.failureCode || null,
            failureMessage: updates.failureMessage || providerField(data, "provider_message", "message") || null,
            remainingOtpAttempts: updates.remainingOtpAttempts ?? null,
            rawResponse: data,
        });
    }

    if (status === "paid") {
        updates.status = "paid_pending_order";
        updates.providerTransactionId = providerField(data, "provider_transaction_id", "providerTransactionId");
        updates.paymentProviderReference = providerField(data, "payment_provider_reference", "paymentProviderReference");
        updates.outcome = providerField(data, "outcome") || "PAID";
    }

    const updated = await JawwalPayment.findOneAndUpdate(
        {
            _id: payment._id, settledAt: null, failureCode: { $ne: 'settlement_unfulfillable' },
            status: { $nin: status === 'paid' ? ['paid', 'paid_pending_order'] :
                ['paid', 'paid_pending_order', 'failed', 'cancelled'] },
        },
        { $set: updates },
        { new: true }
    );
    if (!updated) return JawwalPayment.findById(payment._id);
    if (TERMINAL_STATUSES.has(status)) {
        await withMongoTransaction((session) => releaseJawwalReservation(updated._id, session));
    }
    return updated;
};

function statusFromData(data) {
    return providerStatusValue(providerField(data, "status", "payment_status"));
}

const UNFULFILLABLE_SETTLEMENT_STATUS_CODES = new Set([400, 404, 409]);

const refundUnfulfillablePaidPayment = async (paymentId, settlementError) => {
    return withMongoTransaction(async (session) => {
        const payment = await JawwalPayment.findOne({
            _id: paymentId,
            status: "paid_pending_order",
            providerStatus: "paid",
            orderGroupId: null,
        }).session(session);
        if (!payment) return null;

        const wallet = await ensureUserWallet(payment.userId, session);
        const refundKey = `jawwal-auto-refund:${payment._id.toString()}`;
        let refundTx = await WalletTransaction.findOne({ idempotencyKey: refundKey }).session(session).lean();
        if (!refundTx) {
            await restoreWalletBalance({
                userId: payment.userId,
                storeCreditBalance: payment.amount,
            }, session);
            refundTx = await createTransaction({
                userId: payment.userId,
                walletId: wallet._id,
                status: TRANSACTION_STATUS.APPROVED,
                type: TRANSACTION_TYPE.REFUND,
                allocations: { storeCreditBalance: payment.amount, withdrawableBalance: 0 },
                amount: payment.amount,
                referenceId: payment._id.toString(),
                idempotencyKey: refundKey,
            }, session);
        }
        if (mongoose.Types.ObjectId.isValid(refundTx?._id)) {
            await createNotification({
                recipientId: payment.userId,
                recipientRole: ROLE.USER,
                type: NOTIFICATION_TYPE.WALLET_REFUND_CREDITED,
                reference: {
                    model: NOTIFICATION_REFERENCE_MODEL.TRANSACTION,
                    id: refundTx._id,
                },
                eventKey: `WALLET_REFUND_CREDITED:${refundTx._id.toString()}`,
                session,
            });
        }

        await releaseJawwalReservation(payment._id, session, true);
        const rawReason = String(
            settlementError?.message || "Order could not be fulfilled after payment"
        );
        const localizedReason = translateErrorMessage(rawReason) || "تعذر إتمام الطلب بعد الدفع.";
        const failureMessage = `${localizedReason} تمت إعادة المبلغ المدفوع إلى رصيدك في محفظة سديم.`.slice(0, 500);
        payment.status = "failed";
        payment.failureCode = "settlement_unfulfillable";
        payment.failureMessage = failureMessage;
        payment.settlementClaimExpiresAt = null;
        payment.lastSettlementError = failureMessage;
        payment.lastSettlementAttemptAt = new Date();
        await payment.save({ session });
        return payment;
    });
};

const settlePaidPayment = async (paymentId) => {
    const claimExpiresAt = new Date(Date.now() + 2 * 60 * 1000);
    const claimed = await JawwalPayment.findOneAndUpdate(
        {
            _id: paymentId,
            status: { $in: ["paid_pending_order", "paid"] },
            $or: [
                { settlementClaimExpiresAt: null },
                { settlementClaimExpiresAt: { $lte: new Date() } },
            ],
        },
        { $set: { settlementClaimExpiresAt: claimExpiresAt } },
        { new: true }
    );
    if (!claimed) {
        const existing = await JawwalPayment.findById(paymentId).lean();
        if (existing?.status === "paid" && existing?.settledAt) return existing;
        return existing;
    }

    try {
        return await withMongoTransaction(async (session) => {
            let payment = await JawwalPayment.findOne({ _id: paymentId }).session(session);
            if (!payment) throw error("Payment not found", 404);
            if (payment.status === "paid" && payment.settledAt) return payment;
            if (payment.providerStatus !== "paid") return payment;

            let orderGroupId = payment.orderGroupId;
            if (!orderGroupId) {
                const { finalizeJawwalPaidOrder } = require("./order.service");
                const { createdOrderGroup } = await finalizeJawwalPaidOrder({ payment, session });
                orderGroupId = createdOrderGroup._id;
                payment.orderGroupId = orderGroupId;
            } else {
                const orderGroup = await OrderGroup.findOne({
                    _id: orderGroupId,
                    userId: payment.userId,
                }).session(session);
                if (!orderGroup) throw error("Order group not found", 404);
                if (orderGroup.status !== ORDER_GROUP_STATUS.CANCELLED &&
                    orderGroup.paymentStatus !== PAYMENT_STATUS.PAID) {
                    orderGroup.paymentStatus = PAYMENT_STATUS.PAID;
                    if (payment.paymentReference) orderGroup.externalPaymentReference = payment.paymentReference;
                    await orderGroup.save({ session });
                    await Order.updateMany(
                        { orderGroupId: orderGroup._id },
                        { $set: { paymentStatus: PAYMENT_STATUS.PAID } },
                        { session }
                    );
                }

                const childOrders = await Order.find({ orderGroupId: orderGroup._id }).session(session);
                for (const order of childOrders) {
                    if (orderGroup.status !== ORDER_GROUP_STATUS.CANCELLED &&
                        order.paymentStatus === PAYMENT_STATUS.PAID && order.status === ORDER_STATUS.PENDING) {
                        await notifyCustomer(NOTIFICATION_TYPE.ORDER_CONFIRMED, order, session);
                    }
                    const store = await Store.findById(order.storeId).select("ownerId").session(session).lean();
                    if (store?.ownerId) {
                        await createNotification({
                            recipientId: store.ownerId,
                            recipientRole: ROLE.SELLER,
                            type: NOTIFICATION_TYPE.STORE_NEW_ORDER,
                            orderGroup,
                            reference: { model: NOTIFICATION_REFERENCE_MODEL.ORDER, id: order._id },
                            eventKey: `STORE_NEW_ORDER:${order._id.toString()}`,
                            session,
                        });
                    }
                    await createStoreEarning({ order, session });
                }
            }

            payment.status = "paid";
            payment.settledAt = payment.settledAt || new Date();
            payment.settlementClaimExpiresAt = null;
            payment.lastSettlementError = null;
            payment.lastSettlementAttemptAt = new Date();
            await payment.save({ session });

            await createTransaction({
                userId: null,
                amount: calculateCommission(payment.amount),
                status: TRANSACTION_STATUS.APPROVED,
                type: TRANSACTION_TYPE.JAWAL_PAY_COMMISSION,
                referenceId: orderGroupId.toString(),
                idempotencyKey: `jawwal-pay-commission:${payment._id.toString()}`,
            }, session);
            return payment;
        });
    } catch (settlementError) {
        if (UNFULFILLABLE_SETTLEMENT_STATUS_CODES.has(settlementError?.statusCode)) {
            const refundedPayment = await refundUnfulfillablePaidPayment(paymentId, settlementError)
                .catch((refundErr) => {
                    console.error(`Jawwal Pay auto-refund failed for ${paymentId}:`, refundErr?.message || refundErr);
                    return null;
                });
            if (refundedPayment) {
                return refundedPayment;
            }
        }
        await JawwalPayment.updateOne(
            { _id: paymentId, status: { $in: ["paid_pending_order", "paid"] } },
            {
                $set: {
                    settlementClaimExpiresAt: null,
                    lastSettlementError: String(settlementError?.message || "Settlement failed").slice(0, 500),
                    lastSettlementAttemptAt: new Date(),
                },
            }
        ).catch(() => {});
        throw settlementError;
    }
};

const reconcileProviderStatus = async (payment) => {
    if (!payment.paymentReference) return payment;
    const data = await provider.getPayment(payment.paymentReference);
    const updated = await updateProviderState(payment, data, {
        paidOnlyValidation: statusFromData(data) === "paid",
    });
    if (updated.providerStatus === "paid") return settlePaidPayment(updated._id);
    return updated;
};

// Never let a delayed provider error overwrite a captured or already terminal payment.
const unresolved = payment => ({ _id: payment._id, status: { $nin: ['paid', 'paid_pending_order', 'failed', 'cancelled'] } });

const initiateCheckoutPayment = async (paymentId) => {
    let payment = await JawwalPayment.findById(paymentId);
    if (!payment) throw error("Payment not found", 404);
    if (payment.status === "paid") return settlePaidPayment(payment._id);
    if (["failed", "cancelled"].includes(payment.status)) {
        return typeof payment.toObject === "function" ? payment.toObject() : payment;
    }
    if (payment.paymentReference) return reconcileProviderStatus(payment);

    const claimed = await JawwalPayment.findOneAndUpdate(
        {
            _id: payment._id,
            paymentReference: null,
            status: { $in: ["pending", "creation_pending", "unknown"] },
            confirmClaimExpiresAt: { $not: { $gt: new Date() } },
        },
        // If the process stops during creation, recover by the provider idempotency key.
        { $set: { confirmClaimExpiresAt: new Date(Date.now() + 30 * 1000),
            ...(payment.checkoutPayload?.couponCode ? { status: 'unknown' } : {}) } },
        { new: true }
    );
    if (!claimed) {
        const latest = await JawwalPayment.findById(paymentId);
        if (!latest) throw error("Payment not found", 404);
        if (latest.status === "paid") return settlePaidPayment(latest._id);
        if (["failed", "cancelled"].includes(latest.status)) {
            return typeof latest.toObject === "function" ? latest.toObject() : latest;
        }
        if (latest.paymentReference) return reconcileProviderStatus(latest);
        throw error("Payment confirmation is already in progress", 409);
    }
    payment = claimed;

    try {
        const data = await provider.createPayment({
            amount: payment.amount,
            mobile: payment.mobile,
            idempotencyKey: payment.providerIdempotencyKey,
            externalReference: payment.externalReference,
            description: "Sadeem marketplace order",
        });
        payment = await updateProviderState(payment, data);
        if (statusFromData(data) === "paid") {
            await settlePaidPayment(payment._id);
            payment = await JawwalPayment.findById(payment._id).lean();
        }
        return payment;
    } catch (providerError) {
        const isTransientOrAmbiguous =
            providerError.code === "JAWAL_PAY_TIMEOUT" ||
            providerError.statusCode === 504 ||
            !providerError.statusCode ||
            providerError.statusCode >= 500;
        if (isTransientOrAmbiguous) {
            await JawwalPayment.updateOne(
                unresolved(payment),
                { $set: { status: "unknown", providerStatus: "unknown", lastReconciledAt: new Date() } }
            );
            return JawwalPayment.findById(payment._id).lean();
        }
        if (providerError.statusCode >= 400 && providerError.statusCode < 500) {
            await JawwalPayment.updateOne(
                unresolved(payment),
                {
                    $set: {
                        status: "failed",
                        providerStatus: "failed",
                        failureCode: providerError.providerCode || null,
                        failureMessage: providerError.providerMessage || providerError.message || null,
                        lastReconciledAt: new Date(),
                    },
                }
            );
            await withMongoTransaction((session) => releaseJawwalReservation(payment._id, session));
        }
        throw mapProviderFailureError(providerError);
    } finally {
        await JawwalPayment.updateOne(
            { _id: payment._id },
            { $set: { confirmClaimExpiresAt: null } }
        ).catch(() => {});
    }
};

const confirmCheckoutPayment = async ({ paymentId, userId, otp }) => {
    let payment = await JawwalPayment.findOne({
        _id: paymentId,
        userId,
    });
    if (!payment) throw error("Payment not found", 404);
    if (["paid", "paid_pending_order"].includes(payment.status)) return settlePaidPayment(payment._id);
    if (["failed", "cancelled"].includes(payment.status)) throw error("Payment is no longer active", 409);
    if (!payment.paymentReference) throw error("Payment has not been created by the provider", 409);
    if (payment.status === "unknown") {
        payment = await reconcileProviderStatus(payment);
        if (["paid", "paid_pending_order"].includes(payment.status)) return settlePaidPayment(payment._id);
        if (["failed", "cancelled"].includes(payment.status)) throw error("Payment is no longer active", 409);
        if (payment.status === "unknown") {
            throw error("Payment status is unresolved. Reconcile before confirmation.", 409);
        }
    }
    if (payment.confirmClaimExpiresAt && payment.confirmClaimExpiresAt > new Date()) {
        throw error("Payment confirmation is already in progress", 409);
    }
    const claimed = await JawwalPayment.findOneAndUpdate(
        {
            _id: payment._id,
            userId,
            status: { $in: ['pending', 'otp_sent', 'otp_rejected'] },
            confirmClaimExpiresAt: { $not: { $gt: new Date() } },
        },
        { $set: { confirmClaimExpiresAt: new Date(Date.now() + 30 * 1000) } },
        { new: true }
    );
    if (!claimed) throw error("Payment confirmation is already in progress", 409);

    try {
        let confirmData;
        try {
            confirmData = await provider.confirmPayment(payment.paymentReference, otp);
        } catch (confirmError) {
            if (confirmError.code === "JAWAL_PAY_TIMEOUT" || confirmError.statusCode === 504) {
                try {
                    const statusData = await provider.getPayment(payment.paymentReference);
                    confirmData = statusData;
                } catch {
                    await JawwalPayment.updateOne(
                        unresolved(payment),
                        { $set: { status: "unknown", providerStatus: "unknown", confirmClaimExpiresAt: null } }
                    );
                    return JawwalPayment.findById(payment._id).lean();
                }
            } else {
                throw confirmError;
            }
        }

        payment = await updateProviderState(claimed, confirmData, {
            paidOnlyValidation: statusFromData(confirmData) === "paid",
        });
        if (payment.providerStatus !== "paid" &&
            !["paid", "otp_rejected", "failed", "cancelled"].includes(statusFromData(confirmData))) {
            try {
                const statusData = await provider.getPayment(payment.paymentReference);
                payment = await updateProviderState(payment, statusData, {
                    paidOnlyValidation: statusFromData(statusData) === "paid",
                });
            } catch {
                await JawwalPayment.updateOne(
                    unresolved(payment),
                    { $set: { status: "unknown", providerStatus: "unknown" } }
                );
                payment = await JawwalPayment.findById(payment._id).lean();
            }
        }
        if (payment.providerStatus === "paid") {
            await settlePaidPayment(payment._id);
            payment = await JawwalPayment.findById(payment._id).lean();
        }
        await JawwalPayment.updateOne(
            { _id: payment._id },
            { $set: { confirmClaimExpiresAt: null } }
        );
        return JawwalPayment.findById(payment._id).lean();
    } catch (confirmError) {
        if (confirmError.statusCode === 422 && PROVIDER_TERMINAL_FAILURE_CODES.has(confirmError.providerCode)) {
            await JawwalPayment.updateOne(
                unresolved(payment),
                {
                    $set: {
                        status: "failed",
                        providerStatus: "failed",
                        failureCode: confirmError.providerCode || null,
                        failureMessage: confirmError.providerMessage || confirmError.message || null,
                        confirmClaimExpiresAt: null,
                        lastReconciledAt: new Date(),
                    },
                }
            ).catch(() => {});
            await withMongoTransaction((session) => releaseJawwalReservation(payment._id, session)).catch(() => {});
        } else {
            await JawwalPayment.updateOne(
                { _id: payment._id },
                { $set: { confirmClaimExpiresAt: null } }
            ).catch(() => {});
        }
        throw mapProviderFailureError(confirmError);
    }
};

const queryCheckoutPayment = async ({ paymentId, userId }) => {
    const payment = await JawwalPayment.findOne({ _id: paymentId, userId }).lean();
    if (!payment) throw error("Payment not found", 404);
    // A later provider lookup can confirm capture after a terminal release.
    // Never recreate the coupon or refund a previously compensated payment.
    if (payment.checkoutPayload?.couponCode && payment.paymentReference && payment.reservationReleasedAt &&
        TERMINAL_STATUSES.has(payment.status) && payment.failureCode !== 'settlement_unfulfillable') {
        return reconcileProviderStatus(payment);
    }
    if (["failed", "cancelled"].includes(payment.status) &&
        (!payment.paymentReference ||
            payment.status === "cancelled" ||
            payment.failureCode === "settlement_unfulfillable" ||
            payment.reservationReleasedAt)) {
        return payment;
    }
    if (!payment.paymentReference) {
        return initiateCheckoutPayment(payment._id);
    }
    return reconcileProviderStatus(payment);
};

const cancelCheckoutPayment = async ({ paymentId, userId }) => {
    let payment = await JawwalPayment.findOne({ _id: paymentId, userId });
    if (!payment) throw error("Payment not found", 404);
    if (["failed", "cancelled"].includes(payment.status) &&
        (!payment.paymentReference ||
            payment.status === "cancelled" ||
            payment.failureCode === "settlement_unfulfillable" ||
            payment.reservationReleasedAt)) {
        return typeof payment.toObject === "function" ? payment.toObject() : payment;
    }
    if (payment.paymentReference) payment = await reconcileProviderStatus(payment);
    if (payment.providerStatus === "paid" || payment.status === "paid_pending_order" || payment.status === "paid") {
        await settlePaidPayment(payment._id);
        return JawwalPayment.findById(payment._id).lean();
    }
    if (["failed", "cancelled"].includes(payment.status)) return JawwalPayment.findById(payment._id).lean();
    if (!payment.paymentReference) {
        if (payment.providerStatus === "unknown" || payment.status === "unknown") {
            throw error("Payment status is unresolved. Reconcile before cancellation.", 409);
        }
        await JawwalPayment.updateOne(
            { ...unresolved(payment), paymentReference: null, providerStatus: { $ne: 'unknown' },
                status: { $in: ['pending', 'creation_pending'] }, confirmClaimExpiresAt: { $not: { $gt: new Date() } } },
            { $set: { status: "cancelled", providerStatus: "cancelled" } }
        );
        await withMongoTransaction((session) => releaseJawwalReservation(payment._id, session));
        return JawwalPayment.findById(payment._id).lean();
    }
    if (!["pending", "otp_sent", "otp_rejected"].includes(payment.providerStatus) &&
        !["pending", "otp_sent", "otp_rejected"].includes(payment.status)) {
        throw error("Payment is not pending", 409);
    }
    try {
        await provider.cancelPayment(payment.paymentReference);
    } catch (providerError) {
        if (providerError.statusCode === 409 && providerError.providerCode === "payment_not_pending") {
            return reconcileProviderStatus(payment);
        }
        throw providerError;
    }
    return reconcileProviderStatus(payment);
};

const failUnreferencedPayment = async (paymentId) => {
    return withMongoTransaction(async (session) => {
        const payment = await JawwalPayment.findOne({ _id: paymentId }).session(session);
        if (!payment || payment.paymentReference || payment.status === 'unknown' ||
            payment.confirmClaimExpiresAt > new Date()) return payment;
        if (["paid", "paid_pending_order"].includes(payment.status)) return payment;
        payment.status = "failed";
        payment.providerStatus = payment.providerStatus || "failed";
        await payment.save({ session });
        await releaseJawwalReservation(payment._id, session);
        return payment;
    });
};

// Repair an interruption between a terminal provider write and the stock/coupon transaction.
const releaseTerminalCouponReservations = async ({ limit = 100 } = {}) => {
    const rows = await JawwalPayment.find({
        status: { $in: ['failed', 'cancelled'] }, orderGroupId: null,
        'checkoutPayload.couponCode': { $exists: true }, reservationReleasedAt: null, reservationConvertedAt: null,
    }).select('_id').limit(limit).lean();
    for (const row of rows) {
        await withMongoTransaction(session => releaseJawwalReservation(row._id, session));
    }
};

const releaseExpiredJawwalReservations = async ({ limit = 100 } = {}) => {
    const now = new Date();
    const expiredPayments = await JawwalPayment.find({
        status: { $in: ["pending", "otp_sent", "otp_rejected", "creation_pending", "unknown"] },
        reservationReleasedAt: null,
        reservationConvertedAt: null,
        reservationExpiresAt: { $ne: null, $lte: now },
        confirmClaimExpiresAt: { $not: { $gt: now } },
    })
        .sort({ reservationExpiresAt: 1 })
        .limit(limit)
        .lean();

    const releasedIds = [];
    for (const candidate of expiredPayments) {
        try {
            let current = candidate;
            if (!current.paymentReference && current.status === "unknown") {
                current = await initiateCheckoutPayment(current._id);
                if (["paid", "paid_pending_order"].includes(current?.status) || current?.providerStatus === "paid") {
                    continue;
                }
                if (current?.status === "unknown") {
                    continue;
                }
            }
            if (current?.paymentReference) {
                current = await reconcileProviderStatus(current);
                if (["paid", "paid_pending_order"].includes(current?.status) || current?.providerStatus === "paid") {
                    continue;
                }
                if (["pending", "otp_sent", "otp_rejected"].includes(current?.status)) {
                    let cancelFailed = false;
                    try {
                        await provider.cancelPayment(current.paymentReference);
                        current = await reconcileProviderStatus(current);
                    } catch (cancelErr) {
                        if (cancelErr?.statusCode === 409 && cancelErr?.providerCode === "payment_not_pending") {
                            current = await reconcileProviderStatus(current);
                        } else {
                            cancelFailed = true;
                        }
                    }
                    if (cancelFailed) {
                        await JawwalPayment.updateOne(
                            { _id: candidate._id, status: { $nin: ["paid", "paid_pending_order", "failed", "cancelled"] } },
                            { $set: { status: "unknown", providerStatus: "unknown", lastReconciledAt: new Date() } }
                        ).catch(() => {});
                        continue;
                    }
                    if (["paid", "paid_pending_order"].includes(current?.status) || current?.providerStatus === "paid") {
                        continue;
                    }
                }
                if (!["cancelled", "failed"].includes(current?.status)) {
                    continue;
                }
            }
            if (current?.reservationReleasedAt || current?.reservationConvertedAt) continue;

            await withMongoTransaction(async (session) => {
                const lockTime = new Date();
                const locked = await JawwalPayment.findOneAndUpdate(
                    {
                        _id: candidate._id,
                        status: { $in: ["pending", "otp_sent", "otp_rejected", "creation_pending", "unknown"] },
                        reservationReleasedAt: null,
                        reservationConvertedAt: null,
                        confirmClaimExpiresAt: { $not: { $gt: lockTime } },
                    },
                    {
                        $set: {
                            status: "failed",
                            providerStatus: current?.providerStatus || "expired",
                        },
                    },
                    { session, new: true }
                );
                if (!locked) return;
                await releaseJawwalReservation(locked._id, session);
                releasedIds.push(locked._id);
            });
        } catch (err) {
            console.error(`Jawwal Pay expired reservation release failed for ${candidate._id}:`, err?.message || err);
        }
    }
    return releasedIds;
};

const recoverPaidPendingPayments = async ({ limit = 100 } = {}) => {
    const payments = await JawwalPayment.find({
        status: "paid_pending_order",
    }).sort({ updatedAt: 1 }).limit(limit).lean();
    const settled = [];
    for (const payment of payments) {
        try {
            settled.push(await settlePaidPayment(payment._id));
        } catch (err) {
            console.error(`Jawwal Pay paid_pending_order recovery failed for ${payment._id}:`, err?.message || err);
        }
    }
    return settled;
};

const reconcileUnknownPayments = async ({ limit = 100 } = {}) => {
    const payments = await JawwalPayment.find({
        status: "unknown",
        reservationReleasedAt: null,
        reservationConvertedAt: null,
    }).sort({ updatedAt: 1 }).limit(limit).lean();
    const reconciled = [];
    for (const payment of payments) {
        try {
            if (payment.paymentReference) {
                reconciled.push(await reconcileProviderStatus(payment));
            } else {
                reconciled.push(await initiateCheckoutPayment(payment._id));
            }
        } catch (err) {
            console.error(`Jawwal Pay unknown payment reconciliation failed for ${payment._id}:`, err?.message || err);
        }
    }
    return reconciled;
};

const getRefundState = async (payment, session) => {
    const refunds = await WalletTransaction.find({
        referenceId: payment.orderGroupId.toString(),
        type: TRANSACTION_TYPE.REFUND,
        status: TRANSACTION_STATUS.APPROVED,
    }).select("amount").session(session).lean();
    const refundedAmount = roundMoney(refunds.reduce((sum, item) => sum + item.amount, 0));
    return {
        refundedAmount,
        remainingAmount: roundMoney(payment.amount - refundedAmount),
    };
};

const ensureUserWallet = async (userId, session) => {
    return Wallet.findOneAndUpdate(
        { userId },
        { $setOnInsert: { userId } },
        { upsert: true, new: true, session }
    );
};

const findPaidJawwalPayment = async ({ orderGroupId, userId, externalPaymentReference = null }, session) => {
    let payment = await JawwalPayment.findOne({
        orderGroupId,
        userId,
        $or: [{ status: "paid" }, { providerStatus: "paid" }],
    }).session(session);
    if (!payment && externalPaymentReference) {
        payment = await JawwalPayment.findOne({
            userId,
            $or: [{ status: "paid" }, { providerStatus: "paid" }],
            $and: [{
                $or: [
                    { externalReference: externalPaymentReference },
                    { paymentReference: externalPaymentReference },
                ],
            }],
        }).session(session);
        if (payment && !payment.orderGroupId) {
            payment.orderGroupId = orderGroupId;
            await payment.save({ session });
        }
    }
    return payment;
};

const refundJawwalOrder = async ({ orderGroupId, userId, externalPaymentReference = null, idempotencyKey }, session) => {
    const payment = await findPaidJawwalPayment({ orderGroupId, userId, externalPaymentReference }, session);
    if (!payment) throw error("Jawwal Pay payment not found", 404);
    const wallet = await ensureUserWallet(userId, session);
    const state = await getRefundState(payment, session);
    if (state.remainingAmount <= 0) throw error("Payment has already been fully refunded", 409);
    await restoreWalletBalance({ userId, storeCreditBalance: state.remainingAmount }, session);
    await createTransaction({
        userId,
        walletId: wallet._id,
        status: TRANSACTION_STATUS.APPROVED,
        type: TRANSACTION_TYPE.REFUND,
        allocations: { storeCreditBalance: state.remainingAmount, withdrawableBalance: 0 },
        amount: state.remainingAmount,
        referenceId: orderGroupId.toString(),
        idempotencyKey: idempotencyKey
            ? `jawwal-refund:${idempotencyKey}:${orderGroupId}`
            : `jawwal-order-refund:${orderGroupId}`,
    }, session);
};

const refundJawwalItemsCancellation = async ({ orderGroupId, userId, externalPaymentReference = null, amount, idempotencyKey }, session) => {
    const payment = await findPaidJawwalPayment({ orderGroupId, userId, externalPaymentReference }, session);
    if (!payment) throw error("Jawwal Pay payment not found", 404);
    const refundAmount = parsePositiveMoney(amount, "Refund amount");
    const wallet = await ensureUserWallet(userId, session);
    const state = await getRefundState(payment, session);
    if (refundAmount > state.remainingAmount) throw error("Refund amount exceeds the remaining payment amount", 409);
    await restoreWalletBalance({ userId, storeCreditBalance: refundAmount }, session);
    const cumulativeRefund = roundMoney(state.refundedAmount + refundAmount);
    await createTransaction({
        userId,
        walletId: wallet._id,
        status: TRANSACTION_STATUS.APPROVED,
        type: TRANSACTION_TYPE.REFUND,
        allocations: { storeCreditBalance: refundAmount, withdrawableBalance: 0 },
        amount: refundAmount,
        referenceId: orderGroupId.toString(),
        idempotencyKey: idempotencyKey
            ? `jawwal-refund:${idempotencyKey}:${orderGroupId}:${cumulativeRefund}`
            : `jawwal-item-refund:${orderGroupId}:${cumulativeRefund}`,
    }, session);
};

module.exports = {
    createJawwalPayment,
    initiateCheckoutPayment,
    confirmCheckoutPayment,
    queryCheckoutPayment,
    cancelCheckoutPayment,
    settlePaidPayment,
    recoverPaidPendingPayments,
    reconcileUnknownPayments,
    releaseTerminalCouponReservations,
    releaseExpiredJawwalReservations,
    failUnreferencedPayment,
    convertJawwalReservation,
    releaseJawwalReservation,
    refundJawwalOrder,
    refundJawwalItemsCancellation,
    calculateCommission,
    validateProviderResponse,
};
