const Transaction = require("../models/Transaction.model");
const transactionService = require("../services/transaction.service")
const { success, error } = require("../utils/responses")
const { ROLE, INFLUENCER_TRANSACTION_TYPES } = require("../constants/enums")

async function getTransactions(req, res, next) {
    try {
        const result = await transactionService.getTransactions(req.user._id, req.query, {
            offset: Number(req.query.offset || 0),
            limit: Number(req.query.limit || 20),
        });

        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

async function getMyStoreTransactions(req, res, next) {
    try {
        const result = await transactionService.getStoreTransactions(
            req.store._id,
            req.query,
            {
                page: Number(req.query.page || 1),
                limit: Number(req.query.limit || 20),
                sortOrder: req.query.sortOrder || 'desc',
            }
        );
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

async function getTransaction(req, res, next) {
    try {
        const query = {
            _id: req.params.id,
            isDeleted: { $ne: true },
        };
        if (req.user.role !== ROLE.ADMIN) {
            query.userId = req.user._id;
            query.type = { $nin: INFLUENCER_TRANSACTION_TYPES };
        }

        const transaction = await Transaction.findOne(query)
            .populate('userId', 'name phoneNumber')
            .lean();
        if (!transaction) {
            return error(res, 404, 'Transaction not found');
        }
        return success(res, 200, { transaction });
    } catch (err) {
        return next(err);
    }
}

async function listTransactions(req, res, next) {
    try {
        const result = await transactionService.getAllTransactions(req.query, {
            offset: Number(req.query.offset || 0),
            limit: Number(req.query.limit || 20),
        });
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

async function cancelTransaction(req, res, next) {
    try {
        const transaction = await transactionService.cancelTransaction({
            userId: req.user._id,
            transactionId: req.params.id,
            idempotencyKey: req.get('Idempotency-Key'),
        });

        return success(res, 200, {
            message: 'تم إلغاء المعاملة.',
            transaction,
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getTransactions,
    getMyStoreTransactions,
    getTransaction,
    listTransactions,
    cancelTransaction
}