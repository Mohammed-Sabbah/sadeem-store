const mongoose = require("mongoose");
const DeliveryTask = require("../models/delivery.model");
const OrderGroup = require("../models/OrderGroup.model");
const Hub = require("../models/Hub.model");
const Region = require("../models/Region");
const Order = require("../models/order.model");
const Store = require("../models/Store");
const User = require("../models/User");
const Transaction = require("../models/Transaction.model");
const { createNotification, notifyAdmins, notifyCustomer, notifyTaskCancelled } = require("./notification.service");
const { roundMoney } = require("../utils/wallet");
const { withMongoTransaction } = require("../config/db");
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
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_STATUS,
    ORDER_GROUP_STATUS,
    ORDER_STATUS,
    PAYMENT_STATUS,
    ROLE,
    STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    STORE_TYPE,
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
} = require("../constants/enums");
const { deliveryTimingBlock, timingSummary, scheduledPaymentBlock } = require('../utils/orderTiming');
const error = require("../utils/error");
const {
    isExternalDeliveryMode,
    copyAddressSnapshot,
    createTaskLocation,
    validateLegTypeAndLocations,
    assertOrderDeliveryPlan,
    assertLegPrerequisites,
    locationKey,
    assertCompatibleLegs,
    getFinalDeliveryLeg,
    assertLegMatchesTask,
} = require("./deliveryTask.plan");
const {
    allocationKey,
    calculateTaskDriverEarnings,
    recalculateTaskDriverEarningsForOrderGroups,
} = require("./deliveryTask.earnings.service");
const {
    getOrderGroupStatus,
    isWaitAllSatisfied,
    assertTaskItemsCoverActiveOrders,
    assertFinalDeliveryOrderGroups,
    releaseReadyFinalLegs,
    refreshWaitAllForOrderGroup,
    transitionOrderLeg,
    markNextLegReady,
    markOrderDeliveredIfComplete,
    syncOrderGroupStatus,
    recordDeliveryPlatformCommissionIfDelivered,
} = require("./deliveryTask.orderProgression.service");

const VERIFICATION_CODES_SELECT = [
    "+verificationCodes",
    "+verificationCodes.codeHash",
    "+verificationCodes.encryptedCode",
    "+verificationCodes.encryptionIv",
    "+verificationCodes.encryptionTag",
    "+verificationCodes.usedAt",
].join(" ");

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
        [
            DELIVERY_TASK_STATUS.PENDING,
            DELIVERY_TASK_STATUS.ASSIGNED,
        ].includes(task.status) &&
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
        case DELIVERY_LEG_TYPE.RESTAURANT_DIRECT:
            return {
                expected: [ORDER_STATUS.READY],
                next: ORDER_STATUS.IN_DELIVERY,
            };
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
            status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.DELIVERED] },
        })
            .select("_id")
            .session(session)
            .lean();
        assertTaskItemsCoverActiveOrders(
            groupOrders,
            groupTaskItems,
            "A local delivery task must include every active Order in its OrderGroup"
        );
    }
}

