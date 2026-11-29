const { body, param, query } = require('express-validator');
const validateRequest = require('./validateRequest');
const { isMoneyAmount } = require('../utils/wallet');
const {
    DELIVERY_LEG_TYPE,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_STATUS_VALUES,
} = require('../constants/enums');

const validateCreateDeliveryTask = [
    body().custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Delivery task data must be an object');
        }

        if (Object.keys(value).some((field) => !['orderIds', 'driverId'].includes(field))) {
            throw new Error('Delivery task contains unsupported fields');
        }

        return true;
    }),
    body('orderIds')
        .exists()
        .withMessage('At least one Order ID is required')
        .bail()
        .isArray({ min: 1 })
        .withMessage('orderIds must contain at least one Order ID')
        .bail()
        .custom((orderIds) => {
            const ids = orderIds.map((id) => String(id).toLowerCase());
            return new Set(ids).size === ids.length;
        })
        .withMessage('Duplicate Order IDs are not allowed'),
    body('orderIds.*')
        .isMongoId()
        .withMessage('Each Order ID must be a valid Mongo ID'),
    body('driverId')
        .isMongoId()
        .withMessage('driverId is required and must be a valid Mongo ID'),
    validateRequest,
];

const validateCompleteDeliveryTask = [
    body().custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Task completion data must be an object');
        }
        if (Object.keys(value).some((field) => field !== 'items')) {
            throw new Error('Task completion contains unsupported fields');
        }
        return true;
    }),
    body('items')
        .exists()
        .withMessage('At least one Order outcome is required')
        .bail()
        .isArray({ min: 1 })
        .withMessage('items must be a non-empty array')
        .bail()
        .custom((items) => {
            const orderIds = items.map((item) => String(item?.orderId).toLowerCase());
            return new Set(orderIds).size === orderIds.length;
        })
        .withMessage('Duplicate Order IDs are not allowed'),
    body('items.*')
        .custom((item) =>
            item !== null &&
            typeof item === 'object' &&
            !Array.isArray(item) &&
            Object.keys(item).every((field) =>
                ['orderId', 'outcome'].includes(field)
            )
        )
        .withMessage('Each outcome may contain only orderId and outcome'),
    body('items.*.orderId')
        .isMongoId()
        .withMessage('Each orderId must be a valid Mongo ID'),
    body('items.*.outcome')
        .isIn([DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED, DELIVERY_TASK_ITEM_OUTCOME.CANCELLED])
        .withMessage('Outcome must be succeeded or cancelled'),
    validateRequest,
];

const validateCancelUnavailableOrderItem = [
    param('id').isMongoId().withMessage('Delivery task ID must be a valid Mongo ID'),
    param('orderId').isMongoId().withMessage('Order ID must be a valid Mongo ID'),
    param('variantId').isMongoId().withMessage('Variant ID must be a valid Mongo ID'),
    body().custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value) ||
            Object.keys(value).some((field) => field !== 'cancellationReason')) {
            throw new Error('Cancellation data must contain only cancellationReason');
        }
        return true;
    }),
    body('cancellationReason')
        .isString()
        .withMessage('cancellationReason is required')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('cancellationReason is required')
        .bail()
        .isLength({ max: 500 })
        .withMessage('cancellationReason must be at most 500 characters')
        .bail()
        .custom((reason) =>
            /(unavailable|not available|out of stock|غير متوفر|غير متاحة|نفد)/i.test(reason)
        )
        .withMessage('Reason must indicate that the item is unavailable at the store'),
    validateRequest,
];

const validateListDeliveryTasks = [
    query().custom((value) => {
        const allowed = ['status', 'type', 'driverId', 'page', 'limit'];
        if (Object.keys(value).some((field) => !allowed.includes(field))) {
            throw new Error('Unsupported delivery task filter');
        }
        return true;
    }),
    query('status')
        .optional()
        .isIn(DELIVERY_TASK_STATUS_VALUES)
        .withMessage('Invalid delivery task status'),
    query('type')
        .optional()
        .isIn(Object.values(DELIVERY_LEG_TYPE))
        .withMessage('Invalid delivery task type'),
    query('driverId')
        .optional()
        .isMongoId()
        .withMessage('driverId must be a valid Mongo ID'),
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('page must be a positive integer')
        .toInt(),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('limit must be between 1 and 100')
        .toInt(),
    validateRequest,
];

const validateDeliveryTaskId = [
    param("id")
        .isMongoId()
        .withMessage("Delivery task ID must be a valid Mongo ID"),
    validateRequest,
];

const validateDriverId = [
    param("id")
        .isMongoId()
        .withMessage("Driver ID must be a valid Mongo ID"),
    validateRequest,
];

const validateCreateDriverPayout = [
    param("id")
        .isMongoId()
        .withMessage("Driver ID must be a valid Mongo ID"),
    body().custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Payout data must be an object');
        }
        if (Object.keys(value).some((field) => field !== 'amount')) {
            throw new Error('Payout contains unsupported fields');
        }
        return true;
    }),
    body('amount')
        .exists()
        .withMessage('Payout amount is required')
        .bail()
        .isFloat({ min: 0.01, max: 100000000 })
        .withMessage('Payout amount must be a valid positive amount')
        .bail()
        .toFloat()
        .custom(isMoneyAmount)
        .withMessage('Payout amount must have at most two decimal places'),
    validateRequest,
];

module.exports = {
    validateDeliveryTaskId,
    validateCreateDeliveryTask,
    validateCompleteDeliveryTask,
    validateCancelUnavailableOrderItem,
    validateListDeliveryTasks,
    validateDriverId,
    validateCreateDriverPayout,
};
