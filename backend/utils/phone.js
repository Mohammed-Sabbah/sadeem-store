const PALESTINIAN_PHONE_REGEX = /^(059|056)\d{7}$/;

/**
 * Normalizes a Palestinian mobile number (059 / 056) into local 10-digit format (e.g. 0591234567).
 * Accepts local (059xxxxxxx), international (+97059xxxxxxx / 0097059xxxxxxx / 97059xxxxxxx),
 * or missing-leading-zero (59xxxxxxx) inputs and strips formatting whitespace/dashes.
 * Returns null when the value is not a valid Palestinian mobile number.
 */
function normalizePalestinianPhone(value) {
    if (typeof value !== 'string') {
        return null;
    }

    let cleaned = value.trim().replace(/[\s()-]/g, '');
    if (!cleaned) {
        return null;
    }

    if (cleaned.startsWith('+970')) {
        cleaned = `0${cleaned.slice(4)}`;
    } else if (cleaned.startsWith('00970')) {
        cleaned = `0${cleaned.slice(5)}`;
    } else if (cleaned.startsWith('970')) {
        cleaned = `0${cleaned.slice(3)}`;
    } else if (/^5[96]\d{7}$/.test(cleaned)) {
        cleaned = `0${cleaned}`;
    }

    return PALESTINIAN_PHONE_REGEX.test(cleaned) ? cleaned : null;
}

function isValidPalestinianPhone(value) {
    return normalizePalestinianPhone(value) !== null;
}

module.exports = {
    PALESTINIAN_PHONE_REGEX,
    normalizePalestinianPhone,
    isValidPalestinianPhone,
};
