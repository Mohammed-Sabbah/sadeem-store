const mongoose = require("mongoose");

const OTP_PURPOSE = {
    PHONE_VERIFICATION: 'phone_verification',
    PASSWORD_RESET: 'password_reset',
};

const otpSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    purpose: {
        type: String,
        enum: Object.values(OTP_PURPOSE),
        required: true,
        default: OTP_PURPOSE.PASSWORD_RESET,
    },
    sentTo: {
        type: String,
        required: true,
        trim: true,
    },
    hashedOtp: {
        type: String,
        select: false,
    },
    sessionTokenHash: {
        type: String,
        select: false,
        index: true,
    },
    resetTokenHash: {
        type: String,
        select: false,
        index: true,
    },
    expiresAt: {
        type: Date,
        expires: 0,
        required: true,
    },
    attempts: {
        type: Number,
        default: 0,
    },
    verified: {
        type: Boolean,
        default: false,
    },
}, { timestamps: true });

otpSchema.index({ userId: 1, purpose: 1 }, { unique: true });

const Otp = mongoose.model("otp", otpSchema);
Otp.OTP_PURPOSE = OTP_PURPOSE;
module.exports = Otp;