const Store = require("../models/Store");
const Transaction = require("../models/Transaction.model");
const { TRANSACTION_TYPE, TRANSACTION_STATUS } = require("../constants/enums");
const error = require("../utils/error");
const { createTransaction } = require("./transaction.service");
const { withWalletIdempotency } = require("./walletIdempotency");
const { parsePositiveMoney, roundMoney } = require("../utils/wallet");
const {
    getGlobalCommissionPercentage,
    calculateStoreCommission,
} = require("./platformCommission.service");

const ensureStoreBalanceObject = async (storeId, session) => {
    await Store.collection.updateOne(
        {
            _id: storeId,
            $or: [
                { balance: { $type: "number" } },
                { balance: null },
                { balance: { $exists: false } },
            ],
        },
        [{
            $set: {
                balance: {
                    pending: 0,
                    available: { $cond: [{ $isNumber: "$balance" }, "$balance", 0] },
                },
            },
        }],
        { session }
    );
};

const createStoreEarning = async ({ order, session }) => {
    const store = await Store.findOne({ _id: order.storeId, isDeleted: false })
        .select("ownerId")
        .session(session);
    if (!store) {
        throw error("Store not found", 404);
    }
    await ensureStoreBalanceObject(store._id, session);

    const amount = roundMoney(order.subtotal);
    const commissionPercentage = await getGlobalCommissionPercentage(session);
    const commissionSnapshot = calculateStoreCommission({
        grossEligibleAmount: amount,
        commissionPercentage,
    });
    order.financialSnapshot = {
        ...(order.financialSnapshot?.toObject?.() || order.financialSnapshot || {}),
        grossEligibleAmount: commissionSnapshot.grossEligibleAmount,
        commissionPercentage: commissionSnapshot.commissionPercentage,
        commissionAmount: commissionSnapshot.commissionAmount,
        storeNetEarnings: commissionSnapshot.storeNetEarnings,
        refundedEligibleAmount: 0,
        financiallyProcessedAt: null,
    };
    await order.save({ session });
    const transaction = await createTransaction({
        userId: store.ownerId,
        storeId: store._id,
        amount,
        type: TRANSACTION_TYPE.STORE_ORDER_AMOUNT,
        status: TRANSACTION_STATUS.PENDING,
        referenceId: order._id.toString(),
        idempotencyKey: `store-order:${order._id.toString()}`,
        grossEligibleAmount: amount,
    }, session);

    await Store.updateOne(
        { _id: store._id },
        { $inc: { "balance.pending": amount } },
        { session }
    );

    return transaction;
};

const updatePendingStoreEarning = async ({ order, session }) => {
    const transaction = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_ORDER_AMOUNT,
        status: {
            $in: [
                TRANSACTION_STATUS.PENDING,
                TRANSACTION_STATUS.PARTIALLY_REFUND,
            ],
        },
    }).session(session);
    if (!transaction) {
        throw error("Pending store earning not found", 409);
    }
    await ensureStoreBalanceObject(order.storeId, session);

    const nextAmount = roundMoney(order.subtotal);
    const previousReversals = await Transaction.find({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_ORDER_REFUND,
    }).select("amount").session(session).lean();
    const alreadyReversed = roundMoney(
        previousReversals.reduce((sum, reversal) => sum + reversal.amount, 0)
    );
    const currentNetEarning = roundMoney(transaction.amount - alreadyReversed);
    const difference = roundMoney(currentNetEarning - nextAmount);
    if (difference < 0) {
        throw error("Store earning cannot be increased during cancellation", 409);
    }

    if (difference > 0) {
        const result = await Store.updateOne(
            { _id: order.storeId, "balance.pending": { $gte: difference } },
            { $inc: { "balance.pending": -difference } },
            { session }
        );
        if (result.matchedCount !== 1) {
            throw error("Store pending balance is inconsistent", 409);
        }
    }

    if (difference > 0) {
        await createTransaction({
            userId: transaction.userId,
            storeId: transaction.storeId,
            amount: difference,
            type: TRANSACTION_TYPE.STORE_ORDER_REFUND,
            status: TRANSACTION_STATUS.APPROVED,
            referenceId: order._id.toString(),
            idempotencyKey: `store-order-refund:${order._id.toString()}:${transaction.status}`,
            grossEligibleAmount: difference,
        }, session);
    }

    if (nextAmount === 0) {
        transaction.status = TRANSACTION_STATUS.CANCELLED;
        await transaction.save({ session });
    } else if (difference > 0) {
        transaction.status = TRANSACTION_STATUS.PARTIALLY_REFUND;
        await transaction.save({ session });
    }
};

