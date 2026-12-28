const OrderGroup = require('../models/OrderGroup.model');
const { timingSummary, deliveryTimingBlock, scheduledPaymentBlock, deliveryWaitingSince } = require('../utils/orderTiming');
const DeliveryTask = require("../models/delivery.model");
const Order = require("../models/order.model");
const Hub = require("../models/Hub.model");
const Region = require("../models/Region");
const User = require("../models/User");
const {
    ROLE,
    STATUS,
    ORDER_STATUS,
    DELIVERY_LEG_TYPE,
    DELIVERY_LEG_STATUS,
    DELIVERY_TASK_STATUS,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_MODE,
} = require("../constants/enums");
const {
    serializeAdminTask,
    assertCompatibleLegs,
    createTaskLocation,
    isOrderEligibleForTaskType,
    VERIFICATION_CODES_SELECT,
} = require("./deliveryTask.service");
const { isWaitAllSatisfied } = require("./deliveryTask.orderProgression.service");
const error = require("../utils/error");

const HEBRON_TZ = "Asia/Hebron";
const DELAYED_MS = 2 * 60 * 60 * 1000;
const UNSTARTED_MS = 30 * 60 * 1000;

function getHebronDayStart(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: HEBRON_TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value;
    const dateStr = `${get("year")}-${get("month")}-${get("day")}`;
    const utcGuess = new Date(`${dateStr}T00:00:00.000Z`);
    const hebronHour = Number(
        new Intl.DateTimeFormat("en-US", {
            timeZone: HEBRON_TZ,
            hour: "2-digit",
            hour12: false,
        }).format(utcGuess)
    );
    const offsetHours = hebronHour >= 12 ? hebronHour - 24 : hebronHour;
    return new Date(utcGuess.getTime() - offsetHours * 60 * 60 * 1000);
}

function getOrderLegRegion(leg) {
    return leg?.origin?.regionId || leg?.destination?.regionId || null;
}

function matchesHubFilter(taskOrOrder, hubRegionId) {
    if (!hubRegionId) return true;
    const locs = [
        ...(taskOrOrder.origins || []),
        ...(taskOrOrder.destinations || []),
        ...(taskOrOrder.items || []).flatMap((i) => [i.origin, i.destination]),
        taskOrOrder.origin,
        taskOrOrder.destination,
    ].filter(Boolean);
    return locs.some((loc) => loc.regionId === hubRegionId);
}

function mapCompatibilityErrorToArabic(msg = "") {
    if (msg.includes("type")) return "نوع مهمة مختلف";
    if (msg.includes("origin")) return "نقطة انطلاق مختلفة";
    if (msg.includes("destination")) return "وجهة مختلفة";
    if (msg.includes("OrderGroup")) return "يجب أن تكون من نفس المجموعة";
    return "غير متوافق مع الاختيار";
}

