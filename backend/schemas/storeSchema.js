const { body, param, query } = require('express-validator');
const {
    APPROVE_STATUS_VALUES,
    STATUS_VALUES,
    STORE_TYPE,
    STORE_TYPE_VALUES,
    TRANSFER_PROVIDER_VALUES,
} = require('../constants/enums');
const { isValidTimeFormat } = require('../utils/storeHours');
const validateRequest = require('./validateRequest');
const {
    createAddressesValidator,
    propagateAddressRegionQueryError,
} = require('./addressValidator');

function storeAddressValidators(path, optional = false) {
    return [
        ...createAddressesValidator(path, 'object', { optional, requireActiveRegion: true }),
        // Match GAZA_BOUNDS in frontend/shared/lib/geolocation.ts after coordinate normalization.
        body(`${path}.coordinates`)
            .optional()
            .custom(point => Number.isFinite(point?.lat) && Number.isFinite(point?.lng) &&
                point.lat >= 31.18 && point.lat <= 31.62 &&
                point.lng >= 34.15 && point.lng <= 34.60)
            .withMessage('حدد نقطة استلام صالحة ضمن نطاق غزة على الخريطة.'),
        propagateAddressRegionQueryError,
    ];
}

const validateSellerStore = [
    body('store.name')
        .trim()
        .notEmpty()
        .withMessage('Store name is required')
        .isLength({ min: 2, max: 150 })
        .withMessage('Store name must be between 2 and 150 characters'),

    body('store.logo')
        .optional()
        .isString()
        .withMessage('Store logo must be a string')
        .trim(),
    body('store.description')
        .optional()
        .isString()
        .withMessage('Store description must be a string')
        .trim(),
    body('store.phoneNumber')
        .optional()
        .trim()
        .matches(/^\+?[0-9\s()-]{8,20}$/)
        .withMessage('Store phone number is invalid'),
    body('store.storeType')
        .optional()
        .isIn(STORE_TYPE_VALUES)
        .withMessage(`Store type must be one of: ${STORE_TYPE_VALUES.join(', ')}`),
    body('store.categoryId')
        .optional({ nullable: true })
        .isMongoId()
        .withMessage('Store category ID must be a valid Mongo id'),
    body('store.openingTime')
        .if((_, { req }) => req.body?.store?.storeType === STORE_TYPE.RESTAURANT)
        .isString()
        .withMessage('Opening time is required for restaurants')
        .bail()
        .trim()
        .custom(isValidTimeFormat)
        .withMessage('Opening time must be in HH:mm 24-hour format'),
    body('store.closingTime')
        .if((_, { req }) => req.body?.store?.storeType === STORE_TYPE.RESTAURANT)
        .isString()
        .withMessage('Closing time is required for restaurants')
        .bail()
        .trim()
        .custom(isValidTimeFormat)
        .withMessage('Closing time must be in HH:mm 24-hour format'),
    body('store').custom((store) => {
        if (!store || typeof store !== 'object') return true;
        const storeType = store.storeType || STORE_TYPE.GENERAL;
        if (storeType === STORE_TYPE.RESTAURANT) {
            if (store.categoryId !== undefined && store.categoryId !== null && String(store.categoryId).trim() !== '') {
                throw new Error('Store category cannot be set for restaurant stores');
            }
            if (isValidTimeFormat(store.openingTime) && isValidTimeFormat(store.closingTime) &&
                store.openingTime.trim() === store.closingTime.trim()) {
                throw new Error('Opening time and closing time cannot be identical');
            }
        } else if (store.openingTime !== undefined && store.openingTime !== null && store.openingTime !== '' ||
            store.closingTime !== undefined && store.closingTime !== null && store.closingTime !== '') {
            throw new Error('Working hours are only supported for restaurant stores');
        }
        return true;
    }),
    ...storeAddressValidators('store.address'),
    body('store').customSanitizer((store, { req }) => {
        const storeInput = store || {};
        const storeFields = { ...storeInput };
        delete storeFields.categoryIdIsObjectId;
        const userInput = req.body.user || {};
        const address = storeInput.address || {};
        const storeType = storeInput.storeType || STORE_TYPE.GENERAL;
        const isRestaurant = storeType === STORE_TYPE.RESTAURANT;

        return {
            ...storeFields,
            storeType,
            categoryId: isRestaurant ? null : (storeInput.categoryId || null),
            openingTime: isRestaurant ? String(storeInput.openingTime || '').trim() : null,
            closingTime: isRestaurant ? String(storeInput.closingTime || '').trim() : null,
            address: {
                ...address,
                isDefault: address.isDefault ?? false,
            },
            logo: storeInput.logo || '',
            description: storeInput.description || '',
            phoneNumber: storeInput.phoneNumber || userInput.phoneNumber,
        };
    }),
    validateRequest,
];

