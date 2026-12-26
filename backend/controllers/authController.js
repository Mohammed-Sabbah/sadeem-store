const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Store = require('../models/Store');
const Category = require('../models/Category');
const Otp = require('../models/otp.model');
const { OTP_PURPOSE } = Otp;
const RefreshToken = require('../models/refreshToken.model');
const { ROLE, STATUS, APPROVE_STATUS, STORE_TYPE, RESTAURANT_FOOD_SLUG } = require('../constants/enums');
const {
    setAuthCookies,
    clearAuthCookies,
    getCookieOptions,
    passwordResetCookieOptions,
    phoneVerificationCookieOptions,
} = require('../config/cookies');
const {
    issueAccessToken,
    issueRefreshToken,
    verifyToken,
    hashRefreshToken,
    createSession,
    revokeRefreshFamiliesForUser,
    revokeRefreshFamily,
} = require('../utils/token');
const { generateOtp, sendOtpSms } = require('../utils/sms');
const { success, error } = require('../utils/responses');
const createError = require('../utils/error');
const { sanitizeUser } = require('../utils/user');
const { withMongoTransaction } = require('../config/db');
const { createUserWithWallet, findRegistrationConflict } = require('../services/user.service');
const { getSellerEligibility } = require('../middleware/auth');

const OTP_TTL_MS = 10 * 60 * 1000;
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6x6B5nQfX6hX0hM5q7N1J0i6K0k6R2a';

async function upsertOtpSession({ user, purpose, phoneNumber, session = null }) {
    const otp = generateOtp();
    const hashedOtp = await bcrypt.hash(otp, 10);
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const sessionTokenHash = crypto.createHash('sha256').update(sessionToken).digest('hex');
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await Otp.findOneAndUpdate(
        { userId: user._id, purpose },
        {
            $set: {
                purpose,
                sentTo: phoneNumber,
                hashedOtp,
                sessionTokenHash,
                resetTokenHash: null,
                attempts: 0,
                verified: false,
                expiresAt,
            },
        },
        {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
            runValidators: true,
            ...(session ? { session } : {}),
        }
    );

    return { otp, sessionToken };
}

async function upsertOtpAndSendSms({ user, purpose, phoneNumber, session = null }) {
    const { otp, sessionToken } = await upsertOtpSession({ user, purpose, phoneNumber, session });
    await sendOtpSms(phoneNumber, otp, purpose);
    return sessionToken;
}

async function respondWithPendingVerification(res, statusCode, message, user) {
    const sessionToken = await upsertOtpAndSendSms({
        user,
        purpose: OTP_PURPOSE.PHONE_VERIFICATION,
        phoneNumber: user.phoneNumber,
    });

    res.cookie(
        'phoneVerificationToken',
        sessionToken,
        getCookieOptions(10 * 60, phoneVerificationCookieOptions)
    );

    return res.status(statusCode).json({
        status: 'fail',
        msg: message,
        requiresVerification: true,
        phoneNumber: user.phoneNumber,
        role: user.role,
    });
}

