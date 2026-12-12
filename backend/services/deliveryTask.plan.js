const mongoose = require("mongoose");
const { GAZA_REGIONS } = require("../constants/gaza-regions");
const { getRegionRoute } = require("../constants/delivery-route");
const {
    DELIVERY_LEG_STATUS,
    DELIVERY_LEG_TYPE,
    DELIVERY_LOCATION_KIND,
    DELIVERY_MODE,
    ORDER_STATUS
} = require("../constants/enums");
const error = require("../utils/error");

const REGION_IDS = new Set(GAZA_REGIONS.map(({ id }) => id));
const LEG_TYPES = new Set(Object.values(DELIVERY_LEG_TYPE));
const LOCATION_KINDS = new Set(Object.values(DELIVERY_LOCATION_KIND));
const EXTERNAL_DELIVERY_MODES = new Set([
    DELIVERY_MODE.MIXED_EXTERNAL,
    DELIVERY_MODE.COLLECTING_FINAL,
]);

function isExternalDeliveryMode(mode) {
    return EXTERNAL_DELIVERY_MODES.has(mode);
}

function copyAddressSnapshot(address) {
    if (!address || typeof address !== "object") {
        throw error("A task location has no valid address", 409);
    }

    return {
        region: address.region,
        city: address.city,
        detailedAddress: address.detailedAddress,
        coordinates: address.coordinates
            ? {
                lat: address.coordinates.lat,
                lng: address.coordinates.lng,
            }
            : undefined,
        isDefault: address.isDefault,
    };
}

function copyCustomerAddress(order, regionId) {
    const address = order.deliveryAddress;
    const region = GAZA_REGIONS.find(({ id }) => id === regionId);
    const validCity = region?.cities.some(({ id }) => id === address?.city);

    if (
        !address ||
        address.region !== regionId ||
        !validCity ||
        typeof address.detailedAddress !== "string" ||
        !address.detailedAddress.trim()
    ) {
        throw error("Order contains an invalid customer delivery address", 409);
    }

    return copyAddressSnapshot(address);
}

function createTaskLocation(location, order) {
    if (
        !location ||
        typeof location !== "object" ||
        !LOCATION_KINDS.has(location.kind) ||
        typeof location.regionId !== "string" ||
        !REGION_IDS.has(location.regionId)
    ) {
        throw error("Order delivery plan contains an invalid location", 409);
    }

    const taskLocation = {
        kind: location.kind,
        regionId: location.regionId,
        storeId: null,
        hubId: null,
    };

    if (location.kind === DELIVERY_LOCATION_KIND.STORE) {
        if (
            !location.storeId ||
            !mongoose.Types.ObjectId.isValid(location.storeId) ||
            location.storeId.toString() !== order.storeId.toString()
        ) {
            throw error("Order delivery plan contains an invalid Store location", 409);
        }
        taskLocation.storeId = location.storeId;
    } else if (location.storeId) {
        throw error("Order delivery plan contains an invalid location reference", 409);
    }

    if (location.kind === DELIVERY_LOCATION_KIND.CUSTOMER) {
        taskLocation.address = copyCustomerAddress(order, location.regionId);
    }

    return taskLocation;
}

