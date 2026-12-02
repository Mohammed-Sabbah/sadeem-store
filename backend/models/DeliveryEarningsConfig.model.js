const mongoose = require("mongoose");
const { DELIVERY_MODE } = require("../constants/enums");

const stagePercentagesSchema = new mongoose.Schema(
    {
        localDelivery: { type: Number, min: 0, max: 100 },
        collecting: { type: Number, min: 0, max: 100 },
        transfer: { type: Number, min: 0, max: 100 },
        finalDelivery: { type: Number, min: 0, max: 100 },
    },
    { _id: false }
);

const deliveryEarningsConfigSchema = new mongoose.Schema(
    {
        deliveryType: {
            type: String,
            enum: Object.values(DELIVERY_MODE),
            required: true,
            unique: true,
        },
        stagePercentages: {
            type: stagePercentagesSchema,
            required: true,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model(
    "DeliveryEarningsConfig",
    deliveryEarningsConfigSchema
);
