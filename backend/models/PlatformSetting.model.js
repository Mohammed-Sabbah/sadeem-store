const mongoose = require("mongoose");

const platformSettingSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            default: "global",
            trim: true,
        },
        returnsEnabled: {
            type: Boolean,
            default: true,
        },
        returnWindowHours: {
            type: Number,
            default: 24,
            min: 1,
            max: 720,
            validate: Number.isInteger,
        },
        earningHoldHours: {
            type: Number,
            default: 36,
            min: 0,
            max: 720,
            validate: Number.isInteger,
        },
        driverDeliverySharePercentage: {
            type: Number,
            default: 70,
            min: 0,
            max: 100,
        },
        heroSliderItems: {
            type: [
                {
                    productId: {
                        type: mongoose.Schema.Types.ObjectId,
                        ref: "Product",
                        required: true,
                    },
                    badge: {
                        type: String,
                        default: "",
                        trim: true,
                        maxlength: 60,
                    },
                },
            ],
            default: [],
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { timestamps: true }
);

const PlatformSetting = mongoose.model("PlatformSetting", platformSettingSchema);

module.exports = PlatformSetting;
