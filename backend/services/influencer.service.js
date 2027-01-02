const User = require('../models/User');
const { agora } = require('../utils/coupon');
const Coupon = require('../models/Coupon.model');
const Usage = require('../models/CouponUsage.model');
const Transaction = require('../models/Transaction.model');
const { ROLE, STATUS, TRANSACTION_TYPE: T, TRANSACTION_STATUS, INFLUENCER_TRANSACTION_TYPES } = require('../constants/enums');
const { withMongoTransaction } = require('../config/db');
const { recordAuditLog } = require('./auditLog.service');
const { withWalletIdempotency } = require('./walletIdempotency');
const { createTransaction } = require('./transaction.service');
const { escapeRegex } = require('../utils');
const { parsePositiveMoney, roundMoney } = require('../utils/wallet');
const error = require('../utils/error');

const profileFilter = { role: ROLE.USER, influencerProfile: { $type: 'object' } };
const activeUser = { role: ROLE.USER, status: STATUS.ACTIVE, isDeleted: false, isPhoneVerified: true };
const publicCoupon = 'code discountPercentage discountMethod discountAmount fixedRewardAmount startsAt maximumDiscountAmount expiresAt isActive influencerId';

async function setProfile(userId, isActive, actorId, create = false) {
    return withMongoTransaction(async session => {
        const filter = create ? { ...activeUser, influencerProfile: { $exists: false } }
            : { ...profileFilter, ...(isActive ? activeUser : {}) };
        const user = await User.findOneAndUpdate({ _id: userId, ...filter }, {
            $set: create ? { influencerProfile: { isActive: true, createdBy: actorId } }
                : { 'influencerProfile.isActive': isActive },
        }, { new: true, session, runValidators: true }).select('name');
        if (!user) throw error('الحساب غير متاح أو مرتبط مسبقاً.', 409);
        await recordAuditLog({ actorId, targetId: userId, targetModel: 'User', session,
            action: create ? 'influencer_linked' : 'influencer_status_changed',
            summary: 'تحديث صلاحية صانع المحتوى ' + user.name, metadata: { isActive } });
        return user;
    });
}

function ledgerFilter(userId) {
    return { userId, type: { $in: INFLUENCER_TRANSACTION_TYPES }, status: TRANSACTION_STATUS.APPROVED };
}

async function balances(ids, session = null) {
    const rows = await Transaction.aggregate([
        { $match: ledgerFilter({ $in: ids }) },
        { $group: { _id: { owner: '$userId', type: '$type' }, cents: { $sum: { $round: [{ $multiply: ['$amount', 100] }, 0] } } } },
    ]).session(session);
    const amounts = new Map(ids.map(id => [String(id), {}]));
    for (const row of rows) amounts.get(String(row._id.owner))[row._id.type] = row.cents;
    return new Map(Array.from(amounts, ([id, ledger]) => {
        const rewards = ledger[T.INFLUENCER_REWARD] || 0;
        const paid = ledger[T.INFLUENCER_PAYOUT] || 0;
        const reversed = ledger[T.INFLUENCER_REWARD_REVERSAL] || 0;
        return [id, { approvedRewards: rewards / 100, totalPaid: paid / 100, reversedRewards: reversed / 100,
            availableBalance: (rewards - paid - reversed) / 100 }];
    }));
}

async function listInfluencers({ search, page = 1, id } = {}) {
    const filter = { ...profileFilter };
    if (id) filter._id = id;
    if (search) {
        const pattern = new RegExp(escapeRegex(search.trim()), 'i');
        filter.$or = [{ phoneNumber: pattern }, { name: pattern }];
    }
    const users = await User.find(filter).select('name phoneNumber status +influencerProfile')
        .sort({ _id: -1 }).skip((page - 1) * 20).limit(20).lean();
    const ids = users.map(row => row._id);
    const [total, coupons, ledger, stats] = await Promise.all([
        User.countDocuments(filter),
        Coupon.find({ influencerId: { $in: ids }, isActive: true }).select(publicCoupon).lean(),
        balances(ids),
        Usage.aggregate([
            { $match: { influencerId: { $in: ids } } },
            { $group: { _id: '$influencerId',
                completed: { $sum: { $cond: [{ $eq: ['$status', 'used'] }, 1, 0] } },
                orders: { $sum: { $cond: [{ $ifNull: ['$orderGroupId', false] }, 1, 0] } },
                pending: { $sum: { $cond: [{ $and: [
                    { $eq: ['$status', 'reserved'] },
                    { $gt: ['$snapshot.originalSubtotal', '$snapshot.originalDiscountAmount'] },
                ] }, { $round: [{ $multiply: ['$snapshot.fixedRewardAmount', 100] }, 0] }, 0] } },
            } },
        ]),
    ]);
    const influencers = users.map(user => {
        const stat = stats.find(s => String(s._id) === String(user._id));
        const coupon = coupons.find(c => String(c.influencerId) === String(user._id));
        return { _id: user._id, name: user.name, phoneNumber: user.phoneNumber,
            isActive: user.influencerProfile.isActive, accountActive: user.status === STATUS.ACTIVE,
            coupon, orders: stat?.orders || 0, completed: stat?.completed || 0,
            pendingRewards: (stat?.pending || 0) / 100, ...ledger.get(String(user._id)) };
    });
    return { influencers, total };
}

