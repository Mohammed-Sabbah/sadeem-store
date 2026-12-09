const { body } = require('express-validator');
const validateRequest = require('./validateRequest');

const owner = body('ownerId').isMongoId();
const revision = body('revision').custom((value) => Number.isSafeInteger(value) && value >= 0);
const fields = (allowed) => body().custom((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !allowed.includes(key))) {
        throw new Error('Unsupported wishlist fields');
    }
    return true;
});

const validateWishlistChange = [
    fields(['ownerId', 'revision', 'action', 'productId']),
    owner,
    revision,
    body('action').isIn(['add', 'remove', 'clear']),
    body('productId').if(body('action').not().equals('clear')).isMongoId(),
    validateRequest,
];

const validateWishlistImport = [
    fields(['ownerId', 'revision', 'items']),
    owner,
    revision,
    body('items').isArray({ min: 1, max: 50 }),
    body('items.*').custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => key !== 'productId')) {
            throw new Error('Unsupported wishlist item fields');
        }
        return true;
    }),
    body('items.*.productId').isMongoId(),
    validateRequest,
];

module.exports = { validateWishlistChange, validateWishlistImport };
