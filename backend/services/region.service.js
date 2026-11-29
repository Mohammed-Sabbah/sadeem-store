const Region = require('../models/Region');
const { GAZA_REGIONS } = require('../constants/gaza-regions');
const error = require('../utils/error');

async function ensureRegionsSeeded() {
    await Promise.all(GAZA_REGIONS.map((region) => Region.updateOne(
        { id: region.id },
        {
            $setOnInsert: {
                id: region.id,
                name: region.name,
                isActive: region.isActive,
                center: region.center,
                cities: region.cities,
            },
        },
        { upsert: true, runValidators: true }
    )));
}

async function assertRegionsAreActive(regionIds, session, subject = 'addresses') {
    if (regionIds.some((id) => typeof id !== 'string' || !id.trim())) {
        throw error(`One or more ${subject} do not have a valid region`);
    }

    await ensureRegionsSeeded();

    let query = Region.find({
        id: { $in: [...new Set(regionIds)] },
        isActive: true,
    })
        .select('id');
    if (session) query = query.session(session);
    const activeRegions = await query.lean();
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
    ensureRegionsSeeded,
    assertRegionsAreActive,
    assertStoresHaveActiveRegions,
};
