const { error, serverError, getArabicErrorMessage } = require('../utils/responses');

function errorHandler(err, req, res, next) {
    console.error(err);
    if (res.headersSent) {
        return next(err);
    }

    if (['SCHEDULED_ORDER_NOT_DUE', 'INVALID_ORDER_SCHEDULE'].includes(err.code)) {
        return error(res, 409, err.message, err.code, err.details);
    }

    if (err.code === 11000) {
        const keyPattern = err.keyPattern || {};
        let message = 'القيمة المدخلة مكررة وموجودة مسبقاً في النظام.';
        if (keyPattern.phoneNumber) {
            message = 'رقم الهاتف مسجل مسبقاً.';
        } else if (keyPattern.influencerId) {
            message = 'يوجد كود فعّال لهذا الحساب. أوقفه قبل تفعيل كود آخر.';
        } else if (keyPattern.payoutReference) {
            message = 'سُجّلت دفعة بهذا المرجع سابقاً.';
        } else if (keyPattern.sku) {
            message = 'رمز الصنف (SKU) مستخدم مسبقاً في متجرك. يرجى اختيار رمز آخر.';
        } else if (keyPattern.attrKey) {
            message = 'هذه التركيبة من المقاسات أو الخصائص مسجلة مسبقاً لهذا المنتج.';
        } else if (keyPattern.slug) {
            message = 'اسم الصنف أو رابطه مكرر بالفعل في متجرك.';
        }
        return error(res, 409, message);
    }

    if (err.name === 'MulterError') {
        const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        const message = err.code === 'LIMIT_FILE_SIZE'
            ? 'حجم الملف يتجاوز الحد المسموح.'
            : 'تعذر رفع الملف. تحقق من نوعه وبياناته.';
        return error(res, statusCode, message);
    }

    if (err.name === 'CastError') {
        return error(res, 400, 'معرف غير صالح');
    }

    if (err.name === 'ValidationError') {
        return error(res, 400, 'بيانات الإدخال غير صالحة.');
    }

    const statusCode = [err.statusCode, err.status].find(
        (candidate) => Number.isInteger(candidate) && candidate >= 400 && candidate <= 599
    ) || 500;

    if (statusCode >= 500) {
        return serverError(res, statusCode);
    }
    return error(res, statusCode, getArabicErrorMessage(statusCode, err.message));
}

module.exports = errorHandler;
