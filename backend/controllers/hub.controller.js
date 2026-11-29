const hubService = require('../services/hub.service');
const { success } = require('../utils/responses');

async function loadHub(req, res, next) {
    try {
        req.hub = await hubService.getHubById(req.params.hubId);
        return next();
    } catch (err) {
        return next(err);
    }
}

async function createHub(req, res, next) {
    try {
        const hub = await hubService.createHub(req.body);
        return success(res, 201, { hub });
    } catch (err) {
        return next(err);
    }
}

async function getHubs(req, res, next) {
    try {
        const hubs = await hubService.getHubs(req.query);
        return success(res, 200, { hubs });
    } catch (err) {
        return next(err);
    }
}

async function getHubById(req, res, next) {
    try {
        const hub = await hubService.getHubById(req.params.hubId);
        return success(res, 200, { hub });
    } catch (err) {
        return next(err);
    }
}

async function updateHub(req, res, next) {
    try {
        const hub = await hubService.updateHub(req.params.hubId, req.body, req.hub);
        return success(res, 200, { hub });
    } catch (err) {
        return next(err);
    }
}

async function toggleHubStatus(req, res, next) {
    try {
        const hub = await hubService.toggleHubStatus(req.params.hubId);
        return success(res, 200, { hub });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    loadHub,
    createHub,
    getHubs,
    getHubById,
    updateHub,
    toggleHubStatus,
};
