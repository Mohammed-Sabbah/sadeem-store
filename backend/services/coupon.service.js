const Transaction = require('../models/Transaction.model');
const JawwalPayment = require('../models/JawwalPayment.model');
const { createTransaction } = require('./transaction.service');
const {
    TRANSACTION_TYPE: T, TRANSACTION_STATUS: TX, PAYMENT_METHODS, PAYMENT_STATUS,
    STORE_TYPE, ORDER_GROUP_STATUS, ROLE, STATUS, RETURN_REQUEST_STATUS,
} = require('../constants/enums');
const Coupon = require('../models/Coupon.model');
const Usage = require('../models/CouponUsage.model');
const Store = require('../models/Store');
const Group = require('../models/OrderGroup.model');
const User = require('../models/User');
const { withMongoTransaction } = require('../config/db');
const { recordAuditLog } = require('./auditLog.service');
const error = require('../utils/error');
const { normalizeCode, calculateDiscount, allocateDiscount, remainingDiscount, agora } = require('../utils/coupon');
const { escapeRegex } = require('../utils');

async function checkInfluencer(id, session) {
    const query = { _id: id, role: ROLE.USER, status: STATUS.ACTIVE, isDeleted: false, 'influencerProfile.isActive': true };
    // Conflict with simultaneous suspension. Quotes are read-only.
    const owner = session
        ? await User.updateOne(query, { $inc: { 'influencerProfile.financialRevision': 1 } }, { session, timestamps: false })
        : await User.exists(query);
    if (session ? !owner.matchedCount : !owner) throw error('حساب صانع المحتوى غير متاح.', 409);
}

async function validateArea(area, session) {
    const [region] = await require('./region.service').findRegionsByIds([area.region], {
        activeOnly: true, includeCities: true, session,
    });
    if (!region || (area.city && !region.cities.some(city => city.id === area.city))) {
        throw error('منطقة التوصيل أو المدينة غير متاحة.', 400);
    }
    return region;
}

