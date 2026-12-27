const crypto = require("crypto");
const WalletTransaction = require("../models/Transaction.model");
const {
    assertNoPendingUserTransaction,
    createPendingUserTransaction,
    updateTransaction,
} = require("./transaction.service");
const { parsePositiveMoney, roundMoney } = require("../utils/wallet");
const {
    decreaseWalletBalance,
    getEligibleWallet,
    restoreWalletBalance,
} = require("./walletService");
const { TRANSACTION_TYPE, TRANSACTION_STATUS, BALANCE_TYPE, NOTIFICATION_TYPE, NOTIFICATION_REFERENCE_MODEL } = require("../constants/enums");
const { notifyAdmins } = require("./notification.service");
const error = require("../utils/error");
const { withWalletIdempotency } = require("./walletIdempotency");

const PENDING_WITHDRAWAL_ERROR = "You already have a pending withdrawal request";

const createWithdrawal = async ({
    userId,
    amount,
    payoutDetails,
    idempotencyKey,
}) => {
    const withdrawalAmount = parsePositiveMoney(amount, "Withdrawal amount");
    if (withdrawalAmount === 0) {
        throw error("Withdrawal amount must be greater than zero", 400);
    }

    return withWalletIdempotency({
        userId,
        idempotencyKey,
        operation: "withdrawal_create",
        payload: { amount: withdrawalAmount, payoutDetails },
    }, async (session, key) => {
        const wallet = await getEligibleWallet(userId, session);
        await assertNoPendingUserTransaction({
            userId,
            type: TRANSACTION_TYPE.WITHDRAWAL,
            message: PENDING_WITHDRAWAL_ERROR,
        }, session);
        if (wallet.withdrawableBalance < withdrawalAmount) {
            throw error("Insufficient withdrawable balance", 409);
        }

        await decreaseWalletBalance({
            userId,
            withdrawableBalance: withdrawalAmount,
        }, session);

        const transactionKey = `withdrawal:${crypto
            .createHash("sha256")
            .update(`${userId}:${key}`)
            .digest("hex")}`;
        const tx = await createPendingUserTransaction({
            walletId: wallet._id,
            userId,
            amount: withdrawalAmount,
            type: TRANSACTION_TYPE.WITHDRAWAL,
            status: TRANSACTION_STATUS.PENDING,
            balanceType: BALANCE_TYPE.WITHDRAWABLE,
            payoutDetails,
            createdBy: userId,
            idempotencyKey: transactionKey,
        }, PENDING_WITHDRAWAL_ERROR, session);
        await notifyAdmins({
            type: NOTIFICATION_TYPE.ADMIN_NEW_WITHDRAWAL,
            reference: { model: NOTIFICATION_REFERENCE_MODEL.TRANSACTION, id: tx._id },
            eventKeyPrefix: `ADMIN_NEW_WITHDRAWAL:${tx._id.toString()}`,
            session,
        });
        return tx;
    });
};

const approveWithdrawal = async ({
    transactionId,
    adminId,
    amount,
    payoutReference,
    idempotencyKey,
}) => withWalletIdempotency({
    userId: adminId,
    idempotencyKey,
    operation: "withdrawal_approve",
    payload: {
        transactionId: String(transactionId),
        amount,
        payoutReference: payoutReference || "",
    },
}, async (session) => {
    const transaction = await WalletTransaction.findOne({
        _id: transactionId,
        type: TRANSACTION_TYPE.WITHDRAWAL,
        status: TRANSACTION_STATUS.PENDING,
    }).session(session);
    if (!transaction) {
        throw error("Pending withdrawal transaction not found", 404);
    }

    await getEligibleWallet(transaction.userId, session);
    const approvedAmount = amount === undefined
        ? transaction.amount
        : parsePositiveMoney(amount, "Withdrawal amount");
    if (approvedAmount === 0) {
        throw error("Withdrawal amount must be greater than zero", 400);
    }
    if (approvedAmount > transaction.amount) {
        throw error("Approved withdrawal amount cannot exceed requested amount", 400);
    }

    const reviewedAt = new Date();
    const referenceUpdate = payoutReference
        ? { referenceId: String(payoutReference).trim() }
        : {};

    if (approvedAmount === transaction.amount) {
        const updates = {
            status: TRANSACTION_STATUS.APPROVED,
            verifiedBy: adminId,
            reviewedAt,
            ...referenceUpdate,
        };
        return updateTransaction({
            transactionId: transaction._id,
            query: {
                type: TRANSACTION_TYPE.WITHDRAWAL,
                status: TRANSACTION_STATUS.PENDING,
            },
            updates,
        }, session);
    }

    const remainingAmount = roundMoney(transaction.amount - approvedAmount);
    await restoreWalletBalance({
        userId: transaction.userId,
        withdrawableBalance: remainingAmount,
    }, session);

    const replacement = await createTransaction({
        walletId: transaction.walletId,
        userId: transaction.userId,
        amount: approvedAmount,
        type: TRANSACTION_TYPE.WITHDRAWAL,
        status: TRANSACTION_STATUS.APPROVED,
        balanceType: transaction.balanceType,
        payoutDetails: transaction.payoutDetails,
        createdBy: transaction.createdBy,
        verifiedBy: adminId,
        reviewedAt,
        ...referenceUpdate,
    }, session);

    await updateTransaction({
        transactionId: transaction._id,
        query: {
            type: TRANSACTION_TYPE.WITHDRAWAL,
            status: TRANSACTION_STATUS.PENDING,
        },
        updates: {
            status: TRANSACTION_STATUS.CANCELLED,
            verifiedBy: adminId,
            reviewedAt,
            rejectReason: `Replaced by partial withdrawal ${replacement._id}`,
        },
    }, session);

    return replacement;
});

const rejectWithdrawal = async ({
    transactionId,
    adminId,
    rejectReason,
    idempotencyKey,
}) => withWalletIdempotency({
    userId: adminId,
    idempotencyKey,
    operation: "withdrawal_reject",
    payload: {
        transactionId: String(transactionId),
        rejectReason: rejectReason || "",
    },
}, async (session) => {
    const transaction = await WalletTransaction.findOne({
        _id: transactionId,
        type: TRANSACTION_TYPE.WITHDRAWAL,
        status: TRANSACTION_STATUS.PENDING,
    }).session(session);
    if (!transaction) {
        throw error("Pending withdrawal transaction not found", 404);
    }

    await restoreWalletBalance({
        userId: transaction.userId,
        withdrawableBalance: transaction.amount,
    }, session);

    return updateTransaction({
        transactionId: transaction._id,
        query: {
            type: TRANSACTION_TYPE.WITHDRAWAL,
            status: TRANSACTION_STATUS.PENDING,
        },
        updates: {
            status: TRANSACTION_STATUS.REJECTED,
            verifiedBy: adminId,
            reviewedAt: new Date(),
            rejectReason,
        },
    }, session);
});

module.exports = {
    createWithdrawal,
    approveWithdrawal,
    rejectWithdrawal,
};
