const { STORE_TYPE } = require('../constants/enums');
const { SELLER_ANALYTICS_TIMEZONE } = require('../constants/sellerDashboard');
const createError = require('./error');

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const storeTimeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: SELLER_ANALYTICS_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

function isValidTimeFormat(value) {
    return typeof value === 'string' && TIME_HH_MM_REGEX.test(value.trim());
}

function parseTimeToMinutes(value) {
    if (!isValidTimeFormat(value)) return null;
    const [hours, minutes] = value.trim().split(':').map(Number);
    return hours * 60 + minutes;
}

function getStoreType(store) {
    return store?.storeType === STORE_TYPE.RESTAURANT
        ? STORE_TYPE.RESTAURANT
        : STORE_TYPE.GENERAL;
}

function isRestaurantStore(store) {
    return getStoreType(store) === STORE_TYPE.RESTAURANT;
}

function getCurrentLocalMinutes(now = new Date()) {
    const parts = Object.fromEntries(
        storeTimeFormatter.formatToParts(now).map(({ type, value }) => [type, Number(value)])
    );
    const hour = Number(parts.hour) % 24;
    const minute = Number(parts.minute);
    return hour * 60 + minute;
}

function isStoreOpenNow(store, now = new Date()) {
    if (store?.isTemporarilyPaused) {
        return false;
    }

    if (!isRestaurantStore(store)) {
        return true;
    }

    const openMinutes = parseTimeToMinutes(store.openingTime);
    const closeMinutes = parseTimeToMinutes(store.closingTime);
    if (openMinutes === null || closeMinutes === null || openMinutes === closeMinutes) {
        return false;
    }

    const currentMinutes = getCurrentLocalMinutes(now);
    if (openMinutes < closeMinutes) {
        return currentMinutes >= openMinutes && currentMinutes < closeMinutes;
    }

    // Past-midnight operating window (e.g., 18:00 to 02:00)
    return currentMinutes >= openMinutes || currentMinutes < closeMinutes;
}

function assertStoreIsOpen(store, now = new Date()) {
    if (store?.isTemporarilyPaused) {
        throw createError('المتجر متوقف مؤقتاً عن استقبال الطلبات.', 409);
    }
    if (isRestaurantStore(store) && !isStoreOpenNow(store, now)) {
        throw createError('المطعم مغلق حالياً.', 409);
    }
}

module.exports = {
    TIME_HH_MM_REGEX,
    isValidTimeFormat,
    parseTimeToMinutes,
    getStoreType,
    isRestaurantStore,
    getCurrentLocalMinutes,
    isStoreOpenNow,
    assertStoreIsOpen,
};
