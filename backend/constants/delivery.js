const readNonNegativeNumber = (name, fallback) => {
    const rawValue = process.env[name];
    if (rawValue === undefined || rawValue.trim() === "") {
        return fallback;
    }

    const value = Number(rawValue);
    if (!Number.isFinite(value) || value < 0) {
        throw new Error(`${name} must be a non-negative number`);
    }
    return value;
};

const MIN_FEE = readNonNegativeNumber("MIN_FEE", 8);
const MAX_FEE = readNonNegativeNumber("MAX_FEE", 60);

if (MIN_FEE > MAX_FEE) {
    throw new Error("MIN_FEE must be less than or equal to MAX_FEE");
}

module.exports = {
    // سعر الكيلومتر الواحد بالشيكل
    RATE_PER_KM: readNonNegativeNumber("STORE_RATE_PER_KM", 2),

    // الحد الأدنى لسعر التوصيل (Floor)
    MIN_FEE,

    // الحد الأقصى لسعر التوصيل (Ceiling)
    MAX_FEE,

    // رسم لكل متجر إضافي بعد الأول ضمن شحنة المنطقة
    STORE_FEE: readNonNegativeNumber("STORE_FEE", 3),

    // العملة الرسمية
    CURRENCY: 'ILS',

    // أقصى مسافة توصيل مسموحة للمطاعم بالكيلومتر
    MAX_RESTAURANT_DISTANCE_KM: readNonNegativeNumber("MAX_RESTAURANT_DISTANCE_KM", 25),

    // سعر توصيل المطاعم لكل كيلومتر. يمكن تجاوز القيمة عبر متغير البيئة.
    RESTAURANT_RATE_PER_KM: readNonNegativeNumber("RESTAURANT_RATE_PER_KM", 3),
};