async function usageHistory(filter, page = 1, admin = false) {
    const [rows, total] = await Promise.all([
        Usage.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20)
            .populate('orderGroupId', 'status couponDiscountAmount returnedCouponDiscount').lean(),
        Usage.countDocuments(filter),
    ]);
    return { total, usages: rows.map(u => ({
        _id: u._id, code: u.snapshot.code, status: u.status, createdAt: u.createdAt,
        reward: u.snapshot.fixedRewardAmount, rewardApproved: Boolean(u.rewardTransactionId), orderStatus: u.orderGroupId?.status,
        ...(admin ? { orderGroupId: u.orderGroupId?._id, paymentId: u.jawwalPaymentId,
            discount: u.snapshot.originalDiscountAmount, remainingDiscount: u.orderGroupId?.couponDiscountAmount == null ? undefined :
                Math.max(0, agora(u.orderGroupId.couponDiscountAmount) - agora(u.orderGroupId.returnedCouponDiscount ?? 0)) / 100 } : {}),
    })) };
}

async function dashboard(id, page, payoutPage, admin = false) {
    const { influencers: [influencer] } = await listInfluencers({ id });
    if (!influencer) throw error('لا تملك صلاحية صانع المحتوى.', 403);
    const filter = { userId: influencer._id, type: T.INFLUENCER_PAYOUT, status: TRANSACTION_STATUS.APPROVED };
    const [history, payouts, payoutCount] = await Promise.all([
        usageHistory({ influencerId: influencer._id }, page, admin),
        Transaction.find(filter).sort({ paidAt: -1, _id: -1 }).skip((payoutPage - 1) * 20).limit(20)
            .select('amount paidAt payoutReference createdAt' + (admin ? ' createdBy payoutNotes' : '')).lean(),
        Transaction.countDocuments(filter),
    ]);
    return { influencer, ...history, payouts, payoutCount };
}

async function recordPayout({ id, amount, payoutReference, paidAt, notes, actorId, idempotencyKey }) {
    amount = parsePositiveMoney(amount, 'Payout amount');
    const reference = payoutReference.trim().toUpperCase();
    return withWalletIdempotency({ userId: actorId, operation: 'influencer_payout', idempotencyKey,
        payload: { id, amount, reference, paidAt, notes } }, async session => {
        const user = await User.findOneAndUpdate({ _id: id, ...profileFilter },
            { $inc: { 'influencerProfile.financialRevision': 1 } }, { session, timestamps: false });
        if (!user) throw error('صانع المحتوى غير موجود.', 404);
        const balance = (await balances([user._id], session)).get(String(user._id));
        if (amount > balance.availableBalance) throw error('الدفعة تتجاوز الرصيد المستحق.', 409);
        const tx = await createTransaction({
            type: T.INFLUENCER_PAYOUT, status: TRANSACTION_STATUS.APPROVED, amount, userId: user._id,
            createdBy: actorId, paidAt, payoutNotes: notes, payoutReference: reference,
            idempotencyKey: 'influencer-payout:' + reference,
        }, session);
        await recordAuditLog({ actorId, targetId: tx._id, targetModel: 'Transaction', session,
            action: 'influencer_payout_created', summary: 'دفعة لصانع المحتوى ' + user.name,
            metadata: { influencerId: id, amount, reference, paidAt } });
        return { payoutId: tx._id, availableBalance: roundMoney(balance.availableBalance - amount) };
    });
}

module.exports = { setProfile, listInfluencers, usageHistory, dashboard, recordPayout };
