const Store = require('../models/Store');
const createError = require('../utils/error');

async function updateStoreProfile({ storeId, ownerId, updates }) {
    const editableFields = ['name', 'logo', 'description', 'address'];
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

    return Store.findOneAndUpdate(
        { _id: storeId, ownerId, isDeleted: false },
        { $set: storeUpdates },
        { new: true, runValidators: true }
    );
}

module.exports = {
    updateStoreProfile,
};
