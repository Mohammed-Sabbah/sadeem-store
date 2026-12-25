const { notifyTaskCancelled } = require("./notification.service");
const DeliveryTask = require("../models/delivery.model");
const Order = require("../models/order.model");
const OrderGroup = require("../models/OrderGroup.model");
const { GAZA_REGIONS } = require("../constants/gaza-regions");
const { getStagePercentagesByDeliveryType } = require("./deliveryEarningsConfig.service");
const { roundMoney } = require("../utils/wallet");
const { isExternalDeliveryMode } = require("./deliveryTask.plan");
const {
    DELIVERY_LEG_TYPE,
    DELIVERY_MODE,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_STATUS,
    ORDER_STATUS,
    STORE_TYPE,
} = require("../constants/enums");
const error = require("../utils/error");

function getExternalEarningsMode(order) {
    return order.deliveryPlan.legs.some(
        (leg) => leg.type === DELIVERY_LEG_TYPE.HUB_TRANSFER
    )
        ? DELIVERY_MODE.MIXED_EXTERNAL
        : DELIVERY_MODE.COLLECTING_FINAL;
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
            .select("_id orderGroupId storeType status deliveryPlan")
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
        const restaurantOrders = relevantOrders.filter(
            (order) => order.storeType === STORE_TYPE.RESTAURANT
        );
        if (restaurantOrders.length > 0) {
            if (restaurantOrders.length !== 1 ||
                relevantOrders.length !== 1) {
                throw error(
                    "A restaurant delivery task must contain exactly one Restaurant Order",
                    409
                );
            }
            const restaurantOrder = restaurantOrders[0];
            const directLeg = restaurantOrder.deliveryPlan?.legs?.find(
                (leg) => leg.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT
            );
            if (directLeg) {
                allocationByLeg.set(
                    allocationKey(restaurantOrder._id, directLeg._id),
                    Math.round(deliveryFeeCents * 70 / 100)
                );
            }
            continue;
        }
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
            const segments = new Map();
            for (const order of transferOrders) {
                const transferLegs = order.deliveryPlan.legs
                    .filter((leg) => leg.type === DELIVERY_LEG_TYPE.HUB_TRANSFER)
                    .sort((a, b) => a.sequence - b.sequence);
                for (const leg of transferLegs) {
                    const segmentKey =
                        `${leg.origin.regionId}->${leg.destination.regionId}`;
                    if (!segments.has(segmentKey)) {
                        segments.set(segmentKey, {
                            key: segmentKey,
                            legs: [],
                            orders: new Map(),
                        });
                    }
                    const segment = segments.get(segmentKey);
                    segment.legs.push({ order, leg });
                    segment.orders.set(order._id.toString(), order);
                }
            }

            const orderedSegments = [...segments.entries()]
                .sort(([left], [right]) => left.localeCompare(right))
                .map(([, segment]) => segment);
            const segmentPools = divideCentsEvenly(
                transferPool,
                orderedSegments.length
            );
            orderedSegments.forEach((segment, segmentIndex) => {
                const segmentOrders = [...segment.orders.values()]
                    .sort((a, b) => a._id.toString().localeCompare(
                        b._id.toString()
                    ));
                const orderPools = divideCentsEvenly(
                    segmentPools[segmentIndex],
                    segmentOrders.length
                );
                for (const order of segmentOrders) {
                    const orderLeg = segment.legs.find(
                        ({ order: candidate }) =>
                            candidate._id.toString() === order._id.toString()
                    );
                    if (!orderLeg) continue;
                    allocationByLeg.set(
                        allocationKey(order._id, orderLeg.leg._id),
                        orderPools[segmentOrders.indexOf(order)]
                    );
                }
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
                DELIVERY_TASK_STATUS.ASSIGNED,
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
            [
                DELIVERY_TASK_STATUS.PENDING,
                DELIVERY_TASK_STATUS.ASSIGNED,
            ].includes(task.status) &&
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
            if (task.status === DELIVERY_TASK_STATUS.CANCELLED) await notifyTaskCancelled(task, session);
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

module.exports = {
    allocationKey,
    calculateTaskDriverEarnings,
    recalculateTaskDriverEarningsForOrderGroups,
};
