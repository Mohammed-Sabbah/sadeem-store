const mongoose = require("mongoose")
const {
    TRANSACTION_STATUS,
    TRANSACTION_TYPE,
    STORE_TRANSACTION_TYPE_VALUES,
    INFLUENCER_TRANSACTION_TYPES,
} = require("../constants/enums")
const Transaction = require("../models/Transaction.model")
const Order = require("../models/order.model")
const Store = require("../models/Store")
const User = require("../models/User")
const { escapeRegex } = require("../utils")
const error = require("../utils/error")
const { roundMoney } = require("../utils/wallet")
const { withWalletIdempotency } = require("./walletIdempotency")
const { buildHebronCreatedAtFilter } = require("../utils/dateRange")

// Helpers
const normalizeMoneyFields = (values) => {
    const normalized = { ...values };

    if (normalized.amount !== undefined && normalized.amount !== null) {
        normalized.amount = roundMoney(normalized.amount);
    }

    if (normalized.allocations) {
        normalized.allocations = { ...normalized.allocations };
        for (const field of ["storeCreditBalance", "withdrawableBalance"]) {
            const amount = normalized.allocations[field];
            if (amount !== undefined && amount !== null) {
                normalized.allocations[field] = roundMoney(amount);
            }
        }
    }

    for (const field of [
        "commissionPercentage",
        "grossEligibleAmount",
        "commissionAmount",
        "storeNetEarnings",
    ]) {
        if (normalized[field] !== undefined && normalized[field] !== null) {
            normalized[field] = roundMoney(normalized[field]);
        }
    }

    return normalized;
};

function buildTransactionQuery(filters = {}) {
    const query = { isDeleted: { $ne: true } };

    if (filters.type) {
        const types = Array.isArray(filters.type)
            ? filters.type
            : String(filters.type).split(',').map((t) => t.trim()).filter(Boolean);
        if (types.length === 1) {
            query.type = types[0];
        } else if (types.length > 1) {
            query.type = { $in: types };
        }
    }

    ['status', 'balanceType', 'userId'].forEach((field) => {
        if (filters[field]) query[field] = filters[field];
    });

    if (filters.createdFrom || filters.createdTo) {
        const { filter: dateFilter, invalid } = buildHebronCreatedAtFilter(
            filters.createdFrom,
            filters.createdTo
        );
        if (invalid === "start") throw error("Invalid start date", 400);
        if (invalid === "end") throw error("Invalid end date", 400);
        if (invalid === "range") throw error("Start date must be before end date", 400);
        query.createdAt = dateFilter;
    }

    return query;
}

async function listTransactions(query, pagination = {}, populateUser = false) {
    const limit = Number(pagination.limit || 20);
    const page = Number(pagination.page || 1);
    const offset = pagination.offset === undefined
        ? (page - 1) * limit
        : Number(pagination.offset);
    const sortDirection = pagination.sortOrder === 'asc' ? 1 : -1;

    let transactionsQuery = Transaction.find(query).sort({ createdAt: sortDirection, _id: sortDirection });
    if (populateUser) {
        transactionsQuery = transactionsQuery
            .populate('userId', 'name phoneNumber role')
            .populate('storeId', 'name')
            .populate('verifiedBy', 'name');
    }
    const [transactions, total] = await Promise.all([
        transactionsQuery.skip(offset).limit(limit).lean(),
        Transaction.countDocuments(query),
    ]);

    return {
        transactions,
        total,
        page: Math.max(1, Math.floor(offset / limit) + 1),
        limit,
        offset,
        totalPages: Math.ceil(total / limit),
        hasNextPage: offset + limit < total,
        hasPreviousPage: offset > 0,
    };
}


async function getTransactions(userId, filters = {}, pagination = {}) {
    const query = buildTransactionQuery({ ...filters, userId });
    return listTransactions({ $and: [query, { type: { $nin: INFLUENCER_TRANSACTION_TYPES } }] }, pagination);
}