const validateStoreId = [
    param('id')
        .isMongoId()
        .withMessage('Invalid store ID'),
    validateRequest,
];

function adminStoreTextQuery(field, maxLength = 100) {
    return query(field)
        .optional()
        .isString()
        .withMessage(`${field} must be a string`)
        .bail()
        .trim()
        .isLength({ max: maxLength })
        .withMessage(`${field} must be at most ${maxLength} characters`);
}

const validateAdminStoresQuery = [
    adminStoreTextQuery('search'),
    adminStoreTextQuery('name'),
    adminStoreTextQuery('description'),
    adminStoreTextQuery('address'),
    adminStoreTextQuery('ownerName'),

    adminStoreTextQuery('ownerPhone', 20),
    query('region')
        .optional()
        .isString()
        .withMessage('Region must be a string')
        .bail()
        .trim()
        .matches(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/)
        .withMessage('Region ID is invalid'),
    query('city')
        .optional()
        .isString()
        .withMessage('City must be a string')
        .bail()
        .trim()
        .matches(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/)
        .withMessage('City ID is invalid'),
    query('status')
        .optional()
        .isIn(STATUS_VALUES)
        .withMessage('Store status is invalid'),
    query('approveStatus')
        .optional()
        .isIn(APPROVE_STATUS_VALUES)
        .withMessage('Store approval status is invalid'),
    query('storeType')
        .optional()
        .isIn(STORE_TYPE_VALUES)
        .withMessage('Store type is invalid'),
    query('createdFrom')
        .optional()
        .isISO8601()
        .withMessage('Creation start date must be a valid ISO 8601 date'),
    query('createdTo')
        .optional()
        .isISO8601()
        .withMessage('Creation end date must be a valid ISO 8601 date'),
    ...[
        'minAvailableBalance',
        'maxAvailableBalance',
        'minPendingBalance',
        'maxPendingBalance',
    ].map((field) => query(field)
        .optional()
        .isFloat({ min: 0 })
        .withMessage(`${field} must be a non-negative number`)
        .toFloat()),
    query().custom((_, { req }) => {
        if (req.query.createdFrom && req.query.createdTo) {
            const createdTo = new Date(req.query.createdTo);
            if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.createdTo)) {
                createdTo.setUTCDate(createdTo.getUTCDate() + 1);
            }
            if (new Date(req.query.createdFrom) >= createdTo) {
                throw new Error('Creation start date must be on or before end date');
            }
        }

        const balanceRanges = [
            ['minAvailableBalance', 'maxAvailableBalance'],
            ['minPendingBalance', 'maxPendingBalance'],
        ];
        for (const [minimumField, maximumField] of balanceRanges) {
            if (req.query[minimumField] !== undefined &&
                req.query[maximumField] !== undefined &&
                req.query[minimumField] > req.query[maximumField]) {
                throw new Error(`${minimumField} must be less than or equal to ${maximumField}`);
            }
        }
        return true;
    }),
    validateRequest,
];

