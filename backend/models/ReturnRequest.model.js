const mongoose = require("mongoose");
const {
    RETURN_REQUEST_TYPE_VALUES,
    RETURN_REQUEST_STATUS,
    RETURN_REQUEST_STATUS_VALUES,
    RETURN_REASON_VALUES,
    RETURN_FAULT_PARTY_VALUES,
} = require("../constants/enums");

const returnItemSchema = new mongoose.Schema(
    {
        orderItemId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
        },
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        variantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Variant",
            required: true,
        },
        productTitle: {
            type: String,
            required: true,
            trim: true,
        },
        variantDetails: {
            type: String,
            default: "",
        },
        image: {
            type: String,
            default: null,
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger,
        },
        unitPrice: {
            type: Number,
            required: true,
            min: 0,
        },
        grossAmount: {
            type: Number,
            required: true,
            min: 0,
        },
        netPaidAmount: {
            type: Number,
            required: true,
            min: 0,
        },
    },
    { _id: false }
);

const exchangeItemSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        variantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Variant",
            required: true,
        },
        productTitle: {
            type: String,
            required: true,
            trim: true,
        },
        variantDetails: {
            type: String,
            default: "",
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isInteger,
        },
        unitPrice: {
            type: Number,
            required: true,
            min: 0,
        },
        subtotal: {
            type: Number,
            required: true,
            min: 0,
        },
    },
    { _id: false }
);

const returnImageSchema = new mongoose.Schema(
    {
        url: { type: String, required: true, trim: true },
        publicId: { type: String, default: null },
    },
    { _id: false }
);

const returnRequestSchema = new mongoose.Schema(
    {
        returnNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            required: true,
            index: true,
        },
        orderGroupId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "OrderGroup",
            required: true,
            index: true,
        },
        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Store",
            required: true,
            index: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        type: {
            type: String,
            enum: RETURN_REQUEST_TYPE_VALUES,
            required: true,
        },
        status: {
            type: String,
            enum: RETURN_REQUEST_STATUS_VALUES,
            default: RETURN_REQUEST_STATUS.REQUESTED,
            required: true,
            index: true,
        },
        reason: {
            type: String,
            enum: [...RETURN_REASON_VALUES, null],
            default: null,
        },
        customerNote: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: "",
        },
        images: {
            type: [returnImageSchema],
            default: [],
        },
        items: {
            type: [returnItemSchema],
            default: [],
        },
        exchangeItems: {
            type: [exchangeItemSchema],
            default: [],
        },
        restoreStock: {
            type: Boolean,
            default: true,
        },
        liabilityParty: {
            type: String,
            enum: ["merchant", "platform"],
            default: "merchant",
        },
        merchantResponse: {
            status: {
                type: String,
                enum: ["pending", "approved", "disputed"],
                default: "pending",
            },
            note: { type: String, trim: true, maxlength: 1000, default: "" },
            respondedAt: { type: Date, default: null },
            respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        },
        inspection: {
            status: {
                type: String,
                enum: ["pending", "passed", "failed"],
                default: "pending",
            },
            note: { type: String, trim: true, maxlength: 1000, default: "" },
            inspectedAt: { type: Date, default: null },
            inspectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        },
        adminDecision: {
            faultParty: {
                type: String,
                enum: [...RETURN_FAULT_PARTY_VALUES, null],
                default: null,
            },
            note: { type: String, trim: true, maxlength: 1000, default: "" },
            decidedAt: { type: Date, default: null },
            decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        },
        idempotencyKey: {
            type: String,
            trim: true,
            default: null,
        },
        driverId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        financialBreakdown: {
            grossItemsAmount: { type: Number, default: 0, min: 0 },
            netPaidItemsAmount: { type: Number, default: 0, min: 0 },
            baseDeliveryFee: { type: Number, default: 0, min: 0 },
            driverDeliveryShare: { type: Number, default: 0, min: 0 },
            platformDeliveryShare: { type: Number, default: 0, min: 0 },
            customerDeliveryDeduction: { type: Number, default: 0, min: 0 },
            merchantDeliveryDeduction: { type: Number, default: 0, min: 0 },
            exchangeNewItemsAmount: { type: Number, default: 0, min: 0 },
            exchangePriceDifference: { type: Number, default: 0 },
            customerRefundAmount: { type: Number, default: 0, min: 0 },
            storeNetDeduction: { type: Number, default: 0, min: 0 },
            platformCommissionReversed: { type: Number, default: 0, min: 0 },
            refundTarget: {
                type: String,
                enum: ["storeCredit", "withdrawable"],
                default: "storeCredit",
            },
        },
        settledAt: {
            type: Date,
            default: null,
        },
        deliveredAtSnapshot: {
            type: Date,
            required: true,
        },
    },
    { timestamps: true }
);

returnRequestSchema.index({ orderId: 1, status: 1 });
returnRequestSchema.index({ storeId: 1, status: 1, createdAt: -1 });
returnRequestSchema.index({ userId: 1, createdAt: -1 });
returnRequestSchema.index(
    { idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            idempotencyKey: { $type: "string", $gt: "" },
        },
    }
);

const ReturnRequest = mongoose.model("ReturnRequest", returnRequestSchema);

module.exports = ReturnRequest;
