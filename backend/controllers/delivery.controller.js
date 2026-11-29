const deliveryTaskService = require("../services/deliveryTask.service");
const deliveryService = require("../services/delivery.service");
const orderService = require("../services/order.service");
const { success } = require("../utils/responses");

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
        const deliveryTask = await deliveryTaskService.createDeliveryTask({
            orderIds: req.body.orderIds,
            driverId: req.body.driverId,
            authenticatedUser: req.user,
        });
        return success(res, 201, { deliveryTask });
    } catch (err) {
        return next(err);
    }
};

const completeDeliveryTask = async (req, res, next) => {
    try {
        const deliveryTask = await deliveryTaskService.completeDeliveryTask({
            taskId: req.params.id,
            items: req.body.items,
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
            cancellationReason: req.body.cancellationReason,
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
    getDeliveryTasks,
    getDeliveryTask,
    createDeliveryTask,
    completeDeliveryTask,
    cancelUnavailableOrderItem,
    createDriverPayout,
    getMyBalance,
    getDriverBalance,
};
