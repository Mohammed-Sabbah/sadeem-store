const { notifyCustomer } = require("./notification.service");
const { createTransaction } = require("./transaction.service");
const { roundMoney } = require("../utils/wallet");
const DeliveryTask = require("../models/delivery.model");
const Order = require("../models/order.model");
const OrderGroup = require("../models/OrderGroup.model");
const Transaction = require("../models/Transaction.model");
const {
    EXTERNAL_DELIVERY_MODES,
    getFinalDeliveryLeg,
    hasReachedCollectionHub,
    isExternalDeliveryMode,
    locationIdentityMatches,
} = require("./deliveryTask.plan");
const {
    NOTIFICATION_TYPE,
    DELIVERY_LEG_STATUS,
    DELIVERY_LEG_TYPE,
    DELIVERY_LOCATION_KIND,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_STATUS,
    ORDER_GROUP_STATUS,
    ORDER_STATUS,
    TRANSACTION_STATUS,
    TRANSACTION_TYPE,
} = require("../constants/enums");
const error = require("../utils/error");

function getOrderGroupStatus(orders) {
    if (orders.length === 0) return null;

    const activeOrders = orders.filter(
        ({ status }) => status !== ORDER_STATUS.CANCELLED
    );
    if (activeOrders.length === 0) return ORDER_GROUP_STATUS.CANCELLED;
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
    if (activeOrders.every(({ status }) => status === ORDER_STATUS.READY)) {
        return ORDER_GROUP_STATUS.READY;
    }
    if (activeOrders.some(({ status }) => status === ORDER_STATUS.PREPARING)) {
        return ORDER_GROUP_STATUS.PREPARING;
    }
    if (activeOrders.some(({ status }) => status === ORDER_STATUS.COLLECTED)) {
        return ORDER_GROUP_STATUS.COLLECTING;
    }
    if (activeOrders.some(({ status }) =>
        [ORDER_STATUS.IN_DELIVERY, ORDER_STATUS.DELIVERED].includes(status)
    )) {
        return ORDER_GROUP_STATUS.IN_DELIVERY;
    }
    if (activeOrders.length !== orders.length) {
        return ORDER_GROUP_STATUS.PARTIALLY_CANCELLED;
    }
    return ORDER_GROUP_STATUS.PENDING;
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

function assertTaskItemsCoverActiveOrders(groupOrders, groupTaskItems, message) {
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
        throw error(message, 409);
    }

    return groupOrderIds;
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
            status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.DELIVERED] },
        })
            .select("_id")
            .session(session)
            .lean();
        const groupOrderIds = assertTaskItemsCoverActiveOrders(
            groupOrders,
            groupTaskItems,
            "A final delivery task must include every active Order in its OrderGroup"
        );

        const existingTaskFilter = {
            type: DELIVERY_LEG_TYPE.FINAL_DELIVERY,
            status: {
                $in: [
                    DELIVERY_TASK_STATUS.PENDING,
                    DELIVERY_TASK_STATUS.ASSIGNED,
                    DELIVERY_TASK_STATUS.IN_PROGRESS,
                    DELIVERY_TASK_STATUS.COMPLETED,
                ],
            },
            items: {
                $elemMatch: {
                    orderId: { $in: [...groupOrderIds] },
                    outcome: {
                        $in: [
                            DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                            DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                        ],
                    },
                },
            },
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

async function markNextLegReady(order, completedLeg, session) {
    const nextLeg = order.deliveryPlan.legs.find(
        ({ sequence }) => sequence === completedLeg.sequence + 1
    );
    if (!nextLeg) {
        if (
            ![
                DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
                DELIVERY_LEG_TYPE.FINAL_DELIVERY,
                DELIVERY_LEG_TYPE.RESTAURANT_DIRECT,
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
        .select("_id userId status deliveryPlan.legs")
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
    if (result.matchedCount === 1) await notifyCustomer(NOTIFICATION_TYPE.ORDER_DELIVERED, order, session);
    return result.matchedCount === 1;
}

async function syncOrderGroupStatus(orderGroupId, session) {
    const orderGroup = await OrderGroup.findById(orderGroupId)
        .select("_id status userId couponUsageId paymentMethod paymentStatus totalAmount subtotal deliveryFee couponDiscountAmount")
        .session(session)
        .lean();
    if (!orderGroup) throw error("OrderGroup was not found", 404);
    // Concurrent sibling completions must conflict even when neither sees a status change yet.
    if (orderGroup.couponUsageId) {
        await OrderGroup.updateOne({ _id: orderGroupId }, { $inc: { __v: 1 } }, { session, timestamps: false });
    }
    const orders = await Order.find({ orderGroupId })
        .select("_id storeId status")
        .session(session)
        .lean();
    const nextStatus = getOrderGroupStatus(orders);
    if (orderGroup.couponUsageId && nextStatus === ORDER_GROUP_STATUS.DELIVERED) {
        await require('./coupon.service').confirmDelivered(orderGroup, session);
    }
    if (!nextStatus || nextStatus === orderGroup.status) return;

    const groupUpdate = await OrderGroup.updateOne(
        {
            _id: orderGroupId,
            status: orderGroup.status,
        },
        { $set: { status: nextStatus } },
        { session, runValidators: true }
    );
    if (groupUpdate.matchedCount !== 1 && orderGroup.couponUsageId) throw error('تغيّرت حالة الطلب.', 409);
}

async function recordDeliveryPlatformCommissionIfDelivered(orderGroupId, session) {
    const group = await OrderGroup.findById(orderGroupId)
        .select("status deliveryFee")
        .session(session)
        .lean();
    if (!group || group.status !== ORDER_GROUP_STATUS.DELIVERED) return null;

    const deliveryFee = roundMoney(group.deliveryFee);
    const driverPool = roundMoney(Math.round(roundMoney(deliveryFee * 100) * 70 / 100) / 100);
    const commissionAmount = roundMoney(deliveryFee - driverPool);
    if (commissionAmount <= 0) return null;

    const commissionKey = `platform-delivery-commission:order-group:${group._id.toString()}`;
    const existingCommission = await Transaction.findOne({
        type: TRANSACTION_TYPE.DELIVERY_PLATFORM_COMMISSION,
        idempotencyKey: commissionKey,
    }).session(session);
    if (existingCommission) {
        if (
            roundMoney(existingCommission.amount) !== commissionAmount ||
            existingCommission.status !== TRANSACTION_STATUS.APPROVED
        ) {
            throw error(
                "Existing delivery platform commission does not match the stored fee",
                409
            );
        }
        return existingCommission;
    }

    return createTransaction({
        userId: null,
        amount: commissionAmount,
        type: TRANSACTION_TYPE.DELIVERY_PLATFORM_COMMISSION,
        status: TRANSACTION_STATUS.APPROVED,
        referenceId: group._id.toString(),
        idempotencyKey: commissionKey,
        commissionPercentage: 30,
        grossEligibleAmount: deliveryFee,
        commissionAmount,
    }, session);
}

module.exports = {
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
};
