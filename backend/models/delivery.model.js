const mongoose = require("mongoose");
const {
    DELIVERY_LEG_TYPE,
    DELIVERY_LOCATION_KIND,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_ITEM_OUTCOME_VALUES,
    DELIVERY_TASK_STATUS,
    DELIVERY_TASK_STATUS_VALUES,
} = require("../constants/enums");
const { addressSchema } = require("./address");

const taskLocationSchema = new mongoose.Schema(
    {
        kind: {
            type: String,
            enum: Object.values(DELIVERY_LOCATION_KIND),
            required: true,
        },
        regionId: {
            type: String,
            required: true,
            trim: true,
        },
        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Store",
            default: null,
        },
        hubId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Hub",
            default: null,
        },
        address: {
            type: addressSchema,
            default: undefined,
        },
    },
    { _id: false }
);

const deliveryTaskItemSchema = new mongoose.Schema(
    {
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            required: true,
        },
        legId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
        },
        origin: {
            type: taskLocationSchema,
            required: true,
        },
        destination: {
            type: taskLocationSchema,
            required: true,
        },
        outcome: {
            type: String,
            enum: DELIVERY_TASK_ITEM_OUTCOME_VALUES,
            default: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
            required: true,
        },
        failureReason: {
            type: String,
            enum: ["customer_no_answer", "wrong_address", "customer_refused", "other", null],
            default: null,
        },
        failureNote: {
            type: String,
            trim: true,
            default: null,
        },
        pickedUpAt: {
            type: Date,
            default: null,
        },
        driverEarning: {
            type: Number,
            required: true,
            min: 0,
        },
    },
    { _id: false }
);

const deliveryTaskVerificationCodeSchema = new mongoose.Schema(
    {
        orderGroupId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },
        codeHash: {
            type: String,
            required: true,
            select: false,
        },
        encryptedCode: {
            type: String,
            required: true,
            select: false,
        },
        encryptionIv: {
            type: String,
            required: true,
            select: false,
        },
        encryptionTag: {
            type: String,
            required: true,
            select: false,
        },
        usedAt: {
            type: Date,
            default: null,
            select: false,
        },
    },
    { _id: false }
);

const deliveryTaskSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: Object.values(DELIVERY_LEG_TYPE),
            required: true,
        },
        origin: {
            type: taskLocationSchema,
            default: undefined,
        },
        destination: {
            type: taskLocationSchema,
            default: undefined,
        },
        origins: {
            type: [taskLocationSchema],
            required: true,
            validate: (locations) => locations.length > 0,
        },
        destinations: {
            type: [taskLocationSchema],
            required: true,
            validate: (locations) => locations.length > 0,
        },
        items: {
            type: [deliveryTaskItemSchema],
            required: true,
            default: undefined,
        },
        verificationCodes: {
            type: [deliveryTaskVerificationCodeSchema],
            default: undefined,
            select: false,
        },
        driverEarning: {
            type: Number,
            required: true,
            min: 0,
        },
        driverId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        assignmentEventId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },
        status: {
            type: String,
            enum: DELIVERY_TASK_STATUS_VALUES,
            required: true,
        },
        assignedAt: {
            type: Date,
            default: null,
        },
        startedAt: {
            type: Date,
            default: null,
        },
        completedAt: {
            type: Date,
            default: null,
        },
        cancelledAt: {
            type: Date,
            default: null,
        },
        failedAt: {
            type: Date,
            default: null,
        },
        failureReason: {
            type: String,
            trim: true,
            default: null,
        },
        cancelledBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        cancellationReason: {
            type: String,
            trim: true,
            default: null,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    {
        timestamps: true,
        toJSON: {
            transform: (doc, ret) => {
                delete ret.verificationCodes;
                delete ret.verificationCode;
                return ret;
            },
        },
    }
);

deliveryTaskSchema.index({ status: 1, createdAt: -1 });
deliveryTaskSchema.index({ status: 1, completedAt: -1 });
deliveryTaskSchema.index({ driverId: 1, createdAt: -1 });
deliveryTaskSchema.index({ "items.orderId": 1, status: 1 });
deliveryTaskSchema.index(
    { "items.orderId": 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: {
                $in: [
                    DELIVERY_TASK_STATUS.PENDING,
                    DELIVERY_TASK_STATUS.ASSIGNED,
                    DELIVERY_TASK_STATUS.IN_PROGRESS,
                ],
            },
        },
    }
);
deliveryTaskSchema.index(
    { "items.legId": 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: {
                $in: [
                    DELIVERY_TASK_STATUS.PENDING,
                    DELIVERY_TASK_STATUS.ASSIGNED,
                    DELIVERY_TASK_STATUS.IN_PROGRESS,
                ],
            },
        },
    }
);

module.exports = mongoose.model("DeliveryTask", deliveryTaskSchema);
