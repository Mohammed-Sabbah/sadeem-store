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
    'HI_FIVE_SENDER',
    'SMS_SENDER',
    'HI_FIVE_TIMEOUT_MS',
    'SMS_TIMEOUT_MS',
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

test('sendSms uses dev fallback in non-production when API key is missing', async () => {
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

test('sendSms returns logical Arabic errors for invalid inputs and missing config', async () => {
    const snapshot = saveEnv();

    try {
        clearSmsEnv();
        const invalidPhone = await sendSms('Test message', '12345');
        assert.equal(invalidPhone.status, 'error');
        assert.match(invalidPhone.data, /رقم الهاتف/);

        const emptyMessage = await sendSms('   ', '0591234567');
        assert.equal(emptyMessage.status, 'error');
        assert.match(emptyMessage.data, /نص الرسالة/);

        process.env.NODE_ENV = 'production';
        const missingLink = await sendSms('Test', '0591234567');
        assert.equal(missingLink.status, 'error');
        assert.match(missingLink.data, /API Link/);

        process.env.HI_FIVE_LINK = 'https://hi5sms.com/api.php';
        const missingKey = await sendSms('Test', '0591234567');
        assert.equal(missingKey.status, 'error');
        assert.match(missingKey.data, /API Key/);

        process.env.HI_FIVE_API_KEY = 'test-api-key';
        const missingSender = await sendSms('Test', '0591234567');
        assert.equal(missingSender.status, 'error');
        assert.match(missingSender.data, /Sender Name/);

        process.env.HI_FIVE_LINK = 'not-a-valid-url';
        process.env.HI_FIVE_SENDER = 'SADEEM';
        const invalidLink = await sendSms('Test', '0591234567');
        assert.equal(invalidLink.status, 'error');
        assert.match(invalidLink.data, /غير صالح/);
    } finally {
        restoreEnv(snapshot);
    }
});

test('sendSms builds Hi5SMS GET request with api_key, apiLink, and sender and parses success response', async () => {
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

test('sendSms and sendOtpSms handle HTTP, timeout, network, and Hi5SMS error codes logically', async () => {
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
        assert.match(insufficient.data, /الرصيد/);

        global.fetch = async () => new Response('Unauthorized', { status: 401 });
        const unauthorized = await sendSms('Test', '0591234567');
        assert.equal(unauthorized.status, 'error');
        assert.match(unauthorized.data, /API Key/);

        global.fetch = async () => {
            const err = new Error('Timed out');
            err.name = 'TimeoutError';
            throw err;
        };
        const timedOut = await sendSms('Test', '0591234567');
        assert.equal(timedOut.status, 'error');
        assert.match(timedOut.data, /انتهت مهلة/);

        global.fetch = async () => new Response('-999:20031:0591234567', { status: 200 });
        await assert.rejects(
            () => sendOtpSms('0591234567', '123456', 'verification'),
            (err) => err.statusCode === 502 && /فشل إرسال/.test(err.message)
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

test('sendOtpSms prints the OTP code to the server console', async () => {
    const snapshot = saveEnv();
    const originalLog = console.log;
    const logs = [];

    try {
        clearSmsEnv();
        process.env.NODE_ENV = 'development';
        console.log = (...args) => logs.push(args.join(' '));

        const result = await sendOtpSms('0591234567', '654321', 'verification');
        assert.equal(result.status, 'success');
        assert.ok(logs.some((line) => line.includes('654321') && line.includes('0591234567')));
    } finally {
        console.log = originalLog;
        restoreEnv(snapshot);
    }
});

test('sendSms logs safe fetch failure details without leaking apiKey and respects timeout override', async () => {
    const snapshot = saveEnv();
    const originalFetch = global.fetch;
    const originalError = console.error;
    const errorLogs = [];

    try {
        clearSmsEnv();
        process.env.HI_FIVE_API_KEY = 'secret-test-key';
        process.env.HI_FIVE_SENDER = 'SADEEM';
        process.env.HI_FIVE_TIMEOUT_MS = '15000';
        console.error = (...args) => errorLogs.push(args.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join(' '));

        global.fetch = async () => {
            const err = new Error('The operation was aborted due to timeout');
            err.name = 'TimeoutError';
            throw err;
        };

        const result = await sendSms('Test', '0591234567');
        assert.equal(result.status, 'error');
        assert.match(result.data, /انتهت مهلة/);
        assert.equal(errorLogs.length, 1);
        assert.match(errorLogs[0], /sendSms failed/);
        assert.match(errorLogs[0], /hi5sms\.com/);
        assert.match(errorLogs[0], /15000/);
        assert.equal(errorLogs[0].includes('secret-test-key'), false);
    } finally {
        console.error = originalError;
        global.fetch = originalFetch;
        restoreEnv(snapshot);
    }
});