const validateUpdateMyStore = [
    body().custom((value) => {
        const allowedFields = [
            'name',
            'logo',
            'description',
            'address',
            'openingTime',
            'closingTime',
            'isTemporarilyPaused',
        ];
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Store data must be an object');
        }
        if (Object.keys(value).some((field) => !allowedFields.includes(field))) {
            throw new Error('Store contains unsupported fields');
        }
        if (Object.keys(value).length === 0) {
            throw new Error('Provide at least one store field to update');
        }
        if (value.openingTime !== undefined && value.closingTime !== undefined &&
            typeof value.openingTime === 'string' && typeof value.closingTime === 'string' &&
            value.openingTime.trim() === value.closingTime.trim()) {
            throw new Error('Opening time and closing time cannot be identical');
        }
        return true;
    }),
    body('name')
        .optional()
        .isString()
        .withMessage('Store name must be a string')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('Store name cannot be empty')
        .isLength({ min: 2, max: 150 })
        .withMessage('Store name must be between 2 and 150 characters'),
    body('logo')
        .optional()
        .isString()
        .withMessage('Store logo must be a string')
        .bail()
        .trim()
        .isLength({ max: 2048 })
        .withMessage('Store logo must be at most 2048 characters'),
    body('description')
        .optional()
        .isString()
        .withMessage('Store description must be a string')
        .bail()
        .trim()
        .isLength({ max: 3000 })
        .withMessage('Store description must be at most 3000 characters'),
    body('openingTime')
        .optional()
        .isString()
        .withMessage('Opening time must be a string')
        .bail()
        .trim()
        .custom(isValidTimeFormat)
        .withMessage('Opening time must be in HH:mm 24-hour format'),
    body('closingTime')
        .optional()
        .isString()
        .withMessage('Closing time must be a string')
        .bail()
        .trim()
        .custom(isValidTimeFormat)
        .withMessage('Closing time must be in HH:mm 24-hour format'),
    body('isTemporarilyPaused')
        .optional()
        .isBoolean({ strict: true })
        .withMessage('isTemporarilyPaused must be a boolean'),
    body('address').optional().custom((address) => {
        const allowedFields = ['region', 'city', 'detailedAddress', 'coordinates', 'isDefault'];
        if (!address || typeof address !== 'object' || Array.isArray(address) ||
            Object.keys(address).some((field) => !allowedFields.includes(field))) {
            throw new Error('Store address contains unsupported fields');
        }
        if (address.coordinates && (
            typeof address.coordinates !== 'object' ||
            Array.isArray(address.coordinates) ||
            Object.keys(address.coordinates).some((field) => !['lat', 'lng'].includes(field))
        )) {
            throw new Error('Store address coordinates contain unsupported fields');
        }
        return true;
    }),
    ...storeAddressValidators('address', true),
    validateRequest,
];

const validateSellerAnalyticsQuery = [
    query('period')
        .optional()
        .isIn(['today', 'last7Days', 'last30Days', 'thisMonth', 'custom'])
        .withMessage('Unsupported analytics period'),
    query('startDate')
        .optional()
        .isISO8601()
        .withMessage('Start date must be a valid ISO 8601 date'),
    query('endDate')
        .optional()
        .isISO8601()
        .withMessage('End date must be a valid ISO 8601 date')
        .bail()
        .custom((value, { req }) => !req.query.startDate ||
            new Date(value) >= new Date(req.query.startDate))
        .withMessage('End date must be on or after start date'),
    query().custom((_, { req }) => {
        const hasDateRange = req.query.startDate !== undefined || req.query.endDate !== undefined;
        if (req.query.period === 'custom' &&
            (!req.query.startDate || !req.query.endDate)) {
            throw new Error('Custom period requires startDate and endDate');
        }
        if (hasDateRange && req.query.period !== 'custom') {
            throw new Error('startDate and endDate require period=custom');
        }
        if (req.query.startDate && req.query.endDate &&
            new Date(req.query.endDate).getTime() - new Date(req.query.startDate).getTime() >
                366 * 24 * 60 * 60 * 1000) {
            throw new Error('Custom analytics period cannot exceed 366 days');
        }
        return true;
    }),
    query('groupBy')
        .optional()
        .isIn(['day', 'week', 'month'])
        .withMessage('groupBy must be day, week, or month'),
    validateRequest,
];

const validateCreateStorePayout = [
    param('id')
        .isMongoId()
        .withMessage('Invalid store ID'),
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
        .custom((value) => Number.isFinite(Number(value)) &&
            Math.round(Number(value) * 100) === Number(value) * 100)
        .withMessage('Payout amount must have at most two decimal places')
        .toFloat(),
    validateRequest,
];

const validatePayoutAccounts = [
    body('storeId').isMongoId(),
    body('revision').custom(value => Number.isSafeInteger(value) && value >= 0),
    body('accounts').isArray().bail().custom(accounts => {
        const keys = new Set();
        for (const account of accounts) {
            if (!account || !TRANSFER_PROVIDER_VALUES.includes(account.transferProvider) ||
                typeof account.accountName !== 'string' || !account.accountName.trim() ||
                typeof account.accountNumber !== 'string' || !account.accountNumber.trim() ||
                account.accountName.length > 100 || account.accountNumber.length > 50) {
                throw new Error('Invalid payout account');
            }
            const key = account.transferProvider + ':' + account.accountNumber.replace(/\s/g, '').toUpperCase();
            if (keys.has(key)) throw new Error('Duplicate payout account');
            keys.add(key);
        }
        return true;
    }),
    validateRequest,
];

module.exports = {
    validatePayoutAccounts,
    validateSellerStore,
    validateStoreId,
    validateAdminStoresQuery,
    validateUpdateMyStore,
    validateSellerAnalyticsQuery,
    validateCreateStorePayout,
};
