const mongoose = require("mongoose");
const JawwalPayment = require("../models/JawwalPayment.model");
const OrderGroup = require("../models/OrderGroup.model");
const Order = require("../models/order.model");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/Transaction.model");
const provider = require("./jawwalPayProvider.service");
const { withMongoTransaction } = require("../config/db");
const { createTransaction } = require("./transaction.service");
const { restoreWalletBalance } = require("./walletService");
const error = require("../utils/error");
const { roundMoney, parsePositiveMoney } = require("../utils/wallet");
const {
    PAYMENT_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
} = require("../constants/enums");

const providerStatusValue = (value) => String(value || "").toLowerCase();
const providerField = (data, ...names) => {
    for (const name of names) {
        if (data?.[name] !== undefined && data[name] !== null) return data[name];
    }
    return null;
};

const createJawwalPayment = async ({ userId, orderGroupId, amount, mobile, idempotencyKey, checkoutPayload, session }) => {
    const gatewayUsername = process.env.JAWAL_PAY_PAYMENT_GATEWAY_USERNAME ||
        process.env.JAWWAL_PAY_PAYMENT_GATEWAY_USERNAME ||
        null;
    const [payment] = await JawwalPayment.create([{
        userId,
        orderGroupId,
        providerIdempotencyKey: idempotencyKey,
        amount: roundMoney(amount),
        mobile,
        paymentGatewayUsername: gatewayUsername,
        checkoutPayload,
    }], { session });
    return payment;
};

const updateProviderState = async (payment, data) => {
    const status = providerStatusValue(providerField(data, "status", "payment_status"));
    const reference = providerField(data, "payment_reference", "paymentReference", "reference");
    const remainingAttempts = providerField(data, "remaining_otp_attempts", "remainingOtpAttempts");
    const providerAmount = providerField(data, "amount", "total_amount", "charged_amount");
    const updates = {};
    if (reference) updates.paymentReference = String(reference);
    if (status) {
        updates.providerStatus = status;
        if (status === "otp_sent") updates.status = "otp_required";
        else if (status === "otp_rejected") updates.status = "otp_rejected";
        else if (status === "pending") updates.status = "processing";
        else if (status === "paid") updates.status = "paid";
        else if (status === "failed") updates.status = "failed";
        else if (status === "cancelled") updates.status = "cancelled";
        else if (status === "unknown") updates.status = "unknown";
    }
    if (remainingAttempts !== null && Number.isFinite(Number(remainingAttempts))) {
        updates.remainingOtpAttempts = Math.max(0, Number(remainingAttempts));
    }
    if (providerAmount !== null && Number.isFinite(Number(providerAmount)) && Number(providerAmount) > 0) {
        updates.amount = roundMoney(Number(providerAmount));
    }
    await JawwalPayment.updateOne({ _id: payment._id }, { $set: updates });
    return JawwalPayment.findById(payment._id).lean();
};

const calculateCommission = (amount) => roundMoney(Math.ceil(roundMoney(amount) / 100));

const settlePaidPayment = async (paymentId) => withMongoTransaction(async (session) => {
    const payment = await JawwalPayment.findOne({ _id: paymentId }).session(session);
    if (!payment) throw error("Payment not found", 404);
    if (payment.status === "paid" && payment.settledAt) {
        return payment;
    }

    const verifiedStatus = providerStatusValue(payment.providerStatus);
    if (verifiedStatus !== "paid") return payment;

    const orderGroup = await OrderGroup.findOne({
        _id: payment.orderGroupId,
        userId: payment.userId,
    }).session(session);
    if (!orderGroup) throw error("Order group not found", 404);
    if (orderGroup.paymentStatus !== PAYMENT_STATUS.PAID) {
        orderGroup.paymentStatus = PAYMENT_STATUS.PAID;
        await orderGroup.save({ session });
        await Order.updateMany(
            { orderGroupId: orderGroup._id },
            { $set: { paymentStatus: PAYMENT_STATUS.PAID } },
            { session }
        );
    }

    payment.status = "paid";
    payment.settledAt = payment.settledAt || new Date();
    await payment.save({ session });

    await createTransaction({
        userId: null,
        amount: calculateCommission(payment.amount),
        status: TRANSACTION_STATUS.APPROVED,
        type: TRANSACTION_TYPE.JAWAL_PAY_COMMISSION,
        referenceId: orderGroup._id.toString(),
        idempotencyKey: `jawwal-pay-commission:${payment._id.toString()}`,
    }, session);
    return payment;
});

