const crypto = require('crypto');
const { normalizePalestinianPhone } = require('./phone');

const DEFAULT_HI_FIVE_LINK = 'https://hi5sms.com/api.php';
const DEFAULT_TIMEOUT_MS = 25000;

const HI_FIVE_ERROR_CODES = {
    '-100': 'معاملات ناقصة في طلب إرسال الرسالة النصية',
    '-110': 'مفتاح المصادقة (API Key) غير صحيح أو غير صالح',
    '-113': 'الرصيد غير كافٍ في مزود خدمة الرسائل النصية',
    '-114': 'خدمة الإرسال متوقفة مؤقتاً من مزود الخدمة',
    '-115': 'اسم المرسل (Sender Name) غير متاح أو غير مفعل',
    '-116': 'اسم المرسل (Sender Name) غير صالح',
    '-2': 'رقم هاتف المستلم غير صالح',
    '-999': 'فشل إرسال الرسالة من مزود خدمة الرسائل النصية',
    u: 'حالة إرسال غير معروفة من مزود الخدمة',
};

function generateOtp() {
    return crypto.randomInt(100000, 1000000).toString();
}

function getSmsConfig() {
    const rawLink = (process.env.HI_FIVE_LINK || process.env.SMS_PROVIDER_LINK || '').trim();
    const apiKey = (process.env.HI_FIVE_API_KEY || process.env.SMS_API_KEY || '').trim();
    const sender = (process.env.HI_FIVE_SENDER || process.env.SMS_SENDER || '').trim();
    const apiLink = rawLink || (apiKey ? DEFAULT_HI_FIVE_LINK : '');
    const parsedTimeout = Number(process.env.HI_FIVE_TIMEOUT_MS || process.env.SMS_TIMEOUT_MS);
    const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0
        ? parsedTimeout
        : DEFAULT_TIMEOUT_MS;

    return {
        apiLink,
        apiKey,
        sender,
        timeoutMs,
    };
}

function validateSmsConfig(config, { requireSender = false, allowDevFallback = false } = {}) {
    if (!config.apiLink || !config.apiKey) {
        if (allowDevFallback && process.env.NODE_ENV !== 'production') {
            return { ok: true, devFallback: true };
        }
        if (!config.apiLink) {
            return { ok: false, error: 'رابط خدمة الرسائل النصية (API Link) غير مهيأ' };
        }
        return { ok: false, error: 'مفتاح خدمة الرسائل النصية (API Key) غير مهيأ' };
    }

    try {
        const parsed = new URL(config.apiLink);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return { ok: false, error: 'رابط خدمة الرسائل النصية (API Link) غير صالح' };
        }
    } catch {
        return { ok: false, error: 'رابط خدمة الرسائل النصية (API Link) غير صالح' };
    }

    if (requireSender && !config.sender) {
        return { ok: false, error: 'اسم المرسل (Sender Name) غير مهيأ' };
    }

    return { ok: true, devFallback: false };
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

async function readResponsePayload(response) {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        try {
            return await response.json();
        } catch {
            return null;
        }
    }

    const text = await response.text();
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

function formatHttpError(status, payload, defaultMessage) {
    if (status === 401 || status === 403) {
        return 'بيانات المصادقة (API Key) غير صحيحة أو غير مصرح بها';
    }
    if (status >= 500) {
        return 'مزود خدمة الرسائل النصية غير متاح حالياً';
    }
    if (typeof payload === 'string' && payload.trim()) {
        return payload.trim();
    }
    if (payload && typeof payload === 'object') {
        const msg = payload.message || payload.data || payload.error;
        if (typeof msg === 'string' && msg.trim()) {
            return msg.trim();
        }
    }
    return `${defaultMessage} (رمز الحالة ${status})`;
}

function formatFetchError(err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        return 'انتهت مهلة الاتصال بمزود خدمة الرسائل النصية';
    }
    return 'تعذر الاتصال بمزود خدمة الرسائل النصية، يرجى المحاولة لاحقاً';
}

function logSmsFetchError(action, err, config) {
    let host = 'unknown';
    try {
        host = new URL(config.apiLink).host;
    } catch {
        // Ignore invalid URL during error logging
    }
    const cause = err && err.cause ? (err.cause.code || err.cause.message || String(err.cause)) : undefined;
    console.error(`[SMS] ${action} failed`, {
        host,
        timeoutMs: config.timeoutMs,
        name: err?.name,
        message: err?.message,
        ...(cause ? { cause } : {}),
    });
}

