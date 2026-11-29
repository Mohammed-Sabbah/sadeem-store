const { body, param, query } = require('express-validator');
const validateRequest = require('./validateRequest');
const { createAddressesValidator } = require('./addressValidator');
const { GAZA_REGIONS } = require('../constants/gaza-regions');

const regionIds = GAZA_REGIONS.map((region) => region.id);

const validateHubId = [
    param('hubId')
        .isMongoId()
        .withMessage('Invalid Hub ID'),
    validateRequest,
];

const validateHubFilters = [
    query('regionId')
        .optional()
        .trim()
        .isIn(regionIds)
        .withMessage('Hub regionId is invalid'),
    query('isActive')
        .optional()
        .isIn(['true', 'false'])
        .withMessage('isActive must be true or false')
        .bail()
        .toBoolean(),
    validateRequest,
];

function validateAllowedFields(allowedFields) {
    return body().custom((value) => {
        if (!value || Array.isArray(value) || typeof value !== 'object') {
            throw new Error('Hub data must be an object');
        }
        if (Object.keys(value).some((field) => !allowedFields.includes(field))) {
            throw new Error('Hub contains unsupported fields');
        }
        return true;
    });
}

function validateHubName(optional = false) {
    const validator = body('name');
    if (optional) validator.optional();

    return validator
        .isString()
        .withMessage('Hub name must be a string')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('Hub name is required');
}

function addressValidators(optional = false) {
    return createAddressesValidator('address', 'object', { optional });
}

const validateCreateHub = [
    validateAllowedFields(['name', 'address']),
    validateHubName(),
    ...addressValidators(),
    // body('address.region')
    //     .custom((addressRegion, { req }) => addressRegion === req.body.regionId)
    //     .withMessage('Hub address region must match regionId'),
    validateRequest,
];

const validateUpdateHub = [
    validateAllowedFields(['name', 'address']),
    body()
        .custom((value) => {
            if (Object.keys(value).length === 0) {
                throw new Error('Provide at least one Hub field to update');
            }
            return true;
        }),
    validateHubName(true),
    ...addressValidators(true),
    validateRequest,
];

module.exports = {
    validateHubId,
    validateHubFilters,
    validateCreateHub,
    validateUpdateHub,
};
