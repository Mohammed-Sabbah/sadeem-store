const orderService = require("../services/order.service")
const { ORDER_STATUS, ROLE } = require("../constants/enums")
const { success } = require("../utils/responses")
const { recordAuditLog } = require("../services/auditLog.service")

const getOrders = async (req, res, next) => {
    try {
        const orders = await orderService.listOrders({ ...req.query, actor: req.user })
        return success(res, 200, { orders })
    } catch (err) {
        next(err)
    }
}

const getOrderById = async (req, res, next) => {
    try {
        const order = await orderService.listOrder({ storeId: req.store?._id, orderId: req.params.id, actor: req.user })
        return success(res, 200, { order })
    } catch (err) {
        next(err)
    }
}

const calculateOrderTotal = async (req, res, next) => {
    try {
        const totals = await orderService.calculateOrderTotal({
            userId: req.user._id,
            orderTiming: req.body.orderTiming,
            scheduledAt: req.body.scheduledAt,
            couponCode: req.body.couponCode,
            items: req.body.items,
            deliveryAddress: req.body.deliveryAddress
        });
        return success(res, 200, { totals });
    } catch (err) {
        next(err);
    }
}

const getStoreOrders = async (req, res, next) => {
    try {
        const { status, ...filters } = req.query
        const orders = await orderService.listOrders(
            {
                ...filters,
                status: status === "open" ? undefined : status,
                storeId: req.store._id,
                actor: req.user
            }, { sellerOpenStatus: status === "open" })
        return success(res, 200, { orders })
    } catch (err) {
        next(err)
    }
}

const placeOrder = async (req, res, next) => {
    try {
        const order = await orderService.createOrder({
            userId: req.user._id,
            ownerId: req.body.ownerId,
            cartRevision: req.body.cartRevision,
            expectedSubtotal: req.body.expectedSubtotal,
            expectedTotalAmount: req.body.expectedTotalAmount,
            orderTiming: req.body.orderTiming,
            scheduledAt: req.body.scheduledAt,
            couponCode: req.body.couponCode,
            items: req.body.items,
            deliveryAddress: req.body.deliveryAddress,
            deliveryPhone: req.body.deliveryPhone,
            customerNote: req.body.customerNote,
            customerNotesByStore: req.body.customerNotesByStore,
            deliveryRecipientName: req.body.deliveryRecipientName,
            jawwalMobile: req.body.jawwalMobile,
            paymentMethod: req.body.paymentMethod,
            idempotencyKey: req.get("Idempotency-Key"),
        })
        return success(res, 201, { order })
    } catch (err) {
        next(err)
    }
}

const cancelOrder = async (req, res, next) => {
    try {
        const order = await orderService.cancelOrder({
            user: req.user,
            storeId: req.store?._id,
            orderGroupId: req.params.orderGroupId,
            idempotencyKey: req.get("Idempotency-Key"),
        })
        if (req.user?.role === ROLE.ADMIN) {
            await recordAuditLog({
                actorId: req.user._id,
                action: "order_group_cancelled",
                targetModel: "OrderGroup",
                targetId: req.params.orderGroupId,
                summary: `إلغاء مجموعة الطلبات #${String(req.params.orderGroupId).slice(-6)} من قبل الإدارة`,
            });
        }
        return success(res, 200, { order })
    } catch (err) {
        next(err)
    }
}

const acceptOrder = async (req, res, next) => {
    try {
        const order = await orderService.updateRestaurantOrderStatus({
            orderId: req.params.id,
            storeId: req.store?._id,
            nextStatus: ORDER_STATUS.PREPARING,
            actor: req.user,
        })
        if (req.user?.role === ROLE.ADMIN) {
            await recordAuditLog({
                actorId: req.user._id,
                action: "restaurant_order_accepted",
                targetModel: "Order",
                targetId: req.params.id,
                summary: `قبول طلب المطعم #${order?.orderNumber || String(req.params.id).slice(-6)} من الإدارة`,
            });
        }
        return success(res, 200, { order })
    } catch (err) {
        next(err)
    }
}

const markOrderReady = async (req, res, next) => {
    try {
        const order = await orderService.updateRestaurantOrderStatus({
            orderId: req.params.id,
            storeId: req.store?._id,
            nextStatus: ORDER_STATUS.READY,
            actor: req.user,
        })
        if (req.user?.role === ROLE.ADMIN) {
            await recordAuditLog({
                actorId: req.user._id,
                action: "restaurant_order_ready",
                targetModel: "Order",
                targetId: req.params.id,
                summary: `تحديد جاهزية طلب المطعم #${order?.orderNumber || String(req.params.id).slice(-6)} من الإدارة`,
            });
        }
        return success(res, 200, { order })
    } catch (err) {
        next(err)
    }
}

const updateRestaurantOrderStatus = async (req, res, next) => {
    try {
        const order = await orderService.updateRestaurantOrderStatus({
            orderId: req.params.id,
            storeId: req.store._id,
            nextStatus: req.body.status,
        })
        return success(res, 200, { order })
    } catch (err) {
        next(err)
    }
}

const cancelStoreOrder = async (req, res, next) => {
    try {
        const order = await orderService.cancelRestaurantStoreOrder({
            orderId: req.params.id,
            storeId: req.store._id,
            user: req.user,
            idempotencyKey: req.get("Idempotency-Key"),
        })
        return success(res, 200, { order })
    } catch (err) {
        next(err)
    }
}

const cancelOrderItem = async (req, res, next) => {
    try {
        const order = await orderService.cancelOrderItem({
            orderId: req.params.orderId,
            storeId: req.store._id,
            variantId: req.params.variantId,
            actorId: req.user._id,
            cancellationReason: req.body.cancellationReason,
            idempotencyKey: req.get("Idempotency-Key"),
        })
        success(res, 200, order)
    } catch (err) {
        next(err)
    }
}

module.exports = {
    getOrders,
    getOrderById,
    calculateOrderTotal,
    getStoreOrders,
    placeOrder,
    acceptOrder,
    markOrderReady,
    updateRestaurantOrderStatus,
    cancelStoreOrder,
    cancelOrder,
    cancelOrderItem
}