async function getAllTransactions(filters = {}, pagination = {}) {
    const query = buildTransactionQuery(filters);
    if (typeof filters.search === 'string' && filters.search.trim()) {
        const trimmed = filters.search.trim();
        const regex = new RegExp(escapeRegex(trimmed), 'i');
        const [matchingUserIds, matchingStoreIds] = await Promise.all([
            User.find({ $or: [{ name: regex }, { phoneNumber: regex }] }).distinct('_id'),
            Store.find({ name: regex }).distinct('_id'),
        ]);
        const orClauses = [{ referenceId: regex }];
        if (matchingUserIds.length) orClauses.push({ userId: { $in: matchingUserIds } });
        if (matchingStoreIds.length) orClauses.push({ storeId: { $in: matchingStoreIds } });
        if (/^[a-f0-9]{4,24}$/i.test(trimmed)) {
            orClauses.push({
                $expr: {
                    $regexMatch: {
                        input: { $toString: '$_id' },
                        regex: `${trimmed}$`,
                        options: 'i',
                    },
                },
            });
        }
        query.$or = orClauses;
    }

    const baseSummaryQuery = buildTransactionQuery({
        createdFrom: filters.createdFrom,
        createdTo: filters.createdTo,
    });

    const [listResult, summaryAgg, pendingAgg] = await Promise.all([
        listTransactions(query, pagination, true),
        Transaction.aggregate([
            { $match: baseSummaryQuery },
            {
                $group: {
                    _id: { type: '$type', status: '$status' },
                    count: { $sum: 1 },
                    amount: { $sum: '$amount' },
                },
            },
        ]),
        Transaction.aggregate([
            {
                $match: {
                    isDeleted: { $ne: true },
                    status: TRANSACTION_STATUS.PENDING,
                    type: { $in: [TRANSACTION_TYPE.DEPOSIT, TRANSACTION_TYPE.WITHDRAWAL] },
                },
            },
            {
                $group: {
                    _id: '$type',
                    count: { $sum: 1 },
                    amount: { $sum: { $ifNull: ['$amount', { $ifNull: ['$requestedAmount', 0] }] } },
                },
            },
        ]),
    ]);

    let approvedDeposits = 0;
    let approvedWithdrawals = 0;
    let approvedStorePayouts = 0;
    let approvedDriverPayouts = 0;
    let completedOrderCommissions = 0;
    let approvedDeliveryCommissions = 0;
    let approvedJawwalCommissions = 0;
    let approvedRefunds = 0;

    for (const row of summaryAgg) {
        const { type, status } = row._id;
        const amt = Number(row.amount || 0);
        if (type === TRANSACTION_TYPE.DEPOSIT && status === TRANSACTION_STATUS.APPROVED) {
            approvedDeposits += amt;
        } else if (type === TRANSACTION_TYPE.WITHDRAWAL && status === TRANSACTION_STATUS.APPROVED) {
            approvedWithdrawals += amt;
        } else if (type === TRANSACTION_TYPE.STORE_PAYOUT && status === TRANSACTION_STATUS.APPROVED) {
            approvedStorePayouts += amt;
        } else if (type === TRANSACTION_TYPE.DRIVER_PAYOUT && status === TRANSACTION_STATUS.APPROVED) {
            approvedDriverPayouts += amt;
        } else if (type === TRANSACTION_TYPE.PLATFORM_COMMISSION && status === TRANSACTION_STATUS.APPROVED) {
            completedOrderCommissions += amt;
        } else if (type === TRANSACTION_TYPE.DELIVERY_PLATFORM_COMMISSION && status === TRANSACTION_STATUS.APPROVED) {
            approvedDeliveryCommissions += amt;
        } else if (type === TRANSACTION_TYPE.JAWAL_PAY_COMMISSION && status === TRANSACTION_STATUS.APPROVED) {
            approvedJawwalCommissions += amt;
        } else if (type === TRANSACTION_TYPE.REFUND && status === TRANSACTION_STATUS.APPROVED) {
            approvedRefunds += amt;
        }
    }

    let pendingDepositsCount = 0;
    let pendingDepositsAmount = 0;
    let pendingWithdrawalsCount = 0;
    let pendingWithdrawalsAmount = 0;
    for (const row of pendingAgg || []) {
        if (row._id === TRANSACTION_TYPE.DEPOSIT) {
            pendingDepositsCount = Number(row.count || 0);
            pendingDepositsAmount = roundMoney(row.amount || 0);
        } else if (row._id === TRANSACTION_TYPE.WITHDRAWAL) {
            pendingWithdrawalsCount = Number(row.count || 0);
            pendingWithdrawalsAmount = roundMoney(row.amount || 0);
        }
    }

    return {
        ...listResult,
        summary: {
            approvedDeposits: roundMoney(approvedDeposits),
            approvedWithdrawals: roundMoney(approvedWithdrawals),
            approvedStorePayouts: roundMoney(approvedStorePayouts),
            approvedDriverPayouts: roundMoney(approvedDriverPayouts),
            completedOrderCommissions: roundMoney(completedOrderCommissions),
            approvedDeliveryCommissions: roundMoney(approvedDeliveryCommissions),
            approvedJawwalCommissions: roundMoney(approvedJawwalCommissions),
            approvedRefunds: roundMoney(approvedRefunds),
        },
        pendingSummary: {
            totalPendingCount: pendingDepositsCount + pendingWithdrawalsCount,
            pendingDepositsCount,
            pendingDepositsAmount,
            pendingWithdrawalsCount,
            pendingWithdrawalsAmount,
            totalPendingAmount: roundMoney(pendingDepositsAmount + pendingWithdrawalsAmount),
        },
    };
}

