const router = require("express").Router();
const { ROLE } = require("../constants/enums");
const { authenticate, authorize } = require("../middleware/auth");
const {
    getDeliveryBoard,
    getDeliveryTasks,
    getDeliveryTask,
    createDeliveryTask,
    assignDeliveryTask,
    startDeliveryTask,
    completeDeliveryTask,
    retryFailedDeliveryTask,
    cancelDeliveryTask,
    cancelUnavailableOrderItem,
    confirmOrderPickup,
    createDriverPayout,
    getMyBalance,
    getDriverBalance,
    getDeliveryEarningsConfig,
    updateDeliveryEarningsConfig,
} = require("../controllers/delivery.controller");
const {
    validateUpdateDeliveryEarningsConfig,
    validateDeliveryTaskId,
    validateCreateDeliveryTask,
    validateAssignDeliveryTask,
    validateCompleteDeliveryTask,
    validateRetryFailedDeliveryTask,
    validateCancelUnavailableOrderItem,
    validateConfirmOrderPickup,
    validateListDeliveryTasks,
    validateDriverId,
    validateCreateDriverPayout,
} = require("../schemas/deliverySchema");
const { validateIdempotencyKey } = require("../schemas/transactionSchema");

router.use(authenticate);

router.get(
    "/my-balance",
    authorize(ROLE.DRIVER),
    getMyBalance
);
router.get(
    "/earnings-config",
    authorize(ROLE.ADMIN),
    getDeliveryEarningsConfig
);
router.patch(
    "/earnings-config/:deliveryType",
    authorize(ROLE.ADMIN),
    validateUpdateDeliveryEarningsConfig,
    updateDeliveryEarningsConfig
);
router.get(
    "/board",
    authorize(ROLE.ADMIN),
    getDeliveryBoard
);
router.get(
    "/",
    authorize(ROLE.ADMIN, ROLE.DRIVER),
    validateListDeliveryTasks,
    getDeliveryTasks
);
router.get(
    "/:id",
    authorize(ROLE.ADMIN, ROLE.DRIVER),
    validateDeliveryTaskId,
    getDeliveryTask
);

router.post(
    "/",
    authorize(ROLE.ADMIN),
    validateCreateDeliveryTask,
    createDeliveryTask
);
router.patch(
    "/:id/assign",
    authorize(ROLE.ADMIN),
    validateDeliveryTaskId,
    validateAssignDeliveryTask,
    assignDeliveryTask
);
router.patch(
    "/:id/start",
    authorize(ROLE.DRIVER),
    validateDeliveryTaskId,
    startDeliveryTask
);
router.patch(
    "/:id/complete",
    authorize(ROLE.DRIVER),
    validateDeliveryTaskId,
    validateCompleteDeliveryTask,
    completeDeliveryTask
);
router.post(
    "/:id/retry",
    authorize(ROLE.ADMIN),
    validateDeliveryTaskId,
    validateRetryFailedDeliveryTask,
    retryFailedDeliveryTask
);
router.patch(
    "/:id/cancel",
    authorize(ROLE.ADMIN),
    validateDeliveryTaskId,
    cancelDeliveryTask
);
router.patch(
    "/:id/orders/:orderId/items/:variantId/cancel-unavailable",
    authorize(ROLE.DRIVER),
    validateDeliveryTaskId,
    validateCancelUnavailableOrderItem,
    cancelUnavailableOrderItem
);
router.patch(
    "/:id/orders/:orderId/pickup-confirm",
    authorize(ROLE.DRIVER),
    validateDeliveryTaskId,
    validateConfirmOrderPickup,
    confirmOrderPickup
);
router.post(
    "/driver/:id/payouts",
    authorize(ROLE.ADMIN),
    validateIdempotencyKey,
    validateCreateDriverPayout,
    createDriverPayout
);
router.get(
    "/driver/:id/balance",
    authorize(ROLE.ADMIN),
    validateDriverId,
    getDriverBalance
);

module.exports = router;
