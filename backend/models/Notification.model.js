const mongoose = require("mongoose");
const {
    ROLE_VALUES,
    NOTIFICATION_TYPE_VALUES,
    NOTIFICATION_REFERENCE_MODEL_VALUES,
} = require("../constants/enums");

const notificationSchema = new mongoose.Schema(
    {
        recipientId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        recipientRole: {
            type: String,
            enum: ROLE_VALUES,
            required: true,
        },
        type: {
            type: String,
            enum: NOTIFICATION_TYPE_VALUES,
            required: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        message: {
            type: String,
            required: true,
            trim: true,
        },
        targetUrl: {
            type: String,
            trim: true,
            default: undefined,
        },
        reference: {
            model: {
                type: String,
                enum: NOTIFICATION_REFERENCE_MODEL_VALUES,
                required: true,
            },
            id: {
                type: mongoose.Schema.Types.ObjectId,
                required: true,
            },
        },
        eventKey: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        // The committed notification doubles as the durable push job.
        pushAt: Date,
        pushAttempts: Number,
        pushedDevices: { type: [mongoose.Schema.Types.ObjectId], default: undefined },
        isRead: {
            type: Boolean,
            default: false,
        },
        readAt: {
            type: Date,
            default: null,
        },
    },
    {
        versionKey: false,
        timestamps: true,
    }
);

notificationSchema.index({ recipientId: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipientId: 1, isRead: 1 });
notificationSchema.index({ pushAt: 1 }, { sparse: true });

module.exports = mongoose.model("Notification", notificationSchema);
