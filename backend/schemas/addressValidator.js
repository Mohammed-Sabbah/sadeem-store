const { body } = require('express-validator');
const { findRegionsByIds } = require('../services/region.service');

const ADDRESS_REGION_QUERY_ERROR = Symbol('addressRegionQueryError');

function hasValue(value) {
    return value !== undefined &&
        value !== null &&
        !(typeof value === 'string' && value.trim() === '');
}

function readPathValue(obj, path) {
    return path.split('.').reduce(
        (acc, key) => (acc && typeof acc === 'object' ? acc[key] : undefined),
        obj
    );
}

function shouldValidateOptionalAddress(req, path, type) {
    const value = readPathValue(req.body, path);
    if (value === undefined || value === null) {
        return false;
    }
    if (type === 'array' && Array.isArray(value) && value.length === 0) {
        return false;
    }
    return true;
}

function validateAddressRegions(path, type = 'array', options = {}) {
    const { requireActiveRegion = false, skipUnchangedLocation = false } = options;
    const addressPath = type === 'array' ? `${path}.*` : path;
    const regionAndCityValidators = [
        body(`${addressPath}.region`)
            .isString()
            .withMessage('Address Region must be a string')
            .bail()
            .notEmpty()
            .withMessage('Address Region is required'),
        body(`${addressPath}.city`)
            .isString()
            .withMessage('Address city must be a string')
            .bail()
            .notEmpty()
            .withMessage('Address city is required'),
    ];
    const relationshipValidator = body(path).custom(async (value, { req }) => {
        if (req[ADDRESS_REGION_QUERY_ERROR]) return true;

        const addresses = type === 'array'
            ? (Array.isArray(value) ? value : [])
            : [value];
        const addressesToCheck = skipUnchangedLocation && type === 'array' &&
            Array.isArray(req.user?.addresses)
            ? addresses.filter((address, index) => {
                const existing = req.user.addresses[index];
                return !existing || address?.region !== existing.region || address?.city !== existing.city;
            })
            : addresses;
        const regionIds = addressesToCheck
            .filter((address) => address && typeof address === 'object' && !Array.isArray(address))
            .map((address) => address.region)
            .filter((regionId) => typeof regionId === 'string' && regionId.trim());

        if (regionIds.length === 0) return true;

        let regions;
        try {
            regions = await findRegionsByIds(regionIds, {
                activeOnly: requireActiveRegion,
                includeCities: true,
            });
        } catch (error) {
            req[ADDRESS_REGION_QUERY_ERROR] = error;
            return true;
        }
        const regionsById = new Map(regions.map((region) => [region.id, region]));

        for (const address of addressesToCheck) {
            if (!address || typeof address !== 'object' || Array.isArray(address) ||
                typeof address.region !== 'string' || typeof address.city !== 'string' ||
                !address.region.trim() || !address.city.trim()) {
                continue;
            }

            const region = regionsById.get(address.region);
            if (!region) {
                throw new Error(requireActiveRegion
                    ? 'Address Region is invalid or inactive'
                    : 'Address Region is invalid');
            }
            if (!region.cities.some((city) => city.id === address.city)) {
                throw new Error('Address city must belong to the selected region');
            }
        }

        return true;
    });

    return [...regionAndCityValidators, relationshipValidator];
}

function propagateAddressRegionQueryError(req, res, next) {
    if (req[ADDRESS_REGION_QUERY_ERROR]) {
        return next(req[ADDRESS_REGION_QUERY_ERROR]);
    }
    return next();
}

function createAddressesValidator(path, type = 'array', options = {}) {
    if (type !== 'array' && type !== 'object') {
        throw new TypeError('Address validator type must be "array" or "object"');
    }

    const addressPath = type === 'array' ? `${path}.*` : path;
    const containerValidator = type === 'array'
        ? body(path)
            .isArray({ min: 1 })
            .withMessage('At least one address is required')
        : null;
    const coordinatesValidator = body(`${addressPath}.coordinates`);
    const latitudeValidator = body(`${addressPath}.coordinates.lat`);
    const longitudeValidator = body(`${addressPath}.coordinates.lng`);

    if (type === 'array') {
        coordinatesValidator.optional();
        latitudeValidator.optional();
        longitudeValidator.optional();
    } else {
        coordinatesValidator
            .exists({ values: 'null' })
            .withMessage('Address coordinates are required')
            .bail();
        latitudeValidator
            .notEmpty()
            .withMessage('Address latitude is required')
            .bail();
        longitudeValidator
            .notEmpty()
            .withMessage('Address longitude is required')
            .bail();
    }

    coordinatesValidator
        .isObject({ strict: true })
        .withMessage('Address coordinates must be an object');
    latitudeValidator
        .isFloat({ min: -90, max: 90 })
        .withMessage('Address latitude must be a number')
        .toFloat();
    longitudeValidator
        .isFloat({ min: -180, max: 180 })
        .withMessage('Address longitude must be a number')
        .toFloat();

    const validators = [
        ...(containerValidator ? [containerValidator] : []),
        body(addressPath)
            .isObject({ strict: true })
            .withMessage('Address must be an object')
            .bail()
            .custom((address) => {
                const hasRegion = hasValue(address.region);
                const hasCity = hasValue(address.city);

                if (!hasRegion || !hasCity) {
                    throw new Error('Address Region and city are required');
                }

                return true;
            }),
        ...validateAddressRegions(path, type, options),
        body(`${addressPath}.detailedAddress`)
            .isString()
            .withMessage('Detailed address must be a string')
            .bail()
            .trim()
            .isLength({ min: 5 })
            .withMessage('Detailed address must be at least 5 characters'),
        coordinatesValidator,
        latitudeValidator,
        longitudeValidator,
        body(`${addressPath}.isDefault`)
            .optional()
            .isBoolean()
            .withMessage('Address isDefault must be a boolean')
            .toBoolean(),
    ];

    if (options.optional) {
        return [
            (req, res, next) => {
                if (!shouldValidateOptionalAddress(req, path, type)) {
                    return next();
                }
                return Promise.all(validators.map((validator) => validator.run(req)))
                    .then(() => next(), next);
            },
        ];
    }

    return validators;
}

module.exports = {
    createAddressesValidator,
    validateAddressRegions,
    propagateAddressRegionQueryError,
};