async function assertNoActiveDeliveryTask(taskLegs, session) {
    const existingTask = await DeliveryTask.findOne({
        type: taskLegs[0].type,
        status: {
            $in: [
                DELIVERY_TASK_STATUS.PENDING,
                DELIVERY_TASK_STATUS.ASSIGNED,
                DELIVERY_TASK_STATUS.IN_PROGRESS,
            ],
        },
        items: {
            $elemMatch: {
                orderId: { $in: taskLegs.map(({ orderId }) => orderId) },
                outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
            },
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

async function loadDeliveryGroups(orders, session) {
    const groupIds = [...new Set(orders.map(order => String(order.orderGroupId)))];
    const groups = await OrderGroup.find({ _id: { $in: groupIds } })
        .select('orderTiming scheduledAt deliveryFee status paymentStatus +pendingRestaurantDispatch')
        .session(session).lean();
    if (groups.length !== groupIds.length) throw error('OrderGroup was not found', 404);
    const byId = new Map(groups.map(group => [String(group._id), group]));
    for (const order of orders) {
        const block = scheduledPaymentBlock(byId.get(String(order.orderGroupId)), order);
        if (block) throw block;
    }
    return groups;
}

// Serialize manual, bulk, retry and automatic creation against each other and cancellation.
// A transaction retry will see the winning task through the existing active-task check.
async function claimScheduledDispatch(groups, session) {
    const ids = groups.filter(group => group.orderTiming === 'scheduled').map(group => group._id);
    if (ids.length) {
        await OrderGroup.updateMany({ _id: { $in: ids } },
            { $inc: { __v: 1 }, $unset: { pendingRestaurantDispatch: 1 } },
            { session, timestamps: false });
    }
}

async function dispatchDueRestaurantOrders({ limit = 100 } = {}) {
    const due = await OrderGroup.find({
        pendingRestaurantDispatch: true, orderTiming: 'scheduled',
        scheduledAt: { $lte: new Date() }, status: ORDER_GROUP_STATUS.READY,
        paymentStatus: PAYMENT_STATUS.PAID,
    }).sort({ scheduledAt: 1 }).limit(limit).select('orders').lean();
    for (const group of due) {
        try {
            await withMongoTransaction(async session => {
                const order = await Order.findOne({ _id: group.orders[0], orderGroupId: group._id,
                    status: ORDER_STATUS.READY }).select('storeId').session(session).lean();
                if (order) await createRestaurantDeliveryTaskForReadyOrder({
                    orderId: order._id, storeId: order.storeId, session, deferredOnly: true,
                });
            });
        } catch (err) {
            console.error('Scheduled restaurant delivery failed', group._id, err.message);
        }
    }
}

async function createRestaurantDeliveryTaskForReadyOrder({
    orderId,
    storeId,
    session,
    deferredOnly = false,
}) {
    const order = await Order.findOne({
        _id: orderId,
        storeId,
        paymentStatus: PAYMENT_STATUS.PAID,
        storeType: "restaurant",
        status: ORDER_STATUS.READY,
    })
        .select("_id orderGroupId storeId status paymentStatus deliveryAddress deliveryPlan")
        .session(session);
    if (!order) {
        throw error("Restaurant Order is not READY and eligible for delivery", 409);
    }

    const [orderGroup] = await loadDeliveryGroups([order], session);
    if (deferredOnly && !orderGroup.pendingRestaurantDispatch) return null;
    const block = deliveryTimingBlock(orderGroup);
    if (block?.code === 'SCHEDULED_ORDER_NOT_DUE') {
        await OrderGroup.updateOne({ _id: orderGroup._id },
            { $set: { pendingRestaurantDispatch: true } }, { session, timestamps: false });
        return null;
    }
    if (block) throw block;

    const existingTask = await DeliveryTask.findOne({
        "items.orderId": order._id,
        status: {
            $in: [
                DELIVERY_TASK_STATUS.PENDING,
                DELIVERY_TASK_STATUS.ASSIGNED,
                DELIVERY_TASK_STATUS.IN_PROGRESS,
            ],
        },
    }).session(session).select("_id").lean();
    if (existingTask) return existingTask;
    await claimScheduledDispatch([orderGroup], session);

    assertOrderDeliveryPlan(order);
    const readyLeg = order.deliveryPlan.legs.find(
        (leg) =>
            leg.status === DELIVERY_LEG_STATUS.READY &&
            leg.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT
    );
    if (!readyLeg) {
        throw error("Restaurant Order has no READY direct delivery leg", 409);
    }

    const origin = createTaskLocation(readyLeg.origin, order);
    const destination = createTaskLocation(readyLeg.destination, order);
    validateLegTypeAndLocations(
        readyLeg.type,
        origin,
        destination,
        order.deliveryPlan.routeRegionIds
    );
    const leg = {
        orderId: order._id,
        legId: readyLeg._id,
        order,
        type: readyLeg.type,
        origin,
        destination,
        orderGroupId: order.orderGroupId,
        deliveryMode: order.deliveryPlan.mode,
    };
    await resolveTaskLocations([leg], session);

    const driverEarning = roundMoney(roundMoney(orderGroup.deliveryFee) * 70 / 100);

    const verificationTaskId = new mongoose.Types.ObjectId();
    const code = generateVerificationCode();
    const protectedCode = protectVerificationCode(
        code,
        verificationCodeContext(verificationTaskId, order.orderGroupId)
    );
    const store = await Store.findOne({
        _id: storeId,
        storeType: "restaurant",
        isDeleted: false,
    }).select("ownerId").session(session).lean();
    if (!store) throw error("Restaurant store was not found", 404);

    const [task] = await DeliveryTask.create([{
        _id: verificationTaskId,
        type: DELIVERY_LEG_TYPE.RESTAURANT_DIRECT,
        origin,
        destination,
        origins: [origin],
        destinations: [destination],
        items: [{
            orderId: order._id,
            legId: readyLeg._id,
            origin,
            destination,
            driverEarning,
        }],
        verificationCodes: [{
            orderGroupId: order.orderGroupId,
            ...protectedCode,
            usedAt: null,
        }],
        driverEarning,
        driverId: null,
        status: DELIVERY_TASK_STATUS.PENDING,
        assignedAt: null,
        createdBy: store.ownerId,
    }], { session });

    return { task, verificationCode: code };
}

async function createDeliveryTask({ orderIds, driverId = null, authenticatedUser }) {
    requireAdmin(authenticatedUser);
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
        throw error("At least one Order ID is required", 400);
    }
    if (driverId && !mongoose.Types.ObjectId.isValid(driverId)) {
        throw error("A valid Driver ID is required", 400);
    }
    if (orderIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        throw error("Every Order ID must be a valid Mongo ID", 400);
    }
    const normalizedOrderIds = orderIds.map((id) => id.toString().toLowerCase());
    if (new Set(normalizedOrderIds).size !== normalizedOrderIds.length) {
        throw error("Duplicate Order IDs are not allowed", 400);
    }
    return withMongoTransaction(async (session) => {
        let createdTask;
        let rawVerificationCodes = [];
        rawVerificationCodes = [];
        const orders = await Order.find({ _id: { $in: normalizedOrderIds } })
            .select("_id orderGroupId storeId status paymentStatus deliveryAddress deliveryPlan")
            .session(session)
            .lean();
        const ordersById = new Map(
            orders.map((order) => [order._id.toString(), order])
        );
        if (ordersById.size !== normalizedOrderIds.length) {
            throw error("One or more Orders were not found", 404);
        }

        const groups = await loadDeliveryGroups(orders, session);
        for (const group of groups) {
            const block = deliveryTimingBlock(group);
            if (block) throw block;
        }
        const taskLegs = normalizedOrderIds.map((orderId) => {
            const order = ordersById.get(orderId);
            if (order.paymentStatus && order.paymentStatus !== PAYMENT_STATUS.PAID) {
                throw error("Order payment has not been settled yet", 409);
            }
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
        await claimScheduledDispatch(groups, session);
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
        } else if ([
            DELIVERY_LEG_TYPE.FINAL_DELIVERY,
            DELIVERY_LEG_TYPE.RESTAURANT_DIRECT,
        ].includes(taskLegs[0].type)) {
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
        if (driverId) {
            await assertEligibleDriver(driverId, session);
        }
        const assignmentEventId = driverId ? new mongoose.Types.ObjectId() : null;
        const assignedAt = driverId ? new Date() : null;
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
                status: driverId
                    ? DELIVERY_TASK_STATUS.ASSIGNED
                    : DELIVERY_TASK_STATUS.PENDING,
                driverId: driverId || null,
                assignedAt,
                ...(assignmentEventId ? { assignmentEventId } : {}),
                createdBy: authenticatedUser._id,
            }],
            { session }
        );
        if (driverId && assignmentEventId) {
            await createNotification({
                recipientId: driverId,
                recipientRole: ROLE.DRIVER,
                type: NOTIFICATION_TYPE.DELIVERY_TASK_ASSIGNED,
                reference: {
                    model: NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK,
                    id: task._id,
                },
                eventKey: `DELIVERY_TASK_ASSIGNED:${assignmentEventId.toString()}`,
                session,
            });
        }
        createdTask = task;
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
    });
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

    return withMongoTransaction(async (session) => {
        let startedTask;
        const task = await findTaskOrThrow(taskId, session);
        assertTaskActor(task, actor);
        if (
            ![
                DELIVERY_TASK_STATUS.ASSIGNED,
                DELIVERY_TASK_STATUS.PENDING,
            ].includes(task.status) ||
            task.startedAt
        ) {
            throw error("Only an assigned or pending-assigned task can be started", 409);
        }
        if (
            task.status === DELIVERY_TASK_STATUS.PENDING &&
            (!task.driverId || !task.assignedAt)
        ) {
            throw error("A task must be assigned before it can be started", 409);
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
            .select("_id userId orderGroupId")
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
                status: task.status,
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
        // Transfers between hubs also use IN_DELIVERY. Only the customer leg is actionable.
        if ([DELIVERY_LEG_TYPE.LOCAL_DELIVERY, DELIVERY_LEG_TYPE.RESTAURANT_DIRECT,
            DELIVERY_LEG_TYPE.FINAL_DELIVERY].includes(task.type)) {
            for (const order of taskOrders) {
                await notifyCustomer(NOTIFICATION_TYPE.ORDER_OUT_FOR_DELIVERY, order, session);
            }
        }
        startedTask = await findTaskOrThrow(task._id, session);
        return startedTask;
    });
}

async function cancelDeliveryTask({ taskId, actor }) {
    requireAdmin(actor);

    return withMongoTransaction(async (session) => {
        let cancelledTask;
        const task = await findTaskOrThrow(taskId, session);
        if (
            task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY &&
            task.items.some(({ pickedUpAt }) => Boolean(pickedUpAt))
        ) {
            throw error(
                "Order items cannot be cancelled after the driver confirms pickup",
                409
            );
        }
        if (
            ![
                DELIVERY_TASK_STATUS.PENDING,
                DELIVERY_TASK_STATUS.ASSIGNED,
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
        await notifyTaskCancelled(task, session);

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
                    if (task.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT) {
                        order.status = ORDER_STATUS.READY;
                    } else {
                        order.status = [
                            DELIVERY_LEG_TYPE.COLLECTING,
                            DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
                        ].includes(task.type)
                            ? ORDER_STATUS.PENDING
                            : ORDER_STATUS.COLLECTED;
                    }
                }
            }
            await order.save({ session });
            orderGroupsToSync.add(order.orderGroupId.toString());
        }
        for (const orderGroupId of orderGroupsToSync) {
            await syncOrderGroupStatus(orderGroupId, session);
        }
        cancelledTask = await findTaskOrThrow(task._id, session);
        return cancelledTask;
    });
}

async function confirmOrderPickup({
    taskId,
    orderId,
    actor,
}) {
    requireDriver(actor);
    return withMongoTransaction(async (session) => {
        let pickupStatus;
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
            return pickupStatus;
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
            return pickupStatus;
        }
        pickupStatus = {
            orderId: taskItem.orderId,
            pickedUpAt,
        };
        return pickupStatus;
    });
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
        const hasFailedItem = updatedTask.items.some(
            ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.FAILED
        );
        if (allItemsCancelled) {
            for (const item of updatedTask.items) item.driverEarning = 0;
        }
        const terminalStatus = allItemsCancelled
            ? DELIVERY_TASK_STATUS.CANCELLED
            : hasFailedItem
                ? DELIVERY_TASK_STATUS.FAILED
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
                        : hasFailedItem
                            ? {
                                completedAt: null,
                                failedAt: new Date(),
                                failureReason: "One or more task Orders failed",
                            }
                            : { completedAt: new Date() }),
                },
            },
            { session, runValidators: true }
        );
        if (terminal.matchedCount !== 1) {
            throw error("Task could not be closed after all Orders were processed", 409);
        }
        if (allItemsCancelled) {
            await notifyTaskCancelled(updatedTask, session);
        } else {
            if (hasFailedItem) {
                await notifyAdmins({
                    type: NOTIFICATION_TYPE.ADMIN_TASK_FAILED,
                    reference: {
                        model: NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK,
                        id: task._id,
                    },
                    eventKeyPrefix: `admin:task-failed:${task._id.toString()}`,
                    session,
                });
            }
            await markEligibleVerificationCodesUsed(updatedTask, session);
        }
    }
}

