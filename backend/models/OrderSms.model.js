const mongoose = require('mongoose');
const { ROLE } = require('../constants/enums');

const orderSmsSchema = new mongoose.Schema({
    orderGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'OrderGroup', required: true },
    recipientId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required() { return this.role === ROLE.SELLER; },
    },
    role: { type: String, enum: [ROLE.SELLER, ROLE.ADMIN], required: true },
    storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' },
    message: String,
    status: {
        type: String,
        enum: ['queued', 'sending', 'accepted', 'failed', 'unknown', 'skipped'],
        default: 'queued',
    },
    providerMessageId: String,
    reason: String,
}, { timestamps: true, versionKey: false });

orderSmsSchema.index({ orderGroupId: 1, recipientId: 1 }, { unique: true });
orderSmsSchema.index({ status: 1, createdAt: 1 });

module.exports = mongoose.model('OrderSms', orderSmsSchema);
