const { body, param, query } = require('express-validator');
const validateRequest = require('./validateRequest');
const { isMoneyAmount } = require('../utils/wallet');
const {
    DELIVERY_LEG_TYPE,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_STATUS_VALUES,
} = require('../constants/enums');
const { DELIVERY_EARNINGS_STAGE_KEYS } = require('../constants/delivery-earnings');

function validateBodyFields(allowedFields, label) {
    return body().custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error(`${label} data must be an object`);
        }
        if (Object.keys(value).some((field) => !allowedFields.includes(field))) {
            throw new Error(`${label} contains unsupported fields`);
        }
        return true;
    });
}

function validateEmptyBody(label) {
    return body().custom((value) => {
        if (value !== undefined && (
            value === null ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            Object.keys(value).length !== 0
        )) {
            throw new Error(`${label} does not accept request fields`);
        }
        return true;
    });
}

const validateUpdateDeliveryEarningsConfig = [
    param('deliveryType')
        .isIn(Object.keys(DELIVERY_EARNINGS_STAGE_KEYS))
        .withMessage('Invalid delivery type'),
    body().custom((value, { req }) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Earnings percentages must be an object');
        }

        const stageKeys = DELIVERY_EARNINGS_STAGE_KEYS[req.params.deliveryType];
        if (!stageKeys) {
            throw new Error('Invalid delivery type');
        }

        const requiredStages = Object.keys(stageKeys);
        const providedStages = Object.keys(value);
        if (
            providedStages.length !== requiredStages.length ||
            requiredStages.some((stage) =>
                !Object.prototype.hasOwnProperty.call(value, stage)
            ) ||
            providedStages.some((stage) => !requiredStages.includes(stage))
        ) {
            throw new Error('Provide exactly the stages applicable to this delivery type');
        }

        const percentages = requiredStages.map((stage) => value[stage]);
        if (percentages.some((percentage) =>
            typeof percentage !== 'number' ||
            !Number.isFinite(percentage) ||
            percentage < 0 ||
            percentage > 100
        )) {
            throw new Error('Each stage percentage must be a number between 0 and 100');
        }

        const total = percentages.reduce((sum, percentage) => sum + percentage, 0);
        if (Math.abs(total - 100) > 1e-9) {
            throw new Error('Stage percentages must add up to exactly 100');
        }

        return true;
    }),
    validateRequest,
];

const validateCreateDeliveryTask = [
    validateBodyFields(['orderIds', 'driverId'], 'Delivery task'),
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
        .optional({ values: 'null' })
        .isMongoId()
        .withMessage('driverId must be a valid Mongo ID'),
    validateRequest,
];

const validateAssignDeliveryTask = [
    validateBodyFields(['driverId'], 'Assignment'),
    body('driverId')
        .isMongoId()
        .withMessage('driverId must be a valid Mongo ID'),
    validateRequest,
];

const validateCompleteDeliveryTask = [
    validateBodyFields(
        ['items', 'verificationCode', 'orderGroupId'],
        'Task completion'
    ),
    body('items')
        .optional()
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
                ['orderId', 'outcome', 'failureReason', 'failureNote'].includes(field)
            )
        )
        .withMessage('Each outcome may contain only orderId, outcome, failureReason, and failureNote'),
    body('items.*.orderId')
        .isMongoId()
        .withMessage('Each orderId must be a valid Mongo ID'),
    body('items.*.outcome')
        .isIn([
            DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
            DELIVERY_TASK_ITEM_OUTCOME.FAILED,
        ])
        .withMessage('Outcome must be succeeded or failed'),
    body('items.*.failureReason')
        .optional({ values: 'null' })
        .isIn(['customer_no_answer', 'wrong_address', 'customer_refused', 'other'])
        .withMessage('Invalid failureReason'),
    body('items.*.failureNote')
        .optional({ values: 'null' })
        .isString()
        .trim()
        .isLength({ max: 300 })
        .withMessage('failureNote must be at most 300 characters'),
    body('verificationCode')
        .optional()
        .matches(/^\d{6}$/)
        .withMessage('verificationCode must contain exactly six digits'),
    body('orderGroupId')
        .optional()
        .isMongoId()
        .withMessage('orderGroupId must be a valid Mongo ID'),
    validateRequest,
];

const validateRetryFailedDeliveryTask = [
    validateEmptyBody('Task retry'),
    validateRequest,
];

const validateCancelUnavailableOrderItem = [
    param('orderId').isMongoId().withMessage('Order ID must be a valid Mongo ID'),
    param('variantId').isMongoId().withMessage('Variant ID must be a valid Mongo ID'),
    validateBodyFields(['cancellationReason'], 'Cancellation'),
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

const validateConfirmOrderPickup = [
    param('orderId').isMongoId().withMessage('Order ID must be a valid Mongo ID'),
    validateEmptyBody('Pickup confirmation'),
    validateRequest,
];

const validateListDeliveryTasks = [
    query().custom((value) => {
        const allowed = ['status', 'type', 'driverId', 'search', 'page', 'limit'];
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
    validateBodyFields(['amount'], 'Payout'),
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
    validateUpdateDeliveryEarningsConfig,
    validateDeliveryTaskId,
    validateCreateDeliveryTask,
    validateAssignDeliveryTask,
    validateCompleteDeliveryTask,
    validateCancelUnavailableOrderItem,
    validateRetryFailedDeliveryTask,
    validateConfirmOrderPickup,
    validateListDeliveryTasks,
    validateDriverId,
    validateCreateDriverPayout,
};