async function assignDeliveryTask({ taskId, driverId, actor }) {
    requireAdmin(actor);
    if (!mongoose.Types.ObjectId.isValid(driverId)) {
        throw error("A valid Driver ID is required", 400);
    }

    const assignmentEventId = new mongoose.Types.ObjectId();
    return withMongoTransaction(async (session) => {
        let assignedTask;
        await assertEligibleDriver(driverId, session);
        const task = await findTaskOrThrow(taskId, session);
        if (
            ![
                DELIVERY_TASK_STATUS.PENDING,
                DELIVERY_TASK_STATUS.ASSIGNED,
            ].includes(task.status) ||
            task.startedAt
        ) {
            throw error("Only an unstarted task can be assigned or reassigned", 409);
        }
        if (task.driverId && task.driverId.toString() === String(driverId)) {
            assignedTask = task;
            return assignedTask;
        }
        const now = new Date();
        const result = await DeliveryTask.updateOne(
            {
                _id: task._id,
                status: task.status,
                startedAt: null,
            },
            {
                $set: {
                    status: DELIVERY_TASK_STATUS.ASSIGNED,
                    driverId,
                    assignedAt: now,
                    assignmentEventId,
                },
            },
            { session, runValidators: true }
        );
        if (result.matchedCount !== 1) {
            throw error("Task assignment changed before it could be saved", 409);
        }
        assignedTask = await findTaskOrThrow(task._id, session);
        await createNotification({
            recipientId: driverId,
            recipientRole: ROLE.DRIVER,
            type: NOTIFICATION_TYPE.DELIVERY_TASK_ASSIGNED,
            reference: {
                model: NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK,
                id: task._id,
            },
            eventKey: `DELIVERY_TASK_ASSIGNED:${assignmentEventId.toString()}`,
            session,
        });
        return assignedTask;
    });
}

