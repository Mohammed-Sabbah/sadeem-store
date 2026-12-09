const { body, cookie, param, query } = require('express-validator');
const validateRequest = require('./validateRequest');
const {
    createAddressesValidator,
    propagateAddressRegionQueryError,
} = require('./addressValidator');
const { ROLE_VALUES, STATUS, STATUS_VALUES } = require('../constants/enums');
const { normalizePalestinianPhone } = require('../utils/phone');

function palestinianPhoneValidator(fieldPath, message = 'Phone number must be a valid Palestinian mobile number (059 or 056)') {
    return body(fieldPath)
        .trim()
        .notEmpty()
        .withMessage('Phone number is required')
        .bail()
        .customSanitizer((value) => normalizePalestinianPhone(value) || value)
        .custom((value) => Boolean(normalizePalestinianPhone(value)))
        .withMessage(message);
}

function optionalPalestinianPhoneValidator(fieldPath, message = 'Phone number must be a valid Palestinian mobile number (059 or 056)') {
    return body(fieldPath)
        .optional()
        .trim()
        .notEmpty()
        .withMessage('Phone number cannot be empty')
        .bail()
        .customSanitizer((value) => normalizePalestinianPhone(value) || value)
        .custom((value) => Boolean(normalizePalestinianPhone(value)))
        .withMessage(message);
}

function resolvePhoneAuthValidator(missingMessage = 'Phone number is required') {
    return body().custom((value, { req }) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Request payload must be an object');
        }

        const raw = value.phoneNumber ?? value.identifier;
        if (typeof raw !== 'string' || !raw.trim()) {
            throw new Error(missingMessage);
        }

        const trimmed = raw.trim();
        const normalizedPhone = normalizePalestinianPhone(trimmed);
        if (!normalizedPhone) {
            throw new Error('Phone number must be a valid Palestinian mobile number (059 or 056)');
        }

        req.body.phoneNumber = normalizedPhone;
        return true;
    });
}

const validateRegisterUser = [
    body('name')
        .trim()
        .notEmpty()
        .withMessage('Name is required')
        .isLength({ min: 2, max: 100 })
        .withMessage('Name must be between 2 and 100 characters'),

    palestinianPhoneValidator('phoneNumber'),

    body('password')
        .notEmpty()
        .withMessage('Password is required')
        .isLength({ min: 8 })
        .withMessage('Password must be at least 8 characters long')
        .matches(/^(?=.*[A-Za-z])(?=.*\d)/)
        .withMessage('Password must contain at least one letter and one number'),

    ...createAddressesValidator('addresses', 'array', { optional: true }),

    propagateAddressRegionQueryError,
    validateRequest,
];

// validateRequest is intentionally omitted here because validateSellerStore appends it in authRoutes.
const validateSellerRegistration = [
    body('user.name')
        .trim()
        .notEmpty()
        .withMessage('Seller name is required')
        .isLength({ min: 2, max: 100 })
        .withMessage('Seller name must be between 2 and 100 characters'),

    palestinianPhoneValidator('user.phoneNumber', 'Seller phone number must be a valid Palestinian mobile number (059 or 056)'),

    body('user.password')
        .notEmpty()
        .withMessage('Seller password is required')
        .isLength({ min: 8 })
        .withMessage('Seller password must be at least 8 characters long')
        .matches(/^(?=.*[A-Za-z])(?=.*\d)/)
        .withMessage('Password must contain at least one letter and one number'),

    ...createAddressesValidator('user.addresses', 'array', { optional: true }),
];

const validateLoginUser = [
    resolvePhoneAuthValidator('Phone number is required'),

    body('password')
        .notEmpty()
        .withMessage('Password is required'),

    validateRequest,
];

const validateVerifyPhone = [
    cookie('phoneVerificationToken')
        .exists()
        .withMessage('Phone verification session is required')
        .notEmpty()
        .withMessage('Phone verification session is required'),

    body('otp')
        .trim()
        .isLength({ min: 6, max: 6 })
        .withMessage('OTP must be 6 digits')
        .isNumeric()
        .withMessage('OTP must be 6 digits'),

    validateRequest,
];

const validateResendVerification = [
    resolvePhoneAuthValidator('Phone number is required'),
    validateRequest,
];

const validateForgotPassword = [
    resolvePhoneAuthValidator('Phone number is required'),
    validateRequest,
];

const validateVerifyOtp = [
    cookie('passwordResetToken')
        .exists()
        .withMessage('Password reset session is required')
        .notEmpty()
        .withMessage('Password reset session is required'),

    body('otp')
        .trim()
        .isLength({ min: 6, max: 6 })
        .withMessage('OTP must be 6 digits')
        .isNumeric()
        .withMessage('OTP must be 6 digits'),

    validateRequest,
];

