const mongoose = require("mongoose");

const platformCommissionConfigSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            enum: ["global"],
            required: true,
            unique: true,
            immutable: true,
        },
        commissionPercentage: {
            type: Number,
            required: true,
            default: 10,
            min: 0,
            max: 100,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model(
    "PlatformCommissionConfig",
    platformCommissionConfigSchema
);
