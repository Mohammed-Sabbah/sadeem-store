const { success } = require("../utils/responses");
const notificationService = require("../services/notification.service");

async function getNotifications(req, res, next) {
    try {
        const result = await notificationService.getNotifications({
            recipientId: req.user._id,
            limit: req.query.limit,
            cursor: req.query.cursor,
        });
        return success(res, 200, {
            notifications: result.notifications,
            pagination: result.pagination,
        });
    } catch (err) {
        return next(err);
    }
}

async function getUnreadCount(req, res, next) {
    try {
        const unreadCount = await notificationService.getUnreadCount({
            recipientId: req.user._id,
        });
        return success(res, 200, { unreadCount });
    } catch (err) {
        return next(err);
    }
}

async function markNotificationRead(req, res, next) {
    try {
        const notification = await notificationService.markNotificationRead({
            recipientId: req.user._id,
            notificationId: req.params.id,
        });
        return success(res, 200, { notification });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getNotifications,
    getUnreadCount,
    markNotificationRead,
};
