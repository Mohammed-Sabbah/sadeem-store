const { query, param, body } = require("express-validator");
const validateRequest = require("./validateRequest");

const validateNotificationId = [
    param("id")
        .isMongoId()
        .withMessage("Notification ID must be a valid Mongo ID"),
    validateRequest,
];

const validateNotificationList = [
    query().custom((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            throw new Error("Notification query must be an object");
        }
        const allowedFields = new Set(["limit", "cursor"]);
        if (Object.keys(value).some((field) => !allowedFields.has(field))) {
            throw new Error("Notifications query contains unsupported fields");
        }
        return true;
    }),
    query("limit")
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage("limit must be between 1 and 100")
        .toInt(),
    query("cursor")
        .optional()
        .isString()
        .isLength({ min: 1, max: 2048 })
        .withMessage("cursor must be a valid notification cursor"),
    validateRequest,
];

const validatePromoCampaign = [
    body("title")
        .isString()
        .trim()
        .isLength({ min: 2, max: 80 })
        .withMessage("عنوان الإشعار يجب أن يكون بين 2 و 80 حرفاً"),
    body("message")
        .isString()
        .trim()
        .isLength({ min: 2, max: 240 })
        .withMessage("نص الإشعار يجب أن يكون بين 2 و 240 حرفاً"),
    body("audience")
        .optional()
        .isIn([
            "all_subscribed",
            "no_orders",
            "sellers_all",
            "sellers_general",
            "sellers_restaurant",
            "drivers",
            "specific_store",
            "specific_driver",
        ])
        .withMessage("الفئة المستهدفة غير صالحة"),
    body("targetId")
        .optional({ nullable: true })
        .isMongoId()
        .withMessage("معرّف الجهة المستهدفة غير صالح")
        .custom((value, { req }) => {
            const needsTarget = ["specific_store", "specific_driver"].includes(req.body?.audience);
            if (needsTarget && !value) {
                throw new Error("يرجى اختيار المتجر أو المطعم أو المندوب المستهدف");
            }
            return true;
        }),
    body("targetUrl")
        .optional()
        .isString()
        .trim()
        .isLength({ max: 200 })
        .custom((value) => {
            if (!value) return true;
            if (!value.startsWith("/") || value.startsWith("//") || !/^\/[a-zA-Z0-9/_\-?=&#%]*$/.test(value)) {
                throw new Error("رابط الوجهة يجب أن يكون مساراً داخلياً يبدأ بـ /");
            }
            return true;
        }),
    validateRequest,
];

module.exports = {
    validateNotificationId,
    validateNotificationList,
    validatePromoCampaign,
};