function validateLegTypeAndLocations(type, origin, destination, routeRegionIds) {
    if (!LEG_TYPES.has(type)) {
        throw error("Order delivery plan contains an invalid leg type", 409);
    }

    switch (type) {
        case DELIVERY_LEG_TYPE.RESTAURANT_DIRECT:
            if (
                origin.kind !== DELIVERY_LOCATION_KIND.STORE ||
                destination.kind !== DELIVERY_LOCATION_KIND.CUSTOMER
            ) {
                throw error("Order delivery plan contains an invalid restaurant direct leg", 409);
            }
            break;
        case DELIVERY_LEG_TYPE.LOCAL_DELIVERY:
            if (
                origin.kind !== DELIVERY_LOCATION_KIND.STORE ||
                destination.kind !== DELIVERY_LOCATION_KIND.CUSTOMER ||
                origin.regionId !== destination.regionId
            ) {
                throw error("Order delivery plan contains an invalid local delivery leg", 409);
            }
            break;
        case DELIVERY_LEG_TYPE.COLLECTING:
            if (
                origin.kind !== DELIVERY_LOCATION_KIND.STORE ||
                destination.kind !== DELIVERY_LOCATION_KIND.HUB ||
                routeRegionIds[0] !== destination.regionId
            ) {
                throw error("Order delivery plan contains an invalid collection leg", 409);
            }
            break;
        case DELIVERY_LEG_TYPE.HUB_TRANSFER:
            {
                const originIndex = routeRegionIds.indexOf(origin.regionId);
                if (
                    origin.kind !== DELIVERY_LOCATION_KIND.HUB ||
                    destination.kind !== DELIVERY_LOCATION_KIND.HUB ||
                    originIndex < 0 ||
                    routeRegionIds[originIndex + 1] !== destination.regionId
                ) {
                    throw error("Order delivery plan contains an invalid Hub transfer leg", 409);
                }
            }
            break;
        case DELIVERY_LEG_TYPE.FINAL_DELIVERY:
            if (
                origin.kind !== DELIVERY_LOCATION_KIND.HUB ||
                destination.kind !== DELIVERY_LOCATION_KIND.CUSTOMER
            ) {
                throw error("Order delivery plan contains an invalid final delivery leg", 409);
            }
            break;
        default:
            throw error("Order delivery plan contains an unsupported leg type", 409);
    }
}

