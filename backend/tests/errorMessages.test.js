const { test } = require("node:test");
const assert = require("node:assert/strict");
const { body } = require("express-validator");
const { getArabicErrorMessage } = require("../utils/responses");
const validateRequest = require("../schemas/validateRequest");
const {
    translateErrorMessage,
    translateValidationMessage,
} = require("../utils/errorMessages");

test("API error responses translate known English errors to relevant Arabic", () => {
    assert.equal(
        getArabicErrorMessage(400, "Invalid or expired OTP"),
        "رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً."
    );
    assert.equal(
        getArabicErrorMessage(400, "Delivery address is outside the restaurant's delivery range"),
        "عنوان التوصيل خارج نطاق التوصيل لهذا المطعم. اختر عنواناً أقرب."
    );
});

test("validation errors use Arabic messages relevant to their field", () => {
    assert.equal(
        translateValidationMessage("Delivery phone is required", "deliveryPhone"),
        "يرجى إدخال رقم هاتف التوصيل."
    );
    assert.equal(
        translateValidationMessage("Variant ID must be a valid Mongo ID", "variantId"),
        "معرّف خيار المنتج غير صالح."
    );
    assert.equal(
        translateValidationMessage("Quantity must be a positive whole number", "quantity"),
        "يجب أن تكون الكمية عدداً صحيحاً موجباً."
    );
    assert.equal(
        translateValidationMessage("Price must have at most two decimal places", "price"),
        "يجب ألا يتجاوز عدد المنازل العشرية في السعر اثنتين."
    );
    assert.equal(
        translateValidationMessage("Center latitude must be between -90 and 90", "latitude"),
        "يجب أن تكون قيمة خط العرض بين -90 و90."
    );
});

test("validation API response exposes a relevant Arabic message at the top level", async () => {
    const req = { body: { deliveryPhone: "" } };
    await body("deliveryPhone")
        .notEmpty()
        .withMessage("Delivery phone is required")
        .run(req);

    const res = {
        statusCode: null,
        body: null,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return body;
        },
    };

    validateRequest(req, res, () => {
        throw new Error("Validation should stop the request");
    });

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.msg, "يرجى إدخال رقم هاتف التوصيل.");
    assert.equal(res.body.errors[0].message, res.body.msg);
});

test("unmapped internal errors do not expose English implementation details", () => {
    assert.equal(
        translateErrorMessage("Unexpected internal state marker"),
        null
    );
    assert.equal(
        getArabicErrorMessage(409, "Unexpected internal state marker"),
        "لا يمكن إكمال الطلب بسبب تعارض في البيانات أو الحالة الحالية."
    );
    assert.match(
        translateValidationMessage("Unrecognized validator error", "deliveryPhone"),
        /[\u0600-\u06FF]/
    );
});
