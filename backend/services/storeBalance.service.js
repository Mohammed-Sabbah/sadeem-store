const Store = require("../models/Store");
const Order = require("../models/order.model");
const Transaction = require("../models/Transaction.model");
const { TRANSACTION_TYPE, TRANSACTION_STATUS } = require("../constants/enums");
const error = require("../utils/error");
const { createTransaction } = require("./transaction.service");
const { withWalletIdempotency } = require("./walletIdempotency");
const { parsePositiveMoney, roundMoney } = require("../utils/wallet");
const {
    getPlatformCommissionPercentage,
    calculateStoreCommission,
} = require("./platformCommission.service");

const syncPendingRefundTransactions = async ({
    storeId,
    orderId,
    fromStatuses,
    toStatus,
    session,
}) => {
    await Transaction.updateMany(
        {
            storeId,
            referenceId: orderId.toString(),
            type: {
                $in: [
                    TRANSACTION_TYPE.STORE_EARNING_REFUND,
                    TRANSACTION_TYPE.PLATFORM_COMMISSION_REFUND,
                ],
            },
            status: { $in: fromStatuses },
        },
        { $set: { status: toStatus } },
        { session }
    );
};

const hasLegitimateZeroStoreEarning = (snapshot) => {
    if (!snapshot) return false;
    const grossEligibleAmount = snapshot.grossEligibleAmount;
    const commissionPercentage = snapshot.commissionPercentage;
    const commissionAmount = snapshot.commissionAmount;
    const storeNetEarnings = snapshot.storeNetEarnings;
    if (
        ![grossEligibleAmount, commissionPercentage, commissionAmount, storeNetEarnings]
            .every(Number.isFinite) ||
        grossEligibleAmount <= 0 ||
        roundMoney(storeNetEarnings) !== 0
    ) {
        return false;
    }

    const expected = calculateStoreCommission({
        grossEligibleAmount,
        commissionPercentage,
    });
    return expected.storeNetEarnings === 0 &&
        expected.commissionAmount === roundMoney(commissionAmount);
};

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
        .select("ownerId storeType")
        .session(session);
    if (!store) {
        throw error("Store not found", 404);
    }
    await ensureStoreBalanceObject(store._id, session);

    const commissionPercentage = getPlatformCommissionPercentage(store.storeType);
    const commissionSnapshot = calculateStoreCommission({
        grossEligibleAmount: order.subtotal,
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

    let earningTransaction = await Transaction.findOne({
        storeId: store._id,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_EARNING,
    }).session(session);
    const earningAlreadyExists = Boolean(earningTransaction);
    if (!earningTransaction) {
        if (commissionSnapshot.storeNetEarnings > 0) {
            earningTransaction = await createTransaction({
                userId: store.ownerId,
                storeId: store._id,
                amount: commissionSnapshot.storeNetEarnings,
                type: TRANSACTION_TYPE.STORE_EARNING,
                status: TRANSACTION_STATUS.PENDING,
                referenceId: order._id.toString(),
                idempotencyKey: `store-earning:${order._id.toString()}`,
                commissionPercentage: commissionSnapshot.commissionPercentage,
                grossEligibleAmount: commissionSnapshot.grossEligibleAmount,
                commissionAmount: commissionSnapshot.commissionAmount,
                storeNetEarnings: commissionSnapshot.storeNetEarnings,
            }, session);
        }
    }

    if (commissionSnapshot.commissionAmount > 0) {
        const commissionTransaction = await Transaction.findOne({
            storeId: store._id,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
        }).session(session);
        if (!commissionTransaction) {
            await createTransaction({
                storeId: store._id,
                userId: null,
                amount: commissionSnapshot.commissionAmount,
                type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
                status: TRANSACTION_STATUS.PENDING,
                referenceId: order._id.toString(),
                idempotencyKey: `platform-commission:${order._id.toString()}`,
                commissionPercentage: commissionSnapshot.commissionPercentage,
                grossEligibleAmount: commissionSnapshot.grossEligibleAmount,
                commissionAmount: commissionSnapshot.commissionAmount,
                storeNetEarnings: commissionSnapshot.storeNetEarnings,
            }, session);
        }
    }

    const existingPendingCredit = !earningAlreadyExists &&
        earningTransaction &&
        earningTransaction.status === TRANSACTION_STATUS.PENDING;
    if (existingPendingCredit && earningTransaction.amount > 0) {
        await Store.updateOne(
            { _id: store._id },
            { $inc: { "balance.pending": earningTransaction.amount } },
            { session }
        );
    }

    return earningTransaction;
};

const updatePendingStoreEarning = async ({ order, session }) => {
    const snapshot = order.financialSnapshot;
    if (!snapshot?.commissionPercentage && snapshot?.commissionPercentage !== 0) {
        throw error("Pending store earning has no saved commission percentage", 409);
    }
    const previousGross = roundMoney(snapshot.grossEligibleAmount || 0);
    const nextGross = roundMoney(order.subtotal);
    if (nextGross >= previousGross) {
        return;
    }
    const nextSnapshot = calculateStoreCommission({
        grossEligibleAmount: nextGross,
        commissionPercentage: snapshot.commissionPercentage,
    });

    await ensureStoreBalanceObject(order.storeId, session);

    const earning = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_EARNING,
        status: { $in: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND] },
    }).session(session);
    if (!earning) {
        const cancelled = await Transaction.exists({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.STORE_EARNING,
            status: TRANSACTION_STATUS.CANCELLED,
        }).session(session);
        if (cancelled) return;
        if (!hasLegitimateZeroStoreEarning(snapshot)) {
            throw error("Pending store earning not found", 409);
        }
    }

    const netDifference = roundMoney(snapshot.storeNetEarnings - nextSnapshot.storeNetEarnings);
    const commissionDifference = roundMoney(snapshot.commissionAmount - nextSnapshot.commissionAmount);
    const commission = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
        status: { $in: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND] },
    }).session(session);
    if (
        !earning &&
        roundMoney(snapshot.commissionAmount) > 0 &&
        !commission
    ) {
        throw error("Pending platform commission not found for zero store earning", 409);
    }
    if (netDifference > 0) {
        if (!earning) {
            throw error("Store earning is missing for a positive balance reversal", 409);
        }
        const result = await Store.updateOne(
            { _id: order.storeId, "balance.pending": { $gte: netDifference } },
            { $inc: { "balance.pending": -netDifference } },
            { session }
        );
        if (result.matchedCount !== 1) {
            throw error("Store pending balance is inconsistent", 409);
        }
    }

    if (netDifference > 0) {
        const refundKey = `store-earning-pending-refund:${order._id.toString()}:${previousGross}:${nextGross}`;
        const existing = await Transaction.findOne({ idempotencyKey: refundKey }).session(session);
        if (!existing) {
            await createTransaction({
                userId: earning.userId,
                storeId: earning.storeId,
                amount: netDifference,
                type: TRANSACTION_TYPE.STORE_EARNING_REFUND,
                status: TRANSACTION_STATUS.PENDING,
                referenceId: order._id.toString(),
                idempotencyKey: refundKey,
                commissionPercentage: nextSnapshot.commissionPercentage,
                grossEligibleAmount: roundMoney(previousGross - nextGross),
                commissionAmount: commissionDifference,
                storeNetEarnings: netDifference,
            }, session);
        }
    }

    if (commissionDifference > 0) {
        const refundKey = `platform-commission-pending-refund:${order._id.toString()}:${previousGross}:${nextGross}`;
        const existing = await Transaction.findOne({ idempotencyKey: refundKey }).session(session);
        if (!existing) {
            await createTransaction({
                storeId: order.storeId,
                userId: null,
                amount: commissionDifference,
                type: TRANSACTION_TYPE.PLATFORM_COMMISSION_REFUND,
                status: TRANSACTION_STATUS.PENDING,
                referenceId: order._id.toString(),
                idempotencyKey: refundKey,
                commissionPercentage: nextSnapshot.commissionPercentage,
                grossEligibleAmount: roundMoney(previousGross - nextGross),
                commissionAmount: commissionDifference,
                storeNetEarnings: netDifference,
            }, session);
        }
    }

    if (earning) {
        earning.status = nextGross > 0
            ? TRANSACTION_STATUS.PENDING
            : TRANSACTION_STATUS.CANCELLED;
        await earning.save({ session });
    }

    if (commission) {
        commission.status = nextGross > 0
            ? TRANSACTION_STATUS.PENDING
            : TRANSACTION_STATUS.CANCELLED;
        await commission.save({ session });
    }

    order.financialSnapshot.grossEligibleAmount = nextSnapshot.grossEligibleAmount;
    order.financialSnapshot.commissionPercentage = nextSnapshot.commissionPercentage;
    order.financialSnapshot.commissionAmount = nextSnapshot.commissionAmount;
    order.financialSnapshot.storeNetEarnings = nextSnapshot.storeNetEarnings;
    await order.save({ session });
};

