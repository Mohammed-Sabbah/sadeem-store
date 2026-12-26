const Transaction = require('../models/Transaction.model');
const JawwalPayment = require('../models/JawwalPayment.model');
const { createTransaction } = require('./transaction.service');
const { TRANSACTION_TYPE: T, TRANSACTION_STATUS: TX, PAYMENT_METHODS, PAYMENT_STATUS } = require('../constants/enums');
const Coupon = require('../models/Coupon.model');
const Usage = require('../models/CouponUsage.model');
const User = require('../models/User');
const { withMongoTransaction } = require('../config/db');
const { recordAuditLog } = require('./auditLog.service');
const error = require('../utils/error');
const { normalizeCode, calculateDiscount, allocateDiscount, remainingDiscount, agora } = require('../utils/coupon');
const { ROLE, STATUS } = require('../constants/enums');
const { escapeRegex } = require('../utils');

async function checkInfluencer(id, session) {
    const query = { _id: id, role: ROLE.USER, status: STATUS.ACTIVE, isDeleted: false, 'influencerProfile.isActive': true };
    // Conflict with simultaneous suspension. Quotes are read-only.
    const owner = session
        ? await User.updateOne(query, { $inc: { 'influencerProfile.financialRevision': 1 } }, { session, timestamps: false })
        : await User.exists(query);
    if (session ? !owner.matchedCount : !owner) throw error('حساب صانع المحتوى غير متاح.', 409);
}

async function saveCoupon(id, fields, actorId) {
    return withMongoTransaction(async session => {
        const coupon = id ? await Coupon.findById(id).session(session)
            : new Coupon({ ...fields, code: normalizeCode(fields.code), createdBy: actorId });
        if (!coupon) throw error('الكود غير موجود.', 404);
        const before = id ? coupon.toObject() : null;
        if (id) {
            for (const key of ['minimumOrderAmount', 'maximumDiscountAmount', 'expiresAt']) {
                if (fields[key] === null) fields[key] = undefined;
            }
            coupon.set(fields);
        }
        if (coupon.type === 'influencer' && (!id || coupon.isActive)) await checkInfluencer(coupon.influencerId, session);
        await coupon.save({ session });
        await recordAuditLog({ actorId, targetModel: 'Coupon', targetId: coupon._id,
            action: id ? 'coupon_updated' : 'coupon_created', summary: 'إدارة كود الخصم ' + coupon.code,
            metadata: { before, after: coupon.toObject() }, session });
        return coupon;
    });
}

async function listCoupons({ search, type, active, page = 1 }) {
    const filter = {};
    if (search) filter.code = new RegExp(escapeRegex(search.trim().toUpperCase()));
    if (type) filter.type = type;
    if (active) filter.isActive = active === 'true';
    const coupons = await Coupon.find(filter).populate('influencerId', 'name').sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * 20).limit(20).lean();
    const counts = await Usage.aggregate([
        { $match: { couponId: { $in: coupons.map(c => c._id) }, status: 'used' } },
        { $group: { _id: '$couponId', count: { $sum: 1 } } },
    ]);
    const confirmed = new Map(counts.map(c => [String(c._id), c.count]));
    return { coupons: coupons.map(c => ({ ...c, confirmed: confirmed.get(String(c._id)) || 0 })),
        total: await Coupon.countDocuments(filter) };
}

async function priceCoupon(code, userId, prepared, session = null) {
    const coupon = await Coupon.findOne({ code: normalizeCode(code), isActive: true }).session(session).lean();
    if (!coupon || (coupon.expiresAt && coupon.expiresAt <= new Date())) throw error('الكود غير صالح أو منتهي الصلاحية.', 409);
    const { type, influencerId } = coupon;
    const filter = { userId, type, status: { $in: ['reserved', 'used'] } };
    if (type === 'influencer') {
        if (String(influencerId) === String(userId)) throw error('لا يمكنك استخدام كودك الخاص.', 403);
        await checkInfluencer(influencerId, session);
    } else filter.couponId = coupon._id;
    if (await Usage.exists(filter).session(session)) {
        throw error(type === 'influencer' ? 'لديك كود صانع محتوى محجوز أو مستخدم سابقاً.' : 'هذا الكود محجوز أو مستخدم سابقاً.', 409);
    }
    const totals = calculateDiscount(coupon, prepared.subtotal, prepared.deliveryFee);
    if (!session) return totals;
    // Serialize the price decision with admin edits, without changing business timestamps.
    const locked = await Coupon.updateOne({ _id: coupon._id, __v: coupon.__v, isActive: true },
        { $inc: { __v: 1 } }, { session, timestamps: false });
    if (!locked.matchedCount) throw error('تغيّر الكود. راجع الإجمالي.', 409);
    return { totals, reservation: {
        couponId: coupon._id, userId, type, influencerId,
        snapshot: {
            code: coupon.code, discountPercentage: coupon.discountPercentage, fixedRewardAmount: coupon.fixedRewardAmount,
            originalSubtotal: prepared.subtotal, originalDeliveryFee: prepared.deliveryFee,
            originalDiscountAmount: totals.couponDiscountAmount, originalTotalAmount: totals.totalAmount,
            allocations: allocateDiscount(prepared.orderItems, prepared.subtotal, totals.couponDiscountAmount),
        },
    } };
}