async function retryFailedDeliveryTask({ taskId, actor }) {
    requireAdmin(actor);
    const retryOrderIds = await withMongoTransaction(async (session) => {
        const task = await findTaskOrThrow(taskId, session);
        if (task.status !== DELIVERY_TASK_STATUS.FAILED) {
            throw error("Only a failed task can be retried", 409);
        }
        const failedItems = task.items.filter(
            ({ outcome }) =>
                outcome === DELIVERY_TASK_ITEM_OUTCOME.FAILED
        );
        if (failedItems.length === 0) {
            throw error("Failed task has no eligible failed Orders", 409);
        }
        const orderIds = [...new Set(
            failedItems.map(({ orderId }) => orderId.toString())
        )];
        const orders = await Order.find({
            _id: { $in: orderIds },
            status: { $ne: ORDER_STATUS.CANCELLED },
        })
            .select("_id deliveryPlan")
            .session(session)
            .lean();
        if (orders.length === 0) {
            throw error("Failed task has no eligible failed Orders", 409);
        }
        return orders.map(({ _id }) => _id.toString());
    });
    return createDeliveryTask({
        orderIds: retryOrderIds,
        authenticatedUser: actor,
    });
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

async function enrichDriverTasks(serializedTasks) {
    if (!Array.isArray(serializedTasks) || serializedTasks.length === 0) {
        return serializedTasks;
    }

    const orderIds = new Set();
    const storeIds = new Set();
    const hubIds = new Set();
    const hubRegions = new Set();

    const collectLocation = (loc) => {
        if (!loc) return;
        if (loc.storeId) storeIds.add(loc.storeId.toString());
        if (loc.hubId) hubIds.add(loc.hubId.toString());
        if (loc.kind === DELIVERY_LOCATION_KIND.HUB && loc.regionId) {
            hubRegions.add(loc.regionId);
        }
    };

    for (const task of serializedTasks) {
        collectLocation(task.origin);
        collectLocation(task.destination);
        for (const loc of task.origins || []) collectLocation(loc);
        for (const loc of task.destinations || []) collectLocation(loc);
        for (const item of task.items || []) {
            if (item.orderId) orderIds.add(item.orderId.toString());
            collectLocation(item.origin);
            collectLocation(item.destination);
        }
    }

    const [orders, stores, hubs] = await Promise.all([
        orderIds.size > 0
            ? Order.find({ _id: { $in: [...orderIds] } })
                .select("orderNumber orderGroupId deliveryPhone deliveryRecipientName userId items.productTitle items.variantId items.quantity items.status items.variantDetails")
                .populate("userId", "name phoneNumber")
                .lean()
            : [],
        storeIds.size > 0
            ? Store.find({ _id: { $in: [...storeIds] } })
                .select("name address ownerId")
                .populate("ownerId", "phoneNumber")
                .lean()
            : [],
        hubIds.size > 0 || hubRegions.size > 0
            ? Hub.find({
                $or: [
                    ...(hubIds.size > 0 ? [{ _id: { $in: [...hubIds] } }] : []),
                    ...(hubRegions.size > 0 ? [{ "address.region": { $in: [...hubRegions] } }] : []),
                ],
            })
                .select("name address")
                .lean()
            : [],
    ]);

    const orderById = new Map(orders.map((o) => [o._id.toString(), o]));
    const storeById = new Map(stores.map((s) => [s._id.toString(), s]));
    const hubById = new Map(hubs.map((h) => [h._id.toString(), h]));
    const hubByRegion = new Map(
        hubs
            .filter((h) => h.address?.region)
            .map((h) => [h.address.region, h])
    );

    const resolveLocationDetails = (loc) => {
        if (!loc) return null;
        if (loc.kind === DELIVERY_LOCATION_KIND.STORE && loc.storeId) {
            const store = storeById.get(loc.storeId.toString());
            if (!store) return null;
            return {
                storeName: store.name || null,
                storeAddress: store.address?.detailedAddress || null,
                storePhone: store.ownerId?.phoneNumber || null,
            };
        }
        if (loc.kind === DELIVERY_LOCATION_KIND.HUB) {
            const hub =
                (loc.hubId && hubById.get(loc.hubId.toString())) ||
                (loc.regionId && hubByRegion.get(loc.regionId));
            if (!hub) return null;
            return {
                hubName: hub.name || null,
                hubAddress: hub.address?.detailedAddress || null,
            };
        }
        return null;
    };

    return serializedTasks.map((task) => ({
        ...task,
        originDetails: resolveLocationDetails(task.origin || task.origins?.[0]),
        destinationDetails: resolveLocationDetails(task.destination || task.destinations?.[0]),
        items: (task.items || []).map((item) => {
            const order = item.orderId ? orderById.get(item.orderId.toString()) : null;
            const originDetails = resolveLocationDetails(item.origin);
            const destinationDetails = resolveLocationDetails(item.destination);
            return {
                ...item,
                orderNumber: order?.orderNumber || null,
                orderGroupId: order?.orderGroupId ? order.orderGroupId.toString() : null,
                customer: item.destination?.kind === DELIVERY_LOCATION_KIND.CUSTOMER
                    ? {
                        name: order?.deliveryRecipientName || order?.userId?.name || null,
                        phone: order?.deliveryPhone || order?.userId?.phoneNumber || null,
                    }
                    : null,
                orderItems: (order?.items || [])
                    .filter((oi) => oi.status !== STATUS.IN_ACTIVE)
                    .map((oi) => ({
                        variantId: oi.variantId ? oi.variantId.toString() : "",
                        productTitle: oi.productTitle || "منتج",
                        quantity: oi.quantity || 1,
                        attributes: parseVariantDetails(oi.variantDetails),
                    })),
                originDetails,
                destinationDetails,
            };
        }),
    }));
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
        taskData.codeUnavailable = true;
        return taskData;
    }

    try {
        if ([
            DELIVERY_LEG_TYPE.FINAL_DELIVERY,
            DELIVERY_LEG_TYPE.RESTAURANT_DIRECT,
        ].includes(taskData.type)) {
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
    } catch {
        delete taskData.verificationCodes;
        delete taskData.verificationCode;
        taskData.codeUnavailable = true;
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

function parseVariantDetails(raw) {
    if (!raw) return {};
    if (typeof raw === "object" && !Array.isArray(raw)) return raw;
    if (typeof raw !== "string") return {};
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

async function markEligibleVerificationCodesUsed(task, session) {
    const taskWithCodes = await DeliveryTask.findById(task._id)
        .select(VERIFICATION_CODES_SELECT)
        .session(session)
        .lean();
    const codes = taskWithCodes?.verificationCodes || [];
    if (!codes.length) return;

    if ([DELIVERY_LEG_TYPE.COLLECTING, DELIVERY_LEG_TYPE.HUB_TRANSFER].includes(task.type)) {
        const hasUnused = codes.some((c) => !c.orderGroupId && !c.usedAt);
        const allDone = task.items.every(({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING);
        const anySucceeded = task.items.some(({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED);
        if (hasUnused && allDone && anySucceeded) {
            await markTaskCompletionCodeUsed(task._id, null, session);
        }
        return;
    }

    if ([DELIVERY_LEG_TYPE.FINAL_DELIVERY, DELIVERY_LEG_TYPE.RESTAURANT_DIRECT].includes(task.type)) {
        const orderIds = task.items.map(({ orderId }) => orderId);
        const orders = await Order.find({ _id: { $in: orderIds } })
            .select("_id orderGroupId")
            .session(session)
            .lean();
        const groupIdByOrderId = new Map(
            orders.map((o) => [o._id.toString(), o.orderGroupId.toString()])
        );
        const itemsByGroupId = new Map();
        for (const item of task.items) {
            const gid = groupIdByOrderId.get(item.orderId.toString());
            if (!gid) continue;
            if (!itemsByGroupId.has(gid)) itemsByGroupId.set(gid, []);
            itemsByGroupId.get(gid).push(item);
        }
        for (const [gid, groupItems] of itemsByGroupId) {
            const hasUnused = codes.some((c) => c.orderGroupId?.toString() === gid && !c.usedAt);
            const allDone = groupItems.every(({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING);
            const anySucceeded = groupItems.some(({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED);
            if (hasUnused && allDone && anySucceeded) {
                await markTaskCompletionCodeUsed(task._id, gid, session);
            }
        }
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

async function buildAdminTaskSearchFilter(rawSearch) {
    const trimmed = typeof rawSearch === "string" ? rawSearch.trim() : "";
    if (!trimmed) return null;

    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");

    const [matchingDriverIds, matchingStoreIds, matchingCustomerIds] = await Promise.all([
        User.find({
            role: ROLE.DRIVER,
            $or: [{ name: regex }, { phoneNumber: regex }],
        }).distinct("_id"),
        Store.find({ name: regex }).distinct("_id"),
        User.find({
            role: ROLE.USER,
            $or: [{ name: regex }, { phoneNumber: regex }],
        }).distinct("_id"),
    ]);

    const orderOr = [{ orderNumber: regex }];
    if (matchingStoreIds.length) orderOr.push({ storeId: { $in: matchingStoreIds } });
    if (matchingCustomerIds.length) orderOr.push({ userId: { $in: matchingCustomerIds } });

    const matchingOrderIds = await Order.find({ $or: orderOr }).distinct("_id");

    const orClauses = [];
    if (matchingDriverIds.length) orClauses.push({ driverId: { $in: matchingDriverIds } });
    if (matchingOrderIds.length) orClauses.push({ "items.orderId": { $in: matchingOrderIds } });

    const hexCandidate = trimmed.replace(/^t-/i, "");
    if (/^[a-f0-9]{4,24}$/i.test(hexCandidate)) {
        orClauses.push({
            $expr: {
                $regexMatch: {
                    input: { $toString: "$_id" },
                    regex: `${hexCandidate}$`,
                    options: "i",
                },
            },
        });
    }

    if (orClauses.length === 0) {
        return { _id: null };
    }
    return { $or: orClauses };
}

async function enrichAdminTasks(rawTasks) {
    if (!rawTasks.length) return [];

    const orderIds = [
        ...new Set(
            rawTasks.flatMap((t) =>
                (t.items || []).map((i) => i.orderId?.toString()).filter(Boolean)
            )
        ),
    ];

    const [orders, regions] = await Promise.all([
        orderIds.length
            ? Order.find({ _id: { $in: orderIds } })
                .select("orderNumber orderGroupId storeId userId subtotal deliveryPhone deliveryAddress")
                .populate("orderGroupId", "orderTiming scheduledAt")
                .populate("storeId", "name")
                .populate("userId", "name phoneNumber")
                .lean()
            : [],
        Region.find({}).select("id name cities").lean(),
    ]);

    const orderById = new Map(orders.map((o) => [o._id.toString(), o]));
    const regionNameById = new Map();
    const cityNameById = new Map();
    for (const region of regions) {
        if (region.id && region.name) regionNameById.set(region.id, region.name);
        for (const city of region.cities || []) {
            if (city.id && city.name) cityNameById.set(city.id, city.name);
        }
    }
    const resolveRegionName = (id) => regionNameById.get(id) || id || "";
    const resolveCityName = (cityId, regionId) =>
        cityNameById.get(cityId) || regionNameById.get(regionId) || cityId || "";

    const activeStatuses = [
        DELIVERY_TASK_STATUS.PENDING,
        DELIVERY_TASK_STATUS.ASSIGNED,
        DELIVERY_TASK_STATUS.IN_PROGRESS,
    ];

    return rawTasks.map((rawTask) => {
        const serialized = serializeAdminTask(rawTask);
        const items = (serialized.items || []).map((item) => {
            const ord = orderById.get(item.orderId?.toString());
            const regionId = ord?.deliveryAddress?.region || item.destination?.regionId || "";
            const cityId = ord?.deliveryAddress?.city || "";
            return {
                ...item,
                orderId: item.orderId?.toString(),
                orderGroupId: ord?.orderGroupId?._id?.toString() || "",
                ...timingSummary(ord?.orderGroupId),
                orderNumber: ord?.orderNumber || `#${String(item.orderId).slice(-5)}`,
                storeName: ord?.storeId?.name || "متجر",
                customerName: ord?.userId?.name || "زبون",
                customerPhone: ord?.deliveryPhone || ord?.userId?.phoneNumber || "",
                subtotal: Number(ord?.subtotal || 0),
                cityName: resolveCityName(cityId, regionId),
                regionName: resolveRegionName(regionId),
                address: ord?.deliveryAddress?.detailedAddress || "",
            };
        });
        const completedItemsCount = items.filter(
            (i) => i.outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED
        ).length;
        const canAssign =
            [DELIVERY_TASK_STATUS.PENDING, DELIVERY_TASK_STATUS.ASSIGNED].includes(
                serialized.status
            ) && !serialized.startedAt;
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
            driver: rawTask.driverId && typeof rawTask.driverId === "object" && rawTask.driverId._id
                ? {
                    _id: rawTask.driverId._id.toString(),
                    name: rawTask.driverId.name || "مندوب",
                    phoneNumber: rawTask.driverId.phoneNumber || "",
                }
                : null,
            items,
            completedItemsCount,
            totalItemsCount: items.length,
            canAssign,
            canCancel,
        };
    });
}

async function getDeliveryTasks({ actor, filters = {} }) {
    requireAuthenticatedUser(actor);
    const { page, limit, skip } = paginationValues(filters.page, filters.limit);

    if (actor.role === ROLE.DRIVER) {
        const query = {
            driverId: actor._id,
            "items.0": { $exists: true },
        };
        if (filters.status) query.status = filters.status;
        if (filters.type) query.type = filters.type;

        const [tasks, total] = await Promise.all([
            DeliveryTask.find(query)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            DeliveryTask.countDocuments(query),
        ]);

        return {
            tasks: await enrichDriverTasks(tasks.map((task) => serializeDriverTask(task))),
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

    if (actor.role !== ROLE.ADMIN) {
        throw error("Forbidden", 403);
    }

    const baseQuery = { "items.0": { $exists: true } };
    if (filters.driverId) {
        baseQuery.driverId = new mongoose.Types.ObjectId(filters.driverId);
    }
    if (filters.type) {
        baseQuery.type = filters.type;
    }
    if (filters.search) {
        const searchClause = await buildAdminTaskSearchFilter(filters.search);
        if (searchClause) {
            Object.assign(baseQuery, searchClause);
        }
    }

    const listQuery = { ...baseQuery };
    if (filters.status) {
        listQuery.status = filters.status;
    }

    const [tasks, total, statusAgg] = await Promise.all([
        DeliveryTask.find(listQuery)
            .select(VERIFICATION_CODES_SELECT)
            .populate("driverId", "name phoneNumber")
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        DeliveryTask.countDocuments(listQuery),
        DeliveryTask.aggregate([
            { $match: baseQuery },
            { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
    ]);

    const byStatus = new Map(statusAgg.map((row) => [row._id, row.count]));
    const statusCounts = {
        all: statusAgg.reduce((sum, row) => sum + row.count, 0),
        pending: byStatus.get(DELIVERY_TASK_STATUS.PENDING) || 0,
        assigned: byStatus.get(DELIVERY_TASK_STATUS.ASSIGNED) || 0,
        inprogress: byStatus.get(DELIVERY_TASK_STATUS.IN_PROGRESS) || 0,
        completed: byStatus.get(DELIVERY_TASK_STATUS.COMPLETED) || 0,
        failed: byStatus.get(DELIVERY_TASK_STATUS.FAILED) || 0,
        cancelled: byStatus.get(DELIVERY_TASK_STATUS.CANCELLED) || 0,
    };

    return {
        tasks: await enrichAdminTasks(tasks),
        statusCounts,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit) || 1,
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
        const [enriched] = await enrichAdminTasks([task]);
        return enriched;
    }

    requireDriver(actor);
    const isAssignedDriver = task.driverId?.toString() === actor._id.toString();
    if (!isAssignedDriver) throw error("Forbidden", 403);
    const [enrichedTask] = await enrichDriverTasks([serializeDriverTask(task)]);
    return enrichedTask;
}

async function completeDeliveryTask({
    taskId,
    items: requestedOutcomes,
    verificationCode,
    orderGroupId,
    actor,
}) {
    requireDriver(actor);

    return withMongoTransaction(async (session) => {
        let completedTask;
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
        let verificationGroupOrderIds = null;
        const requiresTaskVerification = [
            DELIVERY_LEG_TYPE.COLLECTING,
            DELIVERY_LEG_TYPE.HUB_TRANSFER,
        ].includes(task.type);

        if (requiresTaskVerification) {
            if (
                orderGroupId !== undefined ||
                !verificationCode
            ) {
                throw error(
                    "Submit only the six-digit verificationCode and optional item outcomes",
                    400
                );
            }
            if (task.items.some(({ outcome }) =>
                outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING &&
                outcome !== DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED &&
                outcome !== DELIVERY_TASK_ITEM_OUTCOME.FAILED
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
            if (requestedOutcomes !== undefined) {
                outcomes = requestedOutcomes;
                const outcomeIds = new Set(
                    outcomes.map(({ orderId }) => orderId.toString())
                );
                targetTaskItems = targetTaskItems.filter(
                    ({ orderId }) => outcomeIds.has(orderId.toString())
                );
            } else {
                outcomes = targetTaskItems.map(({ orderId }) => ({
                    orderId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                }));
            }
        } else if (task.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY) {
            if (
                !mongoose.Types.ObjectId.isValid(orderGroupId) ||
                verificationCode !== undefined
            ) {
                throw error(
                    "Submit the OrderGroup ID and optional item outcomes",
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
            if (requestedOutcomes !== undefined) {
                outcomes = requestedOutcomes;
                const outcomeIds = new Set(
                    outcomes.map(({ orderId }) => orderId.toString())
                );
                targetTaskItems = targetTaskItems.filter(
                    ({ orderId }) => outcomeIds.has(orderId.toString())
                );
            } else {
                outcomes = targetTaskItems.map(({ orderId }) => ({
                    orderId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                }));
            }
        } else if (task.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT) {
            if (
                !mongoose.Types.ObjectId.isValid(orderGroupId) ||
                !verificationCode
            ) {
                throw error(
                    "Submit the OrderGroup ID and verificationCode",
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
            verificationGroupOrderIds = groupOrderIds;
            targetTaskItems = selectTaskItemsForOrderGroup(
                task.items,
                [...groupOrderIds]
            ).filter(({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING);
            if (targetTaskItems.length === 0) {
                throw error("OrderGroup is not part of this restaurant delivery task", 400);
            }
            if (requestedOutcomes !== undefined) {
                outcomes = requestedOutcomes;
                const outcomeIds = new Set(
                    outcomes.map(({ orderId }) => orderId.toString())
                );
                targetTaskItems = targetTaskItems.filter(
                    ({ orderId }) => outcomeIds.has(orderId.toString())
                );
            } else {
                outcomes = targetTaskItems.map(({ orderId }) => ({
                    orderId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                }));
            }
        } else if (task.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY) {
            if (
                !mongoose.Types.ObjectId.isValid(orderGroupId) ||
                !verificationCode
            ) {
                throw error(
                    "Submit the OrderGroup ID and verificationCode",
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
            verificationGroupOrderIds = groupOrderIds;
            targetTaskItems = selectTaskItemsForOrderGroup(
                task.items,
                [...groupOrderIds]
            ).filter(({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.PENDING);
            if (targetTaskItems.length === 0) {
                throw error("OrderGroup is not part of this final delivery task", 400);
            }
            if (requestedOutcomes !== undefined) {
                outcomes = requestedOutcomes;
                const outcomeIds = new Set(
                    outcomes.map(({ orderId }) => orderId.toString())
                );
                targetTaskItems = targetTaskItems.filter(
                    ({ orderId }) => outcomeIds.has(orderId.toString())
                );
            } else {
                outcomes = targetTaskItems.map(({ orderId }) => ({
                    orderId,
                    outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                }));
            }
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
            .select("_id orderGroupId storeId storeType status deliveryAddress deliveryPlan")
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
            return {
                ...item,
                order,
                leg,
                outcome: result.outcome,
                failureReason: result.failureReason || null,
                failureNote: result.failureNote || null,
            };
        });

        if (requiresTaskVerification ||
            task.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY ||
            task.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT) {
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
            if (item.outcome === DELIVERY_TASK_ITEM_OUTCOME.FAILED) {
                const failedLegUpdate = await Order.updateOne(
                    {
                        _id: item.orderId,
                        "deliveryPlan.legs": {
                            $elemMatch: {
                                _id: item.legId,
                                status: DELIVERY_LEG_STATUS.IN_PROGRESS,
                            },
                        },
                    },
                    {
                        $set: {
                            "deliveryPlan.legs.$.status":
                                DELIVERY_LEG_STATUS.READY,
                            ...(item.leg.type === DELIVERY_LEG_TYPE.COLLECTING
                                ? { status: ORDER_STATUS.PENDING }
                                : item.leg.type === DELIVERY_LEG_TYPE.HUB_TRANSFER
                                    ? { status: ORDER_STATUS.COLLECTED }
                                    : item.leg.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY
                                        ? { status: ORDER_STATUS.PENDING }
                                        : item.leg.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT
                                            ? { status: ORDER_STATUS.READY }
                                            : item.leg.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY
                                                ? { status: ORDER_STATUS.COLLECTED }
                                                : {}),
                        },
                    },
                    { session, runValidators: true }
                );
                if (failedLegUpdate.matchedCount !== 1) {
                    throw error("Failed Order leg changed before it could be reset", 409);
                }

                const failedEarning = roundMoney(item.driverEarning);
                const failedItemUpdate = await DeliveryTask.updateOne(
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
                            "items.$.outcome":
                                DELIVERY_TASK_ITEM_OUTCOME.FAILED,
                            "items.$.driverEarning": 0,
                            "items.$.failureReason": item.failureReason || null,
                            "items.$.failureNote": item.failureNote || null,
                        },
                        $inc: {
                            driverEarning: -failedEarning,
                        },
                    },
                    { session, runValidators: true }
                );
                if (failedItemUpdate.matchedCount !== 1) {
                    throw error("Failed Order outcome changed before it could be saved", 409);
                }
                orderGroupsToCheck.add(item.order.orderGroupId.toString());
                continue;
            }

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
                    storeType: order.storeType,
                    deliveredAt: order.deliveredAt || new Date(),
                });
            }
        }
        for (const orderGroupId of orderGroupsToCheck) {
            await syncOrderGroupStatus(orderGroupId, session);
            await recordDeliveryPlatformCommissionIfDelivered(orderGroupId, session);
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
            const hasFailedItem = updatedTask.items.some(
                ({ outcome }) =>
                    outcome === DELIVERY_TASK_ITEM_OUTCOME.FAILED
            );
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
                        status: hasFailedItem
                            ? DELIVERY_TASK_STATUS.FAILED
                            : DELIVERY_TASK_STATUS.COMPLETED,
                        completedAt: hasFailedItem ? null : new Date(),
                        failedAt: hasFailedItem ? new Date() : null,
                        failureReason: hasFailedItem
                            ? "One or more task Orders failed"
                            : null,
                    },
                },
                { session, runValidators: true }
            );
            if (taskUpdate.matchedCount !== 1) {
                throw error("Task could not be completed after all Orders were processed", 409);
            }
            if (hasFailedItem) {
                await notifyAdmins({
                    type: NOTIFICATION_TYPE.ADMIN_TASK_FAILED,
                    reference: {
                        model: NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK,
                        id: task._id,
                    },
                    eventKeyPrefix: `admin:task-failed:${task._id.toString()}`,
                    session,
                });
            }
        }

        const groupVerificationItems = verificationGroupOrderIds
            ? updatedTask.items.filter((candidate) =>
                verificationGroupOrderIds.has(candidate.orderId.toString())
            )
            : targetTaskItems;
        const shouldMarkCodeUsed = requiresTaskVerification
            ? updatedTask.items.every(
                ({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING
            ) && updatedTask.items.some(
                ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED
            )
            : (task.type === DELIVERY_LEG_TYPE.FINAL_DELIVERY ||
                task.type === DELIVERY_LEG_TYPE.RESTAURANT_DIRECT) &&
              groupVerificationItems.length > 0 &&
              groupVerificationItems.every(
                  ({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING
              ) &&
              groupVerificationItems.some(
                  ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED
              );

        if (shouldMarkCodeUsed) {
            await markTaskCompletionCodeUsed(
                task._id,
                verificationOrderGroupId,
                session
            );
        }

        completedTask = await findTaskOrThrow(task._id, session);
        return completedTask;
    });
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
            const hasFailedItem = task.items.some(
                ({ outcome }) => outcome === DELIVERY_TASK_ITEM_OUTCOME.FAILED
            );
            task.status = hasFailedItem
                ? DELIVERY_TASK_STATUS.FAILED
                : DELIVERY_TASK_STATUS.COMPLETED;
            task.completedAt = hasFailedItem ? null : (task.completedAt || new Date());
            if (hasFailedItem) {
                task.failedAt = task.failedAt || new Date();
                task.failureReason = task.failureReason || "One or more task Orders failed";
            }
        }
        task.driverEarning = roundMoney(
            task.items.reduce((sum, item) => sum + item.driverEarning, 0)
        );
        await task.save({ session });
        if (task.status === DELIVERY_TASK_STATUS.CANCELLED) {
            await notifyTaskCancelled(task, session);
        } else if (task.items.every(({ outcome }) => outcome !== DELIVERY_TASK_ITEM_OUTCOME.PENDING)) {
            if (task.status === DELIVERY_TASK_STATUS.FAILED) {
                await notifyAdmins({
                    type: NOTIFICATION_TYPE.ADMIN_TASK_FAILED,
                    reference: {
                        model: NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK,
                        id: task._id,
                    },
                    eventKeyPrefix: `admin:task-failed:${task._id.toString()}`,
                    session,
                });
            }
            await markEligibleVerificationCodesUsed(task, session);
        }
    }

    return [];
}

module.exports = {
    createDeliveryTask,
    createRestaurantDeliveryTaskForReadyOrder,
    dispatchDueRestaurantOrders,
    assignDeliveryTask,
    retryFailedDeliveryTask,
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
    serializeAdminTask,
    assertCompatibleLegs,
    createTaskLocation,
    isOrderEligibleForTaskType,
    VERIFICATION_CODES_SELECT,
};