const reconcileProviderStatus = async (payment) => {
    if (!payment.paymentReference) return payment;
    const data = await provider.getPayment(payment.paymentReference);
    const updated = await updateProviderState(payment, data);
    if (providerStatusValue(updated.providerStatus) === "paid") {
        await settlePaidPayment(updated._id);
        return JawwalPayment.findById(updated._id).lean();
    }
    return updated;
};

const initiateCheckoutPayment = async (paymentId) => {
    let payment = await JawwalPayment.findById(paymentId);
    if (!payment) throw error("Payment not found", 404);
    if (payment.status === "paid") return settlePaidPayment(payment._id);
    if (payment.paymentReference) return reconcileProviderStatus(payment);

    const data = await provider.createPayment({
        amount: payment.amount,
        mobile: payment.mobile,
        idempotencyKey: payment.providerIdempotencyKey,
    });
    payment = await updateProviderState(payment, data);
    if (payment.providerStatus === "paid") {
        await settlePaidPayment(payment._id);
        payment = await JawwalPayment.findById(payment._id).lean();
    } else if (payment.paymentReference) {
        const verified = await provider.getPayment(payment.paymentReference);
        payment = await updateProviderState(payment, verified);
        if (payment.providerStatus === "paid") {
            await settlePaidPayment(payment._id);
            payment = await JawwalPayment.findById(payment._id).lean();
        }
    }
    return payment;
};

const confirmCheckoutPayment = async ({ paymentId, userId, otp }) => {
    let payment = await JawwalPayment.findOne({ _id: paymentId, userId });
    if (!payment) throw error("Payment not found", 404);
    if (!payment.paymentReference) throw error("Payment has not been created by the provider", 409);
    await provider.confirmPayment(payment.paymentReference, otp);
    const statusData = await provider.getPayment(payment.paymentReference);
    payment = await updateProviderState(payment, statusData);
    if (providerStatusValue(payment.providerStatus) === "paid") {
        await settlePaidPayment(payment._id);
        payment = await JawwalPayment.findById(payment._id).lean();
    }
    return payment;
};

const queryCheckoutPayment = async ({ paymentId, userId }) => {
    const payment = await JawwalPayment.findOne({ _id: paymentId, userId }).lean();
    if (!payment) throw error("Payment not found", 404);
    return reconcileProviderStatus(payment);
};

const cancelCheckoutPayment = async ({ paymentId, userId }) => {
    let payment = await JawwalPayment.findOne({ _id: paymentId, userId });
    if (!payment) throw error("Payment not found", 404);
    if (payment.paymentReference) {
        payment = await reconcileProviderStatus(payment);
    }
    if (providerStatusValue(payment.providerStatus) === "paid" ||
        payment.status === "paid") {
        await settlePaidPayment(payment._id);
        return JawwalPayment.findById(payment._id).lean();
    }
    if (!payment.paymentReference) {
        throw error("Payment has not been created by the provider", 409);
    }
    if (!["pending", "otp_sent"].includes(providerStatusValue(payment.providerStatus)) &&
        !["otp_required", "processing"].includes(payment.status)) {
        throw error("Payment is not pending", 409);
    }
    try {
        const data = await provider.cancelPayment(payment.paymentReference);
        return updateProviderState(payment, data.status ? data : { status: "cancelled" });
    } catch (providerError) {
        if (providerError.statusCode === 409) {
            throw error("Payment is no longer pending", 409);
        }
        throw providerError;
    }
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

const refundJawwalOrder = async ({ orderGroupId, userId, idempotencyKey }, session) => {
    const payment = await JawwalPayment.findOne({ orderGroupId, userId, status: "paid" }).session(session);
    if (!payment) throw error("Jawwal Pay payment not found", 404);
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw error("Wallet not found", 404);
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

const refundJawwalItemsCancellation = async ({ orderGroupId, userId, amount, idempotencyKey }, session) => {
    const payment = await JawwalPayment.findOne({ orderGroupId, userId, status: "paid" }).session(session);
    if (!payment) throw error("Jawwal Pay payment not found", 404);
    const refundAmount = parsePositiveMoney(amount, "Refund amount");
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw error("Wallet not found", 404);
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
    refundJawwalOrder,
    refundJawwalItemsCancellation,
    calculateCommission,
};
