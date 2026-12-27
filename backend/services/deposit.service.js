const crypto = require("crypto");
const { TRANSACTION_TYPE, TRANSACTION_STATUS, BALANCE_TYPE, NOTIFICATION_TYPE, NOTIFICATION_REFERENCE_MODEL } = require("../constants/enums");
const { notifyAdmins, notifyCustomer } = require("./notification.service");
const WalletTransaction = require("../models/Transaction.model");
const { parsePositiveMoney } = require("../utils/wallet");
const error = require("../utils/error");
const {
    createTransaction,
    createPendingUserTransaction,
    updateTransaction,
} = require("./transaction.service");
const {
    getEligibleWallet,
    increaseWalletBalance,
} = require("./walletService");
const { withWalletIdempotency } = require("./walletIdempotency");

const PENDING_DEPOSIT_ERROR = "You already have a pending deposit request";

const createDeposit = async ({
    userId,
    amount,
    transferProvider,
    proofImage,
    proofDigest,
    referenceId,
    idempotencyKey,
}) => {
    const pureAmount = parsePositiveMoney(amount, "Deposit amount");
    const normalizedReferenceId = typeof referenceId === "string"
        ? referenceId.trim()
        : "";
    const requestProofDigest = proofDigest || crypto
        .createHash("sha256")
        .update(String(proofImage))
        .digest("hex");

    return withWalletIdempotency({
        userId,
        idempotencyKey,
        operation: "deposit_create",
        payload: {
            amount: pureAmount,
            transferProvider,
            proofDigest: requestProofDigest,
            referenceId: normalizedReferenceId,
        },
    }, async (session, key) => {
        const wallet = await getEligibleWallet(userId, session);
        const transactionKey = `deposit:${crypto
            .createHash("sha256")
            .update(`${userId}:${key}`)
            .digest("hex")}`;

        const tx = await createPendingUserTransaction({
            userId: wallet.userId,
            walletId: wallet._id,
            amount: pureAmount,
            type: TRANSACTION_TYPE.DEPOSIT,
            status: TRANSACTION_STATUS.PENDING,
            balanceType: BALANCE_TYPE.WITHDRAWABLE,
            transferProvider,
            proofImage,
            createdBy: userId,
            referenceId: normalizedReferenceId,
            idempotencyKey: transactionKey,
        }, PENDING_DEPOSIT_ERROR, session);
        await notifyAdmins({
            type: NOTIFICATION_TYPE.ADMIN_NEW_DEPOSIT,
            reference: { model: NOTIFICATION_REFERENCE_MODEL.TRANSACTION, id: tx._id },
            eventKeyPrefix: `ADMIN_NEW_DEPOSIT:${tx._id.toString()}`,
            session,
        });
        return tx;
    });
};

const approveDeposit = async ({
    transactionId,
    amount,
    verifiedBy,
    proofReviewed,
    idempotencyKey,
}) => withWalletIdempotency({
    userId: verifiedBy,
    idempotencyKey,
    operation: "deposit_approve",
    payload: {
        transactionId: String(transactionId),
        amount,
        proofReviewed: Boolean(proofReviewed),
    },
}, async (session) => {
    const deposit = await WalletTransaction.findOne({
        _id: transactionId,
        type: TRANSACTION_TYPE.DEPOSIT,
        status: TRANSACTION_STATUS.PENDING,
    }).session(session);
    if (!deposit) {
        throw error("Pending deposit transaction not found", 404);
    }
    if (proofReviewed !== true) {
        throw error("Deposit proof must be reviewed before approval", 400);
    }

    await getEligibleWallet(deposit.userId, session);
    const depositAmount = amount === undefined
        ? deposit.amount
        : parsePositiveMoney(amount, "Deposit amount");
    await increaseWalletBalance({
        userId: deposit.userId,
        withdrawableBalance: depositAmount,
    }, session);

    const reviewedAt = new Date();
    if (depositAmount === deposit.amount) {
        const approved = await updateTransaction({
            transactionId: deposit._id,
            query: {
                type: TRANSACTION_TYPE.DEPOSIT,
                status: TRANSACTION_STATUS.PENDING,
            },
            updates: {
                status: TRANSACTION_STATUS.APPROVED,
                verifiedBy,
                reviewedAt,
                isProofReviewed: true,
            },
        }, session);
        await notifyCustomer(NOTIFICATION_TYPE.WALLET_DEPOSIT_APPROVED, approved, session);
        return approved;
    }

    const replacement = await createTransaction({
        userId: deposit.userId,
        walletId: deposit.walletId,
        amount: depositAmount,
        type: TRANSACTION_TYPE.DEPOSIT,
        status: TRANSACTION_STATUS.APPROVED,
        balanceType: deposit.balanceType,
        transferProvider: deposit.transferProvider,
        proofImage: deposit.proofImage,
        createdBy: deposit.createdBy,
        verifiedBy,
        reviewedAt,
        isProofReviewed: true,
        referenceId: deposit.referenceId,
    }, session);
    await updateTransaction({
        transactionId: deposit._id,
        query: {
            type: TRANSACTION_TYPE.DEPOSIT,
            status: TRANSACTION_STATUS.PENDING,
        },
        updates: {
            status: TRANSACTION_STATUS.CANCELLED,
            verifiedBy,
            reviewedAt,
            isProofReviewed: true,
            rejectReason: `Replaced by deposit transaction ${replacement._id}`,
        },
    }, session);
    await notifyCustomer(NOTIFICATION_TYPE.WALLET_DEPOSIT_APPROVED, replacement, session);
    return replacement;
});

const rejectDeposit = async ({
    transactionId,
    verifiedBy,
    rejectReason,
    idempotencyKey,
}) => withWalletIdempotency({
    userId: verifiedBy,
    idempotencyKey,
    operation: "deposit_reject",
    payload: {
        transactionId: String(transactionId),
        rejectReason: rejectReason || "",
    },
}, async (session) => {
    const deposit = await WalletTransaction.findOne({
        _id: transactionId,
        type: TRANSACTION_TYPE.DEPOSIT,
        status: TRANSACTION_STATUS.PENDING,
    }).session(session);
    if (!deposit) {
        throw error("Pending deposit transaction not found", 404);
    }

    return updateTransaction({
        transactionId: deposit._id,
        query: {
            type: TRANSACTION_TYPE.DEPOSIT,
            status: TRANSACTION_STATUS.PENDING,
        },
        updates: {
            status: TRANSACTION_STATUS.REJECTED,
            verifiedBy,
            reviewedAt: new Date(),
            rejectReason,
        },
    }, session);
});

module.exports = {
    createDeposit,
    approveDeposit,
    rejectDeposit,
};