function assertOrderDeliveryPlan(order) {
    const plan = order.deliveryPlan;
    const legs = plan?.legs;
    const routeRegionIds = plan?.routeRegionIds;
    if (
        !plan ||
        !Object.values(DELIVERY_MODE).includes(plan.mode) ||
        !REGION_IDS.has(plan.destinationRegionId) ||
        !Array.isArray(routeRegionIds) ||
        routeRegionIds.length === 0 ||
        routeRegionIds.some((regionId) => !REGION_IDS.has(regionId)) ||
        new Set(routeRegionIds).size !== routeRegionIds.length ||
        !Array.isArray(legs) ||
        legs.length === 0 ||
        legs.some((leg, index) =>
            !leg ||
            !Number.isInteger(leg.sequence) ||
            leg.sequence !== index + 1 ||
            !Object.values(DELIVERY_LEG_STATUS).includes(leg.status)
        )
    ) {
        throw error("Order delivery plan snapshot is invalid", 409);
    }

    const originRegionId = legs[0].origin?.regionId;
    if (!REGION_IDS.has(originRegionId)) {
        throw error("Order delivery plan route snapshot is invalid", 409);
    }
    if (plan.mode === DELIVERY_MODE.LOCAL_ONLY) {
        const [leg] = legs;
        if (
            legs.length !== 1 ||
            routeRegionIds.length !== 1 ||
            !order.storeId ||
            leg.type !== DELIVERY_LEG_TYPE.LOCAL_DELIVERY ||
            leg.origin?.kind !== DELIVERY_LOCATION_KIND.STORE ||
            leg.origin.storeId?.toString() !== order.storeId.toString() ||
            leg.origin.regionId !== routeRegionIds[0] ||
            leg.destination?.kind !== DELIVERY_LOCATION_KIND.CUSTOMER ||
            leg.destination.regionId !== plan.destinationRegionId
        ) {
            throw error("Local Order delivery plan snapshot is invalid", 409);
        }
        validateLegTypeAndLocations(
            leg.type,
            leg.origin,
            leg.destination,
            routeRegionIds
        );
        return;
    } else if (plan.mode === DELIVERY_MODE.RESTAURANT_DIRECT) {
        const [leg] = legs;
        if (
            legs.length !== 1 ||
            routeRegionIds.length < 1 ||
            routeRegionIds.length > 2 ||
            leg.origin?.regionId !== routeRegionIds[0] ||
            routeRegionIds[routeRegionIds.length - 1] !== leg.destination?.regionId ||
            !order.storeId ||
            leg.type !== DELIVERY_LEG_TYPE.RESTAURANT_DIRECT ||
            leg.origin?.kind !== DELIVERY_LOCATION_KIND.STORE ||
            leg.origin.storeId?.toString() !== order.storeId.toString() ||
            leg.destination?.kind !== DELIVERY_LOCATION_KIND.CUSTOMER ||
            leg.destination.regionId !== plan.destinationRegionId
        ) {
            throw error("Restaurant direct delivery plan snapshot is invalid", 409);
        }
        validateLegTypeAndLocations(
            leg.type,
            leg.origin,
            leg.destination,
            routeRegionIds
        );
        return;
    }

    if (
        !isExternalDeliveryMode(plan.mode) ||
        legs.length !== routeRegionIds.length + 1 ||
        !order.storeId ||
        legs[0].type !== DELIVERY_LEG_TYPE.COLLECTING ||
        legs[0].origin?.kind !== DELIVERY_LOCATION_KIND.STORE ||
        legs[0].origin.storeId?.toString() !== order.storeId.toString()
    ) {
        throw error("Mixed Order delivery plan snapshot is invalid", 409);
    }
    if (
        plan.mode === DELIVERY_MODE.COLLECTING_FINAL &&
        routeRegionIds.length !== 1
    ) {
        throw error("Collecting-final delivery plan must have exactly one Hub", 409);
    }

    const finalLeg = legs[legs.length - 1];
    const finalCollectionRegionId = finalLeg?.origin?.regionId;
    if (!REGION_IDS.has(finalCollectionRegionId)) {
        throw error("Mixed Order delivery plan final Hub is invalid", 409);
    }
    const expectedRouteRegionIds = getRegionRoute(
        originRegionId,
        finalCollectionRegionId
    );
    let previousRouteIndex = -1;
    const isOrderedRoute = routeRegionIds.every((regionId) => {
        const routeIndex = expectedRouteRegionIds.indexOf(regionId);
        if (routeIndex <= previousRouteIndex) return false;
        previousRouteIndex = routeIndex;
        return true;
    });
    if (
        routeRegionIds[routeRegionIds.length - 1] !== finalCollectionRegionId ||
        !isOrderedRoute ||
        legs[0].destination?.kind !== DELIVERY_LOCATION_KIND.HUB ||
        legs[0].destination.regionId !== routeRegionIds[0]
    ) {
        throw error("Mixed Order delivery plan route snapshot is invalid", 409);
    }

    for (let index = 0; index < routeRegionIds.length - 1; index += 1) {
        const transferLeg = legs[index + 1];
        if (
            transferLeg.type !== DELIVERY_LEG_TYPE.HUB_TRANSFER ||
            transferLeg.origin?.regionId !== routeRegionIds[index] ||
            transferLeg.destination?.regionId !== routeRegionIds[index + 1]
        ) {
            throw error("Mixed Order delivery plan route snapshot is invalid", 409);
        }
        validateLegTypeAndLocations(
            transferLeg.type,
            transferLeg.origin,
            transferLeg.destination,
            routeRegionIds
        );
    }

    if (
        finalLeg.type !== DELIVERY_LEG_TYPE.FINAL_DELIVERY ||
        finalLeg.origin?.kind !== DELIVERY_LOCATION_KIND.HUB ||
        finalLeg.destination?.kind !== DELIVERY_LOCATION_KIND.CUSTOMER ||
        finalLeg.destination.regionId !== plan.destinationRegionId
    ) {
        throw error("Mixed Order final delivery leg snapshot is invalid", 409);
    }
    validateLegTypeAndLocations(
        legs[0].type,
        legs[0].origin,
        legs[0].destination,
        routeRegionIds
    );
    validateLegTypeAndLocations(
        finalLeg.type,
        finalLeg.origin,
        finalLeg.destination,
        routeRegionIds
    );

    for (let index = 1; index < legs.length; index += 1) {
        if (
            legs[index - 1].destination?.kind !== legs[index].origin?.kind ||
            legs[index - 1].destination?.regionId !== legs[index].origin?.regionId
        ) {
            throw error("Order delivery plan leg sequence is discontinuous", 409);
        }
    }
}

