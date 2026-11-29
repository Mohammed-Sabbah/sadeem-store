const { GAZA_REGIONS } = require('./gaza-regions');

const DELIVERY_REGION_ORDER = Object.freeze([
    'gaza',
    'central',
    'khan_younis',
    'rafah',
]);

const regionIds = new Set(GAZA_REGIONS.map((region) => region.id));

function getRegionRoute(originRegionId, destinationRegionId) {
    for (const regionId of [originRegionId, destinationRegionId]) {
        if (typeof regionId !== 'string' || !regionIds.has(regionId)) {
            throw new TypeError(`Unknown region ID: ${regionId}`);
        }
    }

    const originIndex = DELIVERY_REGION_ORDER.indexOf(originRegionId);
    const destinationIndex = DELIVERY_REGION_ORDER.indexOf(destinationRegionId);

    if (originIndex === -1 || destinationIndex === -1) {
        throw new TypeError('Region is not included in the operational delivery route');
    }

    const direction = Math.sign(destinationIndex - originIndex);
    const route = [];

    for (let index = originIndex; ; index += direction) {
        route.push(DELIVERY_REGION_ORDER[index]);
        if (index === destinationIndex) break;
    }

    return route;
}

module.exports = {
    DELIVERY_REGION_ORDER,
    getRegionRoute,
};
