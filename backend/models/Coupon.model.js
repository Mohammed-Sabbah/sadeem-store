const mongoose = require('mongoose');
const { isMoneyAmount } = require('../utils/wallet');
const { ObjectId } = mongoose.Schema.Types;
const money = { type: Number, min: 0, max: 100000000, validate: isMoneyAmount };
const coupon = new mongoose.Schema({
    code: { type: String, trim: true, uppercase: true, required: true, unique: true, immutable: true, match: /^[A-Z0-9_-]{1,40}$/ },
    type: { type: String, required: true, enum: ['general', 'influencer'], immutable: true },
    influencerId: { type: ObjectId, ref: 'User', immutable: true },
    fixedRewardAmount: { ...money },
    discountMethod: { type: String, enum: ['percentage', 'fixed', 'free_delivery', 'delivery_discount'] },
    discountAmount: { ...money, min: 0.01 },
    startsAt: Date,
    usageLimit: { type: Number, min: 1, validate: Number.isSafeInteger },
    usageLimitPerUser: { type: Number, enum: [1] },
    deliveryArea: new mongoose.Schema({
        region: { type: String, required: true },
        city: String,
    }, { _id: false }),
    customerEligibility: { type: String, enum: ['all', 'first_order', 'returning', 'recent'] },
    registrationDays: { type: Number, min: 1, validate: Number.isSafeInteger },
    storeScope: { type: String, enum: ['all', 'restaurants', 'stores', 'selected'] },
    storeIds: [{ type: ObjectId, ref: 'Store' }],
    discountPercentage: { ...money, min: 0.01, max: 100 },
    minimumOrderAmount: { ...money },
    maximumDiscountAmount: { ...money, min: 0.01 },
    isActive: { type: Boolean, default: true, required: true },
    expiresAt: Date,
    createdBy: { type: ObjectId, ref: 'User', required: true, immutable: true },
}, { timestamps: true, optimisticConcurrency: true });

coupon.pre('validate', function () {
    const method = this.discountMethod || 'percentage';
    if (method === 'percentage' && !this.discountPercentage) this.invalidate('discountPercentage', 'أدخل نسبة الخصم.');
    if (['fixed', 'delivery_discount'].includes(method) && !this.discountAmount) this.invalidate('discountAmount', 'أدخل مبلغ الخصم.');
    if (this.startsAt && this.expiresAt && this.startsAt >= this.expiresAt) this.invalidate('expiresAt', 'يجب أن تكون النهاية بعد البداية.');
    if (this.customerEligibility === 'recent' && !this.registrationDays) this.invalidate('registrationDays', 'حدد عدد الأيام.');
    if (this.storeScope === 'selected' && !this.storeIds.length) this.invalidate('storeIds', 'حدد متجراً على الأقل.');
    if (this.type === 'influencer') {
        if (!this.influencerId || this.fixedRewardAmount == null) this.invalidate('influencerId', 'حدد صانع المحتوى والمكافأة.');
    } else if (this.influencerId !== undefined || this.fixedRewardAmount !== undefined) {
        this.invalidate('type', 'الكود العام لا يتضمن مكافأة أو صانع محتوى.');
    }
});
coupon.index({ influencerId: 1 }, {
    unique: true, partialFilterExpression: { type: 'influencer', isActive: true },
});
coupon.index({ type: 1, isActive: 1, createdAt: -1 });
module.exports = mongoose.model('Coupon', coupon);
