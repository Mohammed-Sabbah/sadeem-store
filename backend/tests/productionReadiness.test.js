const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars-long';
}

const errorHandler = require('../middleware/errorHandler');
const { authenticate } = require('../middleware/auth');
const User = require('../models/User');
const RefreshToken = require('../models/refreshToken.model');
const JawwalPayment = require('../models/JawwalPayment.model');
const { issueAccessToken } = require('../utils/token');
const { releaseExpiredJawwalReservations } = require('../services/jawwalPayPayment.service');
const { connectDB } = require('../config/db');
const app = require('../app');

function createMockRes() {
    const res = {
        statusCode: 200,
        body: null,
        headersSent: false,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
    };
    return res;
}

describe('Production readiness safeguards', () => {
    it('maps Mongoose CastError to 400 instead of 500', () => {
        const res = createMockRes();
        const err = new Error('Cast to ObjectId failed');
        err.name = 'CastError';
        const origConsoleError = console.error;
        console.error = () => {};
        try {
            errorHandler(err, {}, res, () => {});
        } finally {
            console.error = origConsoleError;
        }
        assert.equal(res.statusCode, 400);
        assert.equal(res.body.msg, 'معرف غير صالح');
    });

    it('rejects missing DB URI in production instead of falling back to localhost', async () => {
        const prevEnv = process.env.NODE_ENV;
        const prevDbUrl = process.env.DB_URL;
        const prevMongoUri = process.env.MONGODB_URI;
        const origConsoleError = console.error;
        console.error = () => {};
        try {
            process.env.NODE_ENV = 'production';
            delete process.env.DB_URL;
            delete process.env.MONGODB_URI;
            await assert.rejects(
                () => connectDB(),
                /DB_URL or MONGODB_URI must be configured in production/
            );
        } finally {
            console.error = origConsoleError;
            process.env.NODE_ENV = prevEnv;
            if (prevDbUrl !== undefined) process.env.DB_URL = prevDbUrl;
            if (prevMongoUri !== undefined) process.env.MONGODB_URI = prevMongoUri;
        }
    });

    it('enforces mustChangePassword on protected endpoints while allowing change-password and me', async () => {
        const userId = new mongoose.Types.ObjectId();
        const familyId = 'fam-test-1';
        const token = issueAccessToken({ _id: userId, role: 'driver' }, familyId);

        const origUserFindById = User.findById;
        const origRefreshFindOne = RefreshToken.findOne;

        User.findById = async () => ({
            _id: userId,
            role: 'driver',
            status: 'active',
            isDeleted: false,
            mustChangePassword: true,
        });
        RefreshToken.findOne = async () => ({ _id: new mongoose.Types.ObjectId() });

        try {
            const blockedRes = createMockRes();
            let blockedNextCalled = false;
            await authenticate(
                { cookies: { accessToken: token }, originalUrl: '/api/delivery/driver/tasks' },
                blockedRes,
                () => {
                    blockedNextCalled = true;
                }
            );
            assert.equal(blockedNextCalled, false);
            assert.equal(blockedRes.statusCode, 403);
            assert.equal(blockedRes.body.code, 'MUST_CHANGE_PASSWORD');

            const allowedRes = createMockRes();
            let allowedNextCalled = false;
            await authenticate(
                { cookies: { accessToken: token }, originalUrl: '/api/auth/change-password' },
                allowedRes,
                () => {
                    allowedNextCalled = true;
                }
            );
            assert.equal(allowedNextCalled, true);
        } finally {
            User.findById = origUserFindById;
            RefreshToken.findOne = origRefreshFindOne;
        }
    });

    it('releaseExpiredJawwalReservations query includes unknown status payments', async () => {
        const origFind = JawwalPayment.find;
        let capturedQuery = null;
        JawwalPayment.find = (query) => {
            capturedQuery = query;
            return {
                sort: () => ({
                    limit: () => ({
                        lean: async () => [],
                    }),
                }),
            };
        };

        try {
            await releaseExpiredJawwalReservations({ limit: 10 });
            assert.ok(Array.isArray(capturedQuery?.status?.$in));
            assert.ok(capturedQuery.status.$in.includes('unknown'));
        } finally {
            JawwalPayment.find = origFind;
        }
    });

    it('GET /health returns 503 when MongoDB is disconnected', async () => {
        const healthLayer = app._router.stack.find(
            (layer) => layer.route && layer.route.path === '/health'
        );
        assert.ok(healthLayer);
        const handler = healthLayer.route.stack[0].handle;
        const res = createMockRes();
        await handler({}, res);
        assert.equal(res.statusCode, 503);
        assert.equal(res.body.status, 'error');
    });
});
