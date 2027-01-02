const Store = require("../models/Store");
const Order = require("../models/order.model");
const Transaction = require("../models/Transaction.model");
const PlatformSetting = require("../models/PlatformSetting.model");
const ReturnRequest = require("../models/ReturnRequest.model");
const { withMongoTransaction } = require("../config/db");
const {
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    STORE_TYPE,
    ORDER_STATUS,
    RETURN_REQUEST_STATUS,
} = require("../constants/enums");
const error = require("../utils/error");
const { createTransaction } = require("./transaction.service");
const { withWalletIdempotency } = require("./walletIdempotency");
const { parsePositiveMoney, roundMoney } = require("../utils/wallet");
const {
    getPlatformCommissionPercentage,
    calculateStoreCommission,
} = require("./platformCommission.service");

const OPEN_RETURN_STATUSES_FOR_HOLD = [
    RETURN_REQUEST_STATUS.REQUESTED,
    RETURN_REQUEST_STATUS.MERCHANT_APPROVED,
    RETURN_REQUEST_STATUS.MERCHANT_DISPUTED,
    RETURN_REQUEST_STATUS.APPROVED,
    RETURN_REQUEST_STATUS.PICKUP_IN_PROGRESS,
    RETURN_REQUEST_STATUS.INSPECTED,
];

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
                { "balance.debt": { $exists: false } },
                { "balance.debt": null },
            ],
        },
        [{
            $set: {
                balance: {
                    $cond: [
                        {
                            $or: [
                                { $isNumber: "$balance" },
                                { $eq: ["$balance", null] },
                                { $eq: [{ $type: "$balance" }, "missing"] },
                            ],
                        },
                        {
                            pending: 0,
                            available: { $cond: [{ $isNumber: "$balance" }, "$balance", 0] },
                            debt: 0,
                        },
                        {
                            pending: { $ifNull: ["$balance.pending", 0] },
                            available: { $ifNull: ["$balance.available", 0] },
                            debt: { $ifNull: ["$balance.debt", 0] },
                        },
                    ],
                },
            },
        }],
        { session }
    );
};

const readConfiguredEarningHoldHours = async (session) => {
    try {
        const query = PlatformSetting.findOne({ key: "global" }).select("earningHoldHours");
        if (session) query.session(session);
        const setting = await query.lean();
        if (setting && Number.isInteger(setting.earningHoldHours) && setting.earningHoldHours >= 0) {
            return setting.earningHoldHours;
        }
    } catch {
        // Default 36h hold when setting document is unavailable
    }
    return 36;
};

