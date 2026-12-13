const mongoose = require('mongoose');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/Transaction.model');
const { updateTransaction, createTransaction } = require("./transaction.service")
const {
    parsePositiveMoney,
    parseNonNegativeMoney,
    roundMoney,
} = require("../utils/wallet")
const error = require("../utils/error")
const {
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    WALLET_STATUS,
} = require('../constants/enums');

// Helpers
const getSpendableBalance = (wallet) => {
    return roundMoney((wallet.storeCreditBalance || 0) + (wallet.withdrawableBalance || 0))
}

const calculateWalletBalanceDeduction = (wallet, amount) => {
    const storeCreditDeduction = roundMoney(Math.min(
        amount,
        wallet.storeCreditBalance
    ));
    const withdrawableDeduction = roundMoney(amount - storeCreditDeduction);

    return {
        storeCreditDeduction,
        withdrawableDeduction
    };
}

const calculateRefundAllocations = (amount, allocations) => {
    const withdrawableRefund = roundMoney(Math.min(
        amount,
        allocations.withdrawableBalance
    ));

    const storeCreditRefund = roundMoney(amount - withdrawableRefund);

    if (storeCreditRefund > allocations.storeCreditBalance) {
        throw error("Refund amount exceeds remaining allocations");
    }

    return {
        refundAllocations: {
            storeCreditBalance: storeCreditRefund,
            withdrawableBalance: withdrawableRefund
        },
        remainingAllocations: {
            storeCreditBalance: roundMoney(allocations.storeCreditBalance - storeCreditRefund),
            withdrawableBalance: roundMoney(allocations.withdrawableBalance - withdrawableRefund)
        }
    };
};

// User Wallet
async function getWalletByUserId(userId) {
    if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
        throw new Error('Invalid user id');
    }

    return Wallet.findOne({ userId }).lean();
}

const getEligibleWallet = async (userId, session) => {
    let query = Wallet.findOne({
        userId,
        status: WALLET_STATUS.ACTIVE,
        isFrozen: false,
    });
    if (session) query = query.session(session);

    const wallet = await query;
    if (!wallet) {
        throw error("Wallet not found, inactive, or frozen", 409);
    }
    return wallet;
};

const increaseWalletBalance = async ({ userId, withdrawableBalance = 0, storeCreditBalance = 0 }, session) => {
    const withdrawableBalanceAmount = parseNonNegativeMoney(withdrawableBalance, 'Withdrawable balance')
    const storeCreditBalanceAmount = parseNonNegativeMoney(storeCreditBalance, 'Store credit balance')

    const updatedWallet = await Wallet.updateOne(
        {
            userId,
            status: WALLET_STATUS.ACTIVE,
            isFrozen: false
        },
        {
            $inc: {
                withdrawableBalance: withdrawableBalanceAmount,
                storeCreditBalance: storeCreditBalanceAmount
            }
        },
        { session }
    )

    if (updatedWallet.matchedCount === 0) {
        throw error("Wallet not found, inactive, or frozen", 409);
    }

    return { updatedWallet }
}

const restoreWalletBalance = async ({ userId, withdrawableBalance = 0, storeCreditBalance = 0 }, session) => {
    const withdrawableBalanceAmount = parseNonNegativeMoney(withdrawableBalance, 'Withdrawable balance');
    const storeCreditBalanceAmount = parseNonNegativeMoney(storeCreditBalance, 'Store credit balance');
    const updatedWallet = await Wallet.updateOne(
        { userId },
        {
            $inc: {
                withdrawableBalance: withdrawableBalanceAmount,
                storeCreditBalance: storeCreditBalanceAmount,
            },
        },
        { session }
    );

    if (updatedWallet.matchedCount === 0) {
        throw error("Wallet not found", 404);
    }
    return { updatedWallet };
};

