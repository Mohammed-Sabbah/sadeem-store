const mongoose = require('mongoose');
const {
    STATUS,
    STATUS_VALUES,
    APPROVE_STATUS_VALUES,
    APPROVE_STATUS,
    STORE_TYPE,
    STORE_TYPE_VALUES,
    TRANSFER_PROVIDER_VALUES,
} = require('../constants/enums');
const { addressSchema } = require('./address');
const { isValidTimeFormat } = require('../utils/storeHours');

const storeBalanceSchema = new mongoose.Schema(
    {
        pending: {
            type: Number,
            default: 0,
            min: 0,
        },
        available: {
            type: Number,
            default: 0,
            min: 0,
        },
        debt: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: false }
);

const payoutAccountSchema = new mongoose.Schema({
    transferProvider: { type: String, enum: TRANSFER_PROVIDER_VALUES, required: true },
    accountName: { type: String, trim: true, required: true, maxlength: 100 },
    accountNumber: { type: String, trim: true, required: true, maxlength: 50 },
}, { _id: false });

const storeSectionSchema = new mongoose.Schema({
    name: { type: String, trim: true, required: true, maxlength: 80 },
});

const storeSchema = new mongoose.Schema(
    {
        ownerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true,
            index: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        logo: {
            type: String,
            default: '',
        },
        description: {
            type: String,
            default: '',
        },
        storeType: {
            type: String,
            enum: STORE_TYPE_VALUES,
            default: STORE_TYPE.GENERAL,
        },
        categoryId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category',
            default: null,
        },
        sections: { type: [storeSectionSchema], default: [] },
        sectionsRevision: { type: Number, default: 0, select: false },
        openingTime: {
            type: String,
            default: null,
            trim: true,
            validate: {
                validator(value) {
                    if (value === null || value === undefined || value === '') {
                        return this.storeType !== STORE_TYPE.RESTAURANT;
                    }
                    return isValidTimeFormat(value);
                },
                message: 'Opening time must be in HH:mm 24-hour format and is required for restaurants',
            },
        },
        closingTime: {
            type: String,
            default: null,
            trim: true,
            validate: {
                validator(value) {
                    if (value === null || value === undefined || value === '') {
                        return this.storeType !== STORE_TYPE.RESTAURANT;
                    }
                    return isValidTimeFormat(value);
                },
                message: 'Closing time must be in HH:mm 24-hour format and is required for restaurants',
            },
        },
        address: {
            type: addressSchema,
            required: true,
        },
        balance: {
            type: storeBalanceSchema,
            default: () => ({}),
        },
        payoutAccounts: { type: [payoutAccountSchema], select: false, default: undefined },
        payoutAccountsRevision: { type: Number, select: false },
        status: {
            type: String,
            enum: STATUS_VALUES,
            default: STATUS.ACTIVE,
        },
        approveStatus: {
            type: String,
            enum: APPROVE_STATUS_VALUES,
            default: APPROVE_STATUS.PENDING,
        },
        isTemporarilyPaused: {
            type: Boolean,
            default: false,
        },
        freezeReason: {
            type: String,
            trim: true,
            default: null,
        },
        frozenAt: {
            type: Date,
            default: null,
        },
        isDeleted: {
            type: Boolean,
            default: false,
        },
    },
    {
        versionKey: false,
        timestamps: true,
    }
);

storeSchema.pre('validate', function validateRestaurantHours(next) {
    if (this.storeType === STORE_TYPE.RESTAURANT) {
        if (!isValidTimeFormat(this.openingTime) || !isValidTimeFormat(this.closingTime)) {
            this.invalidate('openingTime', 'Restaurants must have valid openingTime and closingTime in HH:mm format');
        } else if (this.openingTime === this.closingTime) {
            this.invalidate('closingTime', 'Opening time and closing time cannot be identical');
        }
    } else if (this.openingTime || this.closingTime) {
        this.invalidate('openingTime', 'Working hours are only supported for restaurant stores');
    }
    next();
});

storeSchema.pre('init', function (document) {
    if (typeof document.balance === 'number') {
        document.balance = {
            pending: 0,
            available: document.balance,
            debt: 0,
        };
    } else if (document.balance && typeof document.balance === 'object' && document.balance.debt === undefined) {
        document.balance.debt = 0;
    }
});

module.exports = mongoose.model('Store', storeSchema);
