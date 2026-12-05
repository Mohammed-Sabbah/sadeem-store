const { body } = require("express-validator");
const validateRequest = require("./validateRequest");

const validateUpdateCommission = [
    body("commissionPercentage")
        .exists()
        .withMessage("commissionPercentage is required")
        .bail()
        .isFloat({ min: 0, max: 100 })
        .withMessage("Commission percentage must be a number between 0 and 100")
        .toFloat(),
    body().custom((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            throw new Error("Commission settings must be an object");
        }
        const allowedFields = ["commissionPercentage"];
        if (Object.keys(value).some((field) => !allowedFields.includes(field))) {
            throw new Error("Commission settings contain unsupported fields");
        }
        return true;
    }),
    validateRequest,
];

module.exports = { validateUpdateCommission };
