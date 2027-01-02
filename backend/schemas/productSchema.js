const { body, param, query } = require('express-validator');
const { APPROVE_STATUS, APPROVE_STATUS_VALUES, STATUS_VALUES, STORE_TYPE } = require('../constants/enums');
const validateRequest = require('./validateRequest');
const { validateVariantFields } = require('./variantSchema');
const { isMoneyAmount } = require('../utils/wallet');

const validateProductId = [
    param('id')
        .isMongoId()
        .withMessage('Product ID must be a valid Mongo id'),
    validateRequest,
];

const validatePublicProductQuery = [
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
    query('categoryId')
        .optional()
        .isMongoId()
        .withMessage('Category ID must be a valid Mongo id'),
    query('storeId')
        .optional()
        .isMongoId()
        .withMessage('Store ID must be a valid Mongo id'),
    validateRequest,
];

const validateSellerProductQuery = [
    query('sectionId').optional()
        .custom(value => typeof value === 'string' && (value === 'unassigned' || /^[a-f\d]{24}$/i.test(value)))
        .withMessage('Invalid store section'),
    query('excludeSectionId').optional().isString().bail().isMongoId(),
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
    query('search')
        .optional()
        .isString()
        .withMessage('Search must be a string')
        .bail()
        .trim()
        .isLength({ max: 100 })
        .withMessage('Search must be at most 100 characters'),
    query('categoryId')
        .optional()
        .isMongoId()
        .withMessage('Category ID must be a valid Mongo id'),
    query('status')
        .optional()
        .isIn(STATUS_VALUES)
        .withMessage('Product status is invalid'),
    query('approveStatus')
        .optional()
        .isIn(APPROVE_STATUS_VALUES)
        .withMessage('Product approval status is invalid'),
    query('stockStatus')
        .optional()
        .isIn(['in_stock', 'low_stock', 'out_of_stock'])
        .withMessage('Stock status is invalid'),
    query('sortBy')
        .optional()
        .isIn(['createdAt', 'title', 'price', 'stock'])
        .withMessage('Unsupported product sort field'),
    query('sortOrder')
        .optional()
        .isIn(['asc', 'desc'])
        .withMessage('Sort order must be asc or desc'),
    validateRequest,
];

function validateSectionId() {
    return body('sectionId').optional({ nullable: true })
        // Multipart clients use an empty string to unassign. Omission stays undefined.
        .customSanitizer(value => value === '' ? null : value)
        .custom(value => value === null || (typeof value === 'string' && /^[\da-f]{24}$/i.test(value)))
        .withMessage('Section ID must be a valid Mongo id or null');
}

