const mongoose = require('mongoose');
const {
    PAYMENT_METHODS_VALUES,
    PAYMENT_STATUS_VALUES,
    PAYMENT_STATUS,
    ORDER_GROUP_STATUS_VALUES,
    ORDER_GROUP_STATUS,
    STORE_TYPE,
    STORE_TYPE_VALUES,
} = require('../constants/enums');
const { addressSchema } = require('./address');

const orderGroupSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true
        },
        orders: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Order'
            }
        ],
        orderTiming: { type: String, enum: ['immediate', 'scheduled'], default: 'immediate', immutable: true },
        scheduledAt: { type: Date, default: null, immutable: true },
        pendingRestaurantDispatch: { type: Boolean, select: false },
        storeType: {
            type: String,
            enum: STORE_TYPE_VALUES,
            default: STORE_TYPE.GENERAL,
        },
        deliveryAddress: {
            type: addressSchema,
            required: true
        },
        deliveryPhone: {
            type: String,
            required: true,
            trim: true
        },
        deliveryRecipientName: {
            type: String,
            trim: true,
            default: null
        },
        originalPaidAmount: { type: Number, min: 0, immutable: true },
        couponUsageId: { type: mongoose.Schema.Types.ObjectId, ref: 'CouponUsage', immutable: true },
        couponCode: { type: String, immutable: true },
        couponDiscountPercentage: { type: Number, immutable: true },
        returnedCouponDiscount: { type: Number, min: 0 },
        couponDiscountAmount: { type: Number, min: 0 },
        subtotal: {
            type: Number,
            required: true,
            min: 0
        },
        deliveryFee: {
            type: Number,
            required: true,
            min: 0
        },
        totalAmount: {
            type: Number,
            required: true,
            min: 0
        },
        paymentMethod: {
            type: String,
            enum: PAYMENT_METHODS_VALUES,
            required: true
        },
        paymentStatus: {
            type: String,
            enum: PAYMENT_STATUS_VALUES,
            default: PAYMENT_STATUS.PAID
        },
        walletTransactionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Transaction',
            default: null
        },
        externalPaymentReference: {
            type: String,
            default: null
        },
        status: {
            type: String,
            enum: ORDER_GROUP_STATUS_VALUES,
            default: ORDER_GROUP_STATUS.PENDING
        },
        cancelledAt: {
            type: Date,
            default: null
        },
        cancellationReason: {
            type: String,
            default: null,
            trim: true
        }
    },
    {
        timestamps: true
    }
);

orderGroupSchema.index({ scheduledAt: 1 }, {
    partialFilterExpression: { pendingRestaurantDispatch: true },
});
orderGroupSchema.index({ userId: 1, createdAt: -1 });
orderGroupSchema.index({ status: 1, createdAt: -1 });
orderGroupSchema.index({ paymentStatus: 1 });
orderGroupSchema.index(
    { externalPaymentReference: 1 },
    {
        unique: true,
        partialFilterExpression: {
            externalPaymentReference: { $type: 'string', $gt: '' },
        },
    }
);

module.exports = mongoose.model('OrderGroup', orderGroupSchema);