const cancelPendingStoreEarning = async ({ order, session }) => {
    if (order.financialSnapshot?.financiallyProcessedAt) {
        throw error("Processed store earning cannot be cancelled as pending", 409);
    }
    const earning = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_EARNING,
        status: { $in: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND] },
    }).session(session);
    if (!earning) {
        const cancelled = await Transaction.exists({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.STORE_EARNING,
            status: TRANSACTION_STATUS.CANCELLED,
        }).session(session);
        if (cancelled) return;
        const snapshot = order.financialSnapshot || {};
        if (!hasLegitimateZeroStoreEarning(snapshot)) {
            throw error("Pending store earning not found", 409);
        }

        const commission = await Transaction.findOne({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
            status: { $in: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND] },
        }).session(session);
        if (roundMoney(snapshot.commissionAmount) > 0 && !commission) {
            throw error("Pending platform commission not found for zero store earning", 409);
        }
        if (commission) {
            commission.status = TRANSACTION_STATUS.CANCELLED;
            await commission.save({ session });
        }
        await syncPendingRefundTransactions({
            storeId: order.storeId,
            orderId: order._id,
            fromStatuses: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.APPROVED],
            toStatus: TRANSACTION_STATUS.CANCELLED,
            session,
        });

        order.subtotal = 0;
        order.financialSnapshot = {
            ...(order.financialSnapshot?.toObject?.() || order.financialSnapshot || {}),
            grossEligibleAmount: 0,
            commissionAmount: 0,
            storeNetEarnings: 0,
        };
        await order.save({ session });
        return;
    }

    await ensureStoreBalanceObject(order.storeId, session);
    const snapshot = order.financialSnapshot || {};
    const remainingNet = snapshot.storeNetEarnings !== null &&
        snapshot.storeNetEarnings !== undefined
        ? roundMoney(snapshot.storeNetEarnings)
        : roundMoney(earning.amount);
    if (remainingNet > 0) {
        const result = await Store.updateOne(
            { _id: order.storeId, "balance.pending": { $gte: remainingNet } },
            { $inc: { "balance.pending": -remainingNet } },
            { session }
        );
        if (result.matchedCount !== 1) {
            throw error("Store pending balance is inconsistent", 409);
        }
    }

    earning.status = TRANSACTION_STATUS.CANCELLED;
    await earning.save({ session });

    const commission = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
        status: { $in: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND] },
    }).session(session);
    if (commission) {
        commission.status = TRANSACTION_STATUS.CANCELLED;
        await commission.save({ session });
    }
    await syncPendingRefundTransactions({
        storeId: order.storeId,
        orderId: order._id,
        fromStatuses: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.APPROVED],
        toStatus: TRANSACTION_STATUS.CANCELLED,
        session,
    });

    order.subtotal = 0;
    order.financialSnapshot = {
        ...(order.financialSnapshot?.toObject?.() || order.financialSnapshot || {}),
        grossEligibleAmount: 0,
        commissionAmount: 0,
        storeNetEarnings: 0,
    };
    await order.save({ session });
};

