const { body, param } = require("express-validator");
const validateRequest = require("./validateRequest");

const validatePaymentId = [
    param("paymentId").isMongoId().withMessage("Payment ID must be a valid Mongo ID"),
    validateRequest,
];

const validateConfirmPayment = [
    param("paymentId").isMongoId().withMessage("Payment ID must be a valid Mongo ID"),
    body().custom((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            throw new Error("OTP data must be an object");
        }
        if (Object.keys(value).some((field) => field !== "otp")) {
            throw new Error("OTP payload contains unsupported fields");
        }
        return true;
    }),
    body("otp")
        .isString()
        .bail()
        .trim()
        .matches(/^[0-9]{4,10}$/)
        .withMessage("OTP must contain 4 to 10 digits"),
    validateRequest,
];

module.exports = { validatePaymentId, validateConfirmPayment };
