const crypto = require('crypto');
const { normalizePalestinianPhone } = require('./phone');

const DEFAULT_HI_FIVE_LINK = 'https://hi5sms.com/api.php';
const DEFAULT_TIMEOUT_MS = 10000;

const HI_FIVE_ERROR_CODES = {
    '-100': 'معاملات ناقصة في طلب إرسال الرسالة',
    '-110': 'بيانات المصادقة (اسم المستخدم أو كلمة المرور أو API Key) غير صحيحة',
    '-113': 'الرصيد غير كافٍ في مزود الرسائل',
    '-114': 'الإرسال من الموقع متوقف مؤقتاً',
    '-115': 'اسم المرسل غير متاح',
    '-116': 'اسم مرسل غير صالح',
    '-2': 'رقم المستلم غير صالح',
    '-999': 'فشل الإرسال من مزود الخدمة',
    u: 'حالة إرسال غير معروفة',
};

function generateOtp() {
    return crypto.randomInt(100000, 1000000).toString();
}

function getHiFiveConfig() {
    const rawLink = (process.env.HI_FIVE_LINK || process.env.SMS_PROVIDER_LINK || '').trim();
    const apiKey = (process.env.HI_FIVE_API_KEY || process.env.SMS_API_KEY || '').trim();
    const user = (process.env.HI_FIVE_USER || process.env.SMS_USER || '').trim();
    const pass = (process.env.HI_FIVE_PASS || process.env.SMS_PASS || '').trim();
    const sender = (process.env.HI_FIVE_SENDER || process.env.SMS_SENDER || '').trim();
    const hasCredentials = Boolean(apiKey || (user && pass));
    const apiLink = rawLink || (hasCredentials ? DEFAULT_HI_FIVE_LINK : '');
    const timeoutMs = Number(process.env.HI_FIVE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;

    return {
        apiLink,
        apiKey,
        user,
        pass,
        sender,
        hasCredentials,
        timeoutMs,
    };
}

function normalizeRecipients(sendTo) {
    const rawList = Array.isArray(sendTo)
        ? sendTo
        : typeof sendTo === 'string'
            ? sendTo.split(',').map((item) => item.trim()).filter(Boolean)
            : [];

    if (rawList.length === 0) {
        return null;
    }

    const normalized = [];
    for (const item of rawList) {
        const phone = normalizePalestinianPhone(String(item));
        if (!phone) {
            return null;
        }
        normalized.push(phone);
    }

    return normalized.join(',');
}

function applyAuthParams(searchParams, config) {
    if (config.apiKey) {
        searchParams.set('api_key', config.apiKey);
        return;
    }
    if (config.user && config.pass) {
        searchParams.set('user', config.user);
        searchParams.set('pass', config.pass);
    }
}

function buildOfficeAuthBody(config) {
    if (config.apiKey) {
        return { api_key: config.apiKey };
    }
    return { user: config.user, pass: config.pass };
}

async function readResponsePayload(response) {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        return response.json();
    }
    const text = await response.text();
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

function parseHiFiveTextError(trimmed) {
    if (!trimmed) {
        return {
            status: 'error',
            data: 'استجابة فارغة من مزود الرسائل',
        };
    }

    if (HI_FIVE_ERROR_CODES[trimmed]) {
        return {
            status: 'error',
            code: trimmed,
            data: HI_FIVE_ERROR_CODES[trimmed],
            raw: trimmed,
        };
    }

    const parts = trimmed.split(':');
    const resultCode = parts[0].trim();
    if (HI_FIVE_ERROR_CODES[resultCode] || resultCode.startsWith('-')) {
        return {
            status: 'error',
            code: resultCode,
            messageId: parts[1] || null,
            mobile: parts[2] || null,
            data: HI_FIVE_ERROR_CODES[resultCode] || trimmed,
            raw: trimmed,
        };
    }

    return null;
}

function parseSendSmsPayload(payload) {
    if (payload && typeof payload === 'object') {
        if (payload.status === 'error' || (typeof payload.code === 'number' && payload.code < 0)) {
            return {
                status: 'error',
                code: payload.code,
                data: payload.message || payload.data || 'فشل إرسال الرسالة النصية',
                raw: payload,
            };
        }
        return {
            status: 'success',
            ...payload,
        };
    }

    const trimmed = String(payload ?? '').trim();
    const errorResult = parseHiFiveTextError(trimmed);
    if (errorResult) {
        return errorResult;
    }

    const [resultCode, smsId, mobile] = trimmed.split(':');
    return {
        status: 'success',
        result: resultCode,
        messageId: smsId || null,
        mobile: mobile || null,
        raw: trimmed,
    };
}

/**
 * Sends an SMS message through the Hi5SMS HTTP API (https://hi5sms.com/api.php?comm=sendsms).
 * Uses Node's built-in fetch so no extra HTTP client dependency is required.
 */
async function sendSms(message, sendTo) {
    const normalizedRecipients = normalizeRecipients(sendTo);
    if (!normalizedRecipients) {
        return {
            status: 'error',
            data: 'رقم الهاتف غير صحيح',
        };
    }

    if (typeof message !== 'string' || !message.trim()) {
        return {
            status: 'error',
            data: 'يرجى اضافة رسالة',
        };
    }

    const config = getHiFiveConfig();

    if (!config.apiLink || !config.hasCredentials) {
        if (process.env.NODE_ENV !== 'production') {
            console.log(`\x1b[33m[DEV SMS]\x1b[0m To: ${normalizedRecipients} | Message: ${message}`);
            return { status: 'success', devFallback: true };
        }
        return {
            status: 'error',
            data: 'SMS service is not configured',
        };
    }

    if (!config.sender) {
        return {
            status: 'error',
            data: 'SMS sender is not configured',
        };
    }

    try {
        const url = new URL(config.apiLink);
        if (!url.searchParams.has('comm')) {
            url.searchParams.set('comm', 'sendsms');
        }
        applyAuthParams(url.searchParams, config);
        url.searchParams.set('to', normalizedRecipients);
        url.searchParams.set('message', message);
        url.searchParams.set('sender', config.sender);

        const response = await fetch(url.toString(), {
            method: 'GET',
            signal: AbortSignal.timeout(config.timeoutMs),
        });

        const payload = await readResponsePayload(response);

        if (!response.ok) {
            return {
                status: 'error',
                data: typeof payload === 'string' ? payload : payload?.message || 'فشل إرسال الرسالة النصية',
            };
        }

        return parseSendSmsPayload(payload);
    } catch {
        return {
            status: 'error',
            data: 'حدث خطا ما',
        };
    }
}

/**
 * Queries the Hi5SMS account balance (comm=chk_balance).
 */
async function checkBalance() {
    const config = getHiFiveConfig();
    if (!config.apiLink || !config.hasCredentials) {
        return {
            status: 'error',
            data: 'SMS service is not configured',
        };
    }

    try {
        const url = new URL(config.apiLink);
        url.searchParams.set('comm', 'chk_balance');
        applyAuthParams(url.searchParams, config);

        const response = await fetch(url.toString(), {
            method: 'GET',
            signal: AbortSignal.timeout(config.timeoutMs),
        });

        const payload = await readResponsePayload(response);
        if (!response.ok) {
            return {
                status: 'error',
                data: typeof payload === 'string' ? payload : payload?.message || 'فشل الاستعلام عن الرصيد',
            };
        }

        if (payload && typeof payload === 'object') {
            return payload;
        }

        const trimmed = String(payload ?? '').trim();
        const errorResult = parseHiFiveTextError(trimmed);
        if (errorResult) {
            return errorResult;
        }

        return {
            status: 'success',
            balance: trimmed,
        };
    } catch {
        return {
            status: 'error',
            data: 'حدث خطا ما',
        };
    }
}

async function postOfficeEndpoint(endpointPath, body) {
    const config = getHiFiveConfig();
    if (!config.apiLink || !config.hasCredentials) {
        return {
            status: 'error',
            data: 'SMS service is not configured',
        };
    }

    try {
        const baseLink = config.apiLink.replace(/\/+$/, '');
        const url = `${baseLink}/office/${endpointPath}`;

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                ...buildOfficeAuthBody(config),
                ...body,
            }),
            signal: AbortSignal.timeout(config.timeoutMs),
        });

        const payload = await readResponsePayload(response);
        if (!response.ok) {
            return {
                status: 'error',
                data: typeof payload === 'string' ? payload : payload?.message || 'فشل الاتصال بخدمة تقارير الرسائل',
            };
        }

        return payload;
    } catch {
        return {
            status: 'error',
            data: 'حدث خطا ما',
        };
    }
}

/**
 * Fetches sent SMS archive and delivery reports (/api.php/office/get_archive).
 */
async function getSmsArchive(filters = {}) {
    return postOfficeEndpoint('get_archive', filters);
}

/**
 * Fetches delivery report details for a specific message ID (/api.php/office/messagedetails).
 */
async function getSmsDetails(messageId, mobile = '') {
    return postOfficeEndpoint('messagedetails', {
        message_id: messageId,
        mobile,
    });
}

async function sendOtpSms(phoneNumber, otp, purpose = 'verification') {
    const message = purpose === 'password_reset'
        ? `رمز استعادة كلمة المرور في سديم هو: ${otp} (صالح لمدة 10 دقائق)`
        : `رمز تفعيل حسابك في سديم هو: ${otp} (صالح لمدة 10 دقائق)`;

    const result = await sendSms(message, phoneNumber);
    if (result && result.status === 'error') {
        const err = new Error(result.data || 'Failed to send SMS');
        err.statusCode = 502;
        throw err;
    }
    return result;
}

module.exports = {
    generateOtp,
    sendSms,
    sendOtpSms,
    checkBalance,
    getSmsArchive,
    getSmsDetails,
};