const completeStoreEarnings = async ({ orders, session }) => {
    for (const order of orders) {
        const earning = await Transaction.findOne({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.STORE_EARNING,
        }).session(session);
        let snapshot = order.financialSnapshot;
        if (!snapshot) {
            const persistedOrder = await Order.findById(order._id)
                .select("financialSnapshot")
                .session(session)
                .lean();
            if (!persistedOrder) {
                throw error("Order not found while completing store earnings", 404);
            }
            snapshot = persistedOrder.financialSnapshot;
        }

        if (!earning) {
            if (!hasLegitimateZeroStoreEarning(snapshot)) {
                throw error("Pending store earning not found", 409);
            }

            const commission = await Transaction.findOne({
                storeId: order.storeId,
                referenceId: order._id.toString(),
                type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
            }).session(session);
            if (!commission) {
                throw error("Platform commission not found for zero store earning", 409);
            }
            if ([TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND].includes(commission.status)) {
                commission.status = TRANSACTION_STATUS.APPROVED;
                await commission.save({ session });
            } else if (commission.status !== TRANSACTION_STATUS.APPROVED) {
                throw error("Platform commission is not eligible for completion", 409);
            }

            if (!snapshot.financiallyProcessedAt) {
                await syncPendingRefundTransactions({
                    storeId: order.storeId,
                    orderId: order._id,
                    fromStatuses: [TRANSACTION_STATUS.PENDING],
                    toStatus: TRANSACTION_STATUS.APPROVED,
                    session,
                });
                const processed = await Order.updateOne(
                    {
                        _id: order._id,
                        "financialSnapshot.financiallyProcessedAt": null,
                    },
                    { $set: { "financialSnapshot.financiallyProcessedAt": new Date() } },
                    { session }
                );
                if (processed.matchedCount !== 1) {
                    throw error("Zero store earning could not be marked as processed", 409);
                }
            }
            continue;
        }
        if (earning.status === TRANSACTION_STATUS.APPROVED) {
            continue;
        }
        if (![TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND].includes(earning.status)) {
            throw error("Store earning is not eligible for completion", 409);
        }

        const netAmount = snapshot.storeNetEarnings !== null &&
            snapshot.storeNetEarnings !== undefined
            ? roundMoney(snapshot.storeNetEarnings)
            : roundMoney(earning.amount);
        if (netAmount < 0) {
            throw error("Store earning amount is invalid", 409);
        }

        const claimed = await Transaction.findOneAndUpdate(
            {
                _id: earning._id,
                status: { $in: [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND] },
            },
            { $set: { status: TRANSACTION_STATUS.APPROVED } },
            { session, new: true }
        );
        if (!claimed) continue;

        await ensureStoreBalanceObject(order.storeId, session);
        if (netAmount > 0) {
            const result = await Store.updateOne(
                { _id: order.storeId, "balance.pending": { $gte: netAmount } },
                {
                    $inc: {
                        "balance.pending": -netAmount,
                        "balance.available": netAmount,
                    },
                },
                { session }
            );
            if (result.matchedCount !== 1) {
                throw error("Store pending balance is inconsistent", 409);
            }
        }

        const commission = await Transaction.findOne({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
        }).session(session);
        if (roundMoney(snapshot.commissionAmount || 0) > 0 && !commission) {
            throw error("Platform commission not found for store earning", 409);
        }
        if (commission && [TRANSACTION_STATUS.PENDING, TRANSACTION_STATUS.PARTIALLY_REFUND].includes(commission.status)) {
            commission.status = TRANSACTION_STATUS.APPROVED;
            await commission.save({ session });
        }
        await syncPendingRefundTransactions({
            storeId: order.storeId,
            orderId: order._id,
            fromStatuses: [TRANSACTION_STATUS.PENDING],
            toStatus: TRANSACTION_STATUS.APPROVED,
            session,
        });

        const processed = await Order.updateOne(
            { _id: order._id, "financialSnapshot.financiallyProcessedAt": null },
            { $set: { "financialSnapshot.financiallyProcessedAt": new Date() } },
            { session }
        );
        if (processed.matchedCount !== 1) {
            throw error("Store earning could not be marked as processed", 409);
        }
    }
};