async function register(req, res, next) {
    try {
        const { name, phoneNumber, password, addresses } = req.body;

        const conflictResult = await findRegistrationConflict(phoneNumber);
        if (conflictResult?.unverifiedUser) {
            return await respondWithPendingVerification(
                res,
                409,
                'رقم الهاتف مسجل مسبقاً ولم يتم توثيقه. أرسلنا رمز تحقق جديداً.',
                conflictResult.unverifiedUser
            );
        }
        if (conflictResult) {
            return error(res, 409, conflictResult.conflict);
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const { user, otp, sessionToken } = await withMongoTransaction(async (session) => {
            const createdUser = await createUserWithWallet({
                name,
                phoneNumber,
                password: hashedPassword,
                addresses,
                role: ROLE.USER,
                status: STATUS.IN_ACTIVE,
                isPhoneVerified: false,
            }, session);

            const otpSession = await upsertOtpSession({
                user: createdUser,
                purpose: OTP_PURPOSE.PHONE_VERIFICATION,
                phoneNumber: createdUser.phoneNumber,
                session,
            });

            return { user: createdUser, otp: otpSession.otp, sessionToken: otpSession.sessionToken };
        });

        await sendOtpSms(user.phoneNumber, otp, OTP_PURPOSE.PHONE_VERIFICATION);

        res.cookie(
            'phoneVerificationToken',
            sessionToken,
            getCookieOptions(10 * 60, phoneVerificationCookieOptions)
        );

        return success(res, 201, {
            message: 'تم إنشاء الحساب. أدخل رمز التحقق المرسل إلى هاتفك.',
            requiresVerification: true,
            user: sanitizeUser(user),
        });
    } catch (err) {
        return next(err);
    }
}

async function registerSeller(req, res, next) {
    try {
        const { user: userInput, store: storeInput } = req.body;

        const conflictResult = await findRegistrationConflict(userInput.phoneNumber);
        if (conflictResult?.unverifiedUser) {
            return await respondWithPendingVerification(
                res,
                409,
                'رقم الهاتف مسجل مسبقاً ولم يتم توثيقه. أرسلنا رمز تحقق جديداً.',
                conflictResult.unverifiedUser
            );
        }
        if (conflictResult) {
            return error(res, 409, conflictResult.conflict);
        }

        const hashedPassword = await bcrypt.hash(userInput.password, 12);
        const { user: createdUser, store: createdStore, otp, sessionToken } = await withMongoTransaction(async (session) => {
            const options = session ? { session } : {};
            const user = await createUserWithWallet(
                {
                    name: userInput.name,
                    phoneNumber: userInput.phoneNumber,
                    password: hashedPassword,
                    addresses: userInput.addresses,
                    role: ROLE.SELLER,
                    status: STATUS.IN_ACTIVE,
                    isPhoneVerified: false,
                },
                session
            );

            const storeType = storeInput.storeType === STORE_TYPE.RESTAURANT
                ? STORE_TYPE.RESTAURANT
                : STORE_TYPE.GENERAL;
            const resolvedCategoryId = storeType === STORE_TYPE.GENERAL ? (storeInput.categoryId || null) : null;
            if (resolvedCategoryId) {
                // Write inside registration so a concurrent deletion cannot pass a stale reference check.
                const result = await Category.updateOne(
                    { _id: resolvedCategoryId, slug: { $ne: RESTAURANT_FOOD_SLUG }, isDeleting: { $ne: true } },
                    { $currentDate: { updatedAt: true } },
                    { session, timestamps: false }
                );
                if (!result.matchedCount) {
                    throw createError('تصنيف المتجر غير متاح. اختر تصنيفاً آخر.', 409);
                }
            }
            const [store] = await Store.create(
                [
                    {
                        ownerId: user._id,
                        name: storeInput.name,
                        storeType,
                        categoryId: resolvedCategoryId,
                        openingTime: storeType === STORE_TYPE.RESTAURANT ? storeInput.openingTime : null,
                        closingTime: storeType === STORE_TYPE.RESTAURANT ? storeInput.closingTime : null,
                        logo: storeInput.logo,
                        description: storeInput.description,
                        address: storeInput.address,
                        phoneNumber: storeInput.phoneNumber,
                        status: STATUS.ACTIVE,
                        approveStatus: APPROVE_STATUS.PENDING,
                    },
                ],
                options
            );

            const otpSession = await upsertOtpSession({
                user,
                purpose: OTP_PURPOSE.PHONE_VERIFICATION,
                phoneNumber: user.phoneNumber,
                session,
            });

            return { user, store, otp: otpSession.otp, sessionToken: otpSession.sessionToken };
        });

        await sendOtpSms(createdUser.phoneNumber, otp, OTP_PURPOSE.PHONE_VERIFICATION);

        res.cookie(
            'phoneVerificationToken',
            sessionToken,
            getCookieOptions(10 * 60, phoneVerificationCookieOptions)
        );

        return success(res, 201, {
            message: 'تم إنشاء حساب المتجر. أدخل رمز التحقق المرسل إلى هاتفك.',
            requiresVerification: true,
            user: sanitizeUser(createdUser),
            store: createdStore.toObject ? createdStore.toObject() : createdStore,
        });
    } catch (err) {
        return next(err);
    }
}

async function verifyPhone(req, res, next) {
    try {
        const sessionToken = req.cookies && req.cookies.phoneVerificationToken;
        if (!sessionToken) {
            return error(res, 400, 'يرجى بدء التحقق من رقم الهاتف أولاً.');
        }

        const sessionTokenHash = crypto.createHash('sha256').update(sessionToken).digest('hex');
        const otpRecord = await Otp.findOne({
            sessionTokenHash,
            purpose: OTP_PURPOSE.PHONE_VERIFICATION,
            expiresAt: { $gt: new Date() },
            verified: false,
            attempts: { $lt: 5 },
        }).select('+hashedOtp +sessionTokenHash');

        if (!otpRecord || !otpRecord.hashedOtp) {
            return error(res, 400, 'Invalid or expired OTP');
        }

        const user = await User.findById(otpRecord.userId);
        if (!user || user.isDeleted || user.isPhoneVerified || user.status !== STATUS.IN_ACTIVE) {
            return error(res, 400, 'Invalid or expired OTP');
        }

        const isOtpValid = await bcrypt.compare(req.body.otp, otpRecord.hashedOtp);
        if (!isOtpValid) {
            await Otp.updateOne(
                { _id: otpRecord._id, verified: false, attempts: { $lt: 5 } },
                { $inc: { attempts: 1 } }
            );
            return error(res, 400, 'Invalid or expired OTP');
        }

        const consumed = await Otp.findOneAndDelete({
            _id: otpRecord._id,
            sessionTokenHash,
            purpose: OTP_PURPOSE.PHONE_VERIFICATION,
            verified: false,
            attempts: { $lt: 5 },
        });
        if (!consumed) {
            return error(res, 400, 'Invalid or expired OTP');
        }

        user.isPhoneVerified = true;
        user.status = user.role === ROLE.SELLER ? STATUS.PENDING_APPROVAL : STATUS.ACTIVE;
        await user.save();

        res.clearCookie('phoneVerificationToken', phoneVerificationCookieOptions);

        if (user.role === ROLE.SELLER) {
            return success(res, 200, {
                message: 'تم التحقق من رقم الهاتف. طلب متجرك بانتظار موافقة الإدارة.',
                user: sanitizeUser(user),
            });
        }

        await createSession(user, res);
        return success(res, 200, {
            message: 'تم التحقق من رقم الهاتف وتفعيل الحساب.',
            user: sanitizeUser(user),
        });
    } catch (err) {
        return next(err);
    }
}

async function resendVerification(req, res, next) {
    try {
        const { phoneNumber } = req.body;
        const user = await User.findOne({ phoneNumber });
        let sessionToken = crypto.randomBytes(32).toString('hex');

        if (user && !user.isDeleted && !user.isPhoneVerified && user.status === STATUS.IN_ACTIVE) {
            sessionToken = await upsertOtpAndSendSms({
                user,
                purpose: OTP_PURPOSE.PHONE_VERIFICATION,
                phoneNumber: user.phoneNumber,
            });
        }

        res.cookie(
            'phoneVerificationToken',
            sessionToken,
            getCookieOptions(10 * 60, phoneVerificationCookieOptions)
        );

        return success(res, 200, {
            message: 'إذا كان هناك حساب غير موثق بهذا الرقم، فسيصلك رمز تحقق.',
        });
    } catch (err) {
        return next(err);
    }
}

async function login(req, res, next) {
    try {
        const { phoneNumber, password } = req.body;
        const user = await User.findOne({ phoneNumber }).select('+password');

        if (!user || user.isDeleted) {
            await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
            return error(res, 401, 'Invalid credentials');
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return error(res, 401, 'Invalid credentials');
        }

        if (!user.isPhoneVerified && user.status === STATUS.IN_ACTIVE) {
            return await respondWithPendingVerification(
                res,
                403,
                'لم يتم التحقق من رقم الهاتف. أرسلنا رمز تحقق جديداً.',
                user
            );
        }

        if (user.role === ROLE.SELLER) {
            const eligibility = await getSellerEligibility(user._id);
            if (!eligibility.eligible) {
                if (!eligibility.store?.isDeleted && user.isPhoneVerified &&
                    [APPROVE_STATUS.PENDING, APPROVE_STATUS.REJECTED].includes(eligibility.store?.approveStatus) &&
                    [STATUS.ACTIVE, STATUS.PENDING_APPROVAL].includes(user.status)) {
                    return res.status(403).json({
                        status: 'fail',
                        msg: eligibility.message,
                        merchantApprovalStatus: eligibility.store.approveStatus,
                    });
                }
                return error(res, eligibility.statusCode, eligibility.message);
            }

            if (user.status !== STATUS.ACTIVE) {
                return error(res, 403, 'User account is inactive');
            }
        } else if (user.status !== STATUS.ACTIVE) {
            return error(res, 403, 'User account is inactive');
        }

        await createSession(user, res);

        return success(res, 200, {
            message: 'تم تسجيل الدخول بنجاح.',
            user: { ...sanitizeUser(user), isInfluencer: user.role === ROLE.USER && Boolean(await User.exists({
                _id: user._id, influencerProfile: { $type: 'object' },
            })) },
        });
    } catch (err) {
        return next(err);
    }
}

async function refresh(req, res, next) {
    try {
        const refreshToken = req.cookies && req.cookies.refreshToken;

        let payload;
        try {
            payload = verifyToken(refreshToken);
        } catch (err) {
            return error(res, 401, 'Invalid or expired refresh token');
        }

        if (payload.type !== 'refresh') {
            return error(res, 401, 'Invalid refresh token');
        }

        if (
            typeof payload.userId !== 'string' ||
            !mongoose.Types.ObjectId.isValid(payload.userId) ||
            typeof payload.jti !== 'string' ||
            !payload.jti ||
            typeof payload.familyId !== 'string' ||
            !payload.familyId ||
            !Number.isInteger(payload.exp)
        ) {
            return error(res, 401, 'Invalid refresh token');
        }

        const tokenHash = hashRefreshToken(refreshToken);
        const storedToken = await RefreshToken.findOne({
            tokenHash,
            jti: payload.jti,
            familyId: payload.familyId,
            userId: payload.userId,
        });

        if (!storedToken) {
            return error(res, 401, 'Invalid or expired refresh token');
        }

        if (storedToken.revokedAt) {
            await RefreshToken.updateMany(
                { familyId: storedToken.familyId, revokedAt: null },
                { $set: { revokedAt: new Date() } }
            );
            return error(res, 401, 'Refresh token reuse detected. Please log in again.');
        }

        const now = new Date();
        if (storedToken.expiresAt <= now) {
            return error(res, 401, 'Invalid or expired refresh token');
        }

        const user = await User.findById(payload.userId);
        if (!user || user.isDeleted || user.status !== STATUS.ACTIVE) {
            return error(res, 401, 'User is inactive or deleted');
        }

        if (user.role === ROLE.SELLER) {
            const eligibility = await getSellerEligibility(user._id);
            if (!eligibility.eligible) {
                await revokeRefreshFamily(storedToken.familyId);
                return error(res, eligibility.statusCode, eligibility.message);
            }
        }

        const accessToken = issueAccessToken(user, storedToken.familyId);
        const nextRefresh = issueRefreshToken(user, storedToken.familyId);
        const nextPayload = verifyToken(nextRefresh.token);
        let replacementId;

        try {
            await withMongoTransaction(async (session) => {
                const options = session ? { session } : {};
                const [replacement] = await RefreshToken.create([{
                    userId: user._id,
                    tokenHash: hashRefreshToken(nextRefresh.token),
                    jti: nextRefresh.jti,
                    familyId: nextRefresh.familyId,
                    expiresAt: new Date(nextPayload.exp * 1000),
                }], options);
                replacementId = replacement._id;

                const rotation = await RefreshToken.updateOne(
                    {
                        _id: storedToken._id,
                        tokenHash,
                        revokedAt: null,
                        expiresAt: { $gt: now },
                    },
                    { $set: { revokedAt: now } },
                    options
                );

                if (rotation.modifiedCount !== 1) {
                    await RefreshToken.deleteOne({ _id: replacement._id }, options);

                    const currentToken = session
                        ? await RefreshToken.findById(storedToken._id).session(session)
                        : await RefreshToken.findById(storedToken._id);
                    if (currentToken && currentToken.revokedAt) {
                        const reuseError = new Error('Refresh token reuse detected');
                        reuseError.code = 'REFRESH_TOKEN_REUSE';
                        throw reuseError;
                    }

                    const invalidError = new Error('Invalid or expired refresh token');
                    invalidError.code = 'REFRESH_TOKEN_INVALID';
                    throw invalidError;
                }
            });
        } catch (rotationError) {
            if (replacementId) {
                await RefreshToken.deleteOne({ _id: replacementId });
            }
            if (rotationError.code === 'REFRESH_TOKEN_REUSE') {
                await revokeRefreshFamily(storedToken.familyId);
                return error(res, 401, 'Refresh token reuse detected. Please log in again.');
            }
            if (rotationError.code === 'REFRESH_TOKEN_INVALID') {
                return error(res, 401, 'Invalid or expired refresh token');
            }
            return next(rotationError);
        }

        setAuthCookies(res, accessToken, nextRefresh.token);

        return success(res, 200, { message: 'تم تحديث جلسة الدخول.' });
    } catch (err) {
        return next(err);
    }
}

async function revokeFamilyFromAccessToken(accessToken) {
    if (!accessToken) {
        return;
    }

    let payload;
    try {
        payload = verifyToken(accessToken);
    } catch (verificationError) {
        return;
    }

    if (payload.type === 'access') {
        await revokeRefreshFamily(payload.familyId);
    }
}

async function logout(req, res, next) {
    try {
        const refreshToken = req.cookies && req.cookies.refreshToken;
        const accessToken = req.cookies && req.cookies.accessToken;

        if (refreshToken) {
            const storedToken = await RefreshToken.findOne({ tokenHash: hashRefreshToken(refreshToken) });

            if (storedToken) {
                await revokeRefreshFamily(storedToken.familyId);
            } else {
                await revokeFamilyFromAccessToken(accessToken);
            }
        } else {
            await revokeFamilyFromAccessToken(accessToken);
        }

        clearAuthCookies(res);
        return success(res, 200, { message: 'تم تسجيل الخروج.' });
    } catch (err) {
        return next(err);
    }
}

async function changePassword(req, res, next) {
    try {
        const { oldPassword, newPassword } = req.body;
        const user = await User.findById(req.user._id).select('+password');

        if (!user || user.isDeleted) {
            return error(res, 404, 'User not found');
        }

        const isValid = await bcrypt.compare(oldPassword, user.password);
        if (!isValid) {
            return error(res, 400, 'Current password is incorrect');
        }

        user.password = await bcrypt.hash(newPassword, 12);
        user.mustChangePassword = false;
        await user.save();

        await revokeRefreshFamiliesForUser(user._id);
        await createSession(user, res);

        return success(res, 200, {
            message: 'تم تغيير كلمة المرور.',
            user: sanitizeUser(user),
        });
    } catch (err) {
        return next(err);
    }
}

async function forgotPassword(req, res, next) {
    try {
        const { phoneNumber } = req.body;
        const user = await User.findOne({ phoneNumber });
        let sessionToken = crypto.randomBytes(32).toString('hex');

        if (user && !user.isDeleted && user.status === STATUS.ACTIVE && user.phoneNumber) {
            sessionToken = await upsertOtpAndSendSms({
                user,
                purpose: OTP_PURPOSE.PASSWORD_RESET,
                phoneNumber: user.phoneNumber,
            });
        }

        res.cookie('passwordResetToken', sessionToken, getCookieOptions(10 * 60, passwordResetCookieOptions));
        return success(res, 200, {
            message: 'إذا كان الرقم مرتبطاً بحساب نشط، فسيصلك رمز لإعادة تعيين كلمة المرور.',
        });
    } catch (err) {
        return next(err);
    }
}

async function verifyOtp(req, res, next) {
    try {
        const sessionToken = req.cookies.passwordResetToken;

        const sessionTokenHash = crypto.createHash('sha256').update(sessionToken).digest('hex');
        const otpRecord = await Otp.findOne({
            sessionTokenHash,
            purpose: OTP_PURPOSE.PASSWORD_RESET,
            expiresAt: { $gt: new Date() },
            verified: false,
            attempts: { $lt: 5 },
        }).select('+hashedOtp +sessionTokenHash');

        if (!otpRecord || !otpRecord.hashedOtp) {
            return error(res, 400, 'Invalid or expired OTP');
        }

        const user = await User.findById(otpRecord.userId);
        if (!user || user.isDeleted || user.status !== STATUS.ACTIVE) {
            return error(res, 400, 'Invalid or expired OTP');
        }

        const isOtpValid = await bcrypt.compare(req.body.otp, otpRecord.hashedOtp);
        if (!isOtpValid) {
            await Otp.updateOne(
                { _id: otpRecord._id, verified: false, attempts: { $lt: 5 } },
                { $inc: { attempts: 1 } }
            );
            return error(res, 400, 'Invalid or expired OTP');
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
        const updatedRecord = await Otp.findOneAndUpdate(
            {
                _id: otpRecord._id,
                sessionTokenHash,
                purpose: OTP_PURPOSE.PASSWORD_RESET,
                verified: false,
                attempts: { $lt: 5 },
            },
            {
                $set: {
                    verified: true,
                    resetTokenHash,
                    expiresAt: new Date(Date.now() + OTP_TTL_MS),
                },
                $unset: {
                    hashedOtp: '',
                    sessionTokenHash: '',
                },
            },
            { new: true }
        );

        if (!updatedRecord) {
            return error(res, 400, 'Invalid or expired OTP');
        }

        res.cookie('passwordResetToken', resetToken, getCookieOptions(10 * 60, passwordResetCookieOptions));
        return success(res, 200, { message: 'تم التحقق من الرمز.' });
    } catch (err) {
        return next(err);
    }
}

async function resetPassword(req, res, next) {
    try {
        const { password } = req.body;
        const resetToken = req.cookies.passwordResetToken;

        const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
        const otpRecord = await Otp.findOne({
            resetTokenHash,
            purpose: OTP_PURPOSE.PASSWORD_RESET,
            expiresAt: { $gt: new Date() },
            verified: true,
        });

        if (!otpRecord) {
            return error(res, 400, 'Invalid or expired reset token');
        }

        const user = await User.findById(otpRecord.userId);
        if (!user || user.isDeleted || user.status !== STATUS.ACTIVE) {
            await Otp.deleteOne({ _id: otpRecord._id });
            return error(res, 400, 'Invalid or expired reset token');
        }

        const consumedRecord = await Otp.findOneAndDelete({
            _id: otpRecord._id,
            resetTokenHash,
            purpose: OTP_PURPOSE.PASSWORD_RESET,
            expiresAt: { $gt: new Date() },
            verified: true,
        });

        if (!consumedRecord) {
            return error(res, 400, 'Invalid or expired reset token');
        }

        user.password = await bcrypt.hash(password, 12);
        user.mustChangePassword = false;
        await user.save();
        await revokeRefreshFamiliesForUser(user._id);
        res.clearCookie('passwordResetToken', passwordResetCookieOptions);

        return success(res, 200, { message: 'تمت إعادة تعيين كلمة المرور.' });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    register,
    registerSeller,
    verifyPhone,
    resendVerification,
    login,
    refresh,
    logout,
    changePassword,
    forgotPassword,
    verifyOtp,
    resetPassword,
};
