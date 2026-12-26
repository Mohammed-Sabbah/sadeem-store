const error = require('./error');
const { parseNonNegativeMoney } = require('./wallet');

function normalizeCode(value) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(value.trim())) {
        throw error('أدخل كود خصم واحداً صالحاً.');
    }
    return value.trim().toUpperCase();
}

function agora(amount) {
    return Math.round(parseNonNegativeMoney(amount, 'المبلغ') * 100);
}

function calculateDiscount(coupon, subtotal, deliveryFee) {
    const gross = agora(subtotal);
    if (gross < agora(coupon.minimumOrderAmount ?? 0)) {
        throw error('الحد الأدنى للمنتجات لاستخدام الكود هو ' + coupon.minimumOrderAmount + ' ₪.', 409);
    }
    const percentage = agora(coupon.discountPercentage);
    const discount = Math.min(Math.floor((gross * percentage + 5000) / 10000),
        coupon.maximumDiscountAmount == null ? gross : agora(coupon.maximumDiscountAmount));
    const total = gross + agora(deliveryFee) - discount;
    if (total <= 0) throw error('لا يمكن إتمام طلب بإجمالي صفر. أزل الكود أو أضف منتجات.');
    if (!discount) throw error('قيمة الخصم أقل من أغورة واحدة.');
    return { couponCode: coupon.code, couponDiscountPercentage: coupon.discountPercentage,
        couponDiscountAmount: discount / 100, totalAmount: total / 100 };
}

// Largest remainder with a stable tie-break. Freeze the split before any cancellation.
function allocateDiscount(items, subtotal, discountAmount) {
    const gross = BigInt(agora(subtotal));
    const discount = agora(discountAmount);
    const shares = items.map(({ variantId, quantity, subtotal: grossAmount }) => {
        const scaled = BigInt(agora(grossAmount)) * BigInt(discount);
        return { variantId, quantity, grossAmount, cents: Number(scaled / gross), remainder: Number(scaled % gross) };
    });
    if (shares.reduce((sum, row) => sum + agora(row.grossAmount), 0) !== Number(gross)) {
        throw error('تغيّرت أسعار المنتجات. راجع الطلب.', 409);
    }
    shares.sort((a, b) => b.remainder - a.remainder || String(a.variantId).localeCompare(String(b.variantId)));
    const extra = discount - shares.reduce((sum, row) => sum + row.cents, 0);
    return shares.map(({ variantId, quantity, grossAmount, cents }, i) => ({
        variantId, quantity, grossAmount, discountAmount: (cents + Number(i < extra)) / 100,
    }));
}

function remainingDiscount(snapshot, items) {
    const shares = new Map(snapshot.allocations.map(row => [String(row.variantId), row]));
    return items.reduce((total, item) => {
        const row = shares.get(String(item.variantId));
        if (!row || row.quantity !== item.quantity || agora(row.grossAmount) !== agora(item.subtotal)) {
            throw error('تغيّرت بيانات المنتجات المرتبطة بالكود.', 409);
        }
        shares.delete(String(item.variantId));
        return total + agora(row.discountAmount);
    }, 0) / 100;
}

module.exports = { normalizeCode, agora, calculateDiscount, allocateDiscount, remainingDiscount };
