const mongoose = require('mongoose');
const {
    TRANSACTION_TYPE_VALUES,
    TRANSACTION_TYPE,
    TRANSFER_PROVIDER_VALUES,
    BALANCE_TYPE_VALUES,
    TRANSACTION_STATUS,
    TRANSACTION_STATUS_VALUES,
} = require('../constants/enums');
const { isMoneyAmount } = require('../utils/wallet');

const payoutDetailsSchema = new mongoose.Schema(
    {
        transferProvider: {
            type: String,
            required: true,
            enum: TRANSFER_PROVIDER_VALUES,
            trim: true,
        },
        accountNumber: {
            type: String,
            required: true,
            trim: true,
            maxlength: 50,
        },
        accountName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
    },
    { _id: false }
);

const transactionSchema = new mongoose.Schema(
    {
        walletId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Wallet',
            index: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: function () {
                return this.type !== TRANSACTION_TYPE.PLATFORM_COMMISSION &&
                        this.type !== TRANSACTION_TYPE.PLATFORM_COMMISSION_REFUND &&
                        this.type !== TRANSACTION_TYPE.DELIVERY_PLATFORM_COMMISSION &&
                        this.type !== TRANSACTION_TYPE.JAWAL_PAY_COMMISSION;
            },
            index: true,
        },
        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Store',
            index: true,
        },
        type: {
            type: String,
            enum: TRANSACTION_TYPE_VALUES,
            required: true,
        },
        amount: {
            type: Number,
            required: true,
            immutable: true,
            min: 0.01,
            validate: {
                validator: isMoneyAmount,
                message: 'Amount must have at most two decimal places',
            },
        },
        allocations: {
            storeCreditBalance: {
                type: Number,
                min: 0,
                immutable: true,
            },
            withdrawableBalance: {
                type: Number,
                min: 0,
                immutable: true,
            },
        },
        balanceType: {
            type: String,
            enum: BALANCE_TYPE_VALUES,
        },
        status: {
            type: String,
            enum: TRANSACTION_STATUS_VALUES,
            default: TRANSACTION_STATUS.PENDING,
            required: true,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        verifiedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        rejectReason: {
            type: String,
            default: '',
            maxlength: 500,
            trim: true,
        },
        proofImage: {
            type: String,
            required: function () {
                return this.type === 'deposit';
            },
            trim: true,
        },
        transferProvider: {
            type: String,
            enum: TRANSFER_PROVIDER_VALUES,
            required: function () {
                return this.type === 'deposit';
            },
        },
        isProofReviewed: {
            type: Boolean,
            default: false,
        },
        payoutReference: { type: String, trim: true, uppercase: true, maxlength: 100, immutable: true },
        paidAt: { type: Date, immutable: true },
        payoutNotes: { type: String, trim: true, maxlength: 500, immutable: true },
        payoutDetails: {
            type: payoutDetailsSchema,
        },
        reviewedAt: {
            type: Date,
        },
        idempotencyKey: {
            type: String,
            default: '',
            trim: true,
            maxlength: 128,
        },
        referenceId: {
            type: String,
            default: '',
            trim: true,
            maxlength: 200,
        },
        commissionPercentage: {
            type: Number,
            min: 0,
            max: 100,
            immutable: true,
        },
        grossEligibleAmount: {
            type: Number,
            min: 0,
            immutable: true,
            validate: isMoneyAmount,
        },
        commissionAmount: {
            type: Number,
            min: 0,
            immutable: true,
            validate: isMoneyAmount,
        },
        storeNetEarnings: {
            type: Number,
            min: 0,
            immutable: true,
            validate: isMoneyAmount,
        }
    },
    {
        versionKey: false,
        timestamps: true,
    }
);

transactionSchema.index({ walletId: 1, createdAt: -1 });
transactionSchema.index({ storeId: 1, createdAt: -1 });
transactionSchema.index({ status: 1, type: 1 });
transactionSchema.index({ storeId: 1, type: 1, status: 1 });
transactionSchema.index({ userId: 1, idempotencyKey: 1, type: 1 });
transactionSchema.index(
    { idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            idempotencyKey: { $type: 'string', $gt: '' },
        },
    }
);

transactionSchema.index({ payoutReference: 1 }, {
    unique: true, partialFilterExpression: { type: TRANSACTION_TYPE.INFLUENCER_PAYOUT },
});
transactionSchema.index({ type: 1, referenceId: 1 }, {
    unique: true, partialFilterExpression: {
        type: { $in: [TRANSACTION_TYPE.INFLUENCER_REWARD, TRANSACTION_TYPE.INFLUENCER_REWARD_REVERSAL] },
    },
});
transactionSchema.index({ userId: 1, type: 1, status: 1, createdAt: -1 });
transactionSchema.index(
    { userId: 1, type: 1 },
    {
        unique: true,
        partialFilterExpression: {
            type: { $in: [TRANSACTION_TYPE.DEPOSIT, TRANSACTION_TYPE.WITHDRAWAL] },
            status: TRANSACTION_STATUS.PENDING,
        },
    }
);

module.exports = mongoose.model('Transaction', transactionSchema);