const validateCreateProduct = [
    validateSectionId(),
    body().custom((value, { req }) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Product data must be an object');
        }
        const allowedFields = ['title', 'description', 'categoryId', 'sectionId', 'images', 'price', 'compareAtPrice', 'stock', 'variants'];
        if (req.adminStore && STATUS_VALUES.includes(value.status)) allowedFields.push('status');
        if (Object.keys(value).some((field) => !allowedFields.includes(field))) {
            throw new Error('Product contains unsupported fields');
        }
        if ((!req.files || req.files.length === 0) && !value.images) {
            throw new Error('At least one product image is required');
        }
        return true;
    }),
    body('title')
        .isString()
        .withMessage('Product title must be a string')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('Product title is required')
        .isLength({ max: 160 })
        .withMessage('Product title must be at most 160 characters'),
    body('description')
        .optional()
        .isString()
        .withMessage('Product description must be a string')
        .bail()
        .trim()
        .isLength({ max: 3000 })
        .withMessage('Product description must be at most 3000 characters'),
    body('categoryId')
        .custom((value, { req }) => {
            if (req.store?.storeType === STORE_TYPE.RESTAURANT) {
                if (value !== undefined && value !== null && String(value).trim() !== '') {
                    throw new Error('Category cannot be set for restaurant products');
                }
                return true;
            }
            const effective = value || req.store?.categoryId;
            if (!effective || !/^[0-9a-fA-F]{24}$/.test(String(effective))) {
                throw new Error('A valid product category is required');
            }
            return true;
        }),
    body('images')
        .optional()
        .custom((value) => {
            if (value !== undefined) throw new Error('Product images must be uploaded through the server');
            return true;
        }),
    body('variants')
        .optional()
        .customSanitizer((value) => {
            if (typeof value !== 'string') return value;
            try {
                return JSON.parse(value);
            } catch {
                return value;
            }
        })
        .isArray()
        .withMessage('Variants must be an array'),
    body('variants.*')
        .custom((value) => {
            if (!value || typeof value !== 'object' || Array.isArray(value)) {
                throw new Error('Each variant must be an object');
            }
            const unsupportedFields = Object.keys(value)
                .filter((field) => !['attributes', 'price', 'compareAtPrice', 'stock', 'image', 'imageIndex'].includes(field));
            if (unsupportedFields.length) {
                throw new Error(`Variant contains unsupported fields: ${unsupportedFields.join(', ')}`);
            }
            if (value.image !== undefined) {
                throw new Error('Variant images must be uploaded through the server');
            }
            return true;
        }),
    body('variants.*.imageIndex')
        .optional()
        .custom((index, { req }) => Number.isInteger(index) && index >= 0 && index < (req.files?.length || 0))
        .withMessage('اختر صورة من صور المنتج المرفوعة.'),
    body('variants.*.image')
        .optional()
        .custom(() => {
            throw new Error('Variant images must be uploaded through the server');
        }),
    ...validateVariantFields({
        path: 'variants.*',
        defaultAttributes: false,
        includeRequestValidation: false,
        stockWhen: (req) => req.store?.storeType !== STORE_TYPE.RESTAURANT,
    }),
    body('price')
        .if((_, { req }) => !Array.isArray(req.body.variants) || req.body.variants.length === 0)
        .isFloat({ min: 0.01 })
        .withMessage('Price must be greater than zero')
        .bail()
        .toFloat()
        .custom(isMoneyAmount)
        .withMessage('Price must have at most two decimal places'),
    body('compareAtPrice')
        .optional({ nullable: true })
        .isFloat({ min: 0.01 })
        .withMessage('Compare-at price must be greater than zero')
        .toFloat(),
    body('stock')
        .if((_, { req }) =>
            req.store?.storeType !== STORE_TYPE.RESTAURANT &&
            (!Array.isArray(req.body.variants) || req.body.variants.length === 0)
        )
        .isInt({ min: 0 })
        .withMessage('Stock must be a non-negative whole number')
        .toInt(),
    validateRequest,
];

const validateUpdateProduct = [
    validateSectionId(),
    body()
        .custom((value, { req }) => {
            if (!value || typeof value !== 'object' || Array.isArray(value)) {
                throw new Error('Product data must be an object');
            }
            const editableFields = ['title', 'description', 'categoryId', 'sectionId', 'images', 'existingImages', 'status'];
            const hasUploadedImages = req.files && req.files.length > 0;
            if (!hasUploadedImages && !editableFields.some((field) => value[field] !== undefined)) {
                throw new Error('Provide at least one product field to update');
            }
            if (Object.keys(value).some((field) => !editableFields.includes(field))) {
                throw new Error('Product approval can only be changed through its dedicated route');
            }
            return true;
        }),
    body('status')
        .optional()
        .isIn(STATUS_VALUES)
        .withMessage('Product status is invalid'),
    body('title')
        .optional()
        .isString()
        .withMessage('Product title must be a string')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('Product title cannot be empty')
        .isLength({ max: 160 })
        .withMessage('Product title must be at most 160 characters'),
    body('description')
        .optional()
        .isString()
        .withMessage('Product description must be a string')
        .bail()
        .trim()
        .isLength({ max: 3000 })
        .withMessage('Product description must be at most 3000 characters'),
    body('categoryId')
        .optional({ nullable: true })
        .custom((value, { req }) => {
            if (req.store?.storeType === STORE_TYPE.RESTAURANT) {
                if (value !== undefined && value !== null && String(value).trim() !== '') {
                    throw new Error('Category cannot be set for restaurant products');
                }
                return true;
            }
            if (!value || !/^[0-9a-fA-F]{24}$/.test(String(value))) {
                throw new Error('Category ID must be a valid Mongo id');
            }
            return true;
        }),
    body('images')
        .optional()
        .custom(() => {
            throw new Error('Product images must be uploaded through the server');
        }),
    body('existingImages')
        .optional()
        .customSanitizer((val) => {
            if (typeof val === 'string') {
                try {
                    return JSON.parse(val);
                } catch {
                    return val;
                }
            }
            return val;
        })
        .isArray({ max: 5 })
        .withMessage('Existing images must be an array of at most 5 URLs'),
    body('existingImages.*')
        .optional()
        .isString()
        .withMessage('Existing image URL must be a string')
        .bail()
        .isLength({ max: 2048 })
        .withMessage('Image URL must be at most 2048 characters'),
    validateRequest,
];