function parseHiFiveTextError(trimmed) {
    if (!trimmed) {
        return {
            status: 'error',
            data: 'استجابة فارغة من مزود خدمة الرسائل النصية',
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
            data: HI_FIVE_ERROR_CODES[resultCode] || `رمز خطأ من مزود الرسائل (${resultCode})`,
            raw: trimmed,
        };
    }

    return null;
}

function parseSendSmsPayload(payload) {
    if (payload === null || payload === undefined) {
        return {
            status: 'error',
            data: 'استجابة غير صالحة من مزود خدمة الرسائل النصية',
        };
    }

    if (typeof payload === 'object') {
        if (payload.status === 'error' || (typeof payload.code === 'number' && payload.code < 0)) {
            return {
                status: 'error',
                code: payload.code,
                data: payload.message || payload.data || 'فشل إرسال الرسالة النصية من مزود الخدمة',
                raw: payload,
            };
        }
        return {
            status: 'success',
            ...payload,
        };
    }

    const trimmed = String(payload).trim();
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
 * Sends an SMS message through the configured Hi5SMS-compatible HTTP API
 * using api_key, apiLink, and sender name.
 */
async function sendSms(message, sendTo, { allowDevFallback = true } = {}) {
    const normalizedRecipients = normalizeRecipients(sendTo);
    if (!normalizedRecipients) {
        return {
            status: 'error',
            data: 'رقم الهاتف غير صالح أو غير مدعوم',
        };
    }

    if (typeof message !== 'string' || !message.trim()) {
        return {
            status: 'error',
            data: 'نص الرسالة مطلوب ولا يمكن أن يكون فارغاً',
        };
    }

    const config = getSmsConfig();
    const check = validateSmsConfig(config, { requireSender: true, allowDevFallback });
    if (!check.ok) {
        return {
            status: 'error',
            code: 'configuration',
            data: check.error,
        };
    }

    if (check.devFallback) {
        console.log(`\x1b[33m[DEV SMS]\x1b[0m To: ${normalizedRecipients} | Message: ${message}`);
        return { status: 'success', devFallback: true };
    }

    try {
        const url = new URL(config.apiLink);
        if (!url.searchParams.has('comm')) {
            url.searchParams.set('comm', 'sendsms');
        }
        url.searchParams.set('api_key', config.apiKey);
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
                data: formatHttpError(response.status, payload, 'فشل إرسال الرسالة النصية'),
            };
        }

        return parseSendSmsPayload(payload);
    } catch (err) {
        logSmsFetchError('sendSms', err, config);
        return {
            status: 'error',
            data: formatFetchError(err),
        };
    }
}

/**
 * Queries the SMS provider account balance (comm=chk_balance).
 */
async function checkBalance() {
    const config = getSmsConfig();
    const check = validateSmsConfig(config);
    if (!check.ok) {
        return {
            status: 'error',
            data: check.error,
        };
    }

    try {
        const url = new URL(config.apiLink);
        url.searchParams.set('comm', 'chk_balance');
        url.searchParams.set('api_key', config.apiKey);

        const response = await fetch(url.toString(), {
            method: 'GET',
            signal: AbortSignal.timeout(config.timeoutMs),
        });

        const payload = await readResponsePayload(response);
        if (!response.ok) {
            return {
                status: 'error',
                data: formatHttpError(response.status, payload, 'فشل الاستعلام عن رصيد الرسائل'),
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
    } catch (err) {
        logSmsFetchError('checkBalance', err, config);
        return {
            status: 'error',
            data: formatFetchError(err),
        };
    }
}

async function postOfficeEndpoint(endpointPath, body) {
    const config = getSmsConfig();
    const check = validateSmsConfig(config);
    if (!check.ok) {
        return {
            status: 'error',
            data: check.error,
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
                api_key: config.apiKey,
                ...body,
            }),
            signal: AbortSignal.timeout(config.timeoutMs),
        });

        const payload = await readResponsePayload(response);
        if (!response.ok) {
            return {
                status: 'error',
                data: formatHttpError(response.status, payload, 'فشل الاتصال بخدمة تقارير الرسائل'),
            };
        }

        return payload;
    } catch (err) {
        logSmsFetchError(`office/${endpointPath}`, err, config);
        return {
            status: 'error',
            data: formatFetchError(err),
        };
    }
}

/**
 * Fetches sent SMS archive and delivery reports (/office/get_archive).
 */
async function getSmsArchive(filters = {}) {
    return postOfficeEndpoint('get_archive', filters);
}

/**
 * Fetches delivery report details for a specific message ID (/office/messagedetails).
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
        const err = new Error(result.data || 'تعذر إرسال رمز التحقق عبر الرسائل النصية');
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
