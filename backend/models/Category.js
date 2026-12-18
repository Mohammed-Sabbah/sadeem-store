const mongoose = require('mongoose');
const { ATTRIBUTE_VALUE_TYPE, ATTRIBUTE_VALUE_TYPE_VALUES } = require('../constants/enums');

const variantAttributeSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        key: {
            type: String,
            required: true,
            trim: true,
        },
        type: {
            type: String,
            enum: ATTRIBUTE_VALUE_TYPE_VALUES,
            default: ATTRIBUTE_VALUE_TYPE.STRING,
        },
        values: {
            type: [String],
            default: [],
        },
    },
    { _id: false }
);

const categorySchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            index: true,
        },
        image: {
            type: String,
            trim: true,
            default: '',
        },
        imagePublicId: {
            type: String,
            select: false,
        },
        variantAttributes: {
            type: [variantAttributeSchema],
            default: [],
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        isDeleting: {
            type: Boolean,
            default: false,
            select: false,
        },
        assignmentCount: {
            type: Number,
            default: 0,
            min: 0,
            select: false,
        },
    },
    {
        versionKey: false,
        timestamps: true,
    }
);

module.exports = mongoose.model('Category', categorySchema);
