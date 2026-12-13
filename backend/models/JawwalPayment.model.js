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
      index: true
    },
    paymentReference: {
      type: String,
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
      enum: ['creation_pending', 'otp_required', 'otp_rejected', 'processing', 'unknown', 'paid', 'failed', 'cancelled'],
      default: 'creation_pending',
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
  },
  { timestamps: true }
);

jawwalPaymentSchema.index({ userId: 1, createdAt: -1 });
jawwalPaymentSchema.index({ providerIdempotencyKey: 1 }, { unique: true });
jawwalPaymentSchema.index(
  { paymentReference: 1 },
  { unique: true, partialFilterExpression: { paymentReference: { $type: 'string' } } }
);

module.exports = mongoose.model('JawwalPayment', jawwalPaymentSchema);