const reverseProcessedStoreEarning = async ({
    order,
    refundedEligibleAmount,
    nextGrossEligibleAmount,
    session,
}) => {
    if (!session) throw error("A session is required for store earning reversal");
    const snapshot = order.financialSnapshot;
    if (!snapshot?.financiallyProcessedAt) return null;

    const refundAmount = roundMoney(refundedEligibleAmount);
    if (refundAmount <= 0) return null;

    const nextGrossForKey = nextGrossEligibleAmount === undefined
        ? roundMoney(snapshot.grossEligibleAmount)
        : roundMoney(nextGrossEligibleAmount);
    const storeRefundKey = `store-earning-refund:${order._id.toString()}:${nextGrossForKey}:${refundAmount}`;
    const commissionRefundKey = `platform-commission-refund:${order._id.toString()}:${nextGrossForKey}:${refundAmount}`;
    const existingStoreRefund = await Transaction.exists({ idempotencyKey: storeRefundKey }).session(session);
    const existingCommissionRefund = await Transaction.exists({ idempotencyKey: commissionRefundKey }).session(session);
    if (existingStoreRefund || existingCommissionRefund) {
        return null;
    }

    const alreadyRefunded = roundMoney(snapshot.refundedEligibleAmount || 0);
    const remainingEligible = roundMoney(snapshot.grossEligibleAmount - alreadyRefunded);
    if (refundAmount > remainingEligible) {
        throw error("Refunded eligible amount exceeds the remaining store earnings", 409);
    }

    const nextGross = nextGrossEligibleAmount === undefined
        ? roundMoney(snapshot.grossEligibleAmount)
        : roundMoney(nextGrossEligibleAmount);
    const percentage = roundMoney(snapshot.commissionPercentage);
    const nextSnapshot = calculateStoreCommission({
        grossEligibleAmount: nextGross,
        commissionPercentage: percentage,
    });
    const commissionRefund = roundMoney(refundAmount * percentage / 100);
    const netRefund = roundMoney(refundAmount - commissionRefund);
    const nextRefundedAmount = roundMoney(alreadyRefunded + refundAmount);

    const store = await Store.findOne({ _id: order.storeId, isDeleted: false })
        .select("ownerId")
        .session(session);
    if (!store) throw error("Store not found", 404);

    if (netRefund > 0) {
        const result = await Store.updateOne(
            { _id: order.storeId, "balance.available": { $gte: netRefund } },
            { $inc: { "balance.available": -netRefund } },
            { session }
        );
        if (result.matchedCount !== 1) {
            throw error("Processed store earning refund exceeds available balance", 409);
        }
    }

    if (commissionRefund > 0) {
        const key = commissionRefundKey;
        if (!await Transaction.exists({ idempotencyKey: key }).session(session)) {
            await createTransaction({
                storeId: store._id,
                userId: null,
                amount: commissionRefund,
                type: TRANSACTION_TYPE.PLATFORM_COMMISSION_REFUND,
                status: TRANSACTION_STATUS.PENDING,
                referenceId: order._id.toString(),
                idempotencyKey: key,
                commissionPercentage: percentage,
                grossEligibleAmount: refundAmount,
                commissionAmount: commissionRefund,
                storeNetEarnings: netRefund,
            }, session);
        }
    }

    if (netRefund > 0) {
        const key = storeRefundKey;
        if (!await Transaction.exists({ idempotencyKey: key }).session(session)) {
            await createTransaction({
                userId: store.ownerId,
                storeId: store._id,
                amount: netRefund,
                type: TRANSACTION_TYPE.STORE_EARNING_REFUND,
                status: TRANSACTION_STATUS.PENDING,
                referenceId: order._id.toString(),
                idempotencyKey: key,
                commissionPercentage: percentage,
                grossEligibleAmount: refundAmount,
                commissionAmount: commissionRefund,
                storeNetEarnings: netRefund,
            }, session);
        }
    }

    const earning = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.STORE_EARNING,
    }).session(session);
    if (!earning && !hasLegitimateZeroStoreEarning(snapshot)) {
        throw error("Processed store earning not found", 409);
    }
    const isFullyReversed = nextGross === 0 ||
        nextRefundedAmount >= snapshot.grossEligibleAmount;
    const commission = await Transaction.findOne({
        storeId: order.storeId,
        referenceId: order._id.toString(),
        type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
    }).session(session);
    if (!commission && roundMoney(snapshot.commissionAmount || 0) > 0) {
        throw error("Processed platform commission not found", 409);
    }
    if (earning) {
        earning.status = isFullyReversed
            ? TRANSACTION_STATUS.REFUNDED
            : TRANSACTION_STATUS.PARTIALLY_REFUND;
        await earning.save({ session });
    }
    if (commission) {
        commission.status = isFullyReversed
            ? TRANSACTION_STATUS.REFUNDED
            : TRANSACTION_STATUS.PARTIALLY_REFUND;
        await commission.save({ session });
    }

    order.financialSnapshot.commissionPercentage = nextSnapshot.commissionPercentage;
    order.financialSnapshot.commissionAmount = nextSnapshot.commissionAmount;
    order.financialSnapshot.storeNetEarnings = nextSnapshot.storeNetEarnings;
    order.financialSnapshot.refundedEligibleAmount = nextRefundedAmount;
    await order.save({ session });

    return { grossRefund: refundAmount, commissionRefund, netRefund };
};