const validateResetPassword = [
    cookie('passwordResetToken')
        .exists()
        .withMessage('Reset token is required')
        .notEmpty()
        .withMessage('Reset token is required'),

    body('password')
        .notEmpty()
        .withMessage('Password is required')
        .isLength({ min: 8 })
        .withMessage('Password must be at least 8 characters long')
        .matches(/^(?=.*[A-Za-z])(?=.*\d)/)
        .withMessage('Password must contain at least one letter and one number'),

    validateRequest,
];

const validateChangePassword = [
    body('oldPassword')
        .notEmpty()
        .withMessage('Current password is required'),

    body('newPassword')
        .notEmpty()
        .withMessage('New password is required')
        .isLength({ min: 8 })
        .withMessage('New password must be at least 8 characters long')
        .matches(/^(?=.*[A-Za-z])(?=.*\d)/)
        .withMessage('New password must contain at least one letter and one number'),

    validateRequest,
];

const validateRefreshToken = [
    cookie('refreshToken')
        .exists()
        .withMessage('Refresh token is required')
        .notEmpty()
        .withMessage('Refresh token is required'),

    validateRequest,
];

const addressValidators = createAddressesValidator('addresses', 'array', {
    skipUnchangedLocation: true,
});
const conditionalAddressValidators = (req, res, next) => {
    if (!req.body || req.body.addresses === undefined) {
        return next();
    }
    return Promise.all(addressValidators.map((chain) => chain.run(req)))
        .then(() => next(), next);
};

const validateUpdateProfile = [
    body().custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Profile data must be an object');
        }

        const allowedFields = ['name', 'phoneNumber', 'addresses'];
        const keys = Object.keys(value);
        if (keys.some((field) => !allowedFields.includes(field))) {
            throw new Error('Profile update contains unsupported fields');
        }
        if (keys.length === 0) {
            throw new Error('Provide at least one profile field to update');
        }

        return true;
    }),

    body('name')
        .optional()
        .isString()
        .withMessage('Name must be a string')
        .bail()
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage('Name must be between 2 and 100 characters'),

    optionalPalestinianPhoneValidator('phoneNumber'),

    conditionalAddressValidators,

    propagateAddressRegionQueryError,
    validateRequest,
];

const validateUserId = [
    param('id')
        .isMongoId()
        .withMessage('Invalid user ID'),
    validateRequest,
];

const validateChangeUserStatus = [
    param('id')
        .isMongoId()
        .withMessage('Invalid user ID'),
    body('status')
        .isIn([STATUS.ACTIVE, STATUS.IN_ACTIVE])
        .withMessage('Status must be active or inActive'),
    validateRequest,
];

const validateCreateDriver = [
    body().custom((value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('Driver data must be an object');
        }

        if (Object.keys(value).some((field) => !['name', 'phoneNumber'].includes(field))) {
            throw new Error('Driver creation contains unsupported fields');
        }

        return true;
    }),
    body('name')
        .trim()
        .notEmpty()
        .withMessage('Driver name is required')
        .isLength({ min: 2, max: 100 })
        .withMessage('Driver name must be between 2 and 100 characters'),
    palestinianPhoneValidator('phoneNumber', 'Driver phone number must be a valid Palestinian mobile number (059 or 056)'),
    validateRequest,
];

const validateListUsers = [
    query('role')
        .optional()
        .isIn(ROLE_VALUES)
        .withMessage('Unsupported user role'),
    query('status')
        .optional()
        .isIn(STATUS_VALUES)
        .withMessage('Unsupported user status'),
    query('isDeleted')
        .optional()
        .isBoolean()
        .withMessage('isDeleted must be a boolean')
        .toBoolean(),
    query('search')
        .optional()
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage('Search must be between 1 and 100 characters'),
    query('name')
        .optional()
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage('Name filter must be between 1 and 100 characters'),
    query('phoneNumber')
        .optional()
        .trim()
        .isLength({ min: 1, max: 30 })
        .withMessage('Phone number filter must be between 1 and 30 characters'),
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
    query('sortBy')
        .optional()
        .isIn(['createdAt', 'name', 'phoneNumber', 'status', 'role'])
        .withMessage('Unsupported sort field'),
    query('sortOrder')
        .optional()
        .isIn(['asc', 'desc'])
        .withMessage('Sort order must be asc or desc'),
    validateRequest,
];

module.exports = {
    validateRegisterUser,
    validateSellerRegistration,
    validateLoginUser,
    validateVerifyPhone,
    validateResendVerification,
    validateForgotPassword,
    validateVerifyOtp,
    validateResetPassword,
    validateChangePassword,
    validateRefreshToken,
    validateUpdateProfile,
    validateUserId,
    validateChangeUserStatus,
    validateCreateDriver,
    validateListUsers,
};
