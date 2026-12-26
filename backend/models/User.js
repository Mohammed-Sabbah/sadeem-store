const mongoose = require('mongoose');
const { ROLE, STATUS, ROLE_VALUES, STATUS_VALUES } = require('../constants/enums');
const { addressSchema } = require('./address');
const { normalizePalestinianPhone } = require('../utils/phone');

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        phoneNumber: {
            type: String,
            required: true,
            trim: true,
            unique: true,
        },
        password: {
            type: String,
            required: true,
            select: false,
        },
        influencerProfile: {
            type: new mongoose.Schema({
                isActive: { type: Boolean, required: true },
                createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
                financialRevision: { type: Number, default: 0 },
            }, { _id: false }),
            select: false,
        },
        addresses: {
            type: [addressSchema],
            default: [],
        },
        role: {
            type: String,
            enum: ROLE_VALUES,
            default: ROLE.USER,
        },
        status: {
            type: String,
            enum: STATUS_VALUES,
            default: STATUS.ACTIVE,
        },
        isPhoneVerified: {
            type: Boolean,
            default: false,
        },
        mustChangePassword: {
            type: Boolean,
            default: false,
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

userSchema.index({ isDeleted: 1, role: 1, status: 1, createdAt: -1 });

userSchema.pre('validate', function normalizeIdentityFields(next) {
    if (typeof this.phoneNumber === 'string') {
        const normalized = normalizePalestinianPhone(this.phoneNumber);
        if (normalized) {
            this.phoneNumber = normalized;
        }
    }

    next();
});

module.exports = mongoose.model('User', userSchema);