const validateProductApproval = [
    body('approveStatus')
        .isIn(APPROVE_STATUS_VALUES)
        .withMessage('Product approval status is invalid'),
    body('reason')
        .if((_, { req }) => req.body && req.body.approveStatus === APPROVE_STATUS.REJECTED)
        .isString()
        .withMessage('Reject reason must be a string')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('Reject reason is required')
        .isLength({ max: 1000 })
        .withMessage('Reject reason must be at most 1000 characters'),
    validateRequest,
];

const validateAdminProductQuery = [
    query('availability').optional().isIn(STATUS_VALUES),
    query('archived').optional().isIn(['true', 'false']),
    query('discounted').optional().isIn(['true', 'false']),
    query('storeType').optional().isIn(['general', 'restaurant']),
    query('sortOrder').optional().isIn(['asc', 'desc']),
    query('compact').optional().isIn(['true', 'false']),
    query('page')
        .optional()
        .isInt({ min: 1, max: 1000000 })
        .withMessage('Page must be a positive integer')
        .toInt(),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 1000 })
        .withMessage('Limit must be between 1 and 1000')
        .toInt(),
    query('search')
        .optional()
        .isString()
        .trim()
        .isLength({ max: 100 }),
    query('approveStatus')
        .optional()
        .isIn(['all', ...APPROVE_STATUS_VALUES]),
    query('storeId')
        .optional()
        .custom((val) => val === 'all' || /^[0-9a-fA-F]{24}$/.test(String(val)))
        .withMessage('Store ID must be a valid Mongo id'),
    query('categoryId')
        .optional()
        .custom((val) => val === 'all' || /^[0-9a-fA-F]{24}$/.test(String(val)))
        .withMessage('Category ID must be a valid Mongo id'),
    query('stockStatus')
        .optional()
        .isIn(['all', 'out_of_stock']),
    query('isFeatured')
        .optional()
        .isIn(['all', 'true', 'false']),
    validateRequest,
];

const validateProductFeatured = [
    body('isFeatured')
        .isBoolean()
        .withMessage('isFeatured must be a boolean')
        .toBoolean(),
    validateRequest,
];

const validateHeroSliderUpdate = [
    body('items')
        .isArray({ max: 5 })
        .withMessage('Slider items must be an array of at most 5 products'),
    body('items.*.productId')
        .isMongoId()
        .withMessage('Each slider item must reference a valid product ID'),
    body('items.*.badge')
        .optional({ nullable: true })
        .isString()
        .withMessage('Badge must be a string')
        .bail()
        .trim()
        .isLength({ max: 60 })
        .withMessage('Badge must be at most 60 characters'),
    validateRequest,
];

module.exports = {
    validateProductId,
    validatePublicProductQuery,
    validateSellerProductQuery,
    validateAdminProductQuery,
    validateCreateProduct,
    validateUpdateProduct,
    validateProductApproval,
    validateProductFeatured,
    validateHeroSliderUpdate,
};