async function getStoreTransactions(storeId, filters = {}, pagination = {}) {
    const result = await listTransactions(
        {
            ...buildTransactionQuery(filters),
            storeId,
        },
        pagination
    );
    const orderIds = result.transactions
        .filter((transaction) => transaction.type !== TRANSACTION_TYPE.STORE_PAYOUT)
        .map((transaction) => transaction.referenceId)
        .filter((id) => mongoose.isValidObjectId(id));
    const orders = orderIds.length
        ? await Order.find({ _id: { $in: orderIds }, storeId })
            .select('_id orderNumber orderGroupId status subtotal deliveredAt createdAt')
            .lean()
        : [];
    const ordersById = new Map(orders.map((order) => [String(order._id), order]));

    return {
        ...result,
        transactions: result.transactions.map((transaction) => ({
            ...transaction,
            relatedOrder: transaction.type !== TRANSACTION_TYPE.STORE_PAYOUT
                ? ordersById.get(transaction.referenceId) || null
                : null,
        })),
    };
}

async function getStoreFinancialSummary(storeId) {
    const [summary] = await Transaction.aggregate([
        {
            $match: {
                storeId: new mongoose.Types.ObjectId(storeId),
                isDeleted: { $ne: true },
                type: { $in: STORE_TRANSACTION_TYPE_VALUES },
            },
        },
        {
            $group: {
                _id: null,
                completedEarningsBeforeRefunds: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ['$type', TRANSACTION_TYPE.STORE_EARNING] },
                                    {
                                        $in: [
                                            '$status',
                                            [
                                                TRANSACTION_STATUS.APPROVED,
                                                TRANSACTION_STATUS.PARTIALLY_REFUND,
                                                TRANSACTION_STATUS.REFUNDED,
                                            ],
                                        ],
                                    },
                                ],
                            },
                            '$amount',
                            0,
                        ],
                    },
                },
                refundedStoreEarnings: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ['$type', TRANSACTION_TYPE.STORE_EARNING_REFUND] },
                                    { $eq: ['$status', TRANSACTION_STATUS.APPROVED] },
                                ],
                            },
                            '$amount',
                            0,
                        ],
                    },
                },
                grossRefunds: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    {
                                        $in: [
                                            '$type',
                                            [
                                                TRANSACTION_TYPE.STORE_ORDER_REFUND,
                                                TRANSACTION_TYPE.STORE_EARNING_REFUND,
                                            ],
                                        ],
                                    },
                                    { $eq: ['$status', TRANSACTION_STATUS.APPROVED] },
                                ],
                            },
                            { $ifNull: ['$grossEligibleAmount', '$amount'] },
                            0,
                        ],
                    },
                },
                platformCommissionEarnings: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ['$type', TRANSACTION_TYPE.PLATFORM_COMMISSION] },
                                    { $eq: ['$status', TRANSACTION_STATUS.APPROVED] },
                                ],
                            },
                            '$amount',
                            0,
                        ],
                    },
                },
                platformCommissionRefunds: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ['$type', TRANSACTION_TYPE.PLATFORM_COMMISSION_REFUND] },
                                    { $eq: ['$status', TRANSACTION_STATUS.APPROVED] },
                                ],
                            },
                            '$amount',
                            0,
                        ],
                    },
                },
                withdrawnPayouts: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ['$type', TRANSACTION_TYPE.STORE_PAYOUT] },
                                    { $eq: ['$status', TRANSACTION_STATUS.APPROVED] },
                                ],
                            },
                            '$amount',
                            0,
                        ],
                    },
                },
                jawwalPayCommissions: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ['$type', TRANSACTION_TYPE.JAWAL_PAY_COMMISSION] },
                                    { $eq: ['$status', TRANSACTION_STATUS.APPROVED] },
                                ],
                            },
                            '$amount',
                            0,
                        ],
                    },
                },
            },
        },
    ]);

    const completedEarningsBeforeRefunds = roundMoney(
        summary?.completedEarningsBeforeRefunds || 0
    );
    const refundedStoreEarnings = roundMoney(summary?.refundedStoreEarnings || 0);
    const platformCommissionEarnings = roundMoney(
        summary?.platformCommissionEarnings || 0
    );
    const platformCommissionRefunds = roundMoney(
        summary?.platformCommissionRefunds || 0
    );

    return {
        completedEarningsBeforeRefunds,
        completedStoreEarnings: roundMoney(
            completedEarningsBeforeRefunds - refundedStoreEarnings
        ),
        refundedStoreEarnings,
        grossRefunds: roundMoney(summary?.grossRefunds || 0),
        platformCommissionEarnings,
        platformCommissionRefunds,
        netPlatformCommission: roundMoney(
            platformCommissionEarnings - platformCommissionRefunds
        ),
        withdrawnPayouts: roundMoney(summary?.withdrawnPayouts || 0),
        jawwalPayCommissions: roundMoney(summary?.jawwalPayCommissions || 0),
    };
}

