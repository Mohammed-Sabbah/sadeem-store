const {
    DELIVERY_MODE,
    DELIVERY_LEG_TYPE,
    DELIVERY_LEG_STATUS,
    DELIVERY_LOCATION_KIND,
} = require('../constants/enums');
const { getRegionRoute } = require('../constants/delivery-route');

function createLocation(kind, regionId, storeId = null) {
    return { kind, regionId, storeId };
}

function buildDeliveryPlans(
    storeOrders,
    destinationRegionId,
    activeHubRegionIds,
    finalCollectionRegionId
) {
    if (!Array.isArray(storeOrders) || storeOrders.length === 0) {
        throw new TypeError('At least one store order is required to build delivery plans');
    }

    const deliveryMode = storeOrders.some((storeOrder) =>
        storeOrder.region !== destinationRegionId
    )
        ? DELIVERY_MODE.MIXED_EXTERNAL
        : DELIVERY_MODE.LOCAL_ONLY;

    return storeOrders.map((storeOrder) => {
        const storeRegionId = storeOrder.region;
        const routeRegionIds = deliveryMode === DELIVERY_MODE.LOCAL_ONLY
            ? getRegionRoute(storeRegionId, destinationRegionId)
            : getRegionRoute(storeRegionId, finalCollectionRegionId)
                ;
        const legs = [];

        if (
            deliveryMode === DELIVERY_MODE.MIXED_EXTERNAL &&
            (
                routeRegionIds.length === 0 ||
                routeRegionIds[routeRegionIds.length - 1] !== finalCollectionRegionId
            )
        ) {
            throw new TypeError("No active Hub is available along the delivery route");
        }

        if (deliveryMode === DELIVERY_MODE.MIXED_EXTERNAL) {
            const missingHubRegionIds = routeRegionIds.filter(
                (regionId) => !activeHubRegionIds.has(regionId)
            );
            if (missingHubRegionIds.length > 0) {
                throw new TypeError(
                    `No active Hub is available in required route regions: ${missingHubRegionIds.join(", ")}`
                );
            }
        }

        const addLeg = (type, origin, destination, status) => {
            legs.push({
                sequence: legs.length + 1,
                type,
                origin,
                destination,
                status,
            });
        };

        if (deliveryMode === DELIVERY_MODE.LOCAL_ONLY) {
            addLeg(
                DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
                createLocation(DELIVERY_LOCATION_KIND.STORE, storeRegionId, storeOrder.storeId),
                createLocation(DELIVERY_LOCATION_KIND.CUSTOMER, destinationRegionId),
                DELIVERY_LEG_STATUS.READY
            );
        } else {
            addLeg(
                DELIVERY_LEG_TYPE.COLLECTING,
                createLocation(DELIVERY_LOCATION_KIND.STORE, storeRegionId, storeOrder.storeId),
                createLocation(DELIVERY_LOCATION_KIND.HUB, routeRegionIds[0]),
                DELIVERY_LEG_STATUS.READY
            );

            for (let index = 1; index < routeRegionIds.length; index += 1) {
                addLeg(
                    DELIVERY_LEG_TYPE.HUB_TRANSFER,
                    createLocation(DELIVERY_LOCATION_KIND.HUB, routeRegionIds[index - 1]),
                    createLocation(DELIVERY_LOCATION_KIND.HUB, routeRegionIds[index]),
                    DELIVERY_LEG_STATUS.PENDING
                );
            }

            addLeg(
                DELIVERY_LEG_TYPE.FINAL_DELIVERY,
                createLocation(DELIVERY_LOCATION_KIND.HUB, finalCollectionRegionId),
                createLocation(DELIVERY_LOCATION_KIND.CUSTOMER, destinationRegionId),
                DELIVERY_LEG_STATUS.PENDING
            );
        }

        const hasTransferLeg = legs.some(
            ({ type }) => type === DELIVERY_LEG_TYPE.HUB_TRANSFER
        );

        return {
            ...storeOrder,
            deliveryPlan: {
                mode: deliveryMode === DELIVERY_MODE.LOCAL_ONLY
                    ? DELIVERY_MODE.LOCAL_ONLY
                    : hasTransferLeg
                        ? DELIVERY_MODE.MIXED_EXTERNAL
                        : DELIVERY_MODE.COLLECTING_FINAL,
                destinationRegionId,
                routeRegionIds: [...routeRegionIds],
                legs,
            },
        };
    });
}

function buildRestaurantDeliveryPlan(storeOrder, destinationAddress) {
    if (!storeOrder || storeOrder.storeType !== 'restaurant') {
        throw new TypeError('A restaurant store order is required');
    }
    if (!storeOrder.storeId || !storeOrder.storePoint || !storeOrder.region ||
        !destinationAddress?.region) {
        throw new TypeError('Restaurant and customer locations are required');
    }

    const origin = createLocation(
        DELIVERY_LOCATION_KIND.STORE,
        storeOrder.region,
        storeOrder.storeId
    );
    const destination = createLocation(
        DELIVERY_LOCATION_KIND.CUSTOMER,
        destinationAddress.region
    );

    return {
        ...storeOrder,
        deliveryPlan: {
            mode: DELIVERY_MODE.RESTAURANT_DIRECT,
            destinationRegionId: destinationAddress.region,
            routeRegionIds: storeOrder.region === destinationAddress.region
                ? [storeOrder.region]
                : [storeOrder.region, destinationAddress.region],
            legs: [{
                sequence: 1,
                type: DELIVERY_LEG_TYPE.RESTAURANT_DIRECT,
                origin,
                destination,
                status: DELIVERY_LEG_STATUS.READY,
            }],
        },
    };
}

module.exports = {
    buildDeliveryPlans,
    buildRestaurantDeliveryPlan,
};