async function reserve(data, link, session) {
    try {
        return (await Usage.create([{ ...data, ...link }], { session }))[0];
    } catch (err) {
        if (err.code === 11000) throw error('الكود محجوز أو مستخدم. راجع طلباتك.', 409);
        throw err;
    }
}

async function loadReservation(payment, prepared, session) {
    const usage = await Usage.findOne({ jawwalPaymentId: payment._id, userId: payment.userId,
        status: 'reserved', orderGroupId: null }).session(session);
    if (!usage || payment.reservationReleasedAt) throw error('انتهى حجز الكود.', 409);
    const s = usage.snapshot;
    if (s.originalSubtotal !== prepared.subtotal || s.originalDeliveryFee !== prepared.deliveryFee ||
        s.allocations.length !== prepared.orderItems.length ||
        remainingDiscount(s, prepared.orderItems) !== s.originalDiscountAmount) {
        throw error('تغيّرت بيانات الطلب المحجوز.', 409);
    }
    return usage;
}

async function release(filter, session) {
    await Usage.updateOne({ ...filter, status: 'reserved' },
        { $set: { status: 'released', releasedAt: new Date() } }, { session });
}

async function adjustGroup(group, subOrders, session) {
    const usage = await Usage.findOne({ _id: group.couponUsageId, orderGroupId: group._id, status: 'reserved' }).session(session);
    if (!usage) throw error('تعذر مطابقة حجز الخصم.', 409);
    const activeItems = subOrders.flatMap(o => o.items.filter(i => i.status === STATUS.ACTIVE));
    group.couponDiscountAmount = remainingDiscount(usage.snapshot, activeItems);
    group.totalAmount = (agora(group.subtotal) + agora(group.deliveryFee) - agora(group.couponDiscountAmount)) / 100;
    if (!activeItems.length) await release({ _id: usage._id }, session);
}

async function confirmDelivered(group, session) {
    if (group.paymentStatus !== PAYMENT_STATUS.PAID) return;
    const usage = await Usage.findOne({ _id: group.couponUsageId, orderGroupId: group._id,
        userId: group.userId }).session(session);
    if (usage?.status === 'used') return;
    if (!usage || usage.status !== 'reserved') throw error('تعذر تأكيد حجز الكود.', 409);
    const referenceId = String(group._id);
    const payment = { userId: group.userId, amount: usage.snapshot.originalTotalAmount };
    const paid = group.paymentMethod === PAYMENT_METHODS.WALLET
        ? await Transaction.exists({ ...payment, referenceId, type: T.PURCHASE,
            status: { $in: [TX.APPROVED, TX.PARTIALLY_REFUND] } }).session(session)
        : await JawwalPayment.exists({ ...payment, _id: usage.jawwalPaymentId, orderGroupId: group._id,
            status: 'paid', providerStatus: 'paid', settledAt: { $ne: null } }).session(session);
    if (!paid) throw error('تعذر تأكيد تحصيل قيمة الطلب.', 409);
    const updated = await Usage.updateOne({ _id: usage._id, status: 'reserved' },
        { $set: { status: 'used', usedAt: new Date() } }, { session });
    if (!updated.modifiedCount) return;
    const amount = usage.snapshot.fixedRewardAmount;
    if (usage.type === 'influencer' && amount > 0 && group.subtotal > group.couponDiscountAmount) {
        const reward = await createTransaction({ userId: usage.influencerId, amount, referenceId,
            type: T.INFLUENCER_REWARD, status: TX.APPROVED, idempotencyKey: 'influencer-reward:' + referenceId }, session);
        await Usage.updateOne({ _id: usage._id }, { $set: { rewardTransactionId: reward._id } }, { session });
    }
}

// Both reports provide one row per delivered group, including after sibling cancellation.
async function campaignCosts(delivered) {
    const groups = delivered.filter(g => g.couponDiscountAmount != null);
    const discounts = groups.reduce((sum, g) => sum + agora(g.couponDiscountAmount), 0);
    const rows = groups.length ? await Transaction.aggregate([
        { $match: { referenceId: { $in: groups.map(g => String(g._id)) }, status: TX.APPROVED,
            type: { $in: [T.INFLUENCER_REWARD, T.INFLUENCER_REWARD_REVERSAL] } } },
        { $group: { _id: '$type', cents: { $sum: { $round: [{ $multiply: ['$amount', 100] }, 0] } } } },
    ]) : [];
    const rewards = rows.find(r => r._id === T.INFLUENCER_REWARD)?.cents || 0;
    const reversed = rows.find(r => r._id === T.INFLUENCER_REWARD_REVERSAL)?.cents || 0;
    return { couponDiscounts: discounts / 100, influencerRewards: rewards / 100,
        reversedRewards: reversed / 100, campaignCost: (discounts + rewards - reversed) / 100 };
}

module.exports = { confirmDelivered, campaignCosts, saveCoupon, listCoupons, priceCoupon, reserve, loadReservation, release, adjustGroup };