async function getDeliveryBoard({
    hubRegionId = "",
    type = "",
    search = "",
    attention = "",
    selectedOrderIds = [],
    actor,
}) {
    if (!actor || actor.role !== ROLE.ADMIN) {
        throw error("Forbidden", 403);
    }

    const now = new Date();
    const todayStart = getHebronDayStart(now);
    const activeStatuses = [
        DELIVERY_TASK_STATUS.PENDING,
        DELIVERY_TASK_STATUS.ASSIGNED,
        DELIVERY_TASK_STATUS.IN_PROGRESS,
    ];

    const [hubs, regions, orders, rawTasks, drivers] = await Promise.all([
        Hub.find({ isActive: true }).select("name address").lean(),
        Region.find({}).select("id name cities").lean(),
        Order.find({
            status: {
                $in: [
                    ORDER_STATUS.PENDING,
                    ORDER_STATUS.PREPARING,
                    ORDER_STATUS.READY,
                    ORDER_STATUS.COLLECTING,
                    ORDER_STATUS.COLLECTED,
                    ORDER_STATUS.IN_DELIVERY,
                ],
            },
        })
            .select(
                "orderNumber orderGroupId storeId storeType userId status paymentStatus subtotal items deliveryPhone deliveryAddress deliveryPlan createdAt updatedAt"
            )
            .populate("storeId", "name address")
            .populate("userId", "name phoneNumber")
            .lean(),
        DeliveryTask.find({
            $or: [
                { status: { $in: [...activeStatuses, DELIVERY_TASK_STATUS.FAILED] } },
                { status: DELIVERY_TASK_STATUS.COMPLETED, completedAt: { $gte: todayStart } },
            ],
        })
            .select(VERIFICATION_CODES_SELECT)
            .populate("driverId", "name phoneNumber")
            .sort({ createdAt: -1 })
            .lean(),
        User.find({ role: ROLE.DRIVER, status: STATUS.ACTIVE, isDeleted: { $ne: true } })
            .select("name phoneNumber")
            .lean(),
    ]);

    const regionNameById = new Map();
    const cityNameById = new Map();
    for (const region of regions) {
        if (region.id && region.name) {
            regionNameById.set(region.id, region.name);
        }
        for (const city of region.cities || []) {
            if (city.id && city.name) {
                cityNameById.set(city.id, city.name);
            }
        }
    }

    const resolveRegionName = (regionId) => regionNameById.get(regionId) || regionId || "";
    const resolveCityName = (cityId, regionId) =>
        cityNameById.get(cityId) || regionNameById.get(regionId) || cityId || "";

    // Include orders from completed/failed tasks outside the open-order query.
    const openIds = new Set(orders.map(o => String(o._id)));
    const missingIds = rawTasks.flatMap(t => (t.items || []).map(i => i.orderId)).filter(id => !openIds.has(String(id)));
    const taskOrders = missingIds.length
        ? await Order.find({ _id: { $in: missingIds } }).select('orderNumber orderGroupId').lean()
        : [];
    const allOrders = orders.concat(taskOrders);
    const groups = await OrderGroup.find({ _id: { $in: allOrders.map(o => o.orderGroupId) } })
        .select('orderTiming scheduledAt status paymentStatus').lean();
    const groupMap = new Map(groups.map(g => [String(g._id), g]));
    const getGroup = ord => groupMap.get(String(ord?.orderGroupId));
    const blocked = ord => {
        const group = getGroup(ord);
        const block = scheduledPaymentBlock(group, ord) || deliveryTimingBlock(group, now);
        return block?.code === 'SCHEDULED_ORDER_NOT_DUE'
            ? 'يمكن إنشاء مهمة التوصيل ابتداءً من الموعد المحدد للطلب'
            : block?.message || null;
    };
    const orderById = new Map(allOrders.map((o) => [o._id.toString(), o]));
    const activeOrderIdsInTasks = new Set();
    const activeTaskCountByDriver = new Map();
    const incomingTransferByOrderId = new Map();

    for (const task of rawTasks) {
        if (activeStatuses.includes(task.status)) {
            for (const item of task.items || []) {
                if (item.orderId && item.outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING) {
                    activeOrderIdsInTasks.add(item.orderId.toString());
                }
            }
            if (task.driverId?._id) {
                const dId = task.driverId._id.toString();
                activeTaskCountByDriver.set(dId, (activeTaskCountByDriver.get(dId) || 0) + 1);
            }
            if (task.type === DELIVERY_LEG_TYPE.HUB_TRANSFER && task.status === DELIVERY_TASK_STATUS.IN_PROGRESS) {
                for (const item of task.items || []) {
                    if (item.orderId) {
                        const fromRegionId = item.origin?.regionId || task.origins?.[0]?.regionId || null;
                        const toRegionId = item.destination?.regionId || task.destinations?.[0]?.regionId || null;
                        incomingTransferByOrderId.set(item.orderId.toString(), {
                            fromRegionId,
                            fromRegionName: resolveRegionName(fromRegionId),
                            toRegionId,
                            toRegionName: resolveRegionName(toRegionId),
                            driverName: task.driverId?.name || "مندوب",
                        });
                    }
                }
            }
        }
    }

    // Group orders by orderGroupId for WAIT_ALL & missingStores calculation
    const ordersByGroupId = new Map();
    for (const o of orders) {
        const gid = o.orderGroupId?.toString();
        if (!gid) continue;
        if (!ordersByGroupId.has(gid)) ordersByGroupId.set(gid, []);
        ordersByGroupId.get(gid).push(o);
    }

    // Build selected legs for compatibility check
    const toRawOrder = (ord) => ({ ...ord, storeId: ord.storeId?._id || ord.storeId });
    const selectedLegEntries = [];
    for (const selId of selectedOrderIds) {
        const ord = orderById.get(String(selId));
        if (!ord || blocked(ord)) continue;
        const readyLeg = ord.deliveryPlan?.legs?.find((l) => l.status === DELIVERY_LEG_STATUS.READY);
        if (!readyLeg) continue;
        if (!isOrderEligibleForTaskType(ord.status, readyLeg.type)) continue;
        try {
            const rawOrd = toRawOrder(ord);
            selectedLegEntries.push({
                orderId: ord._id,
                legId: readyLeg._id,
                order: rawOrd,
                type: readyLeg.type,
                origin: createTaskLocation(readyLeg.origin, rawOrd),
                destination: createTaskLocation(readyLeg.destination, rawOrd),
                orderGroupId: ord.orderGroupId,
                deliveryMode: ord.deliveryPlan.mode,
            });
        } catch {
            // Ignore orders with invalid legacy location when building selection context
        }
    }

    const readyOrdersAll = [];
    for (const ord of orders) {
        if (activeOrderIdsInTasks.has(ord._id.toString())) continue;
        const readyLeg = ord.deliveryPlan?.legs?.find((l) => l.status === DELIVERY_LEG_STATUS.READY);
        if (!readyLeg) continue;
        if (!isOrderEligibleForTaskType(ord.status, readyLeg.type)) continue;
        if (hubRegionId && getOrderLegRegion(readyLeg) !== hubRegionId && readyLeg.destination?.regionId !== hubRegionId) {
            continue;
        }
        if (type && readyLeg.type !== type) continue;

        const groupOrders = ordersByGroupId.get(ord.orderGroupId?.toString()) || [ord];
        const activeGroupOrders = groupOrders.filter((g) => g.status !== ORDER_STATUS.CANCELLED);
        const hasCancelledOrder = groupOrders.some((g) => g.status === ORDER_STATUS.CANCELLED);

        let blockedReason = blocked(ord);
        let canSelect = !blockedReason;
        const missingStores = [];

        if (
            readyLeg.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY &&
            [DELIVERY_MODE.MIXED_EXTERNAL, DELIVERY_MODE.COLLECTING_FINAL].includes(ord.deliveryPlan?.mode)
        ) {
            const finalRegion = readyLeg.origin?.regionId;
            const waitSatisfied = await isWaitAllSatisfied(ord.orderGroupId, finalRegion);
            if (!waitSatisfied) {
                canSelect = false;
                for (const sibling of activeGroupOrders) {
                    const sibFinal = sibling.deliveryPlan?.legs?.find((l) => l.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY);
                    if (!sibFinal || sibFinal.status !== DELIVERY_LEG_STATUS.READY) {
                        missingStores.push(sibling.storeId?.name || "متجر آخر");
                    }
                }
                blockedReason = missingStores.length
                    ? `بانتظار وصول طلب: ${missingStores.join("، ")}`
                    : "لا يمكن الإسناد قبل وصول كل طلبات المجموعة";
            }
        }

        let isCompatible = true;
        let incompatibleReason = null;
        if (selectedLegEntries.length > 0 && !selectedOrderIds.includes(ord._id.toString())) {
            try {
                const rawOrd = toRawOrder(ord);
                const candidate = {
                    orderId: ord._id,
                    legId: readyLeg._id,
                    order: rawOrd,
                    type: readyLeg.type,
                    origin: createTaskLocation(readyLeg.origin, rawOrd),
                    destination: createTaskLocation(readyLeg.destination, rawOrd),
                    orderGroupId: ord.orderGroupId,
                    deliveryMode: ord.deliveryPlan.mode,
                };
                assertCompatibleLegs([...selectedLegEntries, candidate]);
            } catch (err) {
                isCompatible = false;
                incompatibleReason = mapCompatibilityErrorToArabic(err.message);
            }
        }

        const originRegionId = readyLeg.origin?.regionId || ord.storeId?.address?.region || "";
        const destinationRegionId = ord.deliveryAddress?.region || readyLeg.destination?.regionId || "";
        const destinationCityId = ord.deliveryAddress?.city || "";
        const requiresFullGroup =
            [DELIVERY_LEG_TYPE.LOCAL_DELIVERY, DELIVERY_LEG_TYPE.FINAL_DELIVERY].includes(readyLeg.type) &&
            activeGroupOrders.length > 1;
        const groupOrderIds = requiresFullGroup
            ? activeGroupOrders
                .filter((g) => !activeOrderIdsInTasks.has(g._id.toString()))
                .map((g) => g._id.toString())
            : [ord._id.toString()];

        readyOrdersAll.push({
            orderId: ord._id.toString(),
            orderNumber: ord.orderNumber || `#${ord._id.toString().slice(-5)}`,
            orderGroupId: ord.orderGroupId?.toString() || "",
            orderStatus: ord.status,
            storeType: ord.storeType || "general",
            deliveryMode: ord.deliveryPlan?.mode || "",
            legType: readyLeg.type,
            storeName: ord.storeId?.name || "متجر",
            customerName: ord.userId?.name || "زبون",
            customerPhone: ord.deliveryPhone || ord.userId?.phoneNumber || "",
            subtotal: Number(ord.subtotal || 0),
            itemsCount: Array.isArray(ord.items) ? ord.items.length : 0,
            originRegionId,
            originRegionName: resolveRegionName(originRegionId),
            destinationRegionId,
            destinationRegionName: resolveRegionName(destinationRegionId),
            destinationCity: resolveCityName(destinationCityId, destinationRegionId),
            detailedAddress: ord.deliveryAddress?.detailedAddress || "",
            ...timingSummary(getGroup(ord)),
            waitingSince: deliveryWaitingSince(ord, getGroup(ord)),
            requiresFullGroup,
            groupOrderIds,
            groupProgress: {
                readyCount: activeGroupOrders.length - missingStores.length,
                totalCount: activeGroupOrders.length,
                missingStores,
                hasCancelledOrder,
            },
            incomingTransfer: incomingTransferByOrderId.get(ord._id.toString()) || null,
            canSelect,
            blockedReason,
            isCompatible,
            incompatibleReason,
        });
    }

    const enrichBoardTask = (rawTask) => {
        const serialized = serializeAdminTask(rawTask);
        const items = (serialized.items || []).map((item) => {
            const ord = orderById.get(item.orderId?.toString());
            const regionId = ord?.deliveryAddress?.region || item.destination?.regionId || "";
            const cityId = ord?.deliveryAddress?.city || "";
            return {
                orderId: item.orderId?.toString(),
                ...timingSummary(getGroup(ord)),
                orderGroupId: ord?.orderGroupId?.toString() || "",
                orderNumber: ord?.orderNumber || `#${String(item.orderId).slice(-5)}`,
                storeName: ord?.storeId?.name || "متجر",
                customerName: ord?.userId?.name || "زبون",
                customerPhone: ord?.deliveryPhone || ord?.userId?.phoneNumber || "",
                subtotal: Number(ord?.subtotal || 0),
                cityName: resolveCityName(cityId, regionId),
                regionName: resolveRegionName(regionId),
                address: ord?.deliveryAddress?.detailedAddress || "",
                outcome: item.outcome,
                pickedUpAt: item.pickedUpAt || null,
                failureReason: item.failureReason || null,
                failureNote: item.failureNote || null,
                driverEarning: item.driverEarning || 0,
            };
        });
        const completedItemsCount = items.filter((i) => i.outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED).length;
        const canAssign = [DELIVERY_TASK_STATUS.PENDING, DELIVERY_TASK_STATUS.ASSIGNED].includes(serialized.status) && !serialized.startedAt;
        const canCancel =
            activeStatuses.includes(serialized.status) &&
            items.every((i) => i.outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING) &&
            !(
                serialized.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY &&
                items.some((i) => Boolean(i.pickedUpAt))
            );
        const originRegionId = serialized.origins?.[0]?.regionId || "";
        const destinationRegionId = serialized.destinations?.[0]?.regionId || "";

        return {
            ...serialized,
            _id: serialized._id?.toString() || String(serialized._id),
            originRegionId,
            originRegionName: resolveRegionName(originRegionId),
            destinationRegionId,
            destinationRegionName: resolveRegionName(destinationRegionId),
            driver: rawTask.driverId ? {
                _id: rawTask.driverId._id?.toString() || String(rawTask.driverId),
                name: rawTask.driverId.name || "مندوب",
                phoneNumber: rawTask.driverId.phoneNumber || "",
            } : null,
            items,
            completedItemsCount,
            totalItemsCount: items.length,
            canAssign,
            canCancel,
        };
    };

    const allTasks = rawTasks
        .filter((t) => matchesHubFilter(t, hubRegionId) && (!type || t.type === type))
        .map(enrichBoardTask);

    const searchLower = search.trim().toLowerCase();
    const matchesSearchTask = (t) => {
        if (!searchLower) return true;
        return (
            String(t._id || "").toLowerCase().includes(searchLower) ||
            (t.driver?.name || "").toLowerCase().includes(searchLower) ||
            (t.originRegionName || "").toLowerCase().includes(searchLower) ||
            (t.destinationRegionName || "").toLowerCase().includes(searchLower) ||
            t.items.some(
                (i) =>
                    String(i.orderNumber || "").toLowerCase().includes(searchLower) ||
                    String(i.storeName || "").toLowerCase().includes(searchLower) ||
                    String(i.customerName || "").toLowerCase().includes(searchLower)
            )
        );
    };
    const matchesSearchOrder = (o) => {
        if (!searchLower) return true;
        return (
            o.orderNumber.toLowerCase().includes(searchLower) ||
            o.storeName.toLowerCase().includes(searchLower) ||
            o.customerName.toLowerCase().includes(searchLower) ||
            (o.destinationCity || "").toLowerCase().includes(searchLower)
        );
    };

    const pendingTasksAll = allTasks.filter((t) => [DELIVERY_TASK_STATUS.PENDING, DELIVERY_TASK_STATUS.ASSIGNED].includes(t.status));
    const inProgressTasksAll = allTasks.filter((t) => t.status === DELIVERY_TASK_STATUS.IN_PROGRESS);
    const failedTasks = allTasks.filter((t) => t.status === DELIVERY_TASK_STATUS.FAILED).filter(matchesSearchTask);
    const completedTodayTasks = allTasks.filter((t) => t.status === DELIVERY_TASK_STATUS.COMPLETED).filter(matchesSearchTask);

    const attentionCounts = {
        failed: failedTasks.length,
        delayed: inProgressTasksAll.filter((t) => t.startedAt && now.getTime() - new Date(t.startedAt).getTime() > DELAYED_MS).length,
        unstarted: pendingTasksAll.filter((t) => t.status === DELIVERY_TASK_STATUS.ASSIGNED && t.assignedAt && now.getTime() - new Date(t.assignedAt).getTime() > UNSTARTED_MS).length,
        incompleteGroup: readyOrdersAll.filter((o) => !o.canSelect && o.legType === DELIVERY_LEG_TYPE.FINAL_DELIVERY).length,
    };

    const readyOrders = readyOrdersAll
        .filter(matchesSearchOrder)
        .filter((o) => !attention || (attention === "incomplete_group" && !o.canSelect && o.legType === DELIVERY_LEG_TYPE.FINAL_DELIVERY));

    const pendingTasks = pendingTasksAll
        .filter(matchesSearchTask)
        .filter((t) => !attention || (attention === "unstarted" && t.status === DELIVERY_TASK_STATUS.ASSIGNED && t.assignedAt && now.getTime() - new Date(t.assignedAt).getTime() > UNSTARTED_MS));

    const inProgressTasks = inProgressTasksAll
        .filter(matchesSearchTask)
        .filter((t) => !attention || (attention === "delayed" && t.startedAt && now.getTime() - new Date(t.startedAt).getTime() > DELAYED_MS));

    const inTransitHubTransfers = inProgressTasksAll
        .filter((t) => t.type === DELIVERY_LEG_TYPE.HUB_TRANSFER)
        .map((t) => {
            const fromRegionId = t.origins?.[0]?.regionId || "";
            const toRegionId = t.destinations?.[0]?.regionId || "";
            return {
                taskId: t._id,
                fromRegionId,
                fromRegionName: resolveRegionName(fromRegionId),
                toRegionId,
                toRegionName: resolveRegionName(toRegionId),
                driverName: t.driver?.name || "مندوب",
                ordersCount: t.totalItemsCount,
                startedAt: t.startedAt,
            };
        });

    const arrivedCount = orders.filter((o) =>
        o.deliveryPlan?.legs?.some(
            (l) =>
                l.type === DELIVERY_LEG_TYPE.HUB_TRANSFER &&
                l.status === DELIVERY_LEG_STATUS.COMPLETED &&
                (!hubRegionId || l.destination?.regionId === hubRegionId)
        ) &&
        o.deliveryPlan?.legs?.some(
            (l) => l.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY && l.status !== DELIVERY_LEG_STATUS.COMPLETED
        )
    ).length;

    return {
        generatedAt: now.toISOString(),
        timezone: HEBRON_TZ,
        hubs: hubs.map((h) => ({
            _id: h._id.toString(),
            name: h.name,
            regionId: h.address?.region || "",
            regionName: resolveRegionName(h.address?.region),
            cityName: resolveCityName(h.address?.city, h.address?.region),
            detailedAddress: h.address?.detailedAddress || "",
        })),
        attentionCounts,
        wayToHub: {
            inTransit: inTransitHubTransfers,
            arrivedCount,
            readyCount: readyOrdersAll.filter((o) => o.canSelect).length,
        },
        readyOrders,
        pendingTasks,
        inProgressTasks,
        failedTasks,
        completedTodayTasks,
        drivers: drivers
            .map((d) => {
                const count = activeTaskCountByDriver.get(d._id.toString()) || 0;
                return {
                    _id: d._id.toString(),
                    name: d.name,
                    phoneNumber: d.phoneNumber,
                    activeTasksCount: count,
                    isAvailable: count === 0,
                };
            })
            .sort((a, b) => a.activeTasksCount - b.activeTasksCount),
    };
}

module.exports = { getDeliveryBoard, getHebronDayStart, HEBRON_TZ };
