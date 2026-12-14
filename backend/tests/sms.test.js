const test = require('node:test');
const assert = require('node:assert/strict');
const {
    sendSms,
    sendOtpSms,
    checkBalance,
    getSmsArchive,
    getSmsDetails,
} = require('../utils/sms');

const SMS_ENV_KEYS = [
    'NODE_ENV',
    'HI_FIVE_LINK',
    'SMS_PROVIDER_LINK',
    'HI_FIVE_API_KEY',
    'SMS_API_KEY',
    'HI_FIVE_USER',
    'SMS_USER',
    'HI_FIVE_PASS',
    'SMS_PASS',
    'HI_FIVE_SENDER',
    'SMS_SENDER',
];

function saveEnv() {
    const snapshot = {};
    for (const key of SMS_ENV_KEYS) {
        snapshot[key] = process.env[key];
    }
    return snapshot;
}

function restoreEnv(snapshot) {
    for (const key of SMS_ENV_KEYS) {
        if (snapshot[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = snapshot[key];
        }
    }
}

function clearSmsEnv() {
    for (const key of SMS_ENV_KEYS) {
        if (key !== 'NODE_ENV') {
            delete process.env[key];
        }
    }
}

test('sendSms uses dev fallback in non-production when credentials are missing', async () => {
    const snapshot = saveEnv();
    const originalFetch = global.fetch;
    let fetchCalled = false;

    try {
        clearSmsEnv();
        process.env.NODE_ENV = 'development';
        process.env.HI_FIVE_LINK = 'https://hi5sms.com/api.php';
        global.fetch = async () => {
            fetchCalled = true;
            throw new Error('should not be called');
        };

        const result = await sendSms('Test message', '0591234567');
        assert.equal(fetchCalled, false);
        assert.equal(result.status, 'success');
        assert.equal(result.devFallback, true);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('sendSms builds Hi5SMS GET request with api_key and sender and parses success response', async () => {
    const snapshot = saveEnv();
    const originalFetch = global.fetch;
    let capturedUrl = null;
    let capturedOptions = null;

    try {
        clearSmsEnv();
        process.env.HI_FIVE_LINK = 'https://hi5sms.com/api.php';
        process.env.HI_FIVE_API_KEY = 'test-api-key';
        process.env.HI_FIVE_SENDER = 'SADEEM';

        global.fetch = async (url, options) => {
            capturedUrl = new URL(url);
            capturedOptions = options;
            return new Response('1:20031:0591234567', {
                status: 200,
                headers: { 'content-type': 'text/plain' },
            });
        };

        const result = await sendSms('رمز التفعيل: 123456', '+970591234567');

        assert.equal(capturedOptions.method, 'GET');
        assert.equal(capturedUrl.origin + capturedUrl.pathname, 'https://hi5sms.com/api.php');
        assert.equal(capturedUrl.searchParams.get('comm'), 'sendsms');
        assert.equal(capturedUrl.searchParams.get('api_key'), 'test-api-key');
        assert.equal(capturedUrl.searchParams.get('to'), '0591234567');
        assert.equal(capturedUrl.searchParams.get('message'), 'رمز التفعيل: 123456');
        assert.equal(capturedUrl.searchParams.get('sender'), 'SADEEM');

        assert.equal(result.status, 'success');
        assert.equal(result.result, '1');
        assert.equal(result.messageId, '20031');
        assert.equal(result.mobile, '0591234567');
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('sendSms falls back to user and pass auth when api_key is unset', async () => {
    const snapshot = saveEnv();
    const originalFetch = global.fetch;
    let capturedUrl = null;

    try {
        clearSmsEnv();
        process.env.HI_FIVE_USER = 'demo_user';
        process.env.HI_FIVE_PASS = 'demo_pass';
        process.env.HI_FIVE_SENDER = 'SADEEM';

        global.fetch = async (url) => {
            capturedUrl = new URL(url);
            return new Response('1:991:0561234567', { status: 200 });
        };

        const result = await sendSms('Hello', '0561234567');
        assert.equal(result.status, 'success');
        assert.equal(capturedUrl.origin + capturedUrl.pathname, 'https://hi5sms.com/api.php');
        assert.equal(capturedUrl.searchParams.get('user'), 'demo_user');
        assert.equal(capturedUrl.searchParams.get('pass'), 'demo_pass');
        assert.equal(capturedUrl.searchParams.get('api_key'), null);
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('sendSms and sendOtpSms treat Hi5SMS error codes in 200 OK text body as failures', async () => {
    const snapshot = saveEnv();
    const originalFetch = global.fetch;

    try {
        clearSmsEnv();
        process.env.HI_FIVE_API_KEY = 'test-api-key';
        process.env.HI_FIVE_SENDER = 'SADEEM';

        global.fetch = async () => new Response('-113', { status: 200 });
        const insufficient = await sendSms('Test', '0591234567');
        assert.equal(insufficient.status, 'error');
        assert.equal(insufficient.code, '-113');

        global.fetch = async () => new Response('-999:20031:0591234567', { status: 200 });
        await assert.rejects(
            () => sendOtpSms('0591234567', '123456', 'verification'),
            (err) => err.statusCode === 502
        );
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});

test('checkBalance, getSmsArchive, and getSmsDetails call documented Hi5SMS endpoints', async () => {
    const snapshot = saveEnv();
    const originalFetch = global.fetch;
    const calls = [];

    try {
        clearSmsEnv();
        process.env.HI_FIVE_LINK = 'https://hi5sms.com/api.php';
        process.env.HI_FIVE_API_KEY = 'test-api-key';

        global.fetch = async (url, options) => {
            calls.push({ url, options });
            if (url.includes('comm=chk_balance')) {
                return new Response('150.5', { status: 200 });
            }
            return new Response(JSON.stringify({ status: 'success', code: 999 }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
            });
        };

        const balanceRes = await checkBalance();
        assert.equal(balanceRes.status, 'success');
        assert.equal(balanceRes.balance, '150.5');

        const archiveRes = await getSmsArchive({ from_time: '2026-09-01', DisplayLength: 20 });
        assert.equal(archiveRes.status, 'success');
        assert.equal(calls[1].url, 'https://hi5sms.com/api.php/office/get_archive');
        assert.equal(calls[1].options.method, 'POST');
        assert.deepEqual(JSON.parse(calls[1].options.body), {
            api_key: 'test-api-key',
            from_time: '2026-09-01',
            DisplayLength: 20,
        });

        const detailsRes = await getSmsDetails(12345, '0591234567');
        assert.equal(detailsRes.status, 'success');
        assert.equal(calls[2].url, 'https://hi5sms.com/api.php/office/messagedetails');
        assert.deepEqual(JSON.parse(calls[2].options.body), {
            api_key: 'test-api-key',
            message_id: 12345,
            mobile: '0591234567',
        });
    } finally {
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});
