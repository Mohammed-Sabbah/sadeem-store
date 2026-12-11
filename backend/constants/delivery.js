module.exports = {
    // سعر الكيلومتر الواحد بالشيكل
    RATE_PER_KM: 2,

    // الحد الأدنى لسعر التوصيل (Floor)
    MIN_FEE: 8,

    // الحد الأقصى لسعر التوصيل (Ceiling)
    MAX_FEE: 60,

    // رسم لكل متجر إضافي بعد الأول ضمن شحنة المنطقة
    STORE_FEE: 3,

    // العملة الرسمية
    CURRENCY: 'ILS',

    // أقصى مسافة توصيل مسموحة للمطاعم بالكيلومتر
    MAX_RESTAURANT_DISTANCE_KM: 25,

    // سعر توصيل المطاعم لكل كيلومتر. يمكن تجاوز القيمة عبر متغير البيئة.
    RESTAURANT_RATE_PER_KM: (() => {
        const value = process.env.RESTAURANT_RATE_PER_KM;
        if (value === undefined || value === null || value === "") return 0.5;
        return Number(value);
    })(),
};
