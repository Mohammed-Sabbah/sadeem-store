const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { accessTokenTTL, refreshTokenTTL } = require('../config/cookies');
const RefreshToken = require('../models/refreshToken.model');
const { setAuthCookies } = require('../config/cookies');

const JWT_SECRET = process.env.JWT_SECRET;
const placeholderSecrets = new Set(['your_jwt_secret_key', 'dev-secret-change-me', 'change-me']);

if (!JWT_SECRET || JWT_SECRET.length < 32 || placeholderSecrets.has(JWT_SECRET)) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
}

function signToken(payload, expiresIn) {
    return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

function issueAccessToken(user, familyId) {
    if (!familyId) {
        throw new Error('A refresh token family is required for access-token issuance');
    }

    return signToken(
        {
            userId: user._id.toString(),
            role: user.role,
            type: 'access',
            familyId,
        },
        accessTokenTTL
    );
}

function issueRefreshToken(user, familyId = crypto.randomUUID()) {
    const jti = crypto.randomUUID();
    const token = signToken(
        {
            userId: user._id.toString(),
            type: 'refresh',
            jti,
            familyId,
        },
        refreshTokenTTL
    );

    return { token, jti, familyId };
}

function verifyToken(token) {
    return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
}

function hashRefreshToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

async function createSession(user, res) {
    const refresh = issueRefreshToken(user);
    const payload = verifyToken(refresh.token);
    const accessToken = issueAccessToken(user, refresh.familyId);

    await RefreshToken.create({
        userId: user._id,
        tokenHash: hashRefreshToken(refresh.token),
        jti: refresh.jti,
        familyId: refresh.familyId,
        expiresAt: new Date(payload.exp * 1000),
    });

    setAuthCookies(res, accessToken, refresh.token);
}

async function revokeRefreshFamiliesForUser(userId) {
    return RefreshToken.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
    );
}

async function revokeRefreshFamily(familyId) {
    if (!familyId) return;

    await RefreshToken.updateMany(
        { familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
    );
}

module.exports = {
    JWT_SECRET,
    signToken,
    issueAccessToken,
    issueRefreshToken,
    verifyToken,
    hashRefreshToken,
    createSession,
    revokeRefreshFamiliesForUser,
    revokeRefreshFamily,
};
