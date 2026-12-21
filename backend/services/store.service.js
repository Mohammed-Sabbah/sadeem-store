const Store = require('../models/Store');
const Order = require('../models/order.model');
const { STORE_TYPE, ORDER_STATUS } = require('../constants/enums');
const { withMongoTransaction } = require('../config/db');
const createError = require('../utils/error');
const { getStoreType, isValidTimeFormat } = require('../utils/storeHours');

async function updateStoreProfile({ storeId, ownerId, storeType, updates }) {
    const editableFields = [
        'name',
        'logo',
        'description',
        'address',
        'openingTime',
        'closingTime',
        'isTemporarilyPaused',
    ];
    const storeUpdates = Object.fromEntries(
        editableFields
            .filter((field) => updates[field] !== undefined)
            .map((field) => [field, updates[field]])
    );
    if (Object.keys(storeUpdates).length === 0) {
        throw createError('يرجى تحديد حقل واحد على الأقل لتحديث المتجر.', 400);
    }

    const filter = { _id: storeId, ownerId, isDeleted: false };
    const effectiveStoreType = getStoreType({ storeType });
    const touchesHours = storeUpdates.openingTime !== undefined || storeUpdates.closingTime !== undefined;
    if (touchesHours && effectiveStoreType !== STORE_TYPE.RESTAURANT) {
        throw createError('يمكن تعديل ساعات العمل للمطاعم فقط.', 400);
    }

    if (touchesHours) {
        const currentStore = await Store.findOne(filter)
            .select('storeType openingTime closingTime')
            .lean();
        if (!currentStore) return null;
        if (getStoreType(currentStore) !== STORE_TYPE.RESTAURANT) {
            throw createError('يمكن تعديل ساعات العمل للمطاعم فقط.', 400);
        }
        const nextOpening = storeUpdates.openingTime !== undefined
            ? String(storeUpdates.openingTime).trim()
            : currentStore.openingTime;
        const nextClosing = storeUpdates.closingTime !== undefined
            ? String(storeUpdates.closingTime).trim()
            : currentStore.closingTime;
        if (!isValidTimeFormat(nextOpening) || !isValidTimeFormat(nextClosing)) {
            throw createError('أدخل وقتَي افتتاح وإغلاق صالحَين بصيغة الساعة والدقيقة.', 400);
        }
        if (nextOpening === nextClosing) {
            throw createError('يجب أن يختلف وقت الافتتاح عن وقت الإغلاق.', 400);
        }
        if (storeUpdates.openingTime !== undefined) storeUpdates.openingTime = nextOpening;
        if (storeUpdates.closingTime !== undefined) storeUpdates.closingTime = nextClosing;
    }

    const options = { new: true, runValidators: true };
    const address = storeUpdates.address;
    if (!address) {
        return Store.findOneAndUpdate(filter, { $set: storeUpdates }, options);
    }

    return withMongoTransaction(async (session) => {
        const store = await Store.findOne(filter).select('address').session(session).lean();
        if (!store) return null;

        const current = store.address;
        const locationChanged = current?.region !== address.region ||
            current?.city !== address.city ||
            current?.coordinates?.lat !== address.coordinates.lat ||
            current?.coordinates?.lng !== address.coordinates.lng;
        if (locationChanged) {
            const openOrder = await Order.exists({
                storeId,
                status: { $nin: [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED] },
            }).session(session);
            if (openOrder) {
                throw createError('لا يمكن تغيير موقع المتجر أثناء وجود طلبات غير منتهية. يمكنك تعديل وصف العنوان فقط.', 409);
            }
        }

        const nextAddress = { ...address, isDefault: address.isDefault ?? current?.isDefault ?? false };
        return Store.findOneAndUpdate(
            filter,
            { $set: { ...storeUpdates, address: nextAddress } },
            { ...options, session }
        );
    });
}

module.exports = {
    updateStoreProfile,
};
