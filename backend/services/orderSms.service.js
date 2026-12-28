const { timingMessage } = require('../utils/orderTiming');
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
    const header = sections.length === 1
        ? `طلب جديد من ${sections[0].name} للزبون ${buyerName}`
        : `طلب جديد للزبون ${buyerName}`;
    const products = sections.flatMap(({ name, lines }) =>
        sections.length === 1 ? lines : [`${name}:`, ...lines]);
    jobs.push({
        orderGroupId: group._id,
        role: ROLE.ADMIN,
        message: [header, ...products, timing].join('\n'),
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
    const outcome = phone
        ? await submit(job.message, phone)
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
