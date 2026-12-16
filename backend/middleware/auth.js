const User = require('../models/User');
const Store = require('../models/Store');
const RefreshToken = require('../models/refreshToken.model');
const { STATUS, APPROVE_STATUS, ROLE } = require('../constants/enums');
const { error } = require('../utils/responses');
const { verifyToken } = require('../utils/token');

async function getSellerEligibility(userId) {
    const store = await Store.findOne({ ownerId: userId });
    return { ...evaluateSellerEligibility(store), store };
}

function evaluateSellerEligibility(store) {
    if (!store) {
        return { eligible: false, statusCode: 401, message: 'لم يتم العثور على المتجر.' };
    }
    if (store.isDeleted) {
        return { eligible: false, statusCode: 403, message: 'المتجر غير نشط.' };
    }
    if (store.approveStatus !== APPROVE_STATUS.APPROVED) {
        return {
            eligible: false,
            statusCode: 403,
            message: store.approveStatus === APPROVE_STATUS.PENDING
                ? 'طلب متجرك بانتظار موافقة الإدارة.'
                : 'لم تتم الموافقة على متجرك.',
        };
    }
    if (store.status !== STATUS.ACTIVE) {
        return { eligible: false, statusCode: 403, message: 'المتجر غير نشط.' };
    }

    return { eligible: true, statusCode: 200, message: null };
}

async function authenticate(req, res, next) {
    const token = req.cookies && req.cookies.accessToken;

    if (!token) {
        return error(res, 401, 'يرجى تسجيل الدخول للمتابعة.');
    }

    let payload;
    try {
        payload = verifyToken(token);
    } catch (tokenError) {
        return error(res, 401, 'جلسة الدخول غير صالحة أو منتهية. سجل الدخول مجدداً.');
    }

    if (payload.type !== 'access') {
        return error(res, 401, 'رمز الدخول غير صالح.');
    }
    if (typeof payload.familyId !== 'string' || !payload.familyId) {
        return error(res, 401, 'جلسة الدخول غير صالحة أو منتهية. سجل الدخول مجدداً.');
    }

    try {
        const user = await User.findById(payload.userId);
        if (!user || user.isDeleted) {
            return error(res, 401, 'الحساب غير نشط أو غير متاح.');
        }

        if (user.status !== STATUS.ACTIVE) {
            return error(res, 401, 'الحساب غير نشط أو غير متاح.');
        }

        const activeSession = await RefreshToken.findOne({
            userId: user._id,
            familyId: payload.familyId,
            revokedAt: null,
            expiresAt: { $gt: new Date() },
        });
        if (!activeSession) {
            return error(res, 401, 'انتهت صلاحية الجلسة. سجل الدخول مجدداً.');
        }

        if (user.mustChangePassword) {
            const requestPath = (req.originalUrl || req.url || '').split('?')[0].replace(/\/+$/, '');
            const allowedDuringPasswordReset = new Set([
                '/api/auth/me',
                '/api/auth/change-password',
                '/api/auth/logout',
                '/api/auth/refresh',
            ]);
            if (!allowedDuringPasswordReset.has(requestPath)) {
                return res.status(403).json({
                    status: 'fail',
                    code: 'MUST_CHANGE_PASSWORD',
                    msg: 'يجب تغيير كلمة المرور المؤقتة قبل متابعة استخدام الحساب',
                });
            }
        }

        if (user.role === ROLE.SELLER) {
            const eligibility = await getSellerEligibility(user._id);
            if (!eligibility.eligible) {
                return error(res, eligibility.statusCode, eligibility.message);
            }
            req.store = eligibility.store;
        }
        req.user = user;
        req.authFamilyId = payload.familyId;
        return next();
    } catch (err) {
        return next(err);
    }
}

function authorize(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return error(res, 401, 'يرجى تسجيل الدخول للمتابعة.');
        }

        if (!allowedRoles.includes(req.user.role)) {
            return error(res, 403, 'لا تملك صلاحية تنفيذ هذا الإجراء.');
        }

        next();
    };
}

async function verifyActiveStore(req, res, next) {
    const eligibility = evaluateSellerEligibility(req.store);
    if (!eligibility.eligible) {
        return error(res, eligibility.statusCode, eligibility.message);
    }
    next();
}

function optionalAuthenticate(req, res, next) {
    const hasCookieToken = Boolean(req.cookies && req.cookies.accessToken);
    const authorization = req.headers && req.headers.authorization;
    const hasBearerToken = Boolean(
        authorization &&
        authorization.startsWith('Bearer ') &&
        authorization.split(' ')[1]
    );

    if (!hasCookieToken && !hasBearerToken) {
        return next();
    }

    return authenticate(req, res, next);
}

module.exports = {
    authenticate,
    authorize,
    verifyActiveStore,
    optionalAuthenticate,
    getSellerEligibility,
    evaluateSellerEligibility,
};
