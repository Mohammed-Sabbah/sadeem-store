const mongoose = require('mongoose');
const Hub = require('../models/Hub.model');
const error = require('../utils/error');

async function createHub(data) {
    try {
        const hubData = {
            regionId: data.regionId,
            name: data.name,
            address: data.address,
        };
        if (data.isActive !== undefined) {
            hubData.isActive = data.isActive;
        }
        return await Hub.create(hubData);
    } catch (err) {
        if (err && err.code === 11000) {
            throw error('A Hub already exists for this Region', 409);
        }
        throw err;
    }
}

async function getHubs(filters = {}) {
    const query = {};

    if (typeof filters.regionId === 'string' && filters.regionId.trim()) {
        query.regionId = filters.regionId.trim();
    }

    if (filters.isActive !== undefined) {
        if (typeof filters.isActive !== 'boolean') {
            throw error('isActive filter must be a boolean', 400);
        }
        query.isActive = filters.isActive;
    }

    return Hub.find(query).lean();
}

async function getHubById(hubId) {
    if (!mongoose.Types.ObjectId.isValid(hubId)) {
        throw error('Invalid Hub ID', 400);
    }

    const hub = await Hub.findById(hubId);
    if (!hub) {
        throw error('Hub not found', 404);
    }

    return hub;
}

async function updateHub(hubId, data, loadedHub = null) {
    if (!mongoose.Types.ObjectId.isValid(hubId)) {
        throw error('Invalid Hub ID', 400);
    }

    const updates = {};
    if (data.name !== undefined) updates.name = data.name;
    if (data.address !== undefined) updates.address = data.address;

    if (Object.keys(updates).length === 0) {
        throw error('No Hub fields supplied for update', 400);
    }

    let hub;
    if (loadedHub && loadedHub._id.toString() === hubId.toString()) {
        Object.assign(loadedHub, updates);
        hub = await loadedHub.save();
    } else {
        hub = await Hub.findByIdAndUpdate(
            hubId,
            { $set: updates },
            { new: true, runValidators: true }
        );
    }

    if (!hub) {
        throw error('Hub not found', 404);
    }

    return hub;
}

async function toggleHubStatus(hubId) {
    if (!mongoose.Types.ObjectId.isValid(hubId)) {
        throw error('Invalid Hub ID', 400);
    }

    const hub = await Hub.findById(hubId);
    if (!hub) {
        throw error('Hub not found', 404);
    }

    hub.isActive = !hub.isActive;
    await hub.save();
    return hub;
}

module.exports = {
    createHub,
    getHubs,
    getHubById,
    updateHub,
    toggleHubStatus,
};
