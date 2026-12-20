const Region = require('../models/Region');
const { GAZA_REGIONS } = require('../constants/gaza-regions');
const { ROLE } = require('../constants/enums');
const { success, error } = require('../utils/responses');
const { recordAuditLog } = require('../services/auditLog.service');

function getRegionResponse(region) {
    return {
        ...region,
        id: region.id,
        isActive: region.isActive,
        cities: region.cities,
    };
}

async function getRegionsResponse(filter) {
    const regions = await Region.find({
        id: { $exists: true, $nin: [null, ''] },
        ...filter,
    }).sort({ id: 1 }).lean();
    const list = regions.map(getRegionResponse);
    const regionsMap = {};
    list.forEach((region) => {
        regionsMap[region.id] = region;
    });

    return {
        count: list.length,
        regions: regionsMap,
        list,
    };
}

async function getAllRegions(req, res, next) {
    try {
        return success(res, 200, await getRegionsResponse({}));
    } catch (err) {
        return next(err);
    }
}

async function getRegionById(req, res, next) {
    try {
        const filter = req.user?.role === ROLE.ADMIN ? {} : { isActive: true };
        const region = await Region.findOne({ id: req.params.id, ...filter }).lean();

        if (!region) return error(res, 404, 'Region not found');

        return success(res, 200, {
            region: getRegionResponse(region),
        });
    } catch (err) {
        return next(err);
    }
}

async function createRegion(req, res, next) {
    try {
        const region = await Region.create({
            id: req.body.id,
            name: req.body.name,
            center: req.body.center,
            isActive: req.body.isActive ?? GAZA_REGIONS.some(region => region.id === req.body.id && region.isActive),
        });
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'region_created',
            targetModel: 'Region',
            targetId: region.id,
            summary: `إضافة منطقة "${region.name}"`,
        });

        return success(res, 201, {
            message: 'تم إنشاء المنطقة.',
            region: getRegionResponse(region.toObject()),
        });
    } catch (err) {
        return next(err);
    }
}

async function addCity(req, res, next) {
    try {
        const city = {
            id: req.body.id,
            name: req.body.name,
            center: req.body.center,
        };
        const region = await Region.findOneAndUpdate(
            { id: req.params.id, 'cities.id': { $ne: city.id } },
            { $push: { cities: city } },
            { new: true, runValidators: true }
        ).lean();

        if (!region) {
            const existingRegion = await Region.exists({ id: req.params.id });
            if (!existingRegion) return error(res, 404, 'Region not found');
            return error(res, 409, 'City id already exists in this region');
        }
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'city_created',
            targetModel: 'Region',
            targetId: `${req.params.id}:${city.id}`,
            summary: `إضافة مدينة "${city.name}" للمنطقة "${region.name}"`,
        });

        return success(res, 201, {
            message: 'تمت إضافة المدينة.',
            region: getRegionResponse(region),
        });
    } catch (err) {
        return next(err);
    }
}

async function updateRegionStatus(req, res, next) {
    try {
        const region = await Region.findOneAndUpdate(
            { id: req.params.id },
            { $set: { isActive: req.body.isActive } },
            { new: true, runValidators: true }
        ).lean();

        if (!region) return error(res, 404, 'Region not found');
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'region_status_updated',
            targetModel: 'Region',
            targetId: region.id,
            summary: `${region.isActive ? 'تفعيل' : 'تعطيل'} منطقة "${region.name}"`,
            metadata: { isActive: region.isActive },
        });

        return success(res, 200, {
            message: 'تم تحديث حالة المنطقة.',
            region: getRegionResponse(region),
        });
    } catch (err) {
        return next(err);
    }
}

async function updateRegionCenter(req, res, next) {
    try {
        const region = await Region.findOneAndUpdate(
            { id: req.params.id },
            { $set: { center: req.body.center } },
            { new: true, runValidators: true }
        ).lean();

        if (!region) return error(res, 404, 'Region not found');
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'region_center_updated',
            targetModel: 'Region',
            targetId: region.id,
            summary: `تحديث إحداثيات مركز منطقة "${region.name}"`,
            metadata: { center: req.body.center },
        });

        return success(res, 200, {
            message: 'تم تحديث مركز المنطقة.',
            region: getRegionResponse(region),
        });
    } catch (err) {
        return next(err);
    }
}

async function updateCityCenter(req, res, next) {
    try {
        const region = await Region.findOneAndUpdate(
            { id: req.params.id, 'cities.id': req.params.cityId },
            { $set: { 'cities.$.center': req.body.center } },
            { new: true, runValidators: true }
        ).lean();

        if (!region) return error(res, 404, 'Region or city not found');
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'city_center_updated',
            targetModel: 'Region',
            targetId: `${req.params.id}:${req.params.cityId}`,
            summary: `تحديث إحداثيات مدينة ${req.params.cityId} في منطقة "${region.name}"`,
            metadata: { center: req.body.center },
        });

        return success(res, 200, {
            message: 'تم تحديث مركز المدينة.',
            region: getRegionResponse(region),
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getAllRegions,
    getRegionById,
    createRegion,
    addCity,
    updateRegionStatus,
    updateRegionCenter,
    updateCityCenter,
};