async function saveCoupon(id, fields, actorId) {
    return withMongoTransaction(async session => {
        const coupon = id ? await Coupon.findById(id).session(session)
            : new Coupon({ code: normalizeCode(fields.code), type: fields.type, influencerId: fields.influencerId, createdBy: actorId });
        if (!coupon) throw error('الكود غير موجود.', 404);
        const before = id ? coupon.toObject() : null;
        for (const [key, value] of Object.entries(fields)) coupon.set(key, value === null ? undefined : value);
        coupon.discountMethod ||= 'percentage';
        if (coupon.discountMethod !== 'percentage') coupon.discountPercentage = undefined;
        if (!['fixed', 'delivery_discount'].includes(coupon.discountMethod)) coupon.discountAmount = undefined;
        if (coupon.customerEligibility !== 'recent') coupon.registrationDays = undefined;
        coupon.usageLimitPerUser = coupon.type === 'general' ? 1 : undefined;
        if (coupon.deliveryArea && (fields.deliveryArea || coupon.isActive)) {
            await validateArea(coupon.deliveryArea, session);
        }
        if (coupon.storeIds.length && fields.storeIds) {
            const count = await Store.countDocuments({ _id: { $in: coupon.storeIds }, isDeleted: false }).session(session);
            if (count !== coupon.storeIds.length) throw error('تحقق من المتاجر المحددة.', 400);
        }
        if (coupon.storeScope !== 'selected') coupon.storeIds = [];
        try {
            await coupon.validate();
        } catch (err) {
            if (err.name !== 'ValidationError') throw err;
            throw error('تحقق من طريقة الخصم والفئة والمتاجر وفترة الصلاحية.', 400);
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
    const coupons = await Coupon.find(filter).populate('influencerId', 'name').populate('storeIds', 'name storeType').sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * 20).limit(20).lean();
    const counts = await Usage.aggregate([
        { $match: { couponId: { $in: coupons.map(c => c._id) }, status: occupied } },
        { $group: { _id: '$couponId', count: { $sum: 1 }, confirmed: { $sum: { $cond: [{ $eq: ['$status', 'used'] }, 1, 0] } } } },
    ]);
    const stats = new Map(counts.map(c => [String(c._id), c]));
    return { coupons: coupons.map(c => {
        const row = stats.get(String(c._id));
        return { ...c, usageLimitPerUser: c.type === 'general' ? 1 : undefined, usageCount: row?.count || 0, confirmed: row?.confirmed || 0 };
    }), total: await Coupon.countDocuments(filter) };
}

const occupied = { $in: ['reserved', 'used'] };
async function checkCustomer(coupon, userId, session, now) {
    const segment = coupon.customerEligibility;
    if (!segment || segment === 'all') return;
    const completed = await Group.exists({ userId, status: ORDER_GROUP_STATUS.DELIVERED,
        paymentStatus: PAYMENT_STATUS.PAID }).session(session);
    if (segment === 'first_order') {
        if (completed || await Usage.exists({ userId, firstOrder: true, status: occupied }).session(session)) {
            throw error('هذا الكود مخصص للطلب الأول فقط ولمرة واحدة.', 409);
        }
        return;
    }
    if (!completed) throw error('هذا الكود مخصص للعملاء السابقين.', 409);
    if (segment === 'recent') {
        const user = await User.findById(userId).select('createdAt').session(session).lean();
        if (!user?.createdAt || now - user.createdAt > coupon.registrationDays * 86400000) {
            throw error('هذا الكود مخصص للعملاء المسجلين حديثاً.', 409);
        }
    }
}

function priceStores(coupon, prepared) {
    const { storeOrders, subtotal, deliveryFee } = prepared;
    const ids = new Set(coupon.storeIds?.map(String));
    const eligible = storeOrders.filter(store => {
        switch (coupon.storeScope) {
            case 'restaurants': return store.storeType === STORE_TYPE.RESTAURANT;
            case 'stores': return store.storeType === STORE_TYPE.GENERAL;
            case 'selected': return ids.has(String(store.storeId));
            default: return !coupon.storeScope || coupon.storeScope === 'all';
        }
    });
    if (!eligible.length) {
        if (coupon.storeScope === 'restaurants') throw error('هذا الكود مخصص لطلبات المطاعم فقط.', 409);
        if (coupon.storeScope === 'stores') throw error('هذا الكود مخصص للمتاجر فقط ولا يشمل المطاعم.', 409);
        throw error('هذا الكود غير متاح لهذا المتجر.', 409);
    }
    if (eligible.length !== storeOrders.length && ['delivery_discount', 'free_delivery'].includes(coupon.discountMethod)) {
        throw error('لا يمكن تقسيم خصم التوصيل بين متاجر مشمولة وأخرى غير مشمولة.', 409);
    }
    const eligibleSubtotal = eligible.reduce((sum, store) => sum + agora(store.subtotal), 0) / 100;
    if (!eligibleSubtotal) throw error('لا توجد منتجات مؤهلة بقيمة موجبة.', 409);
    const totals = calculateDiscount(coupon, subtotal, deliveryFee, eligibleSubtotal);
    const shares = new Map(allocateDiscount(eligible.flatMap(store => store.items), eligibleSubtotal,
        totals.productsDiscount).map(row => [String(row.variantId), row.discountAmount]));
    const allocations = storeOrders.flatMap(({ storeId, items }) => items.map(({ variantId, quantity, subtotal }) => ({
        variantId, quantity, storeId, grossAmount: subtotal, eligible: shares.has(String(variantId)),
        discountAmount: shares.get(String(variantId)) ?? 0,
    })));
    return { totals, allocations };
}

async function priceCoupon(code, userId, prepared, session = null) {
    const coupon = await Coupon.findOne({ code: normalizeCode(code), isActive: true }).session(session).lean();
    const now = new Date();
    if (!coupon || (coupon.expiresAt && coupon.expiresAt <= now)) throw error('الكود غير صالح أو منتهي الصلاحية.', 409);
    if (coupon.startsAt > now) throw error('لم تبدأ صلاحية هذا الكود بعد.', 409);
    const { type, influencerId } = coupon;
    const filter = { couponId: coupon._id, status: occupied };
    if (type === 'influencer') {
        if (String(influencerId) === String(userId)) throw error('لا يمكنك استخدام كودك الخاص.', 403);
        await checkInfluencer(influencerId, session);
        if (await Usage.exists({ userId, type, status: occupied }).session(session)) {
            throw error('لديك كود صانع محتوى محجوز أو مستخدم سابقاً.', 409);
        }
    }
    if (coupon.deliveryArea) {
        const { region, city } = coupon.deliveryArea;
        const address = prepared.deliveryAddress;
        const catalog = await validateArea(coupon.deliveryArea, session);
        if (address?.region !== region || (city && address.city !== city) ||
            !catalog.cities.some(item => item.id === address.city)) {
            throw error('هذا الكود غير متاح لعنوان التوصيل المحدد.', 409);
        }
    }
    await checkCustomer(coupon, userId, session, now);
    if (coupon.usageLimit && await Usage.countDocuments(filter).session(session) >= coupon.usageLimit) {
        throw error('تم الوصول إلى الحد الأقصى لاستخدام الكود.', 409);
    }
    if (type === 'general' && await Usage.exists({ ...filter, userId }).session(session)) {
        throw error('هذا الكود محجوز أو مستخدم سابقاً. يمكن استخدامه مرة واحدة فقط.', 409);
    }
    const { totals, allocations } = priceStores(coupon, prepared);
    if (!session) return totals;
    // Serialize the price decision with admin edits, without changing business timestamps.
    const locked = await Coupon.updateOne({ _id: coupon._id, __v: coupon.__v, isActive: true },
        { $inc: { __v: 1 } }, { session, timestamps: false });
    if (!locked.matchedCount) throw error('تغيّر الكود. راجع الإجمالي.', 409);
    return { totals, reservation: {
        couponId: coupon._id, userId, type, influencerId,
        firstOrder: coupon.customerEligibility === 'first_order',
        snapshot: {
            discountMethod: totals.discountMethod, discountAmount: coupon.discountAmount,
            productsDiscount: totals.productsDiscount, deliveryDiscount: totals.deliveryDiscount,
            eligibleSubtotal: totals.eligibleSubtotal,
            code: coupon.code, discountPercentage: coupon.discountPercentage, fixedRewardAmount: coupon.fixedRewardAmount,
            originalSubtotal: prepared.subtotal, originalDeliveryFee: prepared.deliveryFee,
            originalDiscountAmount: totals.couponDiscountAmount, originalTotalAmount: totals.totalAmount,
            allocations,
        },
    } };
}

async function reserve(data, link, session) {
    try {
        return (await Usage.create([{ ...data, ...link, singleUse: data.type === 'general' }], { session }))[0];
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
        agora(remainingDiscount(s, prepared.orderItems)) + agora(s.deliveryDiscount ?? 0) !== agora(s.originalDiscountAmount)) {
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
    const products = remainingDiscount(usage.snapshot, activeItems);
    const delivery = Math.min(group.deliveryFee, usage.snapshot.deliveryDiscount ?? 0);
    group.couponDiscountAmount = (agora(products) + agora(delivery)) / 100;
    group.totalAmount = (agora(group.subtotal) + agora(group.deliveryFee) - agora(group.couponDiscountAmount)) / 100;
    if (!activeItems.length) await release({ _id: usage._id }, session);
}

// Count retained eligible products across siblings, including previously settled returns.
async function retainedProducts(usage, session) {
    const orders = await require('../models/order.model').find({ orderGroupId: usage.orderGroupId })
        .select('items').session(session).lean();
    const active = new Set(orders.flatMap(order => order.items.filter(i => i.status === STATUS.ACTIVE)
        .map(i => String(i.variantId))));
    const returns = await require('../models/ReturnRequest.model').find({ orderGroupId: usage.orderGroupId,
        status: RETURN_REQUEST_STATUS.COMPLETED }).select('items').session(session).lean();
    const claimed = new Map();
    for (const item of returns.flatMap(r => r.items)) {
        const id = String(item.variantId);
        claimed.set(id, (claimed.get(id) || 0) + item.quantity);
    }
    let returned = 0;
    let hasPaid = false;
    for (const row of usage.snapshot.allocations) {
        const id = String(row.variantId);
        if (!active.has(id) || row.eligible === false) continue;
        const quantity = Math.min(row.quantity, claimed.get(id) || 0);
        const discount = agora(row.discountAmount);
        const taken = Math.round(discount * quantity / row.quantity);
        returned += taken;
        if (Math.round(agora(row.grossAmount) * (row.quantity - quantity) / row.quantity) > discount - taken) hasPaid = true;
    }
    return { returned, hasPaid };
}

async function settleReturn(usage, actorId, session) {
    const { returned, hasPaid } = await retainedProducts(usage, session);
    // Serialize sibling returns and delivery approval, even for a delivery-only code.
    await Group.updateOne({ _id: usage.orderGroupId }, {
        $set: { returnedCouponDiscount: returned / 100 }, $inc: { __v: 1 },
    }, { session });
    if (hasPaid || !usage.rewardTransactionId) return;
    const referenceId = String(usage.orderGroupId);
    const type = T.INFLUENCER_REWARD_REVERSAL;
    if (await Transaction.exists({ type, referenceId }).session(session)) return;
    await User.updateOne({ _id: usage.influencerId }, { $inc: { 'influencerProfile.financialRevision': 1 } },
        { session, timestamps: false });
    const reversal = await createTransaction({ userId: usage.influencerId, referenceId, type, status: TX.APPROVED,
        amount: usage.snapshot.fixedRewardAmount, idempotencyKey: 'influencer-reversal:' + referenceId }, session);
    await recordAuditLog({ actorId, targetModel: 'Transaction', targetId: reversal._id,
        action: 'influencer_reward_reversed', summary: 'عكس مكافأة الطلب ' + referenceId, session });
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
    if (usage.type === 'influencer' && amount > 0 && group.couponDiscountAmount > 0 &&
        (await retainedProducts(usage, session)).hasPaid) {
        const reward = await createTransaction({ userId: usage.influencerId, amount, referenceId,
            type: T.INFLUENCER_REWARD, status: TX.APPROVED, idempotencyKey: 'influencer-reward:' + referenceId }, session);
        await Usage.updateOne({ _id: usage._id }, { $set: { rewardTransactionId: reward._id } }, { session });
    }
}

// Both reports provide one row per delivered group, including after sibling cancellation.
async function campaignCosts(delivered) {
    const groups = delivered.filter(g => g.couponDiscountAmount != null);
    const discounts = groups.reduce((sum, g) => sum + Math.max(0, agora(g.couponDiscountAmount) - agora(g.returnedCouponDiscount ?? 0)), 0);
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

module.exports = { settleReturn, confirmDelivered, campaignCosts, saveCoupon, listCoupons, priceCoupon, reserve, loadReservation, release, adjustGroup };