const cancelPendingStoreEarning = async ({ order, session }) => {
    const earningQuery = {
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_ORDER_AMOUNT,
    };
    const transaction = await Transaction.findOne({
        ...earningQuery,
        status: {
            $in: [
                TRANSACTION_STATUS.PENDING,
                TRANSACTION_STATUS.PARTIALLY_REFUND,
            ],
        },
    })
        .session(session);
    if (!transaction) {
        const cancelledEarning = await Transaction.exists({
            ...earningQuery,
            status: TRANSACTION_STATUS.CANCELLED,
        }).session(session);
        if (cancelledEarning) {
            return;
        }
        throw error("Pending store earning not found", 409);
    }
    await ensureStoreBalanceObject(order.storeId, session);

    const reversals = await Transaction.find({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_ORDER_REFUND,
    }).select("amount").session(session).lean();
    const alreadyReversed = roundMoney(
        reversals.reduce((sum, reversal) => sum + reversal.amount, 0)
    );
    const remainingAmount = roundMoney(transaction.amount - alreadyReversed);
    const result = await Store.updateOne(
        { _id: order.storeId, "balance.pending": { $gte: remainingAmount } },
        { $inc: { "balance.pending": -remainingAmount } },
        { session }
    );
    if (result.matchedCount !== 1) {
        throw error("Store pending balance is inconsistent", 409);
    }

    transaction.status = TRANSACTION_STATUS.CANCELLED;
    await transaction.save({ session });
    if (remainingAmount > 0) {
        await createTransaction({
            userId: transaction.userId,
            storeId: transaction.storeId,
            amount: remainingAmount,
            type: TRANSACTION_TYPE.STORE_ORDER_REFUND,
            status: TRANSACTION_STATUS.APPROVED,
            referenceId: order._id.toString(),
            idempotencyKey: `store-order-cancel:${order._id.toString()}`,
            grossEligibleAmount: remainingAmount,
        }, session);
    }
};

