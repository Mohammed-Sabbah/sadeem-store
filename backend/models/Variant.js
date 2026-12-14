const mongoose = require('mongoose');
const { STATUS, STATUS_VALUES, APPROVE_STATUS, APPROVE_STATUS_VALUES } = require('../constants/enums');

const variantSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: true,
        },
        attributes: {
            type: Map,
            of: mongoose.Schema.Types.Mixed,
            default: {},
        },
        compareAtPrice: { type: Number, default: null, min: 0.01 },
        price: {
            type: Number,
            required: true,
            min: 0.01,
        },
        stock: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isInteger,
        },
        reservedStock: {
            type: Number,
            required: true,
            default: 0,
            min: 0,
            validate: Number.isInteger,
        },
        image: {
            type: String,
            required: function () {
                return !this.isDeleted;
            },
            trim: true,
            maxlength: 2048,
        },
        status: {
            type: String,
            enum: STATUS_VALUES,
            default: STATUS.ACTIVE,
        },
        approveStatus: {
            type: String,
            enum: APPROVE_STATUS_VALUES,
            default: APPROVE_STATUS.APPROVED,
        },
        rejectReason: {
            type: String,
            default: '',
            trim: true,
            maxlength: 1000,
        },
        isDeleted: {
            type: Boolean,
            default: false,
        },
        variantKey: {
            type: String,
            default: '',
            trim: true,
        },
    },
    {
        versionKey: false,
        timestamps: true,
    }
);

variantSchema.index({ productId: 1, isDeleted: 1 });
variantSchema.index({ productId: 1, status: 1, approveStatus: 1, isDeleted: 1, stock: 1 });
variantSchema.index(
    { productId: 1, variantKey: 1 },
    {
        unique: true,
        partialFilterExpression: { isDeleted: false, variantKey: { $type: 'string', $gt: '' } },
    }
);

variantSchema.pre('validate', function setVariantKey() {
    const entries = this.attributes instanceof Map
        ? Array.from(this.attributes.entries())
        : Object.entries(this.attributes || {});
    this.variantKey = entries
        .map(([name, value]) => [String(name).trim().toLowerCase(), value])
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([name, value]) => JSON.stringify([name, value]))
        .join('|');
});

module.exports = mongoose.model('Variant', variantSchema);
