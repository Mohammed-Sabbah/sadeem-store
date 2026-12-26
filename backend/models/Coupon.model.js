const mongoose = require('mongoose');
const { isMoneyAmount } = require('../utils/wallet');
const { ObjectId } = mongoose.Schema.Types;
const money = { type: Number, min: 0, max: 100000000, validate: isMoneyAmount };
const coupon = new mongoose.Schema({
    code: { type: String, trim: true, uppercase: true, required: true, unique: true, immutable: true, match: /^[A-Z0-9_-]{1,40}$/ },
    type: { type: String, required: true, enum: ['general', 'influencer'], immutable: true },
    influencerId: { type: ObjectId, ref: 'User', immutable: true },
    fixedRewardAmount: { ...money },
    discountPercentage: { ...money, required: true, min: 0.01, max: 100 },
    minimumOrderAmount: { ...money },
    maximumDiscountAmount: { ...money, min: 0.01 },
    isActive: { type: Boolean, default: true, required: true },
    expiresAt: Date,
    createdBy: { type: ObjectId, ref: 'User', required: true, immutable: true },
}, { timestamps: true, optimisticConcurrency: true });

coupon.pre('validate', function () {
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