const completeStoreEarnings = async ({ orders, session }) => {
    for (const order of orders) {
        const grossTransaction = await Transaction.findOne(
            {
                storeId: order.storeId,
                referenceId: order._id.toString(),
                type: TRANSACTION_TYPE.STORE_ORDER_AMOUNT,
            },
        ).session(session);
        if (!grossTransaction) {
            throw error("Pending store earning not found", 409);
        }
        if (grossTransaction.status === TRANSACTION_STATUS.COMPLETED) {
            continue;
        }
        if (![
            TRANSACTION_STATUS.PENDING,
            TRANSACTION_STATUS.PARTIALLY_REFUND,
        ].includes(grossTransaction.status)) {
            throw error("Store gross earning is not eligible for completion", 409);
        }

        const claimedGrossTransaction = await Transaction.findOneAndUpdate(
            {
                _id: grossTransaction._id,
                status: {
                    $in: [
                        TRANSACTION_STATUS.PENDING,
                        TRANSACTION_STATUS.PARTIALLY_REFUND,
                    ],
                },
            },
            { $set: { status: TRANSACTION_STATUS.COMPLETED } },
            { session, new: true }
        );
        if (!claimedGrossTransaction) {
            continue;
        }

        await ensureStoreBalanceObject(order.storeId, session);

        const grossReversals = await Transaction.find({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.STORE_ORDER_REFUND,
        }).select("amount").session(session).lean();
        const reversedGross = roundMoney(
            grossReversals.reduce((sum, reversal) => sum + reversal.amount, 0)
        );
        const grossAfterCancellations = roundMoney(grossTransaction.amount - reversedGross);
        if (grossAfterCancellations < 0) {
            throw error("Store gross earning reversals exceed the original amount", 409);
        }
        const percentage = order.financialSnapshot?.commissionPercentage !== null &&
            order.financialSnapshot?.commissionPercentage !== undefined
            ? roundMoney(order.financialSnapshot.commissionPercentage)
            : await getGlobalCommissionPercentage(session);
        const snapshot = calculateStoreCommission({
            grossEligibleAmount: grossAfterCancellations,
            commissionPercentage: percentage,
        });

        const store = await Store.findOne({ _id: order.storeId, isDeleted: false })
            .select("ownerId")
            .session(session);
        if (!store) throw error("Store not found", 404);

        const commissionTransaction = await Transaction.findOne({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
        }).session(session);
        if (!commissionTransaction && snapshot.commissionAmount > 0) {
            await createTransaction({
                userId: store.ownerId,
                storeId: store._id,
                amount: snapshot.commissionAmount,
                type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
                status: TRANSACTION_STATUS.COMPLETED,
                referenceId: order._id.toString(),
                idempotencyKey: `platform-commission:${order._id.toString()}`,
                commissionPercentage: snapshot.commissionPercentage,
                grossEligibleAmount: snapshot.grossEligibleAmount,
                commissionAmount: snapshot.commissionAmount,
                storeNetEarnings: snapshot.storeNetEarnings,
            }, session);
        }

        let netTransaction = await Transaction.findOne({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.STORE_EARNING,
        }).session(session);
        if (!netTransaction && snapshot.storeNetEarnings > 0) {
            netTransaction = await createTransaction({
                userId: store.ownerId,
                storeId: store._id,
                amount: snapshot.storeNetEarnings,
                type: TRANSACTION_TYPE.STORE_EARNING,
                status: TRANSACTION_STATUS.COMPLETED,
                referenceId: order._id.toString(),
                idempotencyKey: `store-net-earning:${order._id.toString()}`,
                commissionPercentage: snapshot.commissionPercentage,
                grossEligibleAmount: snapshot.grossEligibleAmount,
                commissionAmount: snapshot.commissionAmount,
                storeNetEarnings: snapshot.storeNetEarnings,
            }, session);
        }

        const result = await Store.updateOne(
            { _id: order.storeId, "balance.pending": { $gte: grossAfterCancellations } },
            {
                $inc: {
                    "balance.pending": -grossAfterCancellations,
                    "balance.available": snapshot.storeNetEarnings,
                },
            },
            { session }
        );
        if (result.matchedCount !== 1) {
            throw error("Store pending balance is inconsistent", 409);
        }

        const Order = require("../models/order.model");
        await Order.updateOne(
            { _id: order._id, "financialSnapshot.financiallyProcessedAt": null },
            {
                $set: {
                    "financialSnapshot.grossEligibleAmount": snapshot.grossEligibleAmount,
                    "financialSnapshot.commissionPercentage": snapshot.commissionPercentage,
                    "financialSnapshot.commissionAmount": snapshot.commissionAmount,
                    "financialSnapshot.storeNetEarnings": snapshot.storeNetEarnings,
                    "financialSnapshot.financiallyProcessedAt": new Date(),
                },
            },
            { session }
        );
    }
};

