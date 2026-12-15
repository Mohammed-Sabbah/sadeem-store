const { header, param, query } = require('express-validator');
const validateRequest = require('./validateRequest');
const {
    BALANCE_TYPE_VALUES,
    TRANSACTION_STATUS_VALUES,
    TRANSACTION_TYPE_VALUES,
    STORE_TRANSACTION_TYPE_VALUES,
} = require('../constants/enums');

const validateIdempotencyKey = [
    header('Idempotency-Key')
        .isString()
        .withMessage('Idempotency-Key header is required')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('Idempotency-Key header is required')
        .bail()
        .isLength({ min: 8, max: 128 })
        .withMessage('Idempotency-Key must be between 8 and 128 characters'),
    validateRequest,
];

const validateHistory = [
    query('offset')
        .optional()
        .isInt({ min: 0, max: 1000000 })
        .withMessage('Offset must be a non-negative integer'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),
    query('type')
        .optional()
        .custom((value) => {
            const types = String(value)
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean);
            if (types.length === 0 || types.some((item) => !TRANSACTION_TYPE_VALUES.includes(item))) {
                throw new Error('Unsupported transaction type');
            }
            return true;
        }),
    query('status')
        .optional()
        .isIn(TRANSACTION_STATUS_VALUES)
        .withMessage('Unsupported transaction status'),
    query('balanceType')
        .optional()
        .isIn(BALANCE_TYPE_VALUES)
        .withMessage('Unsupported balance type'),
    validateRequest,
];

const validateTransactionFilters = [
    query('offset')
        .optional()
        .isInt({ min: 0, max: 1000000 })
        .withMessage('Offset must be a non-negative integer'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),
    query('type')
        .optional()
        .custom((value) => {
            const types = String(value)
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean);
            if (types.length === 0 || types.some((item) => !TRANSACTION_TYPE_VALUES.includes(item))) {
                throw new Error('Unsupported transaction type');
            }
            return true;
        }),
    query('status')
        .optional()
        .isIn(TRANSACTION_STATUS_VALUES)
        .withMessage('Unsupported transaction status'),
    query('balanceType')
        .optional()
        .isIn(BALANCE_TYPE_VALUES)
        .withMessage('Unsupported balance type'),
    query('createdFrom')
        .optional()
        .isISO8601()
        .withMessage('Created from must be a valid date'),
    query('createdTo')
        .optional()
        .isISO8601()
        .withMessage('Created to must be a valid date')
        .bail()
        .custom((value, { req }) => !req.query.createdFrom || new Date(value) >= new Date(req.query.createdFrom))
        .withMessage('Created to must be on or after created from'),
    query('userId')
        .optional()
        .isMongoId()
        .withMessage('Invalid user id'),
    query('walletId')
        .optional()
        .isMongoId()
        .withMessage('Invalid wallet id'),
    query('search')
        .optional()
        .isString()
        .withMessage('Search must be a string')
        .bail()
        .trim()
        .isLength({ max: 100 })
        .withMessage('Search is too long'),
    validateRequest,
];

const validateStoreTransactionHistory = [
    query('page')
        .optional()
        .isInt({ min: 1, max: 1000000 })
        .withMessage('Page must be a positive integer')
        .toInt(),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100')
        .toInt(),
    query('type')
        .optional()
        .isIn(STORE_TRANSACTION_TYPE_VALUES)
        .withMessage('Unsupported store transaction type'),
    query('status')
        .optional()
        .isIn(TRANSACTION_STATUS_VALUES)
        .withMessage('Unsupported transaction status'),
    query('createdFrom')
        .optional()
        .isISO8601()
        .withMessage('Created from must be a valid date'),
    query('createdTo')
        .optional()
        .isISO8601()
        .withMessage('Created to must be a valid date')
        .bail()
        .custom((value, { req }) => !req.query.createdFrom ||
            new Date(value) >= new Date(req.query.createdFrom))
        .withMessage('Created to must be on or after created from'),
    query('sortOrder')
        .optional()
        .isIn(['asc', 'desc'])
        .withMessage('Sort order must be asc or desc'),
    validateRequest,
];

const validateTransactionId = [
    param('id')
        .isMongoId()
        .withMessage('Invalid transaction id'),
    validateRequest,
];

module.exports = {
    validateIdempotencyKey,
    validateHistory,
    validateTransactionFilters,
    validateStoreTransactionHistory,
    validateTransactionId,
};