const creditStoreAvailableWithDebtOffset = async ({
    storeId,
    amount,
    pendingDecrement = 0,
    referenceId,
    idempotencyKey,
    note = "",
    session,
}) => {
    const creditAmount = roundMoney(Math.max(0, Number(amount) || 0));
    const safePendingDec = roundMoney(Math.max(0, Number(pendingDecrement) || 0));
    await ensureStoreBalanceObject(storeId, session);

    const store = await Store.findOne({ _id: storeId, isDeleted: false })
        .select("ownerId balance")
        .session(session);
    if (!store) throw error("Store not found", 404);

    const currentDebt = typeof store.balance === "number" ? 0 : roundMoney(Math.max(0, store.balance?.debt || 0));
    const debtPaid = roundMoney(Math.min(creditAmount, currentDebt));
    const netAvailableCredit = roundMoney(creditAmount - debtPaid);

    const filter = { _id: storeId };
    if (safePendingDec > 0) filter["balance.pending"] = { $gte: safePendingDec };
    if (debtPaid > 0) filter["balance.debt"] = { $gte: debtPaid };

    const inc = {};
    if (safePendingDec > 0) inc["balance.pending"] = -safePendingDec;
    if (netAvailableCredit > 0) inc["balance.available"] = netAvailableCredit;
    if (debtPaid > 0) inc["balance.debt"] = -debtPaid;

    if (Object.keys(inc).length > 0) {
        const result = await Store.updateOne(filter, { $inc: inc }, { session });
        if (result.matchedCount !== 1) {
            throw error("Store pending balance is inconsistent", 409);
        }
    }

    if (debtPaid > 0) {
        const key = idempotencyKey || `store-debt-settlement:${referenceId}:${debtPaid}`;
        if (!await Transaction.exists({ idempotencyKey: key }).session(session)) {
            await createTransaction({
                userId: store.ownerId,
                storeId: store._id,
                amount: debtPaid,
                type: TRANSACTION_TYPE.STORE_DEBT_SETTLEMENT,
                status: TRANSACTION_STATUS.APPROVED,
                referenceId: String(referenceId || ""),
                idempotencyKey: key,
                payoutNotes: note ? String(note).slice(0, 500) : "تسوية تلقائية لذمم المتجر من مستحقات جديدة",
            }, session);
        }
    }

    return { debtPaid, netAvailableCredit, storeOwnerId: store.ownerId };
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

const updatePendingStoreEarning = async ({ order, nextGrossEligibleAmount, session }) => {
    const snapshot = order.financialSnapshot;
    if (!snapshot?.commissionPercentage && snapshot?.commissionPercentage !== 0) {
        throw error("Pending store earning has no saved commission percentage", 409);
    }
    const previousGross = roundMoney(snapshot.grossEligibleAmount || 0);
    const nextGross = nextGrossEligibleAmount !== undefined
        ? roundMoney(nextGrossEligibleAmount)
        : roundMoney(order.subtotal);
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

const promoteSingleOrderEarning = async ({ order, earning, snapshot, session }) => {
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
        return { promoted: true, debtPaid: 0 };
    }

    if (earning.status === TRANSACTION_STATUS.APPROVED) {
        return { promoted: false, debtPaid: 0 };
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
    if (!claimed) return { promoted: false, debtPaid: 0 };

    let debtPaid = 0;
    if (netAmount > 0) {
        const res = await creditStoreAvailableWithDebtOffset({
            storeId: order.storeId,
            amount: netAmount,
            pendingDecrement: netAmount,
            referenceId: order._id.toString(),
            idempotencyKey: `store-debt-settlement:${order._id.toString()}`,
            note: `تسوية ذمم تلقائية عند تحرير أرباح الطلب ${order.orderNumber || order._id.toString()}`,
            session,
        });
        debtPaid = res.debtPaid;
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
        {
            $set: {
                "financialSnapshot.financiallyProcessedAt": new Date(),
                "financialSnapshot.earningHoldFrozen": false,
            },
        },
        { session }
    );
    if (processed.matchedCount !== 1) {
        throw error("Store earning could not be marked as processed", 409);
    }

    return { promoted: true, debtPaid };
};

const completeStoreEarnings = async ({ orders, session }) => {
    let cachedGeneralHoldHours = null;

    for (const order of orders) {
        const earning = await Transaction.findOne({
            storeId: order.storeId,
            referenceId: order._id.toString(),
            type: TRANSACTION_TYPE.STORE_EARNING,
        }).session(session);
        if (earning && earning.status === TRANSACTION_STATUS.APPROVED) {
            continue;
        }

        let snapshot = order.financialSnapshot;
        let resolvedStoreType = order.storeType;
        let resolvedDeliveredAt = order.deliveredAt;
        if (!snapshot || !resolvedStoreType || !resolvedDeliveredAt) {
            const persistedOrder = await Order.findById(order._id)
                .select("financialSnapshot storeType deliveredAt")
                .session(session)
                .lean();
            if (!persistedOrder) {
                throw error("Order not found while completing store earnings", 404);
            }
            snapshot = snapshot || persistedOrder.financialSnapshot;
            resolvedStoreType = resolvedStoreType || persistedOrder.storeType || STORE_TYPE.GENERAL;
            resolvedDeliveredAt = resolvedDeliveredAt || persistedOrder.deliveredAt || new Date();
        }

        if (resolvedStoreType === STORE_TYPE.GENERAL) {
            if (cachedGeneralHoldHours === null) {
                cachedGeneralHoldHours = await readConfiguredEarningHoldHours(session);
            }
            if (cachedGeneralHoldHours > 0) {
                const releaseAt = new Date(
                    new Date(resolvedDeliveredAt).getTime() + cachedGeneralHoldHours * 3600 * 1000
                );
                await Order.updateOne(
                    { _id: order._id, "financialSnapshot.financiallyProcessedAt": null },
                    { $set: { "financialSnapshot.earningReleaseAt": releaseAt } },
                    { session }
                );
                continue;
            }
        }

        await promoteSingleOrderEarning({ order, earning, snapshot, session });
    }
};

const releaseEligibleStoreEarnings = async ({ storeId = null, limit = 100 } = {}) => {
    const now = new Date();
    const filter = {
        status: ORDER_STATUS.DELIVERED,
        "financialSnapshot.financiallyProcessedAt": null,
        "financialSnapshot.earningHoldFrozen": { $ne: true },
        "financialSnapshot.earningReleaseAt": { $ne: null, $lte: now },
    };
    if (storeId) filter.storeId = storeId;

    const candidates = await Order.find(filter)
        .sort({ "financialSnapshot.earningReleaseAt": 1 })
        .limit(Math.max(1, Math.min(200, Number(limit) || 100)))
        .select("_id storeId storeType orderNumber deliveredAt financialSnapshot")
        .lean();

    if (candidates.length === 0) {
        return { releasedCount: 0, releasedOrderIds: [], debtSettledAmount: 0 };
    }

    const openReturns = await ReturnRequest.find({
        orderId: { $in: candidates.map((o) => o._id) },
        status: { $in: OPEN_RETURN_STATUSES_FOR_HOLD },
    })
        .select("orderId")
        .lean();
    const blockedOrderIds = new Set(openReturns.map((r) => String(r.orderId)));

    const releasedOrderIds = [];
    let debtSettledAmount = 0;

    for (const candidate of candidates) {
        if (blockedOrderIds.has(String(candidate._id))) continue;

        await withMongoTransaction(async (session) => {
            const freshOrder = await Order.findOne({
                _id: candidate._id,
                status: ORDER_STATUS.DELIVERED,
                "financialSnapshot.financiallyProcessedAt": null,
                "financialSnapshot.earningHoldFrozen": { $ne: true },
            }).session(session);
            if (!freshOrder) return;

            const hasOpenReturn = await ReturnRequest.exists({
                orderId: freshOrder._id,
                status: { $in: OPEN_RETURN_STATUSES_FOR_HOLD },
            }).session(session);
            if (hasOpenReturn) return;

            const earning = await Transaction.findOne({
                storeId: freshOrder.storeId,
                referenceId: freshOrder._id.toString(),
                type: TRANSACTION_TYPE.STORE_EARNING,
            }).session(session);

            const res = await promoteSingleOrderEarning({
                order: freshOrder,
                earning,
                snapshot: freshOrder.financialSnapshot,
                session,
            });
            if (res.promoted) {
                releasedOrderIds.push(String(freshOrder._id));
                debtSettledAmount = roundMoney(debtSettledAmount + (res.debtPaid || 0));
            }
        });
    }

    return {
        releasedCount: releasedOrderIds.length,
        releasedOrderIds,
        debtSettledAmount,
    };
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
        ? roundMoney(Math.max(0, remainingEligible - refundAmount))
        : roundMoney(nextGrossEligibleAmount);
    const percentage = roundMoney(snapshot.commissionPercentage);
    const nextSnapshot = calculateStoreCommission({
        grossEligibleAmount: nextGross,
        commissionPercentage: percentage,
    });
    const currentCommission = roundMoney(snapshot.commissionAmount ?? 0);
    const currentNet = roundMoney(snapshot.storeNetEarnings ?? 0);
    const commissionRefund = roundMoney(Math.max(0, currentCommission - nextSnapshot.commissionAmount));
    const netRefund = roundMoney(Math.max(0, currentNet - nextSnapshot.storeNetEarnings));
    const nextRefundedAmount = roundMoney(alreadyRefunded + refundAmount);

    const store = await Store.findOne({ _id: order.storeId, isDeleted: false })
        .select("ownerId balance")
        .session(session);
    if (!store) throw error("Store not found", 404);
    await ensureStoreBalanceObject(order.storeId, session);

    if (netRefund > 0) {
        const currentAvailable = typeof store.balance === "number"
            ? roundMoney(Math.max(0, store.balance))
            : roundMoney(Math.max(0, store.balance?.available || 0));
        const fromAvailable = roundMoney(Math.min(netRefund, currentAvailable));
        const toDebt = roundMoney(netRefund - fromAvailable);

        const filter = { _id: order.storeId };
        if (fromAvailable > 0) filter["balance.available"] = { $gte: fromAvailable };
        const inc = {};
        if (fromAvailable > 0) inc["balance.available"] = -fromAvailable;
        if (toDebt > 0) inc["balance.debt"] = toDebt;

        if (Object.keys(inc).length > 0) {
            const result = await Store.updateOne(filter, { $inc: inc }, { session });
            if (result.matchedCount !== 1) {
                throw error("تعذر عكس مستحقات الطلب من رصيد المتجر.", 409);
            }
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
    try {
        const hasDue = await Order.exists({
            storeId,
            status: ORDER_STATUS.DELIVERED,
            "financialSnapshot.financiallyProcessedAt": null,
            "financialSnapshot.earningHoldFrozen": { $ne: true },
            "financialSnapshot.earningReleaseAt": { $ne: null, $lte: new Date() },
        });
        if (hasDue) {
            await releaseEligibleStoreEarnings({ storeId, limit: 50 });
        }
    } catch {
        // Non-fatal if called in isolated unit test without active DB connection
    }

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
        debt: typeof store.balance === "number" ? 0 : store.balance?.debt || 0,
    };
};

const createStorePayout = async ({ storeId, amount, adminId, idempotencyKey }) => {
    const payoutAmount = parsePositiveMoney(amount, "Payout amount");
    if (payoutAmount === 0) {
        throw error("Payout amount must be greater than zero", 400);
    }

    try {
        await releaseEligibleStoreEarnings({ storeId, limit: 50 });
    } catch {
        // Proceed inside transaction check
    }

    return withWalletIdempotency({
        userId: adminId,
        idempotencyKey,
        operation: "store_payout",
        payload: { storeId: String(storeId), amount: payoutAmount },
    }, async (session) => {
        const store = await Store.findOne({ _id: storeId, isDeleted: false })
            .select("ownerId balance")
            .session(session);
        if (!store) {
            throw error("Store not found", 404);
        }
        await ensureStoreBalanceObject(storeId, session);

        const debt = typeof store.balance === "number" ? 0 : roundMoney(store.balance?.debt || 0);
        if (debt > 0) {
            throw error(`يوجد ذمم مستحقة على المتجر (${debt} ₪) يجب تسويتها قبل صرف دفعة جديدة.`, 409);
        }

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

const deductStoreChargeWithDebt = async ({
    storeId,
    amount,
    transactionType = TRANSACTION_TYPE.RETURN_DELIVERY_CHARGE,
    returnRequestId,
    idempotencyKey,
    note = "",
    session,
}) => {
    const chargeAmount = parsePositiveMoney(amount, "Store charge amount");
    if (chargeAmount === 0) return null;

    const existing = await Transaction.findOne({ idempotencyKey }).session(session);
    if (existing) return existing;

    const store = await Store.findOne({ _id: storeId, isDeleted: false })
        .select("ownerId balance")
        .session(session);
    if (!store) throw error("Store not found", 404);
    await ensureStoreBalanceObject(storeId, session);

    // Never deduct charges from balance.pending (which belongs strictly to held orders);
    // deduct from available first and record any shortfall as store debt.
    const currentAvailable = typeof store.balance === "number"
        ? roundMoney(Math.max(0, store.balance))
        : roundMoney(Math.max(0, store.balance?.available || 0));

    const fromAvailable = roundMoney(Math.min(chargeAmount, currentAvailable));
    const toDebt = roundMoney(chargeAmount - fromAvailable);

    const filter = { _id: storeId };
    if (fromAvailable > 0) filter["balance.available"] = { $gte: fromAvailable };
    const inc = {};
    if (fromAvailable > 0) inc["balance.available"] = -fromAvailable;
    if (toDebt > 0) inc["balance.debt"] = toDebt;

    if (Object.keys(inc).length > 0) {
        const updateResult = await Store.updateOne(filter, { $inc: inc }, { session });
        if (updateResult.matchedCount !== 1) {
            throw error("تعذر تحديث رصيد وذمم المتجر.", 409);
        }
    }

    return createTransaction({
        userId: store.ownerId,
        storeId: store._id,
        amount: chargeAmount,
        type: transactionType,
        status: TRANSACTION_STATUS.APPROVED,
        referenceId: String(returnRequestId),
        idempotencyKey,
        payoutNotes: note ? String(note).slice(0, 500) : undefined,
    }, session);
};

const deductStoreReturnDeliveryCharge = async ({
    storeId,
    amount,
    returnRequestId,
    idempotencyKey,
    note = "",
    session,
}) =>
    deductStoreChargeWithDebt({
        storeId,
        amount,
        transactionType: TRANSACTION_TYPE.RETURN_DELIVERY_CHARGE,
        returnRequestId,
        idempotencyKey,
        note,
        session,
    });

module.exports = {
    createStoreEarning,
    updatePendingStoreEarning,
    cancelPendingStoreEarning,
    completeStoreEarnings,
    releaseEligibleStoreEarnings,
    creditStoreAvailableWithDebtOffset,
    reverseProcessedStoreEarning,
    deductStoreChargeWithDebt,
    deductStoreReturnDeliveryCharge,
    getStoreBalance,
    createStorePayout,
    ensureStoreBalanceObject,
};
