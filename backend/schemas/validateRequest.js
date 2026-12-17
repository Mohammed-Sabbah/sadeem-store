const { validationResult } = require('express-validator');

function validateRequest(req, res, next) {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            status: 'fail',
            msg: 'بيانات الطلب غير صالحة. راجع الحقول المطلوبة.',
            errors: errors.array().map(({ location, path, msg }) => ({
                location,
                field: path,
                message: /[\u0600-\u06FF]/.test(msg)
                    ? msg
                    : 'تحقق من قيمة هذا الحقل.',
            })),
        });
    }

    return next();
}

module.exports = validateRequest;