function assertLegPrerequisites(order, leg) {
    const legs = order.deliveryPlan?.legs || [];
    if (
        !Number.isInteger(leg.sequence) ||
        leg.sequence < 1 ||
        legs.some((candidate) =>
            candidate.sequence < leg.sequence &&
            candidate.status !== DELIVERY_LEG_STATUS.COMPLETED
        )
    ) {
        throw error("Order delivery leg prerequisites are not complete", 409);
    }

    if (leg.sequence > 1) {
        const previousLeg = legs.find(
            ({ sequence }) => sequence === leg.sequence - 1
        );
        if (
            !previousLeg ||
            previousLeg.status !== DELIVERY_LEG_STATUS.COMPLETED ||
            !locationIdentityMatches(previousLeg.destination, leg.origin)
        ) {
            throw error("Order delivery leg is not ready after its prerequisite", 409);
        }
    }
}

function locationKey(location) {
    const address = location.address;
    return JSON.stringify({
        kind: location.kind,
        regionId: location.regionId,
        storeId: location.storeId ? location.storeId.toString() : null,
        hubId: location.hubId ? location.hubId.toString() : null,
        address: address
            ? {
                region: address.region,
                city: address.city,
                detailedAddress: address.detailedAddress,
                lat: address.coordinates?.lat ?? null,
                lng: address.coordinates?.lng ?? null,
            }
            : null,
    });
}

function assertCompatibleLegs(legs) {
    const first = legs[0];
    const sameOrigin = (leg) =>
        locationKey(leg.origin) === locationKey(first.origin);
    const sameDestination = (leg) =>
        locationKey(leg.destination) === locationKey(first.destination);
    const isStorePickup = [
        DELIVERY_LEG_TYPE.COLLECTING,
        DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
        DELIVERY_LEG_TYPE.RESTAURANT_DIRECT,
    ].includes(first.type);
    const isFinalDelivery =
        first.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY;
    const isLocalDelivery =
        first.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY ||
        first.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT;
    const hasCompatibleStorePickups = isStorePickup
        ? legs.every((leg) =>
            leg.origin.kind === DELIVERY_LOCATION_KIND.STORE &&
            first.origin.kind === DELIVERY_LOCATION_KIND.STORE &&
            leg.origin.regionId === first.origin.regionId
        )
        : true;
    const hasCompatibleLocalDestinations = isLocalDelivery
        ? legs.every((leg) =>
            leg.destination.kind === DELIVERY_LOCATION_KIND.CUSTOMER &&
            first.destination.kind === DELIVERY_LOCATION_KIND.CUSTOMER &&
            leg.destination.regionId === first.destination.regionId
        )
        : true;
    const hasCompatibleFinalOrigins = isFinalDelivery
        ? legs.every((leg) =>
            leg.origin.kind === DELIVERY_LOCATION_KIND.HUB &&
            first.origin.kind === DELIVERY_LOCATION_KIND.HUB &&
            leg.origin.regionId === first.origin.regionId
        )
        : true;

    if (
        legs.some((leg) => leg.type !== first.type) ||
        (!isStorePickup && !isFinalDelivery && legs.some((leg) => !sameOrigin(leg))) ||
        (!isFinalDelivery && !isLocalDelivery &&
            legs.some((leg) => !sameDestination(leg))) ||
        !hasCompatibleStorePickups ||
        !hasCompatibleLocalDestinations ||
        !hasCompatibleFinalOrigins
    ) {
        throw error(
            "Task legs have incompatible origins or destinations for their delivery stage",
            409
        );
    }
}

function getFinalDeliveryLeg(order) {
    return order.deliveryPlan?.legs?.find(
        ({ type }) => type === DELIVERY_LEG_TYPE.FINAL_DELIVERY
    );
}

