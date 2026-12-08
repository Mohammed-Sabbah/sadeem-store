const deliveryTaskService = require("../services/deliveryTask.service");
const deliveryService = require("../services/delivery.service");
const orderService = require("../services/order.service");
const deliveryEarningsConfigService = require("../services/deliveryEarningsConfig.service");
const { success } = require("../utils/responses");

const getDeliveryEarningsConfig = async (req, res, next) => {
    try {
        const earningsConfig =
            await deliveryEarningsConfigService.getDeliveryEarningsConfig();
        return success(res, 200, { earningsConfig });
    } catch (err) {
        return next(err);
    }
};

const updateDeliveryEarningsConfig = async (req, res, next) => {
    try {
        const config = await deliveryEarningsConfigService.updateDeliveryEarningsConfig({
            deliveryType: req.params.deliveryType,
            stagePercentages: req.body,
        });
        return success(res, 200, config);
    } catch (err) {
        return next(err);
    }
};

const getDeliveryTasks = async (req, res, next) => {
    try {
        const result = await deliveryTaskService.getDeliveryTasks({
            actor: req.user,
            filters: req.query,
        });
        return success(res, 200, {
            deliveryTasks: result.tasks,
            pagination: result.pagination,
        });
    } catch (err) {
        return next(err);
    }
};

const getDeliveryTask = async (req, res, next) => {
    try {
        const deliveryTask = await deliveryTaskService.getDeliveryTask({
            taskId: req.params.id,
            actor: req.user,
        });
        return success(res, 200, { deliveryTask });
    } catch (err) {
        return next(err);
    }
};

const createDeliveryTask = async (req, res, next) => {
    try {
        const result = await deliveryTaskService.createDeliveryTask({
            orderIds: req.body.orderIds,
            authenticatedUser: req.user,
        });
        return success(res, 201, result);
    } catch (err) {
        return next(err);
    }
};

const assignDeliveryTask = async (req, res, next) => {
    try {
        const deliveryTask = await deliveryTaskService.assignDeliveryTask({
            taskId: req.params.id,
            driverId: req.body.driverId,
            actor: req.user,
        });
        return success(res, 200, { deliveryTask });
    } catch (err) {
        return next(err);
    }
};

const startDeliveryTask = async (req, res, next) => {
    try {
        const deliveryTask = await deliveryTaskService.startDeliveryTask({
            taskId: req.params.id,
            actor: req.user,
        });
        return success(res, 200, { deliveryTask });
    } catch (err) {
        return next(err);
    }
};

const completeDeliveryTask = async (req, res, next) => {
    try {
        const deliveryTask = await deliveryTaskService.completeDeliveryTask({
            taskId: req.params.id,
            items: req.body.items,
            verificationCode: req.body.verificationCode,
            orderGroupId: req.body.orderGroupId,
            actor: req.user,
        });
        return success(res, 200, { deliveryTask });
    } catch (err) {
        return next(err);
    }
};

const retryFailedDeliveryTask = async (req, res, next) => {
    try {
        const result = await deliveryTaskService.retryFailedDeliveryTask({
            taskId: req.params.id,
            actor: req.user,
        });
        return success(res, 201, result);
    } catch (err) {
        return next(err);
    }
};

const cancelDeliveryTask = async (req, res, next) => {
    try {
        const deliveryTask = await deliveryTaskService.cancelDeliveryTask({
            taskId: req.params.id,
            actor: req.user,
        });
        return success(res, 200, { deliveryTask });
    } catch (err) {
        return next(err);
    }
};

const cancelUnavailableOrderItem = async (req, res, next) => {
    try {
        const result = await orderService.cancelOrderItem({
            orderId: req.params.orderId,
            variantId: req.params.variantId,
            driverTaskId: req.params.id,
            driver: req.user,
            actorId: req.user._id,
            cancellationReason: req.body.cancellationReason,
            idempotencyKey: req.get("Idempotency-Key"),
        });
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
};

const confirmOrderPickup = async (req, res, next) => {
    try {
        const result = await deliveryTaskService.confirmOrderPickup({
            taskId: req.params.id,
            orderId: req.params.orderId,
            actor: req.user,
        });
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
};

const createDriverPayout = async (req, res, next) => {
    try {
        const transaction = await deliveryService.createDeliveryDriverPayout({
            driverId: req.params.id,
            amount: req.body.amount,
            adminId: req.user._id,
            idempotencyKey: req.get("Idempotency-Key"),
        });
        return success(res, 200, { transaction });
    } catch (err) {
        return next(err);
    }
};

const getMyBalance = async (req, res, next) => {
    try {
        const balance = await deliveryService.getDriverBalance(req.user._id);
        return success(res, 200, { balance });
    } catch (err) {
        return next(err);
    }
};

const getDriverBalance = async (req, res, next) => {
    try {
        const balance = await deliveryService.getDriverBalance(req.params.id);
        return success(res, 200, { balance });
    } catch (err) {
        return next(err);
    }
};

module.exports = {
    getDeliveryEarningsConfig,
    updateDeliveryEarningsConfig,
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
};
