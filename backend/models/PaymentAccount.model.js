const mongoose = require('mongoose');
const { TRANSFER_PROVIDER_VALUES } = require('../constants/enums');

const paymentAccountSchema = new mongoose.Schema(
    {
        provider: {
            type: String,
            enum: TRANSFER_PROVIDER_VALUES,
            required: true,
        },
        code: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            unique: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        shortName: {
            type: String,
            required: true,
            trim: true,
        },
        type: {
            type: String,
            enum: ['wallet', 'bank'],
            required: true,
        },
        badge: {
            type: String,
            trim: true,
            default: '',
        },
        accountNumber: {
            type: String,
            required: true,
            trim: true,
        },
        iban: {
            type: String,
            trim: true,
            default: '',
        },
        accountHolder: {
            type: String,
            required: true,
            trim: true,
        },
        instruction: {
            type: String,
            trim: true,
            default: '',
        },
        processingTime: {
            type: String,
            trim: true,
            default: '',
        },
        accountLabel: {
            type: String,
            trim: true,
            default: '',
        },
        accountPlaceholder: {
            type: String,
            trim: true,
            default: '',
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true,
        },
        sortOrder: {
            type: Number,
            default: 0,
        },
    },
    { timestamps: true }
);

paymentAccountSchema.index({ isActive: 1, sortOrder: 1 });

module.exports = mongoose.model('PaymentAccount', paymentAccountSchema);
