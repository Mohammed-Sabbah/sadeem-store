const { translateErrorMessage } = require("./errorMessages");

const ERROR_MESSAGES = {
    400: 'البيانات المدخلة غير صالحة.',
    401: 'يرجى تسجيل الدخول للمتابعة.',
    403: 'لا تملك صلاحية تنفيذ هذا الإجراء.',
    404: 'العنصر المطلوب غير موجود.',
    409: 'لا يمكن إكمال الطلب بسبب تعارض في البيانات أو الحالة الحالية.',
    413: 'حجم البيانات المرسلة يتجاوز الحد المسموح.',
    415: 'نوع البيانات المرسلة غير مدعوم.',
    422: 'تعذر معالجة البيانات المرسلة.',
    429: 'تجاوزت الحد المسموح للطلبات. حاول مرة أخرى لاحقاً.',
    500: 'حدث خطأ في الخادم. حاول مرة أخرى لاحقاً.',
    502: 'تعذر الاتصال بالخدمة المطلوبة. حاول مرة أخرى لاحقاً.',
    503: 'الخدمة غير متاحة حالياً. حاول مرة أخرى لاحقاً.',
    504: 'انتهت مهلة الاتصال بالخدمة. حاول مرة أخرى لاحقاً.',
};

function getArabicErrorMessage(status, message) {
    if (typeof message === 'string' && /[\u0600-\u06FF]/.test(message)) {
        return message;
    }
    const translatedMessage = translateErrorMessage(message);
    if (translatedMessage) {
        return translatedMessage;
    }
    return ERROR_MESSAGES[status] || ERROR_MESSAGES[500];
}

const success = (res, status, data) =>
    res.status(status || 200).json(data === undefined ? { status: 'success', msg: 'تمت العملية بنجاح' } : data);

const serverError = (res, status = 500) => {
    const statusCode = Number.isInteger(status) && status >= 500 && status <= 599 ? status : 500;
    return res.status(statusCode).json({
        status: 'error',
        msg: getArabicErrorMessage(statusCode),
    });
};

const error = (res, status, msg, code, details) => {
    const statusCode = Number.isInteger(status) && status >= 400 && status <= 599 ? status : 400;
    if (statusCode >= 500) {
        return serverError(res, statusCode);
    }
    return res.status(statusCode).json({
        status: 'fail',
        msg: getArabicErrorMessage(statusCode, msg),
        ...(code && { code }),
        ...(details && { details }),
    });
};

module.exports = {
    success,
    error,
    serverError,
    getArabicErrorMessage,
};
