const isProduction = process.env.NODE_ENV === 'production';
const isSecureCookie = isProduction || process.env.COOKIE_SECURE === 'true';

const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookie,
    path: '/',
};

const authScopedCookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookie,
    path: '/api/auth',
};

const passwordResetCookieOptions = authScopedCookieOptions;
const phoneVerificationCookieOptions = authScopedCookieOptions;

const accessTokenTTL = 15 * 60;
const refreshTokenTTL = 15 * 24 * 60 * 60;

function getCookieOptions(maxAgeSeconds, overrides = {}) {
    return {
        ...cookieOptions,
        ...overrides,
        maxAge: maxAgeSeconds * 1000,
    };
}

function setAuthCookies(res, accessToken, refreshToken) {
    res.cookie('accessToken', accessToken, getCookieOptions(accessTokenTTL));
    res.cookie('refreshToken', refreshToken, getCookieOptions(refreshTokenTTL));
}

function clearAuthCookies(res) {
    res.clearCookie('accessToken', cookieOptions);
    res.clearCookie('refreshToken', cookieOptions);
}

module.exports = {
    accessTokenTTL,
    refreshTokenTTL,
    cookieOptions,
    passwordResetCookieOptions,
    phoneVerificationCookieOptions,
    getCookieOptions,
    setAuthCookies,
    clearAuthCookies,
};