/*
    Legacy STORE_ORDER_AMOUNT and STORE_ORDER_REFUND transactions remain readable
    for historical reports, but this service no longer creates or reverses gross
    transactions.
*/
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
            idempotencyKey,
        }, session);
    });
};

const deductStoreReturnDeliveryCharge = async ({
    storeId,
    amount,
    returnRequestId,
    idempotencyKey,
    session,
}) => {
    const chargeAmount = parsePositiveMoney(amount, "Return delivery charge");
    if (chargeAmount === 0) return null;

    const existing = await Transaction.findOne({ idempotencyKey }).session(session);
    if (existing) return existing;

    const store = await Store.findOne({ _id: storeId, isDeleted: false })
        .select("ownerId balance")
        .session(session);
    if (!store) throw error("Store not found", 404);
    await ensureStoreBalanceObject(storeId, session);

    const currentPending = typeof store.balance === "number" ? 0 : roundMoney(store.balance?.pending || 0);
    const currentAvailable = typeof store.balance === "number"
        ? roundMoney(store.balance)
        : roundMoney(store.balance?.available || 0);

    const fromPending = roundMoney(Math.min(chargeAmount, Math.max(0, currentPending)));
    const fromAvailable = roundMoney(chargeAmount - fromPending);

    if (fromAvailable > currentAvailable) {
        throw error("رصيد المتجر غير كافٍ لخصم رسوم توصيل الإرجاع.", 409);
    }

    const updateResult = await Store.updateOne(
        {
            _id: storeId,
            "balance.pending": { $gte: fromPending },
            "balance.available": { $gte: fromAvailable },
        },
        {
            $inc: {
                "balance.pending": -fromPending,
                "balance.available": -fromAvailable,
            },
        },
        { session }
    );
    if (updateResult.matchedCount !== 1) {
        throw error("تعذر خصم رسوم توصيل الإرجاع من رصيد المتجر.", 409);
    }

    return createTransaction({
        userId: store.ownerId,
        storeId: store._id,
        amount: chargeAmount,
        type: TRANSACTION_TYPE.RETURN_DELIVERY_CHARGE,
        status: TRANSACTION_STATUS.APPROVED,
        referenceId: String(returnRequestId),
        idempotencyKey,
    }, session);
};

module.exports = {
    createStoreEarning,
    updatePendingStoreEarning,
    cancelPendingStoreEarning,
    completeStoreEarnings,
    reverseProcessedStoreEarning,
    deductStoreReturnDeliveryCharge,
    getStoreBalance,
    createStorePayout,
};
