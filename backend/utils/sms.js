const crypto = require('crypto');
const { normalizePalestinianPhone } = require('./phone');

function generateOtp() {
    return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Sends an SMS message through the HiFive SMS gateway (https://high-five.co/).
 * Uses Node's built-in fetch so no extra HTTP client dependency is required.
 */
async function sendSms(message, sendTo) {
    const normalizedPhone = normalizePalestinianPhone(sendTo);
    if (!normalizedPhone) {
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

    const apiLink = process.env.HI_FIVE_LINK || process.env.SMS_PROVIDER_LINK;
    const apiKey = process.env.HI_FIVE_API_KEY || process.env.SMS_API_KEY;

    if (!apiLink) {
        if (process.env.NODE_ENV !== 'production') {
            console.log(`\x1b[33m[DEV SMS]\x1b[0m To: ${normalizedPhone} | Message: ${message}`);
            return { status: 'success', devFallback: true };
        }
        return {
            status: 'error',
            data: 'SMS service is not configured',
        };
    }

    try {
        const url = new URL(apiLink);
        url.searchParams.set('to', normalizedPhone);
        url.searchParams.set('message', message);

        const headers = {};
        if (apiKey) {
            headers.Authorization = `Bearer ${apiKey}`;
            headers['x-api-key'] = apiKey;
        }

        const response = await fetch(url.toString(), {
            method: 'POST',
            headers,
            signal: AbortSignal.timeout(10000),
        });

        const contentType = response.headers.get('content-type') || '';
        const payload = contentType.includes('application/json')
            ? await response.json()
            : await response.text();

        if (!response.ok) {
            return {
                status: 'error',
                data: typeof payload === 'string' ? payload : payload?.message || 'فشل إرسال الرسالة النصية',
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
};