const decreaseWalletBalance = async ({ userId, withdrawableBalance = 0, storeCreditBalance = 0 }, session) => {
    const withdrawableBalanceAmount = parseNonNegativeMoney(withdrawableBalance, 'Withdrawable balance')
    const storeCreditBalanceAmount = parseNonNegativeMoney(storeCreditBalance, 'Store credit balance')
    const updatedWallet = await Wallet.updateOne(
        {
            userId,
            status: WALLET_STATUS.ACTIVE,
            isFrozen: false,
            withdrawableBalance: { $gte: withdrawableBalanceAmount },
            storeCreditBalance: { $gte: storeCreditBalanceAmount }
        },
        {
            $inc: {
                withdrawableBalance: -withdrawableBalanceAmount,
                storeCreditBalance: -storeCreditBalanceAmount
            }
        },
        { session }
    );

    if (updatedWallet.matchedCount === 0)
        throw error(
            "Wallet not found, frozen, or insufficient balance",
            400
        );

    return { updatedWallet }
}

const payForOrder = async ({ amount, userId, orderGroupId, idempotencyKey }, session) => {
    if (!session)
        throw error("A session is required for wallet payment");

    const pureAmount = parsePositiveMoney(amount, 'Payment amount')
    const wallet = await getEligibleWallet(userId, session);

    const walletBalance = getSpendableBalance(wallet)
    if (pureAmount > walletBalance)
        throw error("You dont have enough balance")

    // decrease wallet
    const allocations = calculateWalletBalanceDeduction(wallet, pureAmount)
    await decreaseWalletBalance({
        userId,
        withdrawableBalance: allocations.withdrawableDeduction,
        storeCreditBalance: allocations.storeCreditDeduction
    }, session)

    // create trasnaction record
    await createTransaction({
        userId,
        walletId: wallet._id,
        amount: pureAmount,
        status: TRANSACTION_STATUS.APPROVED,
        type: TRANSACTION_TYPE.PURCHASE,
        referenceId: orderGroupId,
        idempotencyKey: idempotencyKey
            ? `checkout:${idempotencyKey}:${orderGroupId}`
            : `checkout-order:${orderGroupId}`,
        allocations: {
            storeCreditBalance: allocations.storeCreditDeduction,
            withdrawableBalance: allocations.withdrawableDeduction
        },
    }, session)

    return {
        amount: pureAmount,
        allocations: {
            storeCreditBalance: allocations.storeCreditDeduction,
            withdrawableBalance: allocations.withdrawableDeduction
        }
    };
}

const refundOrder = async ({ orderGroupId, userId, idempotencyKey }, session) => {
    if (!session)
        throw error("A session is required for wallet payment");

    const transactionStatusFilter = { $in: [TRANSACTION_STATUS.APPROVED, TRANSACTION_STATUS.PARTIALLY_REFUND] }

    const transaction = await WalletTransaction.findOne({
        referenceId: orderGroupId,
        userId,
        status: transactionStatusFilter,
        type: TRANSACTION_TYPE.PURCHASE
    }).session(session)
    if (!transaction)
        throw error("Transaction not found")

    const refundState = await getPurchaseRefundState(transaction, session);
    if (refundState.remainingAmount <= 0) {
        throw error("Purchase has already been fully refunded", 409)
    }

    const walletId = transaction.walletId

    // update original transaction
    const query = {
        userId,
        status: transactionStatusFilter,
        type: TRANSACTION_TYPE.PURCHASE
    }
    const updates = {
        status: TRANSACTION_STATUS.REFUNDED
    }
    await updateTransaction({
        transactionId: transaction._id,
        query,
        updates
    }, session)

    // increase wallet balance
    await restoreWalletBalance({
        userId,
        storeCreditBalance: refundState.remainingAllocations.storeCreditBalance,
        withdrawableBalance: refundState.remainingAllocations.withdrawableBalance
    }, session)

    // create refund transaction
    await createTransaction({
        userId,
        walletId,
        status: TRANSACTION_STATUS.APPROVED,
        type: TRANSACTION_TYPE.REFUND,
        allocations: refundState.remainingAllocations,
        amount: refundState.remainingAmount,
        referenceId: orderGroupId,
        idempotencyKey: idempotencyKey
            ? `refund:${idempotencyKey}:${orderGroupId}`
            : `order-group-refund:${orderGroupId}`,
    }, session)
}

