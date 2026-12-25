const rateLimit = require('express-rate-limit');
const { error } = require('../utils/responses');
const { normalizePalestinianPhone } = require('../utils/phone');

function getAuthIdentifier(req) {
    const rawIdentifier = req.body?.phoneNumber ?? req.body?.user?.phoneNumber ?? req.body?.identifier;

    if (typeof rawIdentifier !== 'string') {
        return '';
    }

    const trimmed = rawIdentifier.trim();
    if (!trimmed) {
        return '';
    }

    return normalizePalestinianPhone(trimmed) || trimmed.toLowerCase();
}

/**
 * محدد معدل الطلبات العام للعمليات العادية
 * 100 طلب لكل 15 دقيقة لكل عنوان IP
 */
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1500,
    skip: () => process.env.NODE_ENV !== 'production',
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        return error(res, 429, 'عدد الطلبات كبير جداً، يرجى الانتظار قليلاً والمحاولة مجدداً');
    },
});

/**
 * محدد معدل الطلبات لتسجيل الحسابات الجديدة
 * 10 طلبات لكل 15 دقيقة
 */
const registerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const identifier = getAuthIdentifier(req);
        return identifier ? `register:${req.ip}:${identifier}` : `register:${req.ip}`;
    },
    handler: (req, res) => {
        return error(res, 429, 'محاولات تسجيل متكررة، يرجى الانتظار قليلاً والمحاولة مجدداً');
    },
});

/**
 * محدد معدل الطلبات لمسارات المصادقة وتغيير كلمة المرور
 * 25 طلب لكل 15 دقيقة
 */
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const identifier = getAuthIdentifier(req);
        return identifier ? `auth:${req.ip}:${identifier}` : `auth:${req.ip}`;
    },
    handler: (req, res) => {
        return error(res, 429, 'محاولات دخول متكررة، يرجى الانتظار بضع دقائق للحماية');
    },
});

/**
 * محدد فشل تسجيل الدخول على مستوى الحساب (يمنع هجمات التوزيع عبر عدة عناوين IP)
 * 10 محاولات فاشلة لكل 15 دقيقة لكل رقم هاتف
 */
const loginAccountLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const identifier = getAuthIdentifier(req);
        return identifier ? `login-account:${identifier}` : `login-account:${req.ip}`;
    },
    handler: (req, res) => {
        return error(res, 429, 'تم تجاوز عدد محاولات تسجيل الدخول الفاشلة، حاول مجدداً بعد 15 دقيقة');
    },
});

/**
 * محدد صارم جداً لطلب كود التحقق واستعادة كلمة المرور وتفعيل الهاتف
 * 5 طلبات لكل 15 دقيقة لمنع هجمات التخمين والـ Brute Force
 */
const passwordResetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const identifier = getAuthIdentifier(req);
        const resetCookie = req.cookies?.passwordResetToken || req.cookies?.phoneVerificationToken;
        if (identifier) return `otp:${req.ip}:${identifier}`;
        if (resetCookie) return `otp:${req.ip}:${resetCookie.slice(0, 16)}`;
        return `otp:${req.ip}`;
    },
    handler: (req, res) => {
        return error(res, 429, 'تم تجاوز الحد المسموح لطلب أو التحقق من الأكواد، حاول بعد 15 دقيقة');
    },
});

const paymentLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `jawwal:${req.user?._id || req.ip}`,
    handler: (req, res) => {
        return error(res, 429, 'تم تجاوز الحد المسموح لعمليات الدفع، يرجى المحاولة لاحقاً');
    },
});

const paymentQueryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `jawwal-query:${req.user?._id || req.ip}`,
    handler: (req, res) => {
        return error(res, 429, 'تم تجاوز الحد المسموح للاستعلام عن حالة الدفع، يرجى الانتظار قليلاً');
    },
});

const orderMutationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    skip: () => process.env.NODE_ENV === 'test',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `order:${req.user?._id || req.ip}`,
    handler: (req, res) => {
        return error(res, 429, 'تم تجاوز الحد المسموح لطلبات الشراء، يرجى الانتظار قليلاً والمحاولة مجدداً');
    },
});

const walletMutationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    skip: () => process.env.NODE_ENV === 'test',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `wallet:${req.user?._id || req.ip}`,
    handler: (req, res) => {
        return error(res, 429, 'تم تجاوز الحد المسموح لعمليات المحفظة، يرجى المحاولة لاحقاً');
    },
});

module.exports = {
    apiLimiter,
    registerLimiter,
    authLimiter,
    loginAccountLimiter,
    passwordResetLimiter,
    paymentLimiter,
    paymentQueryLimiter,
    orderMutationLimiter,
    walletMutationLimiter,
};
