const mongoose = require("mongoose");
const DeliveryTask = require("../models/delivery.model");
const Hub = require("../models/Hub.model");
const Order = require("../models/order.model");
const OrderGroup = require("../models/OrderGroup.model");
const Store = require("../models/Store");
const User = require("../models/User");
const Transaction = require("../models/Transaction.model");
const { GAZA_REGIONS } = require("../constants/gaza-regions");
const { getRegionRoute } = require("../constants/delivery-route");
const {
    getStagePercentagesByDeliveryType,
} = require("./deliveryEarningsConfig.service");
const { roundMoney } = require("../utils/wallet");
const { createTransaction } = require("./transaction.service");
const { completeStoreEarnings } = require("./storeBalance.service");
const {
    generateVerificationCode,
    protectVerificationCode,
    verifyVerificationCode,
    decryptVerificationCode,
} = require("../utils/verificationCode");
const {
    DELIVERY_LEG_STATUS,
    DELIVERY_LEG_TYPE,
    DELIVERY_LOCATION_KIND,
    DELIVERY_MODE,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_STATUS,
    ORDER_GROUP_STATUS,
    ORDER_STATUS,
    ROLE,
    STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
} = require("../constants/enums");
const error = require("../utils/error");

const REGION_IDS = new Set(GAZA_REGIONS.map(({ id }) => id));
const LEG_TYPES = new Set(Object.values(DELIVERY_LEG_TYPE));
const LOCATION_KINDS = new Set(Object.values(DELIVERY_LOCATION_KIND));
const EXTERNAL_DELIVERY_MODES = new Set([
    DELIVERY_MODE.MIXED_EXTERNAL,
    DELIVERY_MODE.COLLECTING_FINAL,
]);
const VERIFICATION_CODES_SELECT = [
    "+verificationCodes",
    "+verificationCodes.codeHash",
    "+verificationCodes.encryptedCode",
    "+verificationCodes.encryptionIv",
    "+verificationCodes.encryptionTag",
    "+verificationCodes.usedAt",
].join(" ");

function isExternalDeliveryMode(mode) {
    return EXTERNAL_DELIVERY_MODES.has(mode);
}

function verificationCodeContext(taskId, orderGroupId = null) {
    return `${taskId.toString()}:${orderGroupId?.toString() || "task"}`;
}

function selectTaskItemsForOrderGroup(taskItems, groupOrderIds) {
    const orderIds = new Set(
        groupOrderIds.map((orderId) => orderId.toString())
    );
    return taskItems.filter(
        ({ orderId }) => orderIds.has(orderId.toString())
    );
}

function getDriverItemCancellationState(task) {
    if (
        task.status === DELIVERY_TASK_STATUS.IN_PROGRESS &&
        task.type === DELIVERY_LEG_TYPE.COLLECTING
    ) {
        return {
            orderStatus: ORDER_STATUS.COLLECTING,
            legStatus: DELIVERY_LEG_STATUS.IN_PROGRESS,
        };
    }
    if (
        task.status === DELIVERY_TASK_STATUS.PENDING &&
        task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY
    ) {
        return {
            orderStatus: ORDER_STATUS.PENDING,
            legStatus: DELIVERY_LEG_STATUS.READY,
        };
    }
    if (
        task.status === DELIVERY_TASK_STATUS.IN_PROGRESS &&
        task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY
    ) {
        return {
            orderStatus: ORDER_STATUS.IN_DELIVERY,
            legStatus: DELIVERY_LEG_STATUS.IN_PROGRESS,
        };
    }
    return null;
}

function getTaskStartOrderStatusTransition(type) {
    switch (type) {
        case DELIVERY_LEG_TYPE.COLLECTING:
            return {
                expected: [ORDER_STATUS.PENDING],
                next: ORDER_STATUS.COLLECTING,
            };
        case DELIVERY_LEG_TYPE.LOCAL_DELIVERY:
            return {
                expected: [ORDER_STATUS.PENDING],
                next: ORDER_STATUS.IN_DELIVERY,
            };
        case DELIVERY_LEG_TYPE.HUB_TRANSFER:
        case DELIVERY_LEG_TYPE.FINAL_DELIVERY:
            return {
                expected: [ORDER_STATUS.COLLECTED, ORDER_STATUS.IN_DELIVERY],
                next: ORDER_STATUS.IN_DELIVERY,
            };
        default:
            throw error("Unsupported delivery task type", 409);
    }
}

function isOrderEligibleForTaskType(status, type) {
    return getTaskStartOrderStatusTransition(type).expected.includes(status);
}

function getOrderGroupStatus(orders) {
    if (orders.length === 0) return null;

    const activeOrders = orders.filter(
        ({ status }) => status !== ORDER_STATUS.CANCELLED
    );
    if (activeOrders.length === 0) return ORDER_GROUP_STATUS.CANCELLED;
    if (activeOrders.length !== orders.length) {
        return ORDER_GROUP_STATUS.PARTIALLY_CANCELLED;
    }
    if (activeOrders.every(({ status }) => status === ORDER_STATUS.DELIVERED)) {
        return ORDER_GROUP_STATUS.DELIVERED;
    }
    if (activeOrders.every(({ status }) =>
        [ORDER_STATUS.IN_DELIVERY, ORDER_STATUS.DELIVERED].includes(status)
    )) {
        return ORDER_GROUP_STATUS.IN_DELIVERY;
    }
    if (activeOrders.some(({ status }) => status === ORDER_STATUS.COLLECTING)) {
        return ORDER_GROUP_STATUS.COLLECTING;
    }
    if (activeOrders.every(({ status }) =>
        [
            ORDER_STATUS.COLLECTED,
            ORDER_STATUS.IN_DELIVERY,
            ORDER_STATUS.DELIVERED,
        ].includes(status)
    )) {
        return ORDER_GROUP_STATUS.COLLECTED;
    }
    return ORDER_GROUP_STATUS.PENDING;
}

function getExternalEarningsMode(order) {
    return order.deliveryPlan.legs.some(
        (leg) => leg.type === DELIVERY_LEG_TYPE.HUB_TRANSFER
    )
        ? DELIVERY_MODE.MIXED_EXTERNAL
        : DELIVERY_MODE.COLLECTING_FINAL;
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
    ].includes(first.type);
    const isFinalDelivery =
        first.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY;
    const isLocalDelivery =
        first.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY;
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