const reverseProcessedStoreEarning = async ({ order, refundedEligibleAmount, session }) => {
    if (!session) throw error("A session is required for store earning reversal");

    const snapshot = order.financialSnapshot;
    if (!snapshot?.financiallyProcessedAt) return null;

    const refundAmount = roundMoney(refundedEligibleAmount);
    if (refundAmount <= 0) return null;

    const alreadyRefunded = roundMoney(snapshot.refundedEligibleAmount || 0);
    const refundableGross = roundMoney(snapshot.grossEligibleAmount - alreadyRefunded);
    if (refundAmount > refundableGross) {
        throw error("Refunded eligible amount exceeds the remaining store earnings", 409);
    }

    const commissionRefund = roundMoney(
        refundAmount * snapshot.commissionPercentage / 100
    );
    const netRefund = roundMoney(refundAmount - commissionRefund);
    const store = await Store.findOne({ _id: order.storeId, isDeleted: false })
        .select("ownerId")
        .session(session);
    if (!store) throw error("Store not found", 404);

    const netTransaction = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_EARNING,
    }).session(session);
    if (!netTransaction) {
        throw error("Processed store earning not found", 409);
    }

    const result = await Store.updateOne(
        { _id: order.storeId, "balance.available": { $gte: netRefund } },
        { $inc: { "balance.available": -netRefund } },
        { session }
    );
    if (result.matchedCount !== 1) {
        throw error("Processed store earning refund exceeds available balance", 409);
    }

    if (commissionRefund > 0) {
        await createTransaction({
            userId: store.ownerId,
            storeId: store._id,
            amount: commissionRefund,
            type: TRANSACTION_TYPE.PLATFORM_COMMISSION_REFUND,
            status: TRANSACTION_STATUS.APPROVED,
            referenceId: order._id.toString(),
            idempotencyKey: `platform-commission-refund:${order._id.toString()}:${alreadyRefunded}:${refundAmount}`,
            commissionPercentage: snapshot.commissionPercentage,
            grossEligibleAmount: refundAmount,
            commissionAmount: commissionRefund,
            storeNetEarnings: netRefund,
        }, session);
    }

    await createTransaction({
        userId: store.ownerId,
        storeId: store._id,
        amount: netRefund,
        type: TRANSACTION_TYPE.STORE_EARNING_REFUND,
        status: TRANSACTION_STATUS.APPROVED,
        referenceId: order._id.toString(),
        idempotencyKey: `store-net-refund:${order._id.toString()}:${alreadyRefunded}`,
        commissionPercentage: snapshot.commissionPercentage,
        grossEligibleAmount: refundAmount,
        commissionAmount: commissionRefund,
        storeNetEarnings: netRefund,
    }, session);

    const nextRefundedAmount = roundMoney(alreadyRefunded + refundAmount);
    netTransaction.status = nextRefundedAmount >= snapshot.grossEligibleAmount
        ? TRANSACTION_STATUS.REFUNDED
        : TRANSACTION_STATUS.PARTIALLY_REFUND;
    await netTransaction.save({ session });

    order.financialSnapshot.refundedEligibleAmount = nextRefundedAmount;
    await order.save({ session });

    return {
        grossRefund: refundAmount,
        commissionRefund,
        netRefund,
    };
};

const getStoreBalance = async (storeId) => {
    const store = await Store.findOne({ _id: storeId, isDeleted: false })
        .select("balance")
        .lean();
    if (!store) {
        throw error("Store not found", 404);
    }

    return {
        pending: typeof store.balance === "number" ? 0 : store.balance?.pending || 0,
        available: typeof store.balance === "number"
            ? store.balance
            : store.balance?.available || 0,
    };
};

const createStorePayout = async ({ storeId, amount, adminId, idempotencyKey }) => {
    const payoutAmount = parsePositiveMoney(amount, "Payout amount");
    if (payoutAmount === 0) {
        throw error("Payout amount must be greater than zero", 400);
    }

    return withWalletIdempotency({
        userId: adminId,
        idempotencyKey,
        operation: "store_payout",
        payload: { storeId: String(storeId), amount: payoutAmount },
    }, async (session) => {
        const store = await Store.findOne({ _id: storeId, isDeleted: false })
            .select("ownerId")
            .session(session);
        if (!store) {
            throw error("Store not found", 404);
        }
        await ensureStoreBalanceObject(storeId, session);

        const result = await Store.updateOne(
            { _id: storeId, "balance.available": { $gte: payoutAmount } },
            { $inc: { "balance.available": -payoutAmount } },
            { session }
        );
        if (result.matchedCount !== 1) {
            throw error("Payout amount exceeds the store's available balance", 409);
        }

        return createTransaction({
            userId: store.ownerId,
            storeId: store._id,
            amount: payoutAmount,
            type: TRANSACTION_TYPE.STORE_PAYOUT,
            status: TRANSACTION_STATUS.APPROVED,
            createdBy: adminId,
            referenceId: store._id.toString(),
        }, session);
    });
};

module.exports = {
    createStoreEarning,
    updatePendingStoreEarning,
    cancelPendingStoreEarning,
    completeStoreEarnings,
    reverseProcessedStoreEarning,
    getStoreBalance,
    createStorePayout,
};
