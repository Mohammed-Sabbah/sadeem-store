const { timingMessage } = require('../utils/orderTiming');
const { SELLER_ANALYTICS_TIMEZONE: timeZone } = require('../constants/sellerDashboard');
const OrderSms = require('../models/OrderSms.model');
const Store = require('../models/Store');
const User = require('../models/User');
const { ROLE, STATUS, APPROVE_STATUS } = require('../constants/enums');
const { normalizePalestinianPhone } = require('../utils/phone');
const sms = require('../utils/sms');

const DEFAULT_ORDER_ADMIN_PHONE =
    process.env.ORDER_ADMIN_PHONE?.trim() || '0566487087';

function singleLine(value) {
    return value.replace(/\s+/g, ' ').trim();
}

// JavaScript string lengths count UTF-16 code units, including spaces and punctuation.
const ADMIN_LIMIT = 70;
const adminDate = new Intl.DateTimeFormat('en-GB', {
    timeZone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function adminText(value) {
    return singleLine(value.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D\u20E3]/gu, ''));
}

function shorten(value, limit) {
    if (value.length <= limit) return value;
    return value.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + '…';
}

function productSummary(lines, room) {
    if (room <= 0) return '';
    let details = '';
    for (const line of lines) {
        const next = details ? details + ' ' + line : line;
        if (next.length > room) {
            if (details) return details.length < room ? details + '…' : details;
            const partial = shorten(line, room);
            return /× [^…]/u.test(partial) ? partial : '';
        }
        details = next;
    }
    return details;
}

function adminMessage(group, sections, buyerName) {
    let type = 'طلب فوري';
    if (group.orderTiming === 'scheduled') {
        type = 'طلب مجدول';
        const at = group.scheduledAt && new Date(group.scheduledAt);
        if (at && Number.isFinite(at.getTime())) type += ' ' + adminDate.format(at).replace(',', '');
    }
    const prefix = type + ' من ';
    const names = sections.map(({ name }) => adminText(name) || 'متجر');
    const stores = names.join('، ') || 'متجر';
    const buyer = adminText(buyerName) || 'غير معروف';
    const first = buyer.split(' ')[0];
    if (sections.length > 1) {
        const grouped = sections.map(({ lines }, i) => names[i] + ' ' + adminText(lines.join(' ')));
        const full = prefix + grouped.join('، ') + ' للزبون ' + buyer;
        if (full.length <= ADMIN_LIMIT) return full;
    }
    const products = sections.length === 1 ? sections[0].lines.map(adminText) : [];
    for (const suffix of [' للزبون ' + buyer, ' للزبون ' + first, ' ' + first, '']) {
        const message = prefix + stores + suffix;
        if (message.length > ADMIN_LIMIT) continue;
        const details = productSummary(products, ADMIN_LIMIT - message.length - 1);
        return details ? message + ' ' + details : message;
    }
    return prefix + shorten(stores, ADMIN_LIMIT - prefix.length);
}

async function queueOrderSms(group, stores, session) {
    const timing = timingMessage(group);
    const sections = stores.map(store => ({
        store,
        name: singleLine(store.storeName || 'متجر'),
        lines: store.items.map(item => `${item.quantity} × ${singleLine(item.productTitle)}`),
    }));
    const jobs = sections.map(({ store, lines }) => ({
        orderGroupId: group._id,
        recipientId: store.ownerId,
        role: ROLE.SELLER,
        storeId: store.storeId,
        message: ['طلب جديد من سديم:', ...lines, timing].join('\n'),
    }));

    const buyer = await User.findById(group.userId).select('name').session(session).lean();
    const buyerName = singleLine(buyer?.name || 'غير معروف');
    jobs.push({
        orderGroupId: group._id,
        role: ROLE.ADMIN,
        message: adminMessage(group, sections, buyerName),
    });
    await OrderSms.insertMany(jobs, { session });
}

async function recipientPhone(job) {
    if (job.role === ROLE.ADMIN) {
        // Older checkouts could queue one job per admin. Select only one per group.
        if (job.recipientId) {
            const first = await OrderSms.findOne({ orderGroupId: job.orderGroupId, role: ROLE.ADMIN })
                .sort({ recipientId: 1 }).select('_id').lean();
            if (!job._id.equals(first?._id)) return null;
        }
        return normalizePalestinianPhone(DEFAULT_ORDER_ADMIN_PHONE);
    }
    const account = await User.findOne({
        _id: job.recipientId,
        role: job.role,
        status: STATUS.ACTIVE,
        isDeleted: { $ne: true },
        isPhoneVerified: true,
    }).select('phoneNumber').lean();
    const phone = normalizePalestinianPhone(account?.phoneNumber);
    if (!phone) return null;
    const ownsStore = await Store.exists({
        _id: job.storeId,
        ownerId: job.recipientId,
        status: STATUS.ACTIVE,
        approveStatus: APPROVE_STATUS.APPROVED,
        isDeleted: { $ne: true },
    });
    return ownsStore ? phone : null;
}

async function submit(message, phone) {
    try {
        const result = await sms.sendSms(message, phone, { allowDevFallback: false });
        if (result.status === 'success') {
            return { status: 'accepted', providerMessageId: result.messageId };
        }
        if (result.code && result.code !== 'u') {
            return { status: 'failed', reason: String(result.code) };
        }
    } catch {
        // A network error may occur after the provider accepted the message.
    }
    return { status: 'unknown', reason: 'unconfirmed_submission' };
}

async function dispatchOne() {
    const job = await OrderSms.findOne({ status: 'queued' }).sort({ createdAt: 1 }).lean();
    if (!job) return false;
    const phone = await recipientPhone(job);
    // Only one worker can cross the submission boundary. Never replay an ambiguous send.
    const claim = await OrderSms.updateOne(
        { _id: job._id, status: 'queued' },
        { $set: { status: 'sending' }, $unset: { message: 1 } }
    );
    if (!claim.modifiedCount) return true;
    // Also guard older admin jobs already in the queue.
    const message = job.role === ROLE.ADMIN && job.message?.length > ADMIN_LIMIT
        ? shorten(job.message, ADMIN_LIMIT) : job.message;
    const outcome = phone
        ? await submit(message, phone)
        : { status: 'skipped', reason: 'ineligible_recipient' };
    await OrderSms.updateOne({ _id: job._id, status: 'sending' }, { $set: outcome });
    if (outcome.status !== 'accepted') {
        console.warn('[order-sms]', String(job._id), outcome.status, outcome.reason);
    }
    return true;
}

function startDispatcher() {
    let busy = false;
    async function run() {
        if (busy) return;
        busy = true;
        try {
            // A process can exit between submitting a message and saving its receipt.
            await OrderSms.updateMany(
                { status: 'sending', updatedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) } },
                { $set: { status: 'unknown', reason: 'interrupted_submission' } }
            );
            for (let i = 0; i < 25; i++) {
                if (!await dispatchOne()) break;
            }
        } catch {
            console.warn('[order-sms] Dispatch interrupted. Queued jobs will resume.');
        } finally {
            busy = false;
        }
    }
    void run();
    return setInterval(run, 3000).unref();
}

module.exports = { queueOrderSms, dispatchOne, startDispatcher };
