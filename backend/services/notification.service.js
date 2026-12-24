const { publicKey: pushEnabled } = require("../config/push");
const mongoose = require("mongoose");
const Notification = require("../models/Notification.model");
const User = require("../models/User");
const {
    ROLE,
    STATUS,
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
} = require("../constants/enums");

const notificationContent = {
    [NOTIFICATION_TYPE.DELIVERY_TASK_CANCELLED]: { title: "إلغاء مهمة توصيل", message: "أُلغيت مهمة توصيل مسندة إليك." },
    [NOTIFICATION_TYPE.ORDER_CONFIRMED]: { title: "تأكيد الطلب", message: "تم استلام طلبك بنجاح." },
    [NOTIFICATION_TYPE.ORDER_PREPARING]: { title: "تجهيز الطلب", message: "بدأ المطعم تجهيز طلبك." },
    [NOTIFICATION_TYPE.ORDER_OUT_FOR_DELIVERY]: { title: "توصيل الطلب", message: "بدأ المندوب مرحلة توصيل طلبك." },
    [NOTIFICATION_TYPE.ORDER_DELIVERED]: { title: "تم التسليم", message: "تم تسليم طلبك." },
    [NOTIFICATION_TYPE.ORDER_CANCELLED]: { title: "إلغاء الطلب", message: "أُلغي طلبك. راجع تفاصيل الطلب." },
    [NOTIFICATION_TYPE.WALLET_DEPOSIT_APPROVED]: { title: "شحن المحفظة", message: "تم اعتماد شحن محفظتك." },
    [NOTIFICATION_TYPE.DELIVERY_TASK_ASSIGNED]: {
        title: "مهمة توصيل جديدة",
        message: "تم إسناد مهمة توصيل جديدة إليك.",
    },
    [NOTIFICATION_TYPE.STORE_NEW_ORDER]: {
        title: "طلب جديد",
        message: "لديك طلب جديد، يرجى مراجعته.",
    },
    [NOTIFICATION_TYPE.ADMIN_NEW_DEPOSIT]: {
        title: "طلب شحن رصيد جديد",
        message: "قدّم زبون طلب شحن محفظة بانتظار المراجعة.",
    },
    [NOTIFICATION_TYPE.ADMIN_NEW_WITHDRAWAL]: {
        title: "طلب سحب رصيد جديد",
        message: "قدّم زبون طلب سحب رصيد بانتظار المراجعة.",
    },
    [NOTIFICATION_TYPE.ADMIN_TASK_FAILED]: {
        title: "فشل مهمة توصيل",
        message: "انتهت مهمة توصيل بوجود طلبات فاشلة تحتاج إعادة محاولة.",
    },
};

function validateObjectId(value, label) {
    if (!mongoose.Types.ObjectId.isValid(value)) {
        throw new Error(`معرّف ${label} غير صالح.`);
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
        throw new Error('مرجع الإشعار غير صالح.');
    }
    validateObjectId(reference.id, "reference ID");

    const content = notificationContent[type];
    if (!content) {
        throw new Error('نوع الإشعار غير مدعوم.');
    }
    if (
        (type.startsWith("ORDER_") &&
            (recipientRole !== ROLE.USER || reference.model !== NOTIFICATION_REFERENCE_MODEL.ORDER)) ||
        (type === NOTIFICATION_TYPE.WALLET_DEPOSIT_APPROVED &&
            (recipientRole !== ROLE.USER || reference.model !== NOTIFICATION_REFERENCE_MODEL.TRANSACTION)) ||
        (type.startsWith("DELIVERY_TASK_") &&
            (recipientRole !== ROLE.DRIVER || reference.model !== NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK)) ||
        (type === NOTIFICATION_TYPE.STORE_NEW_ORDER &&
            (recipientRole !== ROLE.SELLER || reference.model !== NOTIFICATION_REFERENCE_MODEL.ORDER)) ||
        (type.startsWith("ADMIN_") && recipientRole !== ROLE.ADMIN)
    ) {
        throw new Error('بيانات مستلم الإشعار أو مرجعه غير متوافقة.');
    }
    if (typeof eventKey !== "string" || eventKey.length < 1 || eventKey.length > 512) {
        throw new Error('مفتاح حدث الإشعار غير صالح.');
    }

    try {
        const row = {
            recipientId,
            recipientRole,
            type,
            title: content.title,
            message: content.message,
            ...(recipientRole !== ROLE.ADMIN && pushEnabled
                ? { pushAt: new Date(), pushAttempts: 0 } : {}),
            reference,
            eventKey,
        };
        // Retries and replacement delivery legs may repeat an event. Avoid duplicate-key
        // errors aborting a transaction, and never requeue a completed notification.
        if (recipientRole === ROLE.USER || type === NOTIFICATION_TYPE.DELIVERY_TASK_CANCELLED) {
            return await Notification.updateOne({ eventKey }, { $setOnInsert: row },
                { session, upsert: true, runValidators: true });
        }
        const [notification] = await Notification.create([row], session ? { session } : undefined);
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
        throw new Error('معرّف مستلم الإشعار غير صالح.');
    }
    const parsedLimit = Number(limit);
    const pageSize = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 20;

    const filter = { recipientId };
    if (cursor) {
        const decoded = decodeCursor(cursor);
        if (!decoded) {
            const err = new Error('مؤشر الإشعارات غير صالح.');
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
        throw new Error('معرّف مستلم الإشعار غير صالح.');
    }
    return Notification.countDocuments({ recipientId, isRead: false });
}

async function markNotificationRead({ recipientId, notificationId }) {
    if (!mongoose.Types.ObjectId.isValid(recipientId) ||
        !mongoose.Types.ObjectId.isValid(notificationId)) {
        const err = new Error('الإشعار غير موجود.');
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
        const err = new Error('الإشعار غير موجود.');
        err.statusCode = 404;
        throw err;
    }
    return existing;
}

async function notifyAdmins({ type, reference, eventKeyPrefix, session = null }) {
    try {
        const admins = await User.find({
            role: ROLE.ADMIN,
            status: STATUS.ACTIVE,
            isDeleted: { $ne: true },
        })
            .select("_id")
            .lean();
        await Promise.all(
            admins.map((admin) =>
                createNotification({
                    recipientId: admin._id,
                    recipientRole: ROLE.ADMIN,
                    type,
                    reference,
                    eventKey: `${eventKeyPrefix}:${admin._id.toString()}`,
                    session,
                }).catch(() => null)
            )
        );
    } catch {
        // Admin notification errors should never fail primary business operations
    }
}

function notifyCustomer(type, document, session) {
    if (!pushEnabled) return;
    const model = type === NOTIFICATION_TYPE.WALLET_DEPOSIT_APPROVED
        ? NOTIFICATION_REFERENCE_MODEL.TRANSACTION : NOTIFICATION_REFERENCE_MODEL.ORDER;
    return createNotification({
        recipientId: document.userId, recipientRole: ROLE.USER, type,
        reference: { model, id: document._id }, eventKey: type + ":" + document._id, session,
    });
}

function notifyTaskCancelled(task, session) {
    if (!task.driverId) return;
    return createNotification({
        recipientId: task.driverId, recipientRole: ROLE.DRIVER, type: NOTIFICATION_TYPE.DELIVERY_TASK_CANCELLED,
        reference: { model: NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK, id: task._id },
        eventKey: "DELIVERY_TASK_CANCELLED:" + task._id, session,
    });
}

module.exports = {
    notifyCustomer,
    notifyTaskCancelled,
    createNotification,
    notifyAdmins,
    getNotifications,
    getUnreadCount,
    markNotificationRead,
};
