const Store = require('../models/Store');
const { STORE_TYPE } = require('../constants/enums');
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
    if (storeUpdates.address && storeUpdates.address.isDefault === undefined) {
        storeUpdates.address.isDefault = false;
    }

    if (Object.keys(storeUpdates).length === 0) {
        throw createError('Provide at least one store field to update', 400);
    }

    const effectiveStoreType = getStoreType({ storeType });
    const touchesHours = storeUpdates.openingTime !== undefined || storeUpdates.closingTime !== undefined;
    if (touchesHours && effectiveStoreType !== STORE_TYPE.RESTAURANT) {
        throw createError('Working hours are only supported for restaurant stores', 400);
    }

    if (touchesHours) {
        const currentStore = await Store.findOne({ _id: storeId, ownerId, isDeleted: false })
            .select('storeType openingTime closingTime')
            .lean();
        if (!currentStore) return null;
        if (getStoreType(currentStore) !== STORE_TYPE.RESTAURANT) {
            throw createError('Working hours are only supported for restaurant stores', 400);
        }
        const nextOpening = storeUpdates.openingTime !== undefined
            ? String(storeUpdates.openingTime).trim()
            : currentStore.openingTime;
        const nextClosing = storeUpdates.closingTime !== undefined
            ? String(storeUpdates.closingTime).trim()
            : currentStore.closingTime;
        if (!isValidTimeFormat(nextOpening) || !isValidTimeFormat(nextClosing)) {
            throw createError('Restaurants must have valid openingTime and closingTime in HH:mm format', 400);
        }
        if (nextOpening === nextClosing) {
            throw createError('Opening time and closing time cannot be identical', 400);
        }
        if (storeUpdates.openingTime !== undefined) storeUpdates.openingTime = nextOpening;
        if (storeUpdates.closingTime !== undefined) storeUpdates.closingTime = nextClosing;
    }

    return Store.findOneAndUpdate(
        { _id: storeId, ownerId, isDeleted: false },
        { $set: storeUpdates },
        { new: true, runValidators: true }
    );
}

module.exports = {
    updateStoreProfile,
};
