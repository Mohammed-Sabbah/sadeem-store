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
        email: {
            type: String,
            required: false,
            unique: true,
            sparse: true,
            trim: true,
            lowercase: true,
        },
        password: {
            type: String,
            required: true,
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
    if (typeof this.email === 'string' && !this.email.trim()) {
        this.email = undefined;
    }

    if (typeof this.phoneNumber === 'string') {
        const normalized = normalizePalestinianPhone(this.phoneNumber);
        if (normalized) {
            this.phoneNumber = normalized;
        }
    }

    next();
});

module.exports = mongoose.model('User', userSchema);
