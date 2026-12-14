const deliveryTaskService = require("../services/deliveryTask.service");
const deliveryBoardService = require("../services/deliveryBoard.service");
const deliveryService = require("../services/delivery.service");
const orderService = require("../services/order.service");
const deliveryEarningsConfigService = require("../services/deliveryEarningsConfig.service");
const { recordAuditLog } = require("../services/auditLog.service");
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
        await recordAuditLog({
            actorId: req.user?._id,
            action: "delivery_earnings_updated",
            targetModel: "DeliveryEarningsConfig",
            targetId: req.params.deliveryType,
            summary: `تعديل نسب أرباح التوصيل لمسار ${req.params.deliveryType}`,
            metadata: req.body,
        });
        return success(res, 200, config);
    } catch (err) {
        return next(err);
    }
};

const getDeliveryBoard = async (req, res, next) => {
    try {
        const selectedOrderIds = typeof req.query.selectedOrderIds === "string" && req.query.selectedOrderIds.trim()
            ? req.query.selectedOrderIds.split(",").map((id) => id.trim()).filter(Boolean)
            : [];
        const board = await deliveryBoardService.getDeliveryBoard({
            hubRegionId: req.query.hubRegionId || "",
            type: req.query.type || "",
            search: req.query.search || "",
            attention: req.query.attention || "",
            selectedOrderIds,
            actor: req.user,
        });
        return success(res, 200, board);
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
            ...(result.statusCounts ? { statusCounts: result.statusCounts } : {}),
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
            driverId: req.body.driverId || null,
            authenticatedUser: req.user,
        });
        const createdTask = result?.deliveryTask || result?.task;
        await recordAuditLog({
            actorId: req.user?._id,
            action: "delivery_task_created",
            targetModel: "DeliveryTask",
            targetId: createdTask?._id || req.body.orderIds?.[0] || "unknown",
            summary: req.body.driverId
                ? `إنشاء وإسناد مهمة توصيل لـ ${req.body.orderIds?.length || 0} طلب`
                : `إنشاء مهمة توصيل غير مسندة لـ ${req.body.orderIds?.length || 0} طلب`,
            metadata: {
                driverId: req.body.driverId || null,
                orderCount: req.body.orderIds?.length || 0,
            },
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
        await recordAuditLog({
            actorId: req.user?._id,
            action: "delivery_task_assigned",
            targetModel: "DeliveryTask",
            targetId: req.params.id,
            summary: `إسناد / تغيير سائق مهمة التوصيل T-${String(req.params.id).slice(-4)}`,
            metadata: { driverId: req.body.driverId },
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
        const retriedTask = result?.deliveryTask || result?.task;
        await recordAuditLog({
            actorId: req.user?._id,
            action: "delivery_task_retried",
            targetModel: "DeliveryTask",
            targetId: req.params.id,
            summary: `إعادة محاولة مهمة التوصيل الفاشلة T-${String(req.params.id).slice(-4)}`,
            metadata: { newTaskId: retriedTask?._id || null },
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
        await recordAuditLog({
            actorId: req.user?._id,
            action: "delivery_task_cancelled",
            targetModel: "DeliveryTask",
            targetId: req.params.id,
            summary: `إلغاء مهمة التوصيل T-${String(req.params.id).slice(-4)}`,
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
        await recordAuditLog({
            actorId: req.user?._id,
            action: "driver_payout_created",
            targetModel: "Transaction",
            targetId: transaction._id,
            summary: `صرف مستحقات مندوب توصيل بمبلغ ${transaction.amount} ₪`,
            metadata: { driverId: req.params.id, amount: transaction.amount },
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
    getDeliveryBoard,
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
