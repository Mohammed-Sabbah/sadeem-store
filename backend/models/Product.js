const mongoose = require('mongoose');
const { STATUS, STATUS_VALUES, APPROVE_STATUS, APPROVE_STATUS_VALUES } = require('../constants/enums');

const productSchema = new mongoose.Schema(
    {
        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Store',
            required: true,
            index: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160,
        },
        description: {
            type: String,
            default: '',
            maxlength: 3000,
        },
        sectionId: { type: mongoose.Schema.Types.ObjectId, default: null },
        categoryId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category',
            required: false,
            default: null,
            index: true,
        },
        images: {
            type: [
                {
                    type: String,
                    trim: true,
                    maxlength: 2048,
                },
            ],
            default: [],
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
        isFeatured: { type: Boolean, default: false },
        soldCount: { type: Number, default: 0, min: 0 },
        ratingsAverage: { type: Number, default: 0, min: 0, max: 5 },
        ratingsQuantity: { type: Number, default: 0, min: 0 },
        ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
        ratingCount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
        ratingSum: { type: Number, default: 0, min: 0 },
        archivedAt: Date,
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

productSchema.index({ isDeleted: 1, status: 1, approveStatus: 1, storeId: 1, categoryId: 1, createdAt: -1 });
productSchema.index({ storeId: 1, isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('Product', productSchema);