async function cancelTransaction({ userId, transactionId, idempotencyKey }) {
    return withWalletIdempotency({
        userId,
        idempotencyKey,
        operation: "transaction_cancel",
        payload: { transactionId: String(transactionId) },
    }, async (session) => {
        const transaction = await Transaction.findOne({
            _id: transactionId,
            userId,
            status: TRANSACTION_STATUS.PENDING,
        }).session(session);
        if (!transaction) throw error("Pending transaction not found", 404);

        if (![TRANSACTION_TYPE.DEPOSIT, TRANSACTION_TYPE.WITHDRAWAL].includes(transaction.type)) {
            throw error("This transaction cannot be cancelled", 409);
        }

        if (transaction.type === TRANSACTION_TYPE.WITHDRAWAL) {
            const { restoreWalletBalance } = require("./walletService");
            await restoreWalletBalance({
                userId,
                withdrawableBalance: transaction.amount,
            }, session);
        }

        return updateTransaction({
            transactionId,
            query: {
                userId,
                type: transaction.type,
                status: TRANSACTION_STATUS.PENDING,
            },
            updates: {
                status: TRANSACTION_STATUS.CANCELLED,
            },
        }, session);
    });
}

const createTransaction = async (transactionData, session = null) => {
    const [transaction] = await Transaction.create(
        [normalizeMoneyFields(transactionData)],
        session ? { session } : {}
    );

    return transaction;
};

const PENDING_USER_REQUEST_TYPES = new Set([
    TRANSACTION_TYPE.DEPOSIT,
    TRANSACTION_TYPE.WITHDRAWAL,
]);

function isPendingTransactionDuplicateError(err) {
    if (!err || err.code !== 11000) return false;
    const pattern = err.keyPattern || {};
    const keyValue = err.keyValue || {};
    return (
        (pattern.userId === 1 && pattern.type === 1) ||
        (keyValue.userId !== undefined && PENDING_USER_REQUEST_TYPES.has(keyValue.type))
    );
}

async function assertNoPendingUserTransaction({ userId, type, message }, session = null) {
    const query = Transaction.findOne({
        userId,
        type,
        status: TRANSACTION_STATUS.PENDING,
    });
    const existing = session ? await query.session(session) : await query;
    if (existing) {
        throw error(message, 409);
    }
}

async function createPendingUserTransaction(transactionData, duplicateMessage, session = null) {
    await assertNoPendingUserTransaction({
        userId: transactionData.userId,
        type: transactionData.type,
        message: duplicateMessage,
    }, session);
    try {
        return await module.exports.createTransaction(transactionData, session);
    } catch (err) {
        if (isPendingTransactionDuplicateError(err)) {
            throw error(duplicateMessage, 409);
        }
        throw err;
    }
}

const updateTransaction = async ({ transactionId, updates, query = {} }, session) => {
    if (
        Object.prototype.hasOwnProperty.call(updates, "amount") ||
        Object.prototype.hasOwnProperty.call(updates, "allocations")
    ) {
        throw error("Transaction amount and allocations are immutable", 400)
    }

    const updatedTransaction = await Transaction.findOneAndUpdate(
        {
            _id: transactionId,
            ...query
        },
        normalizeMoneyFields(updates),
        { session, new: true })

    if (!updatedTransaction)
        throw error("Transaction Not Found", 404)

    return updatedTransaction
}

module.exports = {
    createTransaction,
    assertNoPendingUserTransaction,
    createPendingUserTransaction,
    isPendingTransactionDuplicateError,
    updateTransaction,
    getTransactions,
    getAllTransactions,
    getStoreTransactions,
    getStoreFinancialSummary,
    cancelTransaction
}