function hasReachedCollectionHub(order, collectionRegionId) {
    const plan = order.deliveryPlan;
    const finalLeg = getFinalDeliveryLeg(order);

    if (order.status === ORDER_STATUS.CANCELLED) return false;
    assertOrderDeliveryPlan(order);
    if (
        !isExternalDeliveryMode(plan.mode) ||
        !finalLeg ||
        finalLeg.origin?.kind !== DELIVERY_LOCATION_KIND.HUB ||
        finalLeg.origin.regionId !== collectionRegionId
    ) {
        return false;
    }

    const precedingLegs = plan.legs.filter(
        ({ sequence }) => sequence < finalLeg.sequence
    );
    const lastHubLeg = precedingLegs.reduce(
        (last, leg) => !last || leg.sequence > last.sequence ? leg : last,
        null
    );

    return Boolean(
        lastHubLeg &&
        lastHubLeg.sequence + 1 === finalLeg.sequence &&
        lastHubLeg.destination?.kind === DELIVERY_LOCATION_KIND.HUB &&
        lastHubLeg.destination.regionId === collectionRegionId &&
        precedingLegs.every(({ status }) => status === DELIVERY_LEG_STATUS.COMPLETED)
    );
}

function locationIdentityMatches(planLocation, taskLocation) {
    return Boolean(
        planLocation &&
        taskLocation &&
        planLocation.kind === taskLocation.kind &&
        planLocation.regionId === taskLocation.regionId &&
        (planLocation.storeId?.toString() || null) ===
        (taskLocation.storeId?.toString() || null)
    );
}

function addressIdentity(address) {
    return JSON.stringify({
        region: address?.region,
        city: address?.city,
        detailedAddress: address?.detailedAddress,
        lat: address?.coordinates?.lat ?? null,
        lng: address?.coordinates?.lng ?? null,
    });
}

function assertLegMatchesTask(leg, order, task) {
    assertOrderDeliveryPlan(order);
    const taskItem = task.items.find((item) =>
        item.orderId.toString() === order._id.toString() &&
        item.legId.toString() === leg._id.toString()
    );
    const taskOrigin =
        taskItem?.origin || task.origins?.[0] || task.origin;
    const taskDestination =
        taskItem?.destination || task.destinations?.[0] || task.destination;
    if (
        leg.type !== task.type ||
        !locationIdentityMatches(leg.origin, taskOrigin) ||
        !locationIdentityMatches(leg.destination, taskDestination)
    ) {
        throw error("Order delivery leg does not match the task route", 409);
    }

    validateLegTypeAndLocations(
        leg.type,
        taskOrigin,
        taskDestination,
        order.deliveryPlan.routeRegionIds
    );
    for (const taskLocation of [taskOrigin, taskDestination]) {
        if (taskLocation.kind === DELIVERY_LOCATION_KIND.HUB) {
            if (
                !taskLocation.hubId ||
                !mongoose.Types.ObjectId.isValid(taskLocation.hubId) ||
                taskLocation.address?.region !== taskLocation.regionId
            ) {
                throw error("Task Hub location snapshot is invalid", 409);
            }
        } else if (taskLocation.kind === DELIVERY_LOCATION_KIND.STORE) {
            if (
                !taskLocation.address ||
                taskLocation.address.region !== taskLocation.regionId
            ) {
                throw error("Task Store location snapshot is invalid", 409);
            }
        } else if (
            addressIdentity(taskLocation.address) !==
            addressIdentity(copyCustomerAddress(order, taskLocation.regionId))
        ) {
            throw error("Task customer address does not match the Order", 409);
        }
    }
}

module.exports = {
    EXTERNAL_DELIVERY_MODES,
    isExternalDeliveryMode,
    copyAddressSnapshot,
    createTaskLocation,
    validateLegTypeAndLocations,
    assertOrderDeliveryPlan,
    assertLegPrerequisites,
    locationKey,
    assertCompatibleLegs,
    getFinalDeliveryLeg,
    hasReachedCollectionHub,
    locationIdentityMatches,
    assertLegMatchesTask,
};
