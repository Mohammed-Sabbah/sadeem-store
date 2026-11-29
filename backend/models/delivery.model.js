const mongoose = require("mongoose");
const {
    DELIVERY_LEG_TYPE,
    DELIVERY_LOCATION_KIND,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_ITEM_OUTCOME_VALUES,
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
        outcome: {
            type: String,
            enum: DELIVERY_TASK_ITEM_OUTCOME_VALUES,
            default: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
            required: true,
        },
        driverEarning: {
            type: Number,
            required: true,
            min: 0,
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
            required: true,
        },
        destination: {
            type: taskLocationSchema,
            required: true,
        },
        items: {
            type: [deliveryTaskItemSchema],
            required: true,
            default: undefined,
        },
        driverEarning: {
            type: Number,
            required: true,
            min: 0,
        },
        driverId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        status: {
            type: String,
            enum: DELIVERY_TASK_STATUS_VALUES,
            required: true,
        },
        assignedAt: {
            type: Date,
            required: true,
        },
        startedAt: {
            type: Date,
            required: true,
        },
        completedAt: {
            type: Date,
            default: null,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    { timestamps: true }
);

deliveryTaskSchema.index({ status: 1, createdAt: -1 });
deliveryTaskSchema.index({ driverId: 1, createdAt: -1 });
deliveryTaskSchema.index({ "items.orderId": 1, status: 1 });

module.exports = mongoose.model("DeliveryTask", deliveryTaskSchema);
