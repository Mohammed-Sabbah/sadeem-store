const Region = require('../models/Region');
const error = require('../utils/error');

async function findRegionsByIds(regionIds, { activeOnly = false, includeCities = false, session } = {}) {
    const filter = {
        id: { $in: [...new Set(regionIds)] },
        ...(activeOnly ? { isActive: true } : {}),
    };
    const fields = includeCities ? 'id isActive cities.id' : 'id';
    const query = Region.find(filter).select(fields);
    if (session) query.session(session);
    return query.lean();
}

async function assertRegionsAreActive(regionIds, session, subject = 'addresses') {
    if (regionIds.some((id) => typeof id !== 'string' || !id.trim())) {
        throw error(`One or more ${subject} do not have a valid region`);
    }

    const activeRegions = await findRegionsByIds(regionIds, { activeOnly: false, session });
    const activeRegionIds = new Set(activeRegions.map((region) => region.id));

    if (regionIds.some((id) => !activeRegionIds.has(id))) {
        throw error(`One or more ${subject} belong to an invalid or inactive region`);
    }
}

async function assertStoresHaveActiveRegions(stores, session) {
    return assertRegionsAreActive(
        stores.map((store) => store.address?.region),
        session,
        'stores'
    );
}

module.exports = {
    findRegionsByIds,
    assertStoresHaveActiveRegions,
    assertRegionsAreActive,
};
