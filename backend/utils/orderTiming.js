const { ORDER_GROUP_STATUS, PAYMENT_STATUS } = require('../constants/enums');
const error = require('./error');
const { isRestaurantStore, isStoreOpenNow } = require('./storeHours');
const { SELLER_ANALYTICS_TIMEZONE: timeZone } = require('../constants/sellerDashboard');

const MAX_DELAY_MS = 48 * 60 * 60 * 1000;

function normalizeTiming({ orderTiming = 'immediate', scheduledAt = null } = {}) {
    if (orderTiming === 'immediate') {
        if (scheduledAt !== null) throw error('لا يمكن تحديد موعد لطلب فوري');
        return { orderTiming, scheduledAt: null };
    }
    if (orderTiming !== 'scheduled') throw error('نوع موعد الطلب غير صالح');
    if (!scheduledAt) throw error('يرجى تحديد موعد الطلب');

    // Require an absolute instant. Reject calendar rollovers that Date.parse normalizes.
    const match = typeof scheduledAt === 'string' &&
        /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(scheduledAt);
    if (!match || !Number.isFinite(Date.parse(scheduledAt)) ||
        new Date(match[1]).toISOString().slice(0, 10) !== match[1]) {
        throw error('موعد الطلب غير صالح');
    }
    return { orderTiming, scheduledAt: new Date(scheduledAt).toISOString() };
}

function validateTiming(timing, stores, submittedAt, paidSettlement = false) {
    if (timing.orderTiming !== 'scheduled') return;
    if (stores.length !== 1 || !isRestaurantStore(stores[0])) {
        throw error('الجدولة متاحة لطلبات المطاعم فقط');
    }
    // A captured payment retains the already validated instant, even after it passes.
    if (paidSettlement) return;
    const scheduled = new Date(timing.scheduledAt);
    const delay = scheduled.getTime() - submittedAt.getTime();
    if (delay <= 0) throw error('يجب أن يكون موعد الطلب في المستقبل');
    if (delay > MAX_DELAY_MS) throw error('لا يمكن جدولة الطلب لأكثر من 48 ساعة');
    if (!isStoreOpenNow(stores[0], scheduled)) throw error('الموعد المحدد خارج أوقات عمل المطعم');
}

function timingSummary(group) {
    return { orderTiming: group?.orderTiming ?? 'immediate', scheduledAt: group?.scheduledAt ?? null };
}

function deliveryTimingBlock(group, now = new Date()) {
    if (group?.orderTiming !== 'scheduled') return null;
    const at = group.scheduledAt;
    if (!(at instanceof Date) || !Number.isFinite(at.getTime())) {
        return Object.assign(error('موعد الطلب المجدول مفقود أو غير صالح', 409),
            { code: 'INVALID_ORDER_SCHEDULE' });
    }
    if (now < at) {
        return Object.assign(error('لا يمكن إنشاء مهمة توصيل قبل الموعد المحدد للطلب', 409),
            { code: 'SCHEDULED_ORDER_NOT_DUE', details: { scheduledAt: at.toISOString() } });
    }
    return null;
}

function scheduledPaymentBlock(group, order) {
    if (group?.orderTiming === 'scheduled' && (group.paymentStatus !== PAYMENT_STATUS.PAID ||
        order.paymentStatus !== PAYMENT_STATUS.PAID || group.status === ORDER_GROUP_STATUS.CANCELLED)) {
        return error('لا يمكن توصيل طلب ملغى أو غير مدفوع', 409);
    }
    return null;
}

function deliveryWaitingSince(order, group) {
    const readyAt = order.updatedAt || order.createdAt;
    return group?.orderTiming === 'scheduled' && group.scheduledAt > readyAt ? group.scheduledAt : readyAt;
}

const dateFormat = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone, hour: 'numeric', minute: '2-digit', hour12: true,
});

function timingMessage(group) {
    if (group?.orderTiming !== 'scheduled') return '⚡ نوع الطلب: فوري';
    const label = '📅 نوع الطلب: مجدول';
    const at = group.scheduledAt && new Date(group.scheduledAt);
    if (!at || !Number.isFinite(at.getTime())) return label;
    return label + '\n🗓 تاريخ الطلب المحدد: ' + dateFormat.format(at) + '\n🕐 الموعد المحدد: ' + timeFormat.format(at);
}

module.exports = { normalizeTiming, validateTiming, timingSummary, deliveryTimingBlock, scheduledPaymentBlock, deliveryWaitingSince, timingMessage };
