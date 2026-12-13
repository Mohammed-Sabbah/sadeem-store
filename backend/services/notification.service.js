const mongoose = require("mongoose");
const Notification = require("../models/Notification.model");
const {
    ROLE,
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
} = require("../constants/enums");

const notificationContent = {
    [NOTIFICATION_TYPE.DELIVERY_TASK_ASSIGNED]: {
        title: "مهمة توصيل جديدة",
        message: "تم إسناد مهمة توصيل جديدة إليك.",
    },
    [NOTIFICATION_TYPE.STORE_NEW_ORDER]: {
        title: "طلب جديد",
        message: "لديك طلب جديد، يرجى مراجعته.",
    },
};

function validateObjectId(value, label) {
    if (!mongoose.Types.ObjectId.isValid(value)) {
        throw new Error(`A valid ${label} is required`);
    }
}

async function createNotification({
    recipientId,
    recipientRole,
    type,
    reference,
    eventKey,
    session,
}) {
    validateObjectId(recipientId, "recipient ID");
    if (!reference || typeof reference !== "object") {
        throw new Error("A valid notification reference is required");
    }
    validateObjectId(reference.id, "reference ID");

    const content = notificationContent[type];
    if (!content) {
        throw new Error("Unsupported notification type");
    }
    if (
        (type === NOTIFICATION_TYPE.DELIVERY_TASK_ASSIGNED &&
            (recipientRole !== ROLE.DRIVER || reference.model !== NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK)) ||
        (type === NOTIFICATION_TYPE.STORE_NEW_ORDER &&
            (recipientRole !== ROLE.SELLER || reference.model !== NOTIFICATION_REFERENCE_MODEL.ORDER))
    ) {
        throw new Error("Notification recipient or reference is incompatible");
    }
    if (typeof eventKey !== "string" || eventKey.length < 1 || eventKey.length > 512) {
        throw new Error("A valid notification event key is required");
    }

    try {
        const [notification] = await Notification.create([{
            recipientId,
            recipientRole,
            type,
            title: content.title,
            message: content.message,
            reference,
            eventKey,
        }], session ? { session } : undefined);
        return notification;
    } catch (err) {
        if (
            err.code === 11000 &&
            (
                err.keyPattern?.eventKey === 1 ||
                err.keyValue?.eventKey
            )
        ) {
            const duplicateQuery = Notification.findOne({ eventKey });
            if (session) duplicateQuery.session(session);
            return duplicateQuery.lean();
        }
        throw err;
    }
}

function encodeCursor(document) {
    const payload = JSON.stringify({
        createdAt: document.createdAt.toISOString(),
        id: document._id.toString(),
    });
    return Buffer.from(payload).toString("base64url");
}

function decodeCursor(cursor) {
    try {
        const payload = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
        const createdAt = new Date(payload.createdAt);
        if (
            !payload ||
            !mongoose.Types.ObjectId.isValid(payload.id) ||
            Number.isNaN(createdAt.getTime())
        ) {
            return null;
        }
        return { createdAt, id: payload.id };
    } catch {
        return null;
    }
}

async function getNotifications({ recipientId, limit = 20, cursor }) {
    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
        throw new Error("A valid recipient ID is required");
    }
    const parsedLimit = Number(limit);
    const pageSize = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 20;

    const filter = { recipientId };
    if (cursor) {
        const decoded = decodeCursor(cursor);
        if (!decoded) {
            const err = new Error("Invalid notification cursor");
            err.statusCode = 400;
            throw err;
        }
        filter.$or = [
            { createdAt: { $lt: decoded.createdAt } },
            { createdAt: decoded.createdAt, _id: { $lt: decoded.id } },
        ];
    }

    const notifications = await Notification.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .limit(pageSize + 1)
        .select("_id type title message reference isRead readAt createdAt")
        .lean();

    const hasMore = notifications.length > pageSize;
    const page = hasMore ? notifications.slice(0, pageSize) : notifications;
    return {
        notifications: page,
        pagination: {
            nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null,
            hasMore,
        },
    };
}

async function getUnreadCount({ recipientId }) {
    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
        throw new Error("A valid recipient ID is required");
    }
    return Notification.countDocuments({ recipientId, isRead: false });
}

async function markNotificationRead({ recipientId, notificationId }) {
    if (!mongoose.Types.ObjectId.isValid(recipientId) ||
        !mongoose.Types.ObjectId.isValid(notificationId)) {
        const err = new Error("Notification not found");
        err.statusCode = 404;
        throw err;
    }

    const unread = await Notification.findOneAndUpdate(
        { _id: notificationId, recipientId, isRead: false },
        { $set: { isRead: true, readAt: new Date() } },
        { new: true, runValidators: true }
    ).select("_id type title message reference isRead readAt createdAt").lean();
    if (unread) return unread;

    const existing = await Notification.findOne(
        { _id: notificationId, recipientId }
    ).select("_id type title message reference isRead readAt createdAt").lean();
    if (!existing) {
        const err = new Error("Notification not found");
        err.statusCode = 404;
        throw err;
    }
    return existing;
}

module.exports = {
    createNotification,
    getNotifications,
    getUnreadCount,
    markNotificationRead,
};
