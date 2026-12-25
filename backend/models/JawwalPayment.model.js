const mongoose = require('mongoose');

const jawwalPaymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    orderGroupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OrderGroup',
      default: null,
    },
    paymentReference: {
      type: String,
      trim: true
    },
    externalReference: {
      type: String,
      default: null,
      trim: true,
      maxlength: 128
    },
    providerTransactionId: {
      type: String,
      default: null,
      trim: true
    },
    paymentProviderReference: {
      type: String,
      default: null,
      trim: true
    },
    outcome: {
      type: String,
      default: null,
      trim: true
    },
    providerIdempotencyKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    currency: {
      type: String,
      default: 'ILS',
      immutable: true
    },
    mobile: {
      type: String,
      required: true,
      trim: true
    },
    paymentGatewayUsername: {
      type: String,
      default: null,
      trim: true
    },
    checkoutPayload: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'otp_sent', 'otp_rejected', 'unknown', 'paid_pending_order', 'paid', 'failed', 'cancelled', 'creation_pending'],
      default: 'pending',
      index: true,
    },
    providerStatus: {
      type: String,
      default: null,
      trim: true
    },
    remainingOtpAttempts: {
      type: Number,
      default: null,
      min: 0
    },
    settledAt: {
      type: Date,
      default: null
    },
    reservationItems: {
      type: [{
        variantId: { type: mongoose.Schema.Types.ObjectId, required: true },
        productId: { type: mongoose.Schema.Types.ObjectId, required: true },
        quantity: { type: Number, required: true, min: 1 }
      }],
      default: []
    },
    reservationExpiresAt: {
      type: Date,
      default: null
    },
    reservationReleasedAt: {
      type: Date,
      default: null
    },
    reservationConvertedAt: {
      type: Date,
      default: null
    },
    settlementClaimExpiresAt: {
      type: Date,
      default: null
    },
    confirmClaimExpiresAt: {
      type: Date,
      default: null
    },
    lastReconciledAt: {
      type: Date,
      default: null
    },
    lastSettlementError: {
      type: String,
      default: null
    },
    lastSettlementAttemptAt: {
      type: Date,
      default: null
    },
    failureCode: {
      type: String,
      default: null,
      trim: true
    },
    failureMessage: {
      type: String,
      default: null,
      trim: true
    },
  },
  { timestamps: true }
);

jawwalPaymentSchema.index({ userId: 1, createdAt: -1 });
jawwalPaymentSchema.index({ status: 1, reservationExpiresAt: 1 });
jawwalPaymentSchema.index({ providerIdempotencyKey: 1 }, { unique: true });
jawwalPaymentSchema.index(
  { externalReference: 1 },
  { unique: true, partialFilterExpression: { externalReference: { $type: 'string', $gt: '' } } }
);
jawwalPaymentSchema.index(
  { orderGroupId: 1 },
  { unique: true, partialFilterExpression: { orderGroupId: { $type: 'objectId' } } }
);
jawwalPaymentSchema.index(
  { paymentReference: 1 },
  { unique: true, partialFilterExpression: { paymentReference: { $type: 'string' } } }
);

module.exports = mongoose.model('JawwalPayment', jawwalPaymentSchema);