const getPurchaseRefundState = async (purchase, session) => {
    const refunds = await WalletTransaction.find({
        referenceId: purchase.referenceId,
        userId: purchase.userId,
        type: TRANSACTION_TYPE.REFUND,
        status: TRANSACTION_STATUS.APPROVED,
    }).select("amount allocations").session(session).lean();

    const refundedAmount = roundMoney(
        refunds.reduce((sum, refund) => sum + refund.amount, 0)
    );
    const refundedAllocations = refunds.reduce((sum, refund) => ({
        storeCreditBalance: roundMoney(
            sum.storeCreditBalance + (refund.allocations?.storeCreditBalance || 0)
        ),
        withdrawableBalance: roundMoney(
            sum.withdrawableBalance + (refund.allocations?.withdrawableBalance || 0)
        ),
    }), { storeCreditBalance: 0, withdrawableBalance: 0 });
    const originalAllocations = {
        storeCreditBalance: purchase.allocations?.storeCreditBalance || 0,
        withdrawableBalance: purchase.allocations?.withdrawableBalance || 0,
    };

    return {
        refundedAmount,
        remainingAmount: roundMoney(purchase.amount - refundedAmount),
        remainingAllocations: {
            storeCreditBalance: roundMoney(
                originalAllocations.storeCreditBalance - refundedAllocations.storeCreditBalance
            ),
            withdrawableBalance: roundMoney(
                originalAllocations.withdrawableBalance - refundedAllocations.withdrawableBalance
            ),
        },
    };
};

const refundOrderItemsCancellation = async ({ orderGroupId, userId, amount, idempotencyKey }, session) => {
    if (!session)
        throw error("A session is required for wallet payment");

    const refundAmount = parsePositiveMoney(amount, "Refund amount");
    const wallet = await Wallet.findOne({ userId }).session(session)
    if (!wallet) throw error("Wallet not found")

    const transactionStatusFilter = { $in: [TRANSACTION_STATUS.APPROVED, TRANSACTION_STATUS.PARTIALLY_REFUND] }

    const transaction = await WalletTransaction.findOne({
        referenceId: orderGroupId,
        userId,
        status: transactionStatusFilter,
        type: TRANSACTION_TYPE.PURCHASE
    }).session(session)

    if (!transaction)
        throw error("Transaction not found")

    const refundState = await getPurchaseRefundState(transaction, session);
    if (refundAmount > refundState.remainingAmount) {
        throw error("Refund amount exceeds the remaining purchase amount", 409);
    }
    const { refundAllocations } = calculateRefundAllocations(
        refundAmount,
        refundState.remainingAllocations
    );

    // increase wallet
    await restoreWalletBalance({
        userId,
        withdrawableBalance: refundAllocations.withdrawableBalance,
        storeCreditBalance: refundAllocations.storeCreditBalance
    }, session)

    // update original transaction
    const cumulativeRefund = roundMoney(refundState.refundedAmount + refundAmount);

    const newStatus = cumulativeRefund === transaction.amount
        ? TRANSACTION_STATUS.REFUNDED
        : TRANSACTION_STATUS.PARTIALLY_REFUND;

    const query = {
        status: transactionStatusFilter,
        type: TRANSACTION_TYPE.PURCHASE,
        userId
    }
    const updates = {
        status: newStatus
    }
    await updateTransaction({
        transactionId: transaction._id,
        query,
        updates
    }, session)

    // create Transaction
    await createTransaction({
        userId,
        walletId: wallet._id,
        status: TRANSACTION_STATUS.APPROVED,
        type: TRANSACTION_TYPE.REFUND,
        allocations: refundAllocations,
        amount: refundAmount,
        referenceId: orderGroupId,
        idempotencyKey: idempotencyKey
            ? `refund:${idempotencyKey}:${orderGroupId}:${cumulativeRefund}`
            : `order-item-refund:${orderGroupId}:${cumulativeRefund}`,
    }, session)
}

module.exports = {
    getWalletByUserId,
    getEligibleWallet,
    increaseWalletBalance,
    restoreWalletBalance,
    decreaseWalletBalance,
    payForOrder,
    refundOrder,
    refundOrderItemsCancellation
};
