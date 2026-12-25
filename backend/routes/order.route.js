const router = require("express").Router()
const { ROLE } = require("../constants/enums")
const { validateIdempotencyKey } = require("../schemas/transactionSchema")

const allowAll = [ROLE.ADMIN, ROLE.SELLER, ROLE.USER]

// Controller
const {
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
} = require("../controllers/order.controller")

// Middlewares
const { authenticate, authorize, verifyActiveStore } = require("../middleware/auth")
router.use(authenticate)

function verifySellerStoreForRestaurantAction(req, res, next) {
    if (req.user?.role === ROLE.SELLER) {
        return verifyActiveStore(req, res, next);
    }
    return next();
}

// Schema
const {
    validateOrderId,
    validateOrderGroupId,
    validateListOrders,
    validateStoreListOrders,
    validateCreateOrder,
    validateCalculateOrderTotal,
    validateCancelOrderItemStatus,
    validateUpdateRestaurantOrderStatus
} = require("../schemas/orderSchema")
const { validatePaymentId, validateConfirmPayment } = require("../schemas/jawwalPaySchema")
const jawwalPayController = require("../controllers/jawwalPay.controller")
const { paymentLimiter, paymentQueryLimiter, orderMutationLimiter } = require("../middleware/rateLimiter")

// Get User Orders
router.get("/", authorize(ROLE.USER), validateListOrders, getOrders)

// get Store Orders
router.get("/store", authorize(ROLE.SELLER), validateStoreListOrders, getStoreOrders)

// Get Admin Orders
router.get("/admin", authorize(ROLE.ADMIN), validateListOrders, getOrders)

// Calculate the amount due without creating or charging an order
router.post(
    "/calculate-total",
    authorize(ROLE.USER),
    orderMutationLimiter,
    validateCalculateOrderTotal,
    calculateOrderTotal
)

router.post(
    "/jawwal-pay/payments/:paymentId/confirm",
    authorize(ROLE.USER),
    paymentLimiter,
    validateConfirmPayment,
    jawwalPayController.confirmPayment
)

router.get(
    "/jawwal-pay/payments/:paymentId",
    authorize(ROLE.USER),
    paymentQueryLimiter,
    validatePaymentId,
    jawwalPayController.getPayment
)

router.post(
    "/jawwal-pay/payments/:paymentId/cancel",
    authorize(ROLE.USER),
    paymentLimiter,
    validatePaymentId,
    jawwalPayController.cancelPayment
)

// Get Order By Id
router.get("/:id", authorize(...allowAll), validateOrderId, getOrderById)

// Create Order
router.post("/", authorize(ROLE.USER), orderMutationLimiter, validateIdempotencyKey, validateCreateOrder, placeOrder)

// Cancel Order
router.patch("/:orderGroupId/cancel",
    authorize(ROLE.ADMIN, ROLE.USER, ROLE.SELLER),
    verifySellerStoreForRestaurantAction,
    validateOrderGroupId,
    cancelOrder
)

// Restaurant Order Lifecycle Actions
router.patch("/store/:id/cancel",
    authorize(ROLE.SELLER),
    verifyActiveStore,
    validateOrderId,
    cancelStoreOrder
)
router.patch("/:id/accept",
    authorize(ROLE.SELLER, ROLE.ADMIN),
    verifySellerStoreForRestaurantAction,
    validateOrderId,
    acceptOrder
)
router.patch("/:id/ready",
    authorize(ROLE.SELLER, ROLE.ADMIN),
    verifySellerStoreForRestaurantAction,
    validateOrderId,
    markOrderReady
)
router.patch("/:id/status",
    authorize(ROLE.SELLER),
    verifyActiveStore,
    validateOrderId,
    validateUpdateRestaurantOrderStatus,
    updateRestaurantOrderStatus
)

// cancel order item
router.patch("/:orderId/items/:variantId/cancel",
    authorize(ROLE.SELLER),
    validateCancelOrderItemStatus,
    cancelOrderItem
)

module.exports = router