async function assertLocalDeliveryOrderGroups(taskLegs, session) {
    const taskItemsByOrderGroup = new Map();
    for (const taskLeg of taskLegs) {
        const orderGroupId = taskLeg.orderGroupId.toString();
        if (!taskItemsByOrderGroup.has(orderGroupId)) {
            taskItemsByOrderGroup.set(orderGroupId, []);
        }
        taskItemsByOrderGroup.get(orderGroupId).push(taskLeg);
    }

    for (const [orderGroupId, groupTaskItems] of taskItemsByOrderGroup) {
        const groupOrders = await Order.find({
            orderGroupId,
            status: { $ne: ORDER_STATUS.CANCELLED },
        })
            .select("_id")
            .session(session)
            .lean();
        const groupOrderIds = new Set(
            groupOrders.map(({ _id }) => _id.toString())
        );
        const taskOrderIds = new Set(
            groupTaskItems.map(({ orderId }) => orderId.toString())
        );

        if (
            groupOrders.length === 0 ||
            groupOrderIds.size !== groupTaskItems.length ||
            taskOrderIds.size !== groupTaskItems.length ||
            [...groupOrderIds].some((orderId) => !taskOrderIds.has(orderId))
        ) {
            throw error(
                "A local delivery task must include every active Order in its OrderGroup",
                409
            );
        }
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

async function assertNoActiveDeliveryTask(taskLegs, session) {
    const existingTask = await DeliveryTask.findOne({
        type: taskLegs[0].type,
        status: {
            $in: [
                DELIVERY_TASK_STATUS.PENDING,
                DELIVERY_TASK_STATUS.IN_PROGRESS,
            ],
        },
        "items.orderId": {
            $in: taskLegs.map(({ orderId }) => orderId),
        },
    })
        .select("_id")
        .session(session)
        .lean();

    if (existingTask) {
        throw error(
            "An active delivery task already exists for one or more Orders",
            409
        );
    }
}

async function isWaitAllSatisfied(orderGroupId, collectionRegionId, session) {
    const orders = await Order.find({ orderGroupId })
        .select("_id storeId status deliveryPlan")
        .session(session)
        .lean();
    const requiredOrders = orders.filter(
        ({ status }) => status !== ORDER_STATUS.CANCELLED
    );

    return requiredOrders.length > 0 &&
        requiredOrders.every((order) =>
            hasReachedCollectionHub(order, collectionRegionId)
        );
}

async function assertFinalDeliveryOrderGroups(taskItems, session, currentTaskId = null) {
    const itemsByOrderGroup = new Map();
    for (const item of taskItems) {
        const orderGroupId = item.orderGroupId.toString();
        if (!itemsByOrderGroup.has(orderGroupId)) {
            itemsByOrderGroup.set(orderGroupId, []);
        }
        itemsByOrderGroup.get(orderGroupId).push(item);
    }

    for (const [orderGroupId, groupTaskItems] of itemsByOrderGroup) {
        const groupOrders = await Order.find({
            orderGroupId,
            status: { $ne: ORDER_STATUS.CANCELLED },
        })
            .select("_id")
            .session(session)
            .lean();
        const groupOrderIds = new Set(
            groupOrders.map(({ _id }) => _id.toString())
        );
        const taskOrderIds = new Set(
            groupTaskItems.map(({ orderId }) => orderId.toString())
        );

        if (
            groupOrders.length === 0 ||
            groupOrderIds.size !== groupTaskItems.length ||
            taskOrderIds.size !== groupTaskItems.length ||
            [...groupOrderIds].some((orderId) => !taskOrderIds.has(orderId))
        ) {
            throw error(
                "A final delivery task must include every active Order in its OrderGroup",
                409
            );
        }

        const existingTaskFilter = {
            type: DELIVERY_LEG_TYPE.FINAL_DELIVERY,
            status: {
                $in: [
                    DELIVERY_TASK_STATUS.PENDING,
                    DELIVERY_TASK_STATUS.IN_PROGRESS,
                    DELIVERY_TASK_STATUS.COMPLETED,
                ],
            },
            "items.orderId": { $in: [...groupOrderIds] },
        };
        if (currentTaskId) existingTaskFilter._id = { $ne: currentTaskId };

        const existingTask = await DeliveryTask.findOne(existingTaskFilter)
            .select("_id")
            .session(session)
            .lean();
        if (existingTask) {
            throw error(
                "An active or completed final delivery task already exists for this OrderGroup",
                409
            );
        }
    }
}

async function releaseReadyFinalLegs(orderGroupId, collectionRegionId, session) {
    const groupUpdate = await OrderGroup.updateOne(
        {
            _id: orderGroupId,
            status: { $ne: ORDER_STATUS.CANCELLED },
        },
        { $currentDate: { updatedAt: true } },
        { session, timestamps: false }
    );
    if (groupUpdate.matchedCount !== 1) {
        throw error("OrderGroup is not available for delivery progression", 409);
    }

    if (!await isWaitAllSatisfied(orderGroupId, collectionRegionId, session)) {
        return false;
    }

    const orders = await Order.find({
        orderGroupId,
        status: { $ne: ORDER_STATUS.CANCELLED },
        "deliveryPlan.mode": {
            $in: [...EXTERNAL_DELIVERY_MODES],
        },
    })
        .select("_id deliveryPlan.legs")
        .session(session)
        .lean();

    for (const order of orders) {
        const finalLeg = getFinalDeliveryLeg(order);
        if (!finalLeg || finalLeg.status !== DELIVERY_LEG_STATUS.PENDING) continue;

        const result = await Order.updateOne(
            {
                _id: order._id,
                status: { $ne: ORDER_STATUS.CANCELLED },
                "deliveryPlan.legs": {
                    $elemMatch: {
                        _id: finalLeg._id,
                        status: DELIVERY_LEG_STATUS.PENDING,
                    },
                },
            },
            {
                $set: {
                    "deliveryPlan.legs.$.status": DELIVERY_LEG_STATUS.READY,
                },
            },
            { session, runValidators: true }
        );
        if (result.matchedCount !== 1) {
            throw error("Final delivery leg changed during WAIT_ALL release", 409);
        }
    }

    return true;
}

async function refreshWaitAllForOrderGroup({
    orderGroupId,
    collectionRegionId,
    session,
}) {
    return releaseReadyFinalLegs(orderGroupId, collectionRegionId, session);
}

async function resolveTaskLocations(legs, session) {
    const hubRegionIds = [...new Set(
        legs.flatMap(({ origin, destination }) =>
            [origin, destination]
                .filter(({ kind }) => kind === DELIVERY_LOCATION_KIND.HUB)
                .map(({ regionId }) => regionId)
        )
    )];
    const storeIds = [...new Set(
        legs.flatMap(({ origin, destination }) =>
            [origin, destination]
                .filter(({ kind }) => kind === DELIVERY_LOCATION_KIND.STORE)
                .map(({ storeId }) => storeId.toString())
        )
    )];

    const hubs = hubRegionIds.length
        ? await Hub.find({
            "address.region": { $in: hubRegionIds },
            isActive: true,
        })
            .select("_id address")
            .session(session)
            .lean()
        : [];
    const hubsByRegion = new Map(hubs.map((hub) => [hub.address?.region, hub]));

    for (const regionId of hubRegionIds) {
        const hub = hubsByRegion.get(regionId);
        if (!hub) {
            throw error(`An active Hub is required for region "${regionId}"`, 409);
        }
        if (hub.address?.region !== regionId) {
            throw error(`Hub address does not match region "${regionId}"`, 409);
        }
    }

    const stores = storeIds.length
        ? await Store.find({ _id: { $in: storeIds } })
            .select("_id address")
            .session(session)
            .lean()
        : [];
    const storesById = new Map(
        stores.map((store) => [store._id.toString(), store])
    );

    for (const leg of legs) {
        for (const location of [leg.origin, leg.destination]) {
            if (location.kind === DELIVERY_LOCATION_KIND.HUB) {
                const hub = hubsByRegion.get(location.regionId);
                location.hubId = hub._id;
                location.address = copyAddressSnapshot(hub.address);
            } else if (location.kind === DELIVERY_LOCATION_KIND.STORE) {
                const store = storesById.get(location.storeId.toString());
                if (!store) {
                    throw error("A required Store location was not found", 409);
                }
                if (store.address?.region !== location.regionId) {
                    throw error("Store address does not match the delivery leg region", 409);
                }
                location.address = copyAddressSnapshot(store.address);
            }
        }
    }
}

async function startOrderLegs(items, type, session) {
    const statusTransition = getTaskStartOrderStatusTransition(type);
    for (const { orderId, legId } of items) {
        await transitionOrderLeg({
            orderId,
            legId,
            expectedStatus: DELIVERY_LEG_STATUS.READY,
            nextStatus: DELIVERY_LEG_STATUS.IN_PROGRESS,
            session,
        });
        const orderUpdate = await Order.updateOne(
            {
                _id: orderId,
                status: { $in: statusTransition.expected },
            },
            { $set: { status: statusTransition.next } },
            { session, runValidators: true }
        );
        if (orderUpdate.matchedCount !== 1) {
            throw error("Order status changed before its delivery task started", 409);
        }
    }
}

async function createDeliveryTask({ orderIds, driverId, authenticatedUser }) {
    requireAdmin(authenticatedUser);
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
        throw error("At least one Order ID is required", 400);
    }
    if (orderIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        throw error("Every Order ID must be a valid Mongo ID", 400);
    }
    const normalizedOrderIds = orderIds.map((id) => id.toString().toLowerCase());
    if (new Set(normalizedOrderIds).size !== normalizedOrderIds.length) {
        throw error("Duplicate Order IDs are not allowed", 400);
    }
    if (!mongoose.Types.ObjectId.isValid(driverId)) {
        throw error("A valid Driver ID is required", 400);
    }

    const session = await mongoose.startSession();
    try {
        let createdTask;
        let rawVerificationCodes = [];
        await session.withTransaction(async () => {
            await assertEligibleDriver(driverId, session);
            const orders = await Order.find({ _id: { $in: normalizedOrderIds } })
                .select("_id orderGroupId storeId status deliveryAddress deliveryPlan")
                .session(session)
                .lean();
            const ordersById = new Map(
                orders.map((order) => [order._id.toString(), order])
            );
            if (ordersById.size !== normalizedOrderIds.length) {
                throw error("One or more Orders were not found", 404);
            }

            const taskLegs = normalizedOrderIds.map((orderId) => {
                const order = ordersById.get(orderId);
                assertOrderDeliveryPlan(order);
                const readyLegs = order.deliveryPlan.legs
                    .filter(({ status }) => status === DELIVERY_LEG_STATUS.READY)
                    .sort((a, b) => a.sequence - b.sequence);
                if (readyLegs.length === 0) {
                    throw error("Order has no READY delivery stage", 409);
                }
                if (readyLegs.length > 1) {
                    throw error("Order has multiple READY delivery stages", 409);
                }

                const leg = readyLegs[0];
                if (!isOrderEligibleForTaskType(order.status, leg.type)) {
                    throw error("Order is not eligible for delivery task creation", 409);
                }
                assertLegPrerequisites(order, leg);
                const origin = createTaskLocation(leg.origin, order);
                const destination = createTaskLocation(leg.destination, order);
                validateLegTypeAndLocations(
                    leg.type,
                    origin,
                    destination,
                    order.deliveryPlan.routeRegionIds
                );
                return {
                    orderId: order._id,
                    legId: leg._id,
                    order,
                    type: leg.type,
                    origin,
                    destination,
                    orderGroupId: order.orderGroupId,
                    deliveryMode: order.deliveryPlan.mode,
                };
            });

            assertCompatibleLegs(taskLegs);
            if (taskLegs[0].type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY) {
                await assertLocalDeliveryOrderGroups(taskLegs, session);
            }
            await assertNoActiveDeliveryTask(taskLegs, session);
            const finalGroups = new Map();
            for (const leg of taskLegs) {
                if (
                    leg.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY &&
                    isExternalDeliveryMode(leg.deliveryMode)
                ) {
                    finalGroups.set(
                        leg.orderGroupId.toString(),
                        leg.origin.regionId
                    );
                }
            }
            for (const [orderGroupId, collectionRegionId] of finalGroups) {
                const groupTaskItems = taskLegs.filter(
                    (leg) => leg.orderGroupId.toString() === orderGroupId
                );
                await assertFinalDeliveryOrderGroups(groupTaskItems, session);
                if (!await isWaitAllSatisfied(orderGroupId, collectionRegionId, session)) {
                    throw error("An OrderGroup has not met the WAIT_ALL arrival condition", 409);
                }
            }

            await resolveTaskLocations(taskLegs, session);
            const earningAllocations = await calculateTaskDriverEarnings({
                successfulItems: taskLegs.map(({ orderId, legId, order }) => ({
                    orderId,
                    legId,
                    order,
                })),
                session,
            });
            for (const leg of taskLegs) {
                leg.driverEarning = earningAllocations.get(
                    allocationKey(leg.orderId, leg.legId)
                ) || 0;
            }

            const originsByLocation = new Map();
            const destinationsByLocation = new Map();
            for (const leg of taskLegs) {
                originsByLocation.set(locationKey(leg.origin), leg.origin);
                destinationsByLocation.set(
                    locationKey(leg.destination),
                    leg.destination
                );
            }
            const verificationCodes = [];
            rawVerificationCodes = [];
            const verificationTaskId = new mongoose.Types.ObjectId();
            if (
                [
                    DELIVERY_LEG_TYPE.COLLECTING,
                    DELIVERY_LEG_TYPE.HUB_TRANSFER,
                ].includes(taskLegs[0].type)
            ) {
                const code = generateVerificationCode();
                const protectedCode = protectVerificationCode(
                    code,
                    verificationCodeContext(verificationTaskId)
                );
                verificationCodes.push({
                    orderGroupId: null,
                    ...protectedCode,
                    usedAt: null,
                });
                rawVerificationCodes.push({ code });
            } else if (taskLegs[0].type === DELIVERY_LEG_TYPE.FINAL_DELIVERY) {
                const orderGroupIds = [...new Set(
                    taskLegs.map(({ orderGroupId }) => orderGroupId.toString())
                )];
                const generatedCodes = new Set();
                for (const orderGroupId of orderGroupIds) {
                    let code = generateVerificationCode();
                    while (generatedCodes.has(code)) {
                        code = generateVerificationCode();
                    }
                    generatedCodes.add(code);
                    const protectedCode = protectVerificationCode(
                        code,
                        verificationCodeContext(verificationTaskId, orderGroupId)
                    );
                    verificationCodes.push({
                        orderGroupId,
                        ...protectedCode,
                        usedAt: null,
                    });
                    rawVerificationCodes.push({ orderGroupId, code });
                }
            }
            const now = new Date();
            const [task] = await DeliveryTask.create(
                [{
                    ...(verificationCodes.length ? { _id: verificationTaskId } : {}),
                    type: taskLegs[0].type,
                    origins: [...originsByLocation.values()],
                    destinations: [...destinationsByLocation.values()],
                    items: taskLegs.map((leg) => ({
                        orderId: leg.orderId,
                        legId: leg.legId,
                        origin: leg.origin,
                        destination: leg.destination,
                        driverEarning: leg.driverEarning,
                    })),
                    driverEarning: roundMoney(
                        taskLegs.reduce((sum, leg) => sum + leg.driverEarning, 0)
                    ),
                    ...(verificationCodes.length ? { verificationCodes } : {}),
                    status: DELIVERY_TASK_STATUS.PENDING,
                    driverId,
                    assignedAt: now,
                    createdBy: authenticatedUser._id,
                }],
                { session }
            );
            createdTask = task;
        });
        const deliveryTask = createdTask.toObject();
        delete deliveryTask.verificationCodes;
        if (createdTask.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY) {
            return {
                deliveryTask,
                verificationCodes: rawVerificationCodes,
            };
        }
        return {
            deliveryTask,
            ...(rawVerificationCodes.length
                ? { verificationCode: rawVerificationCodes[0].code }
                : {}),
        };
    } finally {
        await session.endSession();
    }
}

function requireAuthenticatedUser(user) {
    if (!user?._id || !user?.role) {
        throw error("Authentication required", 401);
    }
}

function requireAdmin(user) {
    requireAuthenticatedUser(user);
    if (user.role !== ROLE.ADMIN) throw error("Forbidden", 403);
}

function requireDriver(user) {
    requireAuthenticatedUser(user);
    if (user.role !== ROLE.DRIVER) throw error("Forbidden", 403);
}

function assertTaskActor(task, actor) {
    requireDriver(actor);
    if (
        task.driverId &&
        task.driverId.toString() === actor._id.toString()
    ) {
        return;
    }
    throw error("Forbidden", 403);
}

async function startDeliveryTask({ taskId, actor }) {
    requireDriver(actor);

    const session = await mongoose.startSession();
    try {
        let startedTask;
        await session.withTransaction(async () => {
            const task = await findTaskOrThrow(taskId, session);
            assertTaskActor(task, actor);
            if (
                task.status !== DELIVERY_TASK_STATUS.PENDING ||
                task.startedAt
            ) {
                throw error("Only a pending task can be started", 409);
            }

            const pendingTaskItems = task.items.filter(
                ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING
            );
            if (pendingTaskItems.length === 0) {
                throw error("Task has no remaining Orders to start", 409);
            }
            const taskOrders = await Order.find({
                _id: { $in: pendingTaskItems.map(({ orderId }) => orderId) },
            })
                .select("_id orderGroupId")
                .session(session)
                .lean();
            if (taskOrders.length !== pendingTaskItems.length) {
                throw error("One or more task Orders were not found", 404);
            }
            await startOrderLegs(pendingTaskItems, task.type, session);
            const orderGroupIds = new Set();
            for (const order of taskOrders) {
                orderGroupIds.add(order.orderGroupId.toString());
            }
            for (const orderGroupId of orderGroupIds) {
                await syncOrderGroupStatus(orderGroupId, session);
            }

            const startedAt = new Date();
            const result = await DeliveryTask.updateOne(
                {
                    _id: task._id,
                    driverId: actor._id,
                    status: DELIVERY_TASK_STATUS.PENDING,
                    startedAt: null,
                },
                {
                    $set: {
                        status: DELIVERY_TASK_STATUS.IN_PROGRESS,
                        startedAt,
                    },
                },
                { session, runValidators: true }
            );
            if (result.matchedCount !== 1) {
                throw error("Task could not be started", 409);
            }
            startedTask = await findTaskOrThrow(task._id, session);
        });
        return startedTask;
    } finally {
        await session.endSession();
    }
}

async function cancelDeliveryTask({ taskId, actor }) {
    requireAdmin(actor);

    const session = await mongoose.startSession();
    try {
        let cancelledTask;
        await session.withTransaction(async () => {
            const task = await findTaskOrThrow(taskId, session);
            if (
                ![
                    DELIVERY_TASK_STATUS.PENDING,
                    DELIVERY_TASK_STATUS.IN_PROGRESS,
                ].includes(task.status) ||
                (task.status === DELIVERY_TASK_STATUS.PENDING && task.startedAt) ||
                (task.status === DELIVERY_TASK_STATUS.IN_PROGRESS && !task.startedAt) ||
                task.items.some(
                    ({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING
                )
            ) {
                throw error(
                    "Only a pending or in-progress task without completed items can be cancelled",
                    409
                );
            }

            const result = await DeliveryTask.updateOne(
                {
                    _id: task._id,
                    status: task.status,
                    startedAt: task.startedAt,
                    items: {
                        $not: {
                            $elemMatch: {
                                outcome: { $ne: DELIVERY_TASK_ITEM_OUTCOME.PENDING },
                            },
                        },
                    },
                },
                {
                    $set: {
                        status: DELIVERY_TASK_STATUS.CANCELLED,
                        cancelledAt: new Date(),
                        cancelledBy: actor._id,
                        cancellationReason: "Cancelled by Admin",
                    },
                },
                { session, runValidators: true }
            );
            if (result.matchedCount !== 1) {
                throw error("Task could not be cancelled", 409);
            }

            const taskOrderIds = [...new Set(
                task.items.map((item) => item.orderId.toString())
            )];
            const taskOrders = await Order.find({ _id: { $in: taskOrderIds } })
                .session(session);
            if (taskOrders.length !== taskOrderIds.length) {
                throw error("One or more task Orders were not found", 404);
            }
            const orderGroupsToSync = new Set();
            for (const order of taskOrders) {
                for (const taskItem of task.items) {
                    if (taskItem.orderId.toString() !== order._id.toString()) continue;
                    const leg = order.deliveryPlan?.legs?.find(
                        (candidate) => candidate._id.toString() === taskItem.legId.toString()
                    );
                    const expectedLegStatus = task.startedAt
                        ? DELIVERY_LEG_STATUS.IN_PROGRESS
                        : DELIVERY_LEG_STATUS.READY;
                    if (!leg || leg.status !== expectedLegStatus) {
                        throw error("Order delivery leg is not in the expected cancellation state", 409);
                    }
                    leg.status = DELIVERY_LEG_STATUS.READY;

                    if (task.startedAt) {
                        const expectedOrderStatus =
                            task.type === DELIVERY_LEG_TYPE.COLLECTING
                                ? ORDER_STATUS.COLLECTING
                                : ORDER_STATUS.IN_DELIVERY;
                        if (order.status !== expectedOrderStatus) {
                            throw error("Order status changed before its delivery task was cancelled", 409);
                        }
                        order.status = [
                            DELIVERY_LEG_TYPE.COLLECTING,
                            DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
                        ].includes(task.type)
                            ? ORDER_STATUS.PENDING
                            : ORDER_STATUS.COLLECTED;
                    }
                }
                await order.save({ session });
                orderGroupsToSync.add(order.orderGroupId.toString());
            }
            for (const orderGroupId of orderGroupsToSync) {
                await syncOrderGroupStatus(orderGroupId, session);
            }
            cancelledTask = await findTaskOrThrow(task._id, session);
        });
        return cancelledTask;
    } finally {
        await session.endSession();
    }
}

async function confirmOrderPickup({
    taskId,
    orderId,
    actor,
}) {
    requireDriver(actor);
    const session = await mongoose.startSession();
    try {
        let pickupStatus;
        await session.withTransaction(async () => {
            const task = await findTaskOrThrow(taskId, session);
            assertTaskActor(task, actor);
            if (
                task.type !== DELIVERY_LEG_TYPE.LOCAL_DELIVERY ||
                task.status !== DELIVERY_TASK_STATUS.IN_PROGRESS
            ) {
                throw error("Pickup can be confirmed only for an in-progress local delivery task", 409);
            }

            const taskItem = task.items.find(
                (item) => item.orderId.toString() === orderId.toString()
            );
            if (!taskItem) {
                throw error("Order is not included in this delivery task", 404);
            }
            if (taskItem.outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING) {
                throw error("Order is not pending in this delivery task", 409);
            }

            const order = await Order.findById(orderId)
                .select("_id storeId status deliveryAddress deliveryPlan")
                .session(session);
            if (!order) throw error("Order not found", 404);
            if (order.status === ORDER_STATUS.CANCELLED) {
                throw error("A cancelled Order cannot be picked up", 409);
            }
            if (order.status !== ORDER_STATUS.IN_DELIVERY) {
                throw error("Order is not in local delivery", 409);
            }
            const leg = order.deliveryPlan?.legs?.find(
                (candidate) => candidate._id?.toString() === taskItem.legId.toString()
            );
            if (!leg || leg.status !== DELIVERY_LEG_STATUS.IN_PROGRESS) {
                throw error("Order local delivery leg is not IN_PROGRESS", 409);
            }
            if (leg.type !== DELIVERY_LEG_TYPE.LOCAL_DELIVERY) {
                throw error("Order delivery leg is not LOCAL_DELIVERY", 409);
            }
            assertLegMatchesTask(leg, order, task);
            if (
                !leg.origin?.storeId ||
                order.storeId?.toString() !== leg.origin.storeId.toString()
            ) {
                throw error("Order does not belong to the task store", 409);
            }

            if (taskItem.pickedUpAt) {
                pickupStatus = {
                    orderId: taskItem.orderId,
                    pickedUpAt: taskItem.pickedUpAt,
                };
                return;
            }

            const pickedUpAt = new Date();
            const result = await DeliveryTask.updateOne(
                {
                    _id: task._id,
                    status: DELIVERY_TASK_STATUS.IN_PROGRESS,
                    driverId: actor._id,
                    items: {
                        $elemMatch: {
                            orderId: taskItem.orderId,
                            legId: taskItem.legId,
                            outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                            pickedUpAt: { $in: [null] },
                        },
                    },
                },
                { $set: { "items.$.pickedUpAt": pickedUpAt } },
                { session, runValidators: true }
            );
            if (result.matchedCount !== 1) {
                const updated = await findTaskOrThrow(task._id, session);
                const updatedItem = updated.items.find(
                    (item) => item.orderId.toString() === orderId.toString()
                );
                if (!updatedItem?.pickedUpAt) {
                    throw error("Order pickup confirmation changed before it could be saved", 409);
                }
                pickupStatus = {
                    orderId: updatedItem.orderId,
                    pickedUpAt: updatedItem.pickedUpAt,
                };
                return;
            }
            pickupStatus = {
                orderId: taskItem.orderId,
                pickedUpAt,
            };
        });
        return pickupStatus;
    } finally {
        await session.endSession();
    }
}

async function assertDriverCanCancelUnavailableItem({
    taskId,
    orderId,
    actor,
    session,
}) {
    requireDriver(actor);
    const task = await findTaskOrThrow(taskId, session);
    assertTaskActor(task, actor);
    const cancellationState = getDriverItemCancellationState(task);
    if (!cancellationState) {
        throw error(
            "Driver item cancellation is allowed only for a collecting task in progress or a pending local delivery task",
            409
        );
    }

    const taskItem = task.items.find(
        (item) => item.orderId.toString() === orderId.toString()
    );
    if (!taskItem || taskItem.outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING) {
        throw error("Order is not pending in this delivery task", 409);
    }
    if (
        task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY &&
        task.status === DELIVERY_TASK_STATUS.IN_PROGRESS &&
        taskItem.pickedUpAt
    ) {
        throw error("Order items cannot be cancelled after the driver confirms pickup", 409);
    }
    const order = await Order.findById(orderId)
        .select("_id orderGroupId storeId status deliveryAddress deliveryPlan")
        .session(session)
        .lean();
    if (!order || order.status !== cancellationState.orderStatus) {
        throw error("Order is not eligible for an unavailable-item cancellation", 409);
    }
    const leg = order.deliveryPlan?.legs?.find(
        (candidate) => candidate._id?.toString() === taskItem.legId.toString()
    );
    if (!leg || leg.status !== cancellationState.legStatus) {
        throw error("Order delivery leg is not in the expected cancellation state", 409);
    }
    assertLegMatchesTask(leg, order, task);
    return { task, taskItem };
}

async function markDriverTaskOrderCancelled({
    taskId,
    orderId,
    actor,
    session,
}) {
    requireDriver(actor);
    const task = await findTaskOrThrow(taskId, session);
    assertTaskActor(task, actor);
    if (!getDriverItemCancellationState(task)) {
        throw error("Order cancellation is not valid for this delivery task", 409);
    }
    const taskItem = task.items.find(
        (item) => item.orderId.toString() === orderId.toString()
    );
    if (!taskItem || taskItem.outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING) {
        throw error("Order is not pending in this delivery task", 409);
    }
    if (
        task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY &&
        task.status === DELIVERY_TASK_STATUS.IN_PROGRESS &&
        taskItem.pickedUpAt
    ) {
        throw error("Order items cannot be cancelled after the driver confirms pickup", 409);
    }
    const result = await DeliveryTask.updateOne(
        {
            _id: task._id,
            status: task.status,
            driverId: actor._id,
            items: {
                $elemMatch: {
                    orderId: taskItem.orderId,
                    legId: taskItem.legId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                },
            },
        },
        {
            $set: {
                "items.$.outcome": DELIVERY_TASK_ITEM_OUTCOME.CANCELLED,
                "items.$.driverEarning": 0,
            },
            $inc: {
                driverEarning: -roundMoney(taskItem.driverEarning),
            },
        },
        { session, runValidators: true }
    );
    if (result.matchedCount !== 1) {
        throw error("Order task outcome changed before cancellation", 409);
    }

    const updatedTask = await findTaskOrThrow(task._id, session);
    if (updatedTask.items.every(
        ({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING
    )) {
        const allItemsCancelled = updatedTask.items.every(
            ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.CANCELLED
        );
        if (allItemsCancelled) {
            for (const item of updatedTask.items) item.driverEarning = 0;
        }
        const terminalStatus = allItemsCancelled
            ? DELIVERY_TASK_STATUS.CANCELLED
            : DELIVERY_TASK_STATUS.COMPLETED;
        const terminal = await DeliveryTask.updateOne(
            {
                _id: task._id,
                status: task.status,
                items: {
                    $not: {
                        $elemMatch: {
                            outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                        },
                    },
                },
            },
            {
                $set: {
                    status: terminalStatus,
                    driverEarning: roundMoney(
                        updatedTask.items.reduce(
                            (sum, item) => sum + item.driverEarning,
                            0
                        )
                    ),
                    ...(allItemsCancelled
                        ? {
                            completedAt: null,
                            cancelledAt: new Date(),
                            cancelledBy: actor._id,
                            cancellationReason: "All task items were cancelled",
                            "items.$[].driverEarning": 0,
                        }
                        : { completedAt: new Date() }),
                },
            },
            { session, runValidators: true }
        );
        if (terminal.matchedCount !== 1) {
            throw error("Task could not be closed after all Orders were processed", 409);
        }
    }
}

async function assertEligibleDriver(driverId, session = null) {
    let query = User.findOne({
        _id: driverId,
        role: ROLE.DRIVER,
        status: STATUS.ACTIVE,
        isDeleted: { $ne: true },
    }).select("_id");

    if (session) query = query.session(session);
    const driver = await query.lean();
    if (!driver) throw error("Active driver not found", 404);
}

async function findTaskOrThrow(
    taskId,
    session = null,
    includeVerificationCodes = false
) {
    let query = DeliveryTask.findById(taskId);
    if (includeVerificationCodes) {
        query = query.select(VERIFICATION_CODES_SELECT);
    }
    if (session) query = query.session(session);
    const task = await query;
    if (!task) throw error("Delivery task not found", 404);
    if (!Array.isArray(task.items) || task.items.length === 0) {
        throw error("Legacy delivery task is incompatible with the current task module", 409);
    }
    return task;
}

function taskItems(task) {
    return task.items.map((item) => ({
        orderId: item.orderId,
        legId: item.legId,
        outcome: item.outcome,
        pickedUpAt: item.pickedUpAt,
        driverEarning: item.driverEarning,
    }));
}

function taskResponseData(task) {
    return typeof task.toObject === "function" ? task.toObject() : { ...task };
}

function serializeDriverTask(task) {
    const taskData = taskResponseData(task);
    delete taskData.verificationCodes;
    delete taskData.verificationCode;
    return taskData;
}

function serializeAdminTask(task) {
    const taskData = taskResponseData(task);
    const verificationCodes = taskData.verificationCodes || [];
    delete taskData.verificationCodes;
    delete taskData.verificationCode;

    if (
        taskData.status === DELIVERY_TASK_STATUS.COMPLETED ||
        taskData.status === DELIVERY_TASK_STATUS.CANCELLED
    ) {
        return taskData;
    }

    const availableCodes = verificationCodes.filter(({ usedAt }) => !usedAt);
    if (availableCodes.some(({ encryptedCode, encryptionIv, encryptionTag }) =>
        !encryptedCode || !encryptionIv || !encryptionTag
    )) {
        throw error("Stored verification code cannot be retrieved for this task", 409);
    }

    if (taskData.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY) {
        if (availableCodes.length) {
            taskData.verificationCodes = availableCodes.map((record) => ({
                orderGroupId: record.orderGroupId.toString(),
                code: decryptVerificationCode(
                    record,
                    verificationCodeContext(taskData._id, record.orderGroupId)
                ),
            }));
        }
    } else if (
        [
            DELIVERY_LEG_TYPE.COLLECTING,
            DELIVERY_LEG_TYPE.HUB_TRANSFER,
        ].includes(taskData.type)
    ) {
        const record = availableCodes.find(({ orderGroupId }) => !orderGroupId);
        if (record) {
            taskData.verificationCode = decryptVerificationCode(
                record,
                verificationCodeContext(taskData._id)
            );
        }
    }
    return taskData;
}

async function verifyTaskCompletionCode(task, verificationCode, orderGroupId) {
    const targetOrderGroupId = orderGroupId?.toString() || null;
    const record = task.verificationCodes?.find(
        ({ orderGroupId: codeOrderGroupId }) =>
            (codeOrderGroupId?.toString() || null) === targetOrderGroupId
    );
    if (!record) {
        throw error("No verification code is configured for this task or OrderGroup", 409);
    }
    if (record.usedAt) {
        throw error("Verification code has already been used", 409);
    }
    if (!verifyVerificationCode(
        verificationCode,
        record,
        verificationCodeContext(task._id, orderGroupId)
    )) {
        throw error("Invalid verification code", 400);
    }
}

async function markTaskCompletionCodeUsed(taskId, orderGroupId, session) {
    const targetOrderGroupId = orderGroupId
        ? new mongoose.Types.ObjectId(orderGroupId)
        : null;
    const result = await DeliveryTask.updateOne(
        {
            _id: taskId,
            verificationCodes: {
                $elemMatch: {
                    orderGroupId: targetOrderGroupId,
                    usedAt: null,
                },
            },
        },
        {
            $set: {
                "verificationCodes.$[code].usedAt": new Date(),
            },
        },
        {
            arrayFilters: [
                {
                    "code.orderGroupId": targetOrderGroupId,
                    "code.usedAt": null,
                },
            ],
            session,
        }
    );
    if (result.matchedCount !== 1) {
        throw error("Verification code has already been used", 409);
    }
}

function paginationValues(page, limit) {
    const pageNumber = Number(page || 1);
    const pageSize = Number(limit || 20);
    return {
        page: pageNumber,
        limit: pageSize,
        skip: (pageNumber - 1) * pageSize,
    };
}

async function getDeliveryTasks({ actor, filters = {} }) {
    requireAuthenticatedUser(actor);
    const { page, limit, skip } = paginationValues(filters.page, filters.limit);
    const query = {};

    if (actor.role === ROLE.ADMIN) {
        if (filters.driverId) query.driverId = filters.driverId;
    } else if (actor.role === ROLE.DRIVER) {
        query.driverId = actor._id;
    } else {
        throw error("Forbidden", 403);
    }

    query["items.0"] = { $exists: true };
    if (filters.status) query.status = filters.status;
    if (filters.type) query.type = filters.type;

    let taskQuery = DeliveryTask.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean();
    if (actor.role === ROLE.ADMIN) {
        taskQuery = taskQuery.select(VERIFICATION_CODES_SELECT);
    }

    const [tasks, total] = await Promise.all([
        taskQuery,
        DeliveryTask.countDocuments(query),
    ]);

    return {
        tasks: tasks.map((task) =>
            actor.role === ROLE.ADMIN
                ? serializeAdminTask(task)
                : serializeDriverTask(task)
        ),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            hasNextPage: skip + limit < total,
            hasPreviousPage: page > 1,
        },
    };
}

async function getDeliveryTask({ taskId, actor }) {
    requireAuthenticatedUser(actor);
    if (![ROLE.ADMIN, ROLE.DRIVER].includes(actor.role)) {
        throw error("Forbidden", 403);
    }

    const task = await findTaskOrThrow(
        taskId,
        null,
        actor.role === ROLE.ADMIN
    );
    if (actor.role === ROLE.ADMIN) {
        return serializeAdminTask(task);
    }

    requireDriver(actor);
    const isAssignedDriver = task.driverId?.toString() === actor._id.toString();
    if (!isAssignedDriver) throw error("Forbidden", 403);
    return serializeDriverTask(task);
}

async function transitionOrderLeg({
    orderId,
    legId,
    expectedStatus,
    nextStatus,
    session,
}) {
    const filter = {
        _id: orderId,
        status: { $ne: ORDER_STATUS.CANCELLED },
        "deliveryPlan.legs": {
            $elemMatch: { _id: legId, status: expectedStatus },
        },
    };

    const result = await Order.updateOne(
        filter,
        { $set: { "deliveryPlan.legs.$.status": nextStatus } },
        { session, runValidators: true }
    );
    if (result.matchedCount !== 1) {
        throw error("Order delivery leg is no longer in the expected state", 409);
    }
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

async function markNextLegReady(order, completedLeg, session) {
    const nextLeg = order.deliveryPlan.legs.find(
        ({ sequence }) => sequence === completedLeg.sequence + 1
    );
    if (!nextLeg) {
        if (
            ![
                DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
                DELIVERY_LEG_TYPE.FINAL_DELIVERY,
            ].includes(completedLeg.type)
        ) {
            throw error("Order delivery plan is missing a required next leg", 409);
        }
        return null;
    }

    if (
        nextLeg.status !== DELIVERY_LEG_STATUS.PENDING ||
        !locationIdentityMatches(completedLeg.destination, nextLeg.origin)
    ) {
        throw error("The next delivery leg is not in a valid prerequisite state", 409);
    }

    if (
        nextLeg.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY &&
        isExternalDeliveryMode(order.deliveryPlan.mode)
    ) {
        return {
            orderGroupId: order.orderGroupId.toString(),
            collectionRegionId: nextLeg.origin.regionId,
        };
    }

    await transitionOrderLeg({
        orderId: order._id,
        legId: nextLeg._id,
        expectedStatus: DELIVERY_LEG_STATUS.PENDING,
        nextStatus: DELIVERY_LEG_STATUS.READY,
        session,
    });
    return null;
}

async function markOrderDeliveredIfComplete(orderId, session) {
    const order = await Order.findById(orderId)
        .select("_id status deliveryPlan.legs")
        .session(session)
        .lean();
    if (
        !order ||
        order.status !== ORDER_STATUS.IN_DELIVERY ||
        !order.deliveryPlan?.legs?.length ||
        !order.deliveryPlan.legs.every(
            ({ status }) => status === DELIVERY_LEG_STATUS.COMPLETED
        )
    ) {
        return false;
    }

    const result = await Order.updateOne(
        { _id: order._id, status: ORDER_STATUS.IN_DELIVERY },
        {
            $set: {
                status: ORDER_STATUS.DELIVERED,
                deliveredAt: new Date(),
            },
        },
        { session }
    );
    return result.matchedCount === 1;
}

async function syncOrderGroupStatus(orderGroupId, session) {
    const orderGroup = await OrderGroup.findById(orderGroupId)
        .select("_id status")
        .session(session)
        .lean();
    if (!orderGroup) throw error("OrderGroup was not found", 404);
    const orders = await Order.find({ orderGroupId })
        .select("_id storeId status")
        .session(session)
        .lean();
    const nextStatus = getOrderGroupStatus(orders);
    if (!nextStatus || nextStatus === orderGroup.status) return;

    const groupUpdate = await OrderGroup.updateOne(
        {
            _id: orderGroupId,
            status: orderGroup.status,
        },
        { $set: { status: nextStatus } },
        { session, runValidators: true }
    );
    if (groupUpdate.matchedCount !== 1) return;
}

function moneyToCents(amount) {
    return Math.round(roundMoney(amount) * 100);
}

function centsToMoney(cents) {
    return roundMoney(cents / 100);
}

function divideCentsEvenly(totalCents, itemCount) {
    if (itemCount <= 0 || totalCents < 0) return [];

    const base = Math.floor(totalCents / itemCount);
    const remainder = totalCents % itemCount;
    return Array.from({ length: itemCount }, (_, index) =>
        base + (index === itemCount - 1 ? remainder : 0)
    );
}

function divideCentsByWeights(totalCents, weights) {
    if (weights.length === 0 || totalCents < 0) return [];

    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    if (totalWeight <= 0) return weights.map(() => 0);

    const allocations = weights.map((weight, index) => {
        if (index === weights.length - 1) return 0;
        return Math.floor(totalCents * weight / totalWeight);
    });

    const allocatedBeforeLast = allocations
        .slice(0, -1)
        .reduce((sum, amount) => sum + amount, 0);
    allocations[allocations.length - 1] =
        totalCents - allocatedBeforeLast;
    return allocations;
}

function allocationKey(orderId, legId) {
    return `${orderId.toString()}:${legId.toString()}`;
}

function normalizeGovernorateId(governorateId) {
    return typeof governorateId === "string"
        ? governorateId.trim()
        : String(governorateId || "").trim();
}

function sortGovernorateIds(governorateIds) {
    return [...governorateIds].sort((a, b) => {
        const aIndex = GAZA_REGIONS.findIndex(({ id }) => id === a);
        const bIndex = GAZA_REGIONS.findIndex(({ id }) => id === b);
        if (aIndex !== bIndex) {
            if (aIndex < 0) return bIndex < 0 ? a.localeCompare(b) : 1;
            if (bIndex < 0) return -1;
            return aIndex - bIndex;
        }
        return a.localeCompare(b);
    });
}

async function calculateTaskDriverEarnings({
    successfulItems,
    session,
}) {
    if (successfulItems.length === 0) return new Map();

    const groupIds = [...new Set(
        successfulItems.map(({ order }) => order.orderGroupId.toString())
    )];
    const [groups, groupOrders, stagePercentagesByOrderType] = await Promise.all([
        OrderGroup.find({ _id: { $in: groupIds } })
            .select("_id deliveryFee")
            .session(session)
            .lean(),
        Order.find({ orderGroupId: { $in: groupIds } })
            .select("_id orderGroupId status deliveryPlan")
            .session(session)
            .lean(),
        getStagePercentagesByDeliveryType(session),
    ]);

    const groupsById = new Map(
        groups.map((group) => [group._id.toString(), group])
    );
    const ordersByGroup = new Map();
    for (const order of groupOrders) {
        const groupId = order.orderGroupId.toString();
        if (!ordersByGroup.has(groupId)) ordersByGroup.set(groupId, []);
        ordersByGroup.get(groupId).push(order);
    }

    const allocationByLeg = new Map();
    for (const groupId of groupIds) {
        const group = groupsById.get(groupId);
        if (!group) throw error("OrderGroup was not found", 404);

        const deliveryFeeCents = moneyToCents(group.deliveryFee);
        const driverPoolCents = Math.round(deliveryFeeCents * 70 / 100);
        const relevantOrders = (ordersByGroup.get(groupId) || [])
            .filter((order) => order.status !== ORDER_STATUS.CANCELLED);
        const externalOrders = relevantOrders.filter(
            (order) => isExternalDeliveryMode(order.deliveryPlan?.mode)
        );
        const localOrders = relevantOrders.filter(
            (order) => order.deliveryPlan?.mode === DELIVERY_MODE.LOCAL_ONLY
        );

        if (localOrders.length > 0 && externalOrders.length > 0) {
            throw error(
                "An OrderGroup cannot mix LOCAL_ONLY and external delivery orders",
                409
            );
        }

        if (localOrders.length > 0) {
            const localStagePercentage =
                stagePercentagesByOrderType[DELIVERY_MODE.LOCAL_ONLY][
                    DELIVERY_LEG_TYPE.LOCAL_DELIVERY
                ];
            const localStagePoolCents = Math.round(
                driverPoolCents * localStagePercentage / 100
            );
            const sortedLocalOrders = [...localOrders].sort((a, b) =>
                a._id.toString().localeCompare(b._id.toString())
            );
            const localOrderPools = divideCentsEvenly(
                localStagePoolCents,
                sortedLocalOrders.length
            );
            sortedLocalOrders.forEach((order, orderIndex) => {
                const localLeg = order.deliveryPlan?.legs?.find(
                    (leg) => leg.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY
                );
                if (localLeg) {
                    allocationByLeg.set(
                        allocationKey(order._id, localLeg._id),
                        localOrderPools[orderIndex]
                    );
                }
            });
        } else if (externalOrders.length > 0) {
            const stagePools = {
                [DELIVERY_LEG_TYPE.COLLECTING]: 0,
                [DELIVERY_LEG_TYPE.HUB_TRANSFER]: 0,
                [DELIVERY_LEG_TYPE.FINAL_DELIVERY]: 0,
            };
            const externalModes = [
                DELIVERY_MODE.MIXED_EXTERNAL,
                DELIVERY_MODE.COLLECTING_FINAL,
            ].filter((mode) =>
                externalOrders.some(
                    (order) => getExternalEarningsMode(order) === mode
                )
            );
            const modePools = divideCentsByWeights(
                driverPoolCents,
                externalModes.map((mode) =>
                    externalOrders.filter(
                        (order) => getExternalEarningsMode(order) === mode
                    ).length
                )
            );
            externalModes.forEach((mode, modeIndex) => {
                const stagePercentages =
                    stagePercentagesByOrderType[mode];
                const stages = Object.entries(stagePercentages);
                const stageAllocations = divideCentsByWeights(
                    modePools[modeIndex],
                    stages.map(([, percentage]) => percentage)
                );
                stages.forEach(([stage], stageIndex) => {
                    stagePools[stage] += stageAllocations[stageIndex];
                });
            });

            const collectionOrders = externalOrders.filter((order) =>
                order.deliveryPlan.legs.some(
                    (leg) => leg.type === DELIVERY_LEG_TYPE.COLLECTING
                )
            );
            const collectionPool = collectionOrders.length > 0
                ? stagePools[DELIVERY_LEG_TYPE.COLLECTING]
                : 0;
            const collectionByGovernorate = new Map();
            for (const order of collectionOrders) {
                const collectingLeg = order.deliveryPlan.legs.find(
                    (leg) => leg.type === DELIVERY_LEG_TYPE.COLLECTING
                );
                const governorateId = normalizeGovernorateId(
                    collectingLeg?.origin?.regionId
                );
                if (!governorateId) continue;
                if (!collectionByGovernorate.has(governorateId)) {
                    collectionByGovernorate.set(governorateId, []);
                }
                collectionByGovernorate.get(governorateId).push(order);
            }
            const governorateIds = sortGovernorateIds(
                [...collectionByGovernorate.keys()]
            );
            const governorateWeights = governorateIds.map((governorateId) =>
                collectionByGovernorate.get(governorateId).length
            );
            const governoratePools = divideCentsByWeights(
                collectionPool,
                governorateWeights
            );
            governorateIds.forEach((governorateId, governorateIndex) => {
                const orders = collectionByGovernorate.get(governorateId)
                    .sort((a, b) => a._id.toString().localeCompare(b._id.toString()));
                const orderPools = divideCentsEvenly(
                    governoratePools[governorateIndex],
                    orders.length
                );
                orders.forEach((order, orderIndex) => {
                    const collectingLeg = order.deliveryPlan.legs.find(
                        (leg) => leg.type === DELIVERY_LEG_TYPE.COLLECTING
                    );
                    allocationByLeg.set(
                        allocationKey(order._id, collectingLeg._id),
                        orderPools[orderIndex]
                    );
                });
            });

            const transferOrders = externalOrders.filter((order) =>
                order.deliveryPlan.legs.some(
                    (leg) => leg.type === DELIVERY_LEG_TYPE.HUB_TRANSFER
                )
            ).sort((a, b) => a._id.toString().localeCompare(b._id.toString()));
            const transferPool = transferOrders.length > 0
                ? stagePools[DELIVERY_LEG_TYPE.HUB_TRANSFER]
                : 0;
            const transferOrderPools = divideCentsEvenly(
                transferPool,
                transferOrders.length
            );
            transferOrders.forEach((order, orderIndex) => {
                const transferLegs = order.deliveryPlan.legs
                    .filter((leg) => leg.type === DELIVERY_LEG_TYPE.HUB_TRANSFER)
                    .sort((a, b) => a.sequence - b.sequence);
                const legPools = divideCentsEvenly(
                    transferOrderPools[orderIndex],
                    transferLegs.length
                );
                transferLegs.forEach((leg, legIndex) => {
                    allocationByLeg.set(
                        allocationKey(order._id, leg._id),
                        legPools[legIndex]
                    );
                });
            });

            const finalOrders = externalOrders.filter((order) =>
                order.deliveryPlan.legs.some(
                    (leg) => leg.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY
                )
            ).sort((a, b) => a._id.toString().localeCompare(b._id.toString()));
            const finalPool = finalOrders.length > 0
                ? stagePools[DELIVERY_LEG_TYPE.FINAL_DELIVERY]
                : 0;
            const finalOrderPools = divideCentsEvenly(
                finalPool,
                finalOrders.length
            );
            finalOrders.forEach((order, orderIndex) => {
                const finalLeg = order.deliveryPlan.legs.find(
                    (leg) => leg.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY
                );
                allocationByLeg.set(
                    allocationKey(order._id, finalLeg._id),
                    finalOrderPools[orderIndex]
                );
            });
        }
    }

    const allocations = new Map();
    for (const item of successfulItems) {
        const key = allocationKey(item.orderId, item.legId);
        allocations.set(
            key,
            centsToMoney(allocationByLeg.get(key) || 0)
        );
    }

    return allocations;
}

async function recalculateTaskDriverEarningsForOrderGroups({
    orderGroupIds,
    session,
}) {
    const normalizedOrderGroupIds = [...new Set(
        orderGroupIds.map((id) => id.toString())
    )];
    if (normalizedOrderGroupIds.length === 0) return;

    const groupOrders = await Order.find({
        orderGroupId: { $in: normalizedOrderGroupIds },
    })
        .select("_id")
        .session(session)
        .lean();
    if (groupOrders.length === 0) return;

    const tasks = await DeliveryTask.find({
        status: {
            $in: [
                DELIVERY_TASK_STATUS.PENDING,
                DELIVERY_TASK_STATUS.IN_PROGRESS,
            ],
        },
        "items.orderId": { $in: groupOrders.map(({ _id }) => _id) },
    }).session(session);

    for (const task of tasks) {
        const successfulItems = task.items.filter(
            ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED
        );
        if (
            task.status === DELIVERY_TASK_STATUS.PENDING &&
            successfulItems.length > 0
        ) {
            throw error("A pending delivery task cannot contain completed Orders", 409);
        }

        const pendingItems = task.items.filter(
            ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING
        );

        if (pendingItems.length === 0) {
            if (successfulItems.length > 0) {
                task.status = DELIVERY_TASK_STATUS.COMPLETED;
                task.completedAt = task.completedAt || new Date();
            } else {
                for (const item of task.items) item.driverEarning = 0;
                task.driverEarning = 0;
                task.status = DELIVERY_TASK_STATUS.CANCELLED;
                task.completedAt = null;
                task.cancelledAt = task.cancelledAt || new Date();
                task.cancellationReason =
                    task.cancellationReason || "All task items were cancelled";
            }
            await task.save({ session });
            continue;
        }

        const taskOrders = await Order.find({
            _id: { $in: pendingItems.map(({ orderId }) => orderId) },
        })
            .select("_id orderGroupId status deliveryPlan")
            .session(session)
            .lean();
        const ordersById = new Map(
            taskOrders.map((order) => [order._id.toString(), order])
        );
        if (ordersById.size !== pendingItems.length) {
            throw error("One or more pending task Orders were not found", 404);
        }

        const allocationItems = pendingItems.map((item) => {
            const order = ordersById.get(item.orderId.toString());
            if (order.status === ORDER_STATUS.CANCELLED) {
                throw error("A cancelled Order remains pending in a delivery task", 409);
            }
            return { orderId: item.orderId, legId: item.legId, order };
        });
        const allocations = await calculateTaskDriverEarnings({
            successfulItems: allocationItems,
            session,
        });

        for (const item of task.items) {
            if (item.outcome === DELIVERY_TASK_ITEM_OUTCOME.CANCELLED) {
                item.driverEarning = 0;
                continue;
            }
            if (item.outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED) {
                continue;
            }
            item.driverEarning = allocations.get(
                allocationKey(item.orderId, item.legId)
            ) || 0;
        }
        task.driverEarning = roundMoney(
            task.items.reduce((sum, item) => sum + item.driverEarning, 0)
        );
        await task.save({ session });
    }
}

async function completeDeliveryTask({
    taskId,
    items: requestedOutcomes,
    verificationCode,
    orderGroupId,
    actor,
}) {
    requireDriver(actor);

    const session = await mongoose.startSession();
    try {
        let completedTask;
        await session.withTransaction(async () => {
            const task = await findTaskOrThrow(taskId, session, true);
            assertTaskActor(task, actor);
            if (
                task.status !== DELIVERY_TASK_STATUS.IN_PROGRESS ||
                !task.driverId ||
                !task.assignedAt ||
                !task.startedAt ||
                !Number.isFinite(task.driverEarning) ||
                task.driverEarning < 0 ||
                task.items.some((item) =>
                    !Number.isFinite(item.driverEarning) || item.driverEarning < 0
                ) ||
                roundMoney(task.items.reduce(
                    (sum, item) => sum + item.driverEarning,
                    0
                )) !== roundMoney(task.driverEarning)
            ) {
                throw error("Only an in-progress task can be completed", 409);
            }

            const taskItemsByOrderId = new Map(
                taskItems(task).map((item) => [item.orderId.toString(), item])
            );
            let targetTaskItems = task.items;
            let outcomes = requestedOutcomes;
            let verificationOrderGroupId = null;
            const requiresTaskVerification = [
                DELIVERY_LEG_TYPE.COLLECTING,
                DELIVERY_LEG_TYPE.HUB_TRANSFER,
            ].includes(task.type);

            if (requiresTaskVerification) {
                if (
                    requestedOutcomes !== undefined ||
                    orderGroupId !== undefined ||
                    !verificationCode
                ) {
                    throw error(
                        "Submit only the six-digit verificationCode for this task",
                        400
                    );
                }
                if (task.items.some(({ outcome }) =>
                    outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING &&
                    outcome !== DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED
                )) {
                    throw error("Task contains an unsupported Order outcome", 409);
                }
                targetTaskItems = task.items.filter(
                    ({ outcome }) =>
                        outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING
                );
                if (targetTaskItems.length === 0) {
                    throw error("Task has no remaining Orders to complete", 409);
                }
                outcomes = targetTaskItems.map(({ orderId }) => ({
                    orderId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                }));
            } else if (task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY) {
                if (
                    requestedOutcomes !== undefined ||
                    !mongoose.Types.ObjectId.isValid(orderGroupId) ||
                    verificationCode !== undefined
                ) {
                    throw error(
                        "Submit only the OrderGroup ID for local delivery completion",
                        400
                    );
                }
                const groupOrders = await Order.find({
                    _id: { $in: task.items.map(({ orderId }) => orderId) },
                    orderGroupId,
                })
                    .select("_id")
                    .session(session)
                    .lean();
                targetTaskItems = selectTaskItemsForOrderGroup(
                    task.items,
                    groupOrders.map(({ _id }) => _id)
                );
                targetTaskItems = targetTaskItems.filter(
                    ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING
                );
                if (targetTaskItems.length === 0) {
                    throw error("OrderGroup is not part of this local delivery task", 400);
                }
                outcomes = targetTaskItems.map(({ orderId }) => ({
                    orderId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                }));
            } else if (task.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY) {
                if (
                    requestedOutcomes !== undefined ||
                    !mongoose.Types.ObjectId.isValid(orderGroupId) ||
                    !verificationCode
                ) {
                    throw error(
                        "Submit the OrderGroup ID and its six-digit verificationCode without items",
                        400
                    );
                }
                verificationOrderGroupId = orderGroupId;
                const groupOrders = await Order.find({
                    _id: { $in: task.items.map(({ orderId }) => orderId) },
                    orderGroupId: verificationOrderGroupId,
                })
                    .select("_id")
                    .session(session)
                    .lean();
                const groupOrderIds = new Set(
                    groupOrders.map(({ _id }) => _id.toString())
                );
                targetTaskItems = selectTaskItemsForOrderGroup(
                    task.items,
                    [...groupOrderIds]
                );
                if (targetTaskItems.length === 0) {
                    throw error("OrderGroup is not part of this final delivery task", 400);
                }
                outcomes = targetTaskItems.map(({ orderId }) => ({
                    orderId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                }));
            } else if (
                !Array.isArray(requestedOutcomes) ||
                requestedOutcomes.length === 0 ||
                verificationCode !== undefined ||
                orderGroupId !== undefined
            ) {
                throw error("Order outcomes are required for this task type", 400);
            }
            for (const result of outcomes) {
                const taskItem = taskItemsByOrderId.get(result.orderId.toString());
                if (!taskItem) {
                    throw error("Order is not included in this delivery task", 400);
                }
                if (taskItem.outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING) {
                    throw error("Order already has a terminal task outcome", 409);
                }
                if (result.outcome === DELIVERY_TASK_ITEM_OUTCOME.CANCELLED) {
                    throw error(
                        "Cancelling an Order after delivery work has started is not supported by the existing Order cancellation rules",
                        409
                    );
                }
            }

            const orderIds = [...new Set(outcomes.map(({ orderId }) => orderId.toString()))];
            const orders = await Order.find({ _id: { $in: orderIds } })
                .select("_id orderGroupId storeId status deliveryAddress deliveryPlan")
                .session(session)
                .lean();
            const ordersById = new Map(
                orders.map((order) => [order._id.toString(), order])
            );
            if (ordersById.size !== orderIds.length) {
                throw error("One or more task Orders were not found", 404);
            }
            if (task.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY) {
                await assertFinalDeliveryOrderGroups(
                    targetTaskItems.map((item) => ({
                        orderId: item.orderId,
                        orderGroupId: ordersById.get(item.orderId.toString()).orderGroupId,
                    })),
                    session,
                    task._id
                );
            }

            const legChanges = outcomes.map((result) => {
                const item = taskItemsByOrderId.get(result.orderId.toString());
                const order = ordersById.get(item.orderId.toString());
                const expectedOrderStatus =
                    task.type === DELIVERY_LEG_TYPE.COLLECTING
                        ? ORDER_STATUS.COLLECTING
                        : ORDER_STATUS.IN_DELIVERY;
                if (order.status !== expectedOrderStatus) {
                    throw error("Order is not eligible for task completion", 409);
                }
                const leg = order.deliveryPlan?.legs?.find(
                    (candidate) => candidate._id?.toString() === item.legId.toString()
                );
                if (!leg) throw error("Task delivery leg was not found in its Order", 404);
                if (leg.status !== DELIVERY_LEG_STATUS.IN_PROGRESS) {
                    throw error("Task delivery leg is not IN_PROGRESS", 409);
                }
                if (
                    task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY &&
                    !item.pickedUpAt
                ) {
                    throw error("Local delivery Order must be picked up before completion", 409);
                }
                assertLegMatchesTask(leg, order, task);
                return { ...item, order, leg, outcome: result.outcome };
            });

            if (requiresTaskVerification ||
                task.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY) {
                await verifyTaskCompletionCode(
                    task,
                    verificationCode,
                    verificationOrderGroupId
                );
            }

            const waitingGroups = new Map();
            const ordersToCheck = new Set();
            const orderGroupsToCheck = new Set();
            for (const item of legChanges) {
                await transitionOrderLeg({
                    orderId: item.orderId,
                    legId: item.legId,
                    expectedStatus: DELIVERY_LEG_STATUS.IN_PROGRESS,
                    nextStatus: DELIVERY_LEG_STATUS.COMPLETED,
                    session,
                });

                if (item.leg.type === DELIVERY_LEG_TYPE.COLLECTING) {
                    const orderUpdate = await Order.updateOne(
                        {
                            _id: item.orderId,
                            status: ORDER_STATUS.COLLECTING,
                        },
                        { $set: { status: ORDER_STATUS.COLLECTED } },
                        { session, runValidators: true }
                    );
                    if (orderUpdate.matchedCount !== 1) {
                        throw error("Order status changed before collection completed", 409);
                    }
                }

                const taskItem = taskItemsByOrderId.get(item.orderId.toString());
                const earningAmount = roundMoney(taskItem.driverEarning);
                if (earningAmount > 0) {
                    const idempotencyKey =
                        `delivery-task:${task._id.toString()}:order:${item.orderId.toString()}:driver-earning`;
                    const existingEarning = await Transaction.findOne({
                        userId: task.driverId,
                        type: TRANSACTION_TYPE.DRIVER_EARNING,
                        idempotencyKey,
                    }).session(session);
                    if (existingEarning) {
                        if (
                            roundMoney(existingEarning.amount) !== earningAmount ||
                            existingEarning.status !== TRANSACTION_STATUS.APPROVED
                        ) {
                            throw error("Existing task earning does not match the stored Order allocation", 409);
                        }
                    } else {
                        await createTransaction({
                            userId: task.driverId,
                            amount: earningAmount,
                            type: TRANSACTION_TYPE.DRIVER_EARNING,
                            status: TRANSACTION_STATUS.APPROVED,
                            referenceId: task._id.toString(),
                            idempotencyKey,
                        }, session);
                    }
                }

                const taskItemUpdate = await DeliveryTask.updateOne(
                    {
                        _id: task._id,
                        status: DELIVERY_TASK_STATUS.IN_PROGRESS,
                        driverId: actor._id,
                        items: {
                            $elemMatch: {
                                orderId: item.orderId,
                                legId: item.legId,
                                outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                            },
                        },
                    },
                    {
                        $set: {
                            "items.$.outcome": DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                        },
                    },
                    { session, runValidators: true }
                );
                if (taskItemUpdate.matchedCount !== 1) {
                    throw error("Order task outcome changed before completion", 409);
                }

                ordersToCheck.add(item.orderId.toString());
                orderGroupsToCheck.add(item.order.orderGroupId.toString());
                const waitingGroup = await markNextLegReady(
                    item.order,
                    item.leg,
                    session
                );
                if (waitingGroup) {
                    waitingGroups.set(
                        waitingGroup.orderGroupId,
                        waitingGroup.collectionRegionId
                    );
                }

                if (
                    isExternalDeliveryMode(item.order.deliveryPlan.mode) &&
                    item.leg.destination.kind === DELIVERY_LOCATION_KIND.HUB &&
                    item.leg.destination.regionId ===
                    getFinalDeliveryLeg(item.order)?.origin.regionId
                ) {
                    waitingGroups.set(
                        item.order.orderGroupId.toString(),
                        item.leg.destination.regionId
                    );
                }
            }

            for (const [orderGroupId, collectionRegionId] of waitingGroups) {
                await releaseReadyFinalLegs(
                    orderGroupId,
                    collectionRegionId,
                    session
                );
            }
            const newlyDeliveredOrders = [];
            for (const orderId of ordersToCheck) {
                const delivered = await markOrderDeliveredIfComplete(orderId, session);
                if (delivered) {
                    const order = ordersById.get(orderId);
                    orderGroupsToCheck.add(order.orderGroupId.toString());
                    newlyDeliveredOrders.push({
                        _id: order._id,
                        storeId: order.storeId,
                    });
                }
            }
            for (const orderGroupId of orderGroupsToCheck) {
                await syncOrderGroupStatus(orderGroupId, session);
            }
            if (newlyDeliveredOrders.length > 0) {
                await completeStoreEarnings({
                    orders: newlyDeliveredOrders,
                    session,
                });
            }

            const updatedTask = await findTaskOrThrow(task._id, session);
            if (updatedTask.items.every(
                ({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING
            )) {
                const taskUpdate = await DeliveryTask.updateOne(
                    {
                        _id: task._id,
                        status: DELIVERY_TASK_STATUS.IN_PROGRESS,
                        items: {
                            $not: {
                                $elemMatch: {
                                    outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                                },
                            },
                        },
                    },
                    {
                        $set: {
                            status: DELIVERY_TASK_STATUS.COMPLETED,
                            completedAt: new Date(),
                        },
                    },
                    { session, runValidators: true }
                );
                if (taskUpdate.matchedCount !== 1) {
                    throw error("Task could not be completed after all Orders were processed", 409);
                }
            }

            if (requiresTaskVerification &&
                updatedTask.items.some(
                    ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING
                )) {
                throw error("All Orders must be completed before the task can be closed", 409);
            }
            if (
                requiresTaskVerification ||
                task.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY
            ) {
                await markTaskCompletionCodeUsed(
                    task._id,
                    verificationOrderGroupId,
                    session
                );
            }

            completedTask = await findTaskOrThrow(task._id, session);
        });
        return completedTask;
    } finally {
        await session.endSession();
    }
}

async function cancelTasksForOrders({
    orderIds,
    cancelledOrderIds = [],
    orderGroupId,
    cancelRelatedTasks = true,
    allowInProgressCollecting = false,
    cancellationReason,
    session,
}) {
    const orderIdSet = new Set(orderIds.map((id) => id.toString()));
    const cancelledOrderIdSet = new Set(
        (cancelledOrderIds.length ? cancelledOrderIds : orderIds)
            .map((id) => id.toString())
    );
    const legacyInProgressTask = await DeliveryTask.collection.findOne(
        {
            orderIds: { $in: orderIds },
            status: DELIVERY_TASK_STATUS.IN_PROGRESS,
        },
        { session, projection: { _id: 1 } }
    );
    if (legacyInProgressTask) {
        throw error(
            "An Order cannot be cancelled while a related legacy delivery task is in progress",
            409
        );
    }

    const legacyCompletedTask = await DeliveryTask.collection.findOne(
        {
            orderIds: { $in: orderIds },
            status: DELIVERY_TASK_STATUS.COMPLETED,
        },
        { session, projection: { _id: 1 } }
    );
    if (legacyCompletedTask) {
        throw error(
            "An Order cannot be cancelled after legacy delivery work completed",
            409
        );
    }

    const relatedTasks = await DeliveryTask.find({
        "items.orderId": { $in: orderIds },
    }).session(session);

    const completedTaskItem = relatedTasks.some((task) =>
        task.items.some((item) =>
            orderIdSet.has(item.orderId.toString()) &&
            item.outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED
        )
    );
    if (completedTaskItem) {
        throw error("An Order cannot be cancelled after delivery work completed", 409);
    }

    if (relatedTasks.some((task) =>
        task.status === DELIVERY_TASK_STATUS.IN_PROGRESS &&
        (
            !allowInProgressCollecting ||
            task.type !== DELIVERY_LEG_TYPE.COLLECTING
        )
    )) {
        const allowedLocalTask = relatedTasks.some((task) =>
            task.status === DELIVERY_TASK_STATUS.IN_PROGRESS &&
            task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY &&
            task.items.some((item) =>
                orderIdSet.has(item.orderId.toString()) &&
                item.outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING &&
                !item.pickedUpAt
            )
        );
        if (!allowedLocalTask) {
            throw error("An Order cannot be cancelled while a related delivery task is in progress", 409);
        }
    }

    if (!cancelRelatedTasks) return [];

    for (const task of relatedTasks) {
        let changed = false;
        for (const item of task.items) {
            if (
                cancelledOrderIdSet.has(item.orderId.toString()) &&
                item.outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING
            ) {
                item.outcome = DELIVERY_TASK_ITEM_OUTCOME.CANCELLED;
                item.driverEarning = 0;
                changed = true;
            }
        }
        if (!changed) continue;

        if (
            task.items.every(
                ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.CANCELLED
            )
        ) {
            for (const item of task.items) item.driverEarning = 0;
            task.status = DELIVERY_TASK_STATUS.CANCELLED;
            task.driverEarning = 0;
            task.completedAt = null;
            task.cancelledAt = task.cancelledAt || new Date();
            task.cancellationReason = cancellationReason || "All task items were cancelled";
        } else if (
            task.status !== DELIVERY_TASK_STATUS.COMPLETED &&
            task.status !== DELIVERY_TASK_STATUS.CANCELLED &&
            task.items.every(({ outcome }) =>
                outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING
            )
        ) {
            task.status = DELIVERY_TASK_STATUS.COMPLETED;
            task.completedAt = task.completedAt || new Date();
        }
        task.driverEarning = roundMoney(
            task.items.reduce((sum, item) => sum + item.driverEarning, 0)
        );
        await task.save({ session });
    }

    return [];
}

module.exports = {
    createDeliveryTask,
    getDeliveryTasks,
    getDeliveryTask,
    startDeliveryTask,
    completeDeliveryTask,
    cancelDeliveryTask,
    cancelTasksForOrders,
    assertDriverCanCancelUnavailableItem,
    markDriverTaskOrderCancelled,
    confirmOrderPickup,
    refreshWaitAllForOrderGroup,
    syncOrderGroupStatus,
    getOrderGroupStatus,
    recalculateTaskDriverEarningsForOrderGroups,
    selectTaskItemsForOrderGroup,
    taskItems,
    getDriverItemCancellationState,
};
