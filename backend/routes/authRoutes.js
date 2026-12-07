const router = require('express').Router();
const {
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
} = require('../controllers/authController');
const { getMe } = require('../controllers/user.controller');
const { authenticate } = require('../middleware/auth');
const {
    registerLimiter,
    authLimiter,
    loginAccountLimiter,
    passwordResetLimiter,
} = require('../middleware/rateLimiter');
const {
    validateRegisterUser,
    validateSellerRegistration,
    validateVerifyPhone,
    validateResendVerification,
    validateLoginUser,
    validateForgotPassword,
    validateVerifyOtp,
    validateResetPassword,
    validateChangePassword,
    validateRefreshToken,
} = require('../schemas/userSchema');
const { validateSellerStore } = require('../schemas/storeSchema');

// 1. Current User Profile Session
router.get('/me', authenticate, getMe);

// 2. Registration & Phone Activation
router.post('/register', registerLimiter, validateRegisterUser, register);
router.post('/register/seller', registerLimiter, [...validateSellerRegistration, ...validateSellerStore], registerSeller);
router.post('/verify-phone', passwordResetLimiter, validateVerifyPhone, verifyPhone);
router.post('/resend-verification', passwordResetLimiter, validateResendVerification, resendVerification);

// 3. Authentication & Session Management
router.post('/login', authLimiter, validateLoginUser, loginAccountLimiter, login);
router.post('/logout', logout);
router.post('/refresh', authLimiter, validateRefreshToken, refresh);
router.post('/change-password', authLimiter, authenticate, validateChangePassword, changePassword);

// 4. Password Recovery Flow (SMS OTP via HiFive)
router.post('/forgot-password', passwordResetLimiter, validateForgotPassword, forgotPassword);
router.post('/verify-otp', passwordResetLimiter, validateVerifyOtp, verifyOtp);
router.post('/reset-password', passwordResetLimiter, validateResetPassword, resetPassword);

module.exports = router;
