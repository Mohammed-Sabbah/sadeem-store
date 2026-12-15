const mongoose = require("mongoose")
const {
    TRANSACTION_STATUS,
    TRANSACTION_TYPE,
    STORE_TRANSACTION_TYPE_VALUES,
} = require("../constants/enums")
const Transaction = require("../models/Transaction.model")
const Order = require("../models/order.model")
const error = require("../utils/error")
const { roundMoney } = require("../utils/wallet")
const { withWalletIdempotency } = require("./walletIdempotency")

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

    ['type', 'status', 'balanceType', 'userId'].forEach((field) => {
        if (filters[field]) query[field] = filters[field];
    });

    if (filters.createdFrom || filters.createdTo) {
        query.createdAt = {};
        if (filters.createdFrom) {
            const start = new Date(filters.createdFrom);
            if (/^\d{4}-\d{2}-\d{2}$/.test(filters.createdFrom)) {
                start.setUTCHours(0, 0, 0, 0);
            }
            query.createdAt.$gte = start;
        }
        if (filters.createdTo) {
            const end = new Date(filters.createdTo);
            if (/^\d{4}-\d{2}-\d{2}$/.test(filters.createdTo)) {
                end.setUTCHours(23, 59, 59, 999);
            }
            query.createdAt.$lte = end;
        }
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
        transactionsQuery = transactionsQuery.populate('userId', 'name phoneNumber');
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
    return listTransactions(buildTransactionQuery({ ...filters, userId }), pagination);
}

async function getAllTransactions(filters = {}, pagination = {}) {
    return listTransactions(buildTransactionQuery(filters), pagination, true);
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
                                                TRANSACTION_STATUS.COMPLETED,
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
                                    { $eq: ['$status', TRANSACTION_STATUS.COMPLETED] },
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
    updateTransaction,
    getTransactions,
    getAllTransactions,
    getStoreTransactions,
    getStoreFinancialSummary,
    cancelTransaction
}
