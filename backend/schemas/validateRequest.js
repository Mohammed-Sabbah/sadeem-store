const { validationResult } = require('express-validator');
const { translateValidationMessage } = require('../utils/errorMessages');

function validateRequest(req, res, next) {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        const localizedErrors = errors.array().map(({ location, path, msg }) => ({
            location,
            field: path,
            message: translateValidationMessage(msg, path),
        }));
        return res.status(400).json({
            status: 'fail',
            msg: localizedErrors[0].message,
            errors: localizedErrors,
        });
    }

    return next();
}

module.exports = validateRequest;
