const { body, param, query } = require('express-validator');
const validateRequest = require('./validateRequest');

const productIdParam = () => param('productId')
    .isMongoId()
    .withMessage('Product ID must be a valid Mongo id');

const validateReviewProductQuery = [
    productIdParam(),
    ...validatePagination(),
    validateRequest,
];

const validateReviewId = [
    param('reviewId')
        .isMongoId()
        .withMessage('Review ID must be a valid Mongo id'),
    validateRequest,
];

const validateCreateReview = [
    body().custom((value) => {
        const allowedFields = ['productId', 'orderId', 'rating', 'comment'];
        if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            Object.keys(value).some((field) => !allowedFields.includes(field))
        ) {
            throw new Error('Review contains unsupported fields');
        }
        return true;
    }),
    body('productId')
        .isMongoId()
        .withMessage('Product ID must be a valid Mongo id'),
    body('orderId')
        .isMongoId()
        .withMessage('Order ID must be a valid Mongo id'),
    body('rating')
        .isInt({ min: 1, max: 5 })
        .withMessage('Rating must be a whole number between 1 and 5')
        .toInt(),
    body('comment')
        .optional()
        .isString()
        .withMessage('Comment must be a string')
        .bail()
        .trim()
        .isLength({ max: 1000 })
        .withMessage('Comment must be at most 1000 characters'),
    validateRequest,
];

const validateUpdateReview = [
    body().custom((value) => {
        const allowedFields = ['rating', 'comment'];
        if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            Object.keys(value).length === 0 ||
            Object.keys(value).some((field) => !allowedFields.includes(field))
        ) {
            throw new Error('Review update must contain rating or comment only');
        }
        return true;
    }),
    body('rating')
        .optional()
        .isInt({ min: 1, max: 5 })
        .withMessage('Rating must be a whole number between 1 and 5')
        .toInt(),
    body('comment')
        .optional()
        .isString()
        .withMessage('Comment must be a string')
        .bail()
        .trim()
        .isLength({ max: 1000 })
        .withMessage('Comment must be at most 1000 characters'),
    validateRequest,
];

const validateReviewListQuery = [
    ...validatePagination(),
    validateRequest,
];

function validatePagination() {
    return [
        query('page')
            .optional()
            .isInt({ min: 1, max: 1000000 })
            .withMessage('Page must be a positive integer')
            .toInt(),
        query('limit')
            .optional()
            .isInt({ min: 1, max: 50 })
            .withMessage('Limit must be between 1 and 50')
            .toInt(),
    ];
}

module.exports = {
    validateReviewProductQuery,
    validateReviewProductId: [productIdParam(), validateRequest],
    validateReviewId,
    validateCreateReview,
    validateUpdateReview,
    validateReviewListQuery,
};
