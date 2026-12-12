const { query, param } = require("express-validator");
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

module.exports = {
    validateNotificationId,
    validateNotificationList,
};
