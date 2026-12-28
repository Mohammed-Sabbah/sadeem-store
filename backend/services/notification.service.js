const { publicKey: pushEnabled } = require("../config/push");
const mongoose = require("mongoose");
const Notification = require("../models/Notification.model");
const Subscription = require("../models/PushSubscription.model");
const OrderGroup = require("../models/OrderGroup.model");
const Store = require("../models/Store");
const User = require("../models/User");
const { recordAuditLog } = require("./auditLog.service");
const {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    STORE_TYPE,
    ORDER_GROUP_STATUS,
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
    [NOTIFICATION_TYPE.WALLET_REFUND_CREDITED]: {
        title: "استرداد مبلغ للمحفظة",
        message: "تعذر إتمام طلبك بعد الدفع، وأُعيد المبلغ كاملاً إلى رصيدك في المحفظة.",
    },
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
    [NOTIFICATION_TYPE.RETURN_REQUEST_CREATED]: {
        title: "طلب ترجيع / استبدال جديد",
        message: "تم تقديم طلب ترجيع أو استبدال جديد بانتظار المراجعة.",
    },
    [NOTIFICATION_TYPE.RETURN_REQUEST_UPDATED]: {
        title: "تحديث طلب الترجيع / الاستبدال",
        message: "طرأ تحديث جديد على حالة طلب الترجيع أو الاستبدال.",
    },
    [NOTIFICATION_TYPE.RETURN_REQUEST_COMPLETED]: {
        title: "اكتمال الترجيع / الاستبدال",
        message: "تم اعتماد التسوية المالية وإغلاق طلب الترجيع أو الاستبدال.",
    },
    [NOTIFICATION_TYPE.RETURN_REQUEST_REJECTED]: {
        title: "رفض طلب الترجيع / الاستبدال",
        message: "تمت مراجعة طلب الترجيع أو الاستبدال ورفضه. راجع التفاصيل.",
    },
};

function validateObjectId(value, label) {
    if (!mongoose.Types.ObjectId.isValid(value)) {
        throw new Error(`معرّف ${label} غير صالح.`);
    }
}

const { timingMessage } = require('../utils/orderTiming');

async function createNotification({
    orderGroup,
    recipientId,
    recipientRole,
    type,
    reference,
    eventKey,
    title,
    message,
    targetUrl,
    session,
}) {
    validateObjectId(recipientId, "recipient ID");
    if (!reference || typeof reference !== "object") {
        throw new Error('مرجع الإشعار غير صالح.');
    }
    validateObjectId(reference.id, "reference ID");

    const isPromo = type === NOTIFICATION_TYPE.PROMO_CAMPAIGN;
    const content = isPromo
        ? (typeof title === "string" && title.trim() && typeof message === "string" && message.trim()
            ? { title: title.trim(), message: message.trim() }
            : null)
        : notificationContent[type];
    if (!content) {
        throw new Error('نوع الإشعار غير مدعوم.');
    }
    if (
        (type.startsWith("ORDER_") &&
            (recipientRole !== ROLE.USER || reference.model !== NOTIFICATION_REFERENCE_MODEL.ORDER)) ||
        ((type === NOTIFICATION_TYPE.WALLET_DEPOSIT_APPROVED ||
            type === NOTIFICATION_TYPE.WALLET_REFUND_CREDITED) &&
            (recipientRole !== ROLE.USER || reference.model !== NOTIFICATION_REFERENCE_MODEL.TRANSACTION)) ||
        (isPromo &&
            (![ROLE.USER, ROLE.SELLER, ROLE.DRIVER].includes(recipientRole) ||
                reference.model !== NOTIFICATION_REFERENCE_MODEL.PROMO)) ||
        (type.startsWith("DELIVERY_TASK_") &&
            (recipientRole !== ROLE.DRIVER || reference.model !== NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK)) ||
        (type === NOTIFICATION_TYPE.STORE_NEW_ORDER &&
            (recipientRole !== ROLE.SELLER || reference.model !== NOTIFICATION_REFERENCE_MODEL.ORDER)) ||
        (type.startsWith("RETURN_REQUEST_") &&
            (![ROLE.USER, ROLE.SELLER, ROLE.ADMIN].includes(recipientRole) ||
                reference.model !== NOTIFICATION_REFERENCE_MODEL.RETURN_REQUEST)) ||
        (type.startsWith("ADMIN_") && recipientRole !== ROLE.ADMIN)
    ) {
        throw new Error('بيانات مستلم الإشعار أو مرجعه غير متوافقة.');
    }
    if (typeof eventKey !== "string" || eventKey.length < 1 || eventKey.length > 512) {
        throw new Error('مفتاح حدث الإشعار غير صالح.');
    }

    const safeTargetUrl = isPromo ? normalizePromoTargetUrl(targetUrl) : undefined;

    try {
        const row = {
            recipientId,
            recipientRole,
            type,
            title: content.title,
            message: type === NOTIFICATION_TYPE.STORE_NEW_ORDER
                ? content.message + '\n' + timingMessage(orderGroup)
                : content.message,
            ...(safeTargetUrl ? { targetUrl: safeTargetUrl } : {}),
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
        .select("_id type title message targetUrl reference isRead readAt createdAt")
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
    ).select("_id type title message targetUrl reference isRead readAt createdAt").lean();
    if (unread) return unread;

    const existing = await Notification.findOne(
        { _id: notificationId, recipientId }
    ).select("_id type title message targetUrl reference isRead readAt createdAt").lean();
    if (!existing) {
        const err = new Error('الإشعار غير موجود.');
        err.statusCode = 404;
        throw err;
    }
    return existing;
}

function findActiveAdmins(session = null) {
    return User.find({
        role: ROLE.ADMIN,
        status: STATUS.ACTIVE,
        isDeleted: { $ne: true },
    }).select("_id").session(session).lean();
}

async function notifyAdmins({ type, reference, eventKeyPrefix, session = null }) {
    try {
        const admins = await findActiveAdmins(session);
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

const PROMO_AUDIENCE = {
    ALL_SUBSCRIBED: "all_subscribed",
    NO_ORDERS: "no_orders",
    SELLERS_ALL: "sellers_all",
    SELLERS_GENERAL: "sellers_general",
    SELLERS_RESTAURANT: "sellers_restaurant",
    DRIVERS: "drivers",
    SPECIFIC_STORE: "specific_store",
    SPECIFIC_DRIVER: "specific_driver",
};

const PROMO_AUDIENCE_ROLE = {
    [PROMO_AUDIENCE.ALL_SUBSCRIBED]: ROLE.USER,
    [PROMO_AUDIENCE.NO_ORDERS]: ROLE.USER,
    [PROMO_AUDIENCE.SELLERS_ALL]: ROLE.SELLER,
    [PROMO_AUDIENCE.SELLERS_GENERAL]: ROLE.SELLER,
    [PROMO_AUDIENCE.SELLERS_RESTAURANT]: ROLE.SELLER,
    [PROMO_AUDIENCE.DRIVERS]: ROLE.DRIVER,
    [PROMO_AUDIENCE.SPECIFIC_STORE]: ROLE.SELLER,
    [PROMO_AUDIENCE.SPECIFIC_DRIVER]: ROLE.DRIVER,
};

function normalizePromoTargetUrl(value) {
    if (value === undefined || value === null || String(value).trim() === "") {
        return "/";
    }
    const trimmed = String(value).trim();
    if (
        trimmed.length > 200 ||
        !trimmed.startsWith("/") ||
        trimmed.startsWith("//") ||
        !/^\/[a-zA-Z0-9/_\-?=&#%]*$/.test(trimmed)
    ) {
        const err = new Error("رابط الوجهة غير صالح. يجب أن يكون مساراً داخلياً يبدأ بـ /.");
        err.statusCode = 400;
        throw err;
    }
    return trimmed;
}

async function resolvePromoRecipients(audience = PROMO_AUDIENCE.ALL_SUBSCRIBED, targetId = null) {
    const recipientRole = PROMO_AUDIENCE_ROLE[audience] || ROLE.USER;

    if (audience === PROMO_AUDIENCE.SPECIFIC_STORE) {
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            const err = new Error("معرّف المتجر أو المطعم غير صالح.");
            err.statusCode = 400;
            throw err;
        }
        const store = await Store.findOne({
            _id: targetId,
            status: STATUS.ACTIVE,
            approveStatus: APPROVE_STATUS.APPROVED,
            isDeleted: { $ne: true },
        })
            .select("ownerId")
            .lean();
        const ownerActive = store && await User.exists({
            _id: store.ownerId,
            role: ROLE.SELLER,
            status: STATUS.ACTIVE,
            isDeleted: { $ne: true },
        });
        if (!store || !ownerActive) {
            const err = new Error("المتجر أو المطعم غير موجود أو غير نشط.");
            err.statusCode = 404;
            throw err;
        }
        return { recipientIds: [store.ownerId], recipientRole: ROLE.SELLER };
    }

    if (audience === PROMO_AUDIENCE.SPECIFIC_DRIVER) {
        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            const err = new Error("معرّف مندوب التوصيل غير صالح.");
            err.statusCode = 400;
            throw err;
        }
        const driverActive = await User.exists({
            _id: targetId,
            role: ROLE.DRIVER,
            status: STATUS.ACTIVE,
            isDeleted: { $ne: true },
        });
        if (!driverActive) {
            const err = new Error("مندوب التوصيل غير موجود أو غير نشط.");
            err.statusCode = 404;
            throw err;
        }
        return { recipientIds: [new mongoose.Types.ObjectId(targetId)], recipientRole: ROLE.DRIVER };
    }

    const subscribedIds = await Subscription.distinct("recipientId");
    if (!subscribedIds.length) return { recipientIds: [], recipientRole };

    const activeUsers = await User.find({
        _id: { $in: subscribedIds },
        role: recipientRole,
        status: STATUS.ACTIVE,
        isDeleted: { $ne: true },
    })
        .select("_id")
        .lean();

    if (!activeUsers.length) return { recipientIds: [], recipientRole };
    const userIds = activeUsers.map((user) => user._id);

    if (recipientRole === ROLE.USER) {
        if (audience !== PROMO_AUDIENCE.NO_ORDERS) {
            return { recipientIds: userIds, recipientRole };
        }
        const orderedUserIds = await OrderGroup.distinct("userId", {
            userId: { $in: userIds },
            status: { $ne: ORDER_GROUP_STATUS.CANCELLED },
        });
        const orderedSet = new Set(orderedUserIds.map((id) => String(id)));
        return {
            recipientIds: userIds.filter((id) => !orderedSet.has(String(id))),
            recipientRole,
        };
    }

    if (recipientRole === ROLE.SELLER) {
        const storeFilter = {
            ownerId: { $in: userIds },
            status: STATUS.ACTIVE,
            approveStatus: APPROVE_STATUS.APPROVED,
            isDeleted: { $ne: true },
        };
        if (audience === PROMO_AUDIENCE.SELLERS_GENERAL) {
            storeFilter.storeType = STORE_TYPE.GENERAL;
        } else if (audience === PROMO_AUDIENCE.SELLERS_RESTAURANT) {
            storeFilter.storeType = STORE_TYPE.RESTAURANT;
        }
        const eligibleStores = await Store.find(storeFilter).select("ownerId").lean();
        return {
            recipientIds: eligibleStores.map((store) => store.ownerId),
            recipientRole,
        };
    }

    return { recipientIds: userIds, recipientRole };
}

async function getPromoStats() {
    const [
        allSubscribed,
        noOrdersSubscribed,
        sellersAll,
        sellersGeneral,
        sellersRestaurant,
        drivers,
    ] = await Promise.all([
        resolvePromoRecipients(PROMO_AUDIENCE.ALL_SUBSCRIBED),
        resolvePromoRecipients(PROMO_AUDIENCE.NO_ORDERS),
        resolvePromoRecipients(PROMO_AUDIENCE.SELLERS_ALL),
        resolvePromoRecipients(PROMO_AUDIENCE.SELLERS_GENERAL),
        resolvePromoRecipients(PROMO_AUDIENCE.SELLERS_RESTAURANT),
        resolvePromoRecipients(PROMO_AUDIENCE.DRIVERS),
    ]);
    return {
        pushEnabled: Boolean(pushEnabled),
        totalSubscribedCustomers: allSubscribed.recipientIds.length,
        noOrdersSubscribedCustomers: noOrdersSubscribed.recipientIds.length,
        audiences: {
            [PROMO_AUDIENCE.ALL_SUBSCRIBED]: allSubscribed.recipientIds.length,
            [PROMO_AUDIENCE.NO_ORDERS]: noOrdersSubscribed.recipientIds.length,
            [PROMO_AUDIENCE.SELLERS_ALL]: sellersAll.recipientIds.length,
            [PROMO_AUDIENCE.SELLERS_GENERAL]: sellersGeneral.recipientIds.length,
            [PROMO_AUDIENCE.SELLERS_RESTAURANT]: sellersRestaurant.recipientIds.length,
            [PROMO_AUDIENCE.DRIVERS]: drivers.recipientIds.length,
        },
    };
}

async function sendPromoCampaign({
    title,
    message,
    targetUrl = "/",
    audience = PROMO_AUDIENCE.ALL_SUBSCRIBED,
    targetId = null,
    adminId,
}) {
    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const cleanMessage = typeof message === "string" ? message.trim() : "";
    if (cleanTitle.length < 2 || cleanTitle.length > 80) {
        const err = new Error("عنوان الإشعار يجب أن يكون بين 2 و 80 حرفاً.");
        err.statusCode = 400;
        throw err;
    }
    if (cleanMessage.length < 2 || cleanMessage.length > 240) {
        const err = new Error("نص الإشعار يجب أن يكون بين 2 و 240 حرفاً.");
        err.statusCode = 400;
        throw err;
    }
    if (!Object.values(PROMO_AUDIENCE).includes(audience)) {
        const err = new Error("الفئة المستهدفة غير صالحة.");
        err.statusCode = 400;
        throw err;
    }

    const safeTargetUrl = normalizePromoTargetUrl(targetUrl);
    const { recipientIds, recipientRole } = await resolvePromoRecipients(audience, targetId);
    const campaignId = new mongoose.Types.ObjectId();

    if (recipientIds.length > 0) {
        const now = new Date();
        const BATCH_SIZE = 500;
        for (let i = 0; i < recipientIds.length; i += BATCH_SIZE) {
            const batch = recipientIds.slice(i, i + BATCH_SIZE).map((recipientId) => ({
                recipientId,
                recipientRole,
                type: NOTIFICATION_TYPE.PROMO_CAMPAIGN,
                title: cleanTitle,
                message: cleanMessage,
                targetUrl: safeTargetUrl,
                ...(pushEnabled ? { pushAt: now, pushAttempts: 0 } : {}),
                reference: {
                    model: NOTIFICATION_REFERENCE_MODEL.PROMO,
                    id: campaignId,
                },
                eventKey: `${NOTIFICATION_TYPE.PROMO_CAMPAIGN}:${campaignId}:${recipientId}`,
            }));
            await Notification.insertMany(batch, { ordered: false });
        }
    }

    if (adminId) {
        await recordAuditLog({
            actorId: adminId,
            action: "SEND_PROMO_NOTIFICATION",
            targetModel: "Notification",
            targetId: campaignId,
            summary: `إرسال إشعار (${cleanTitle}) إلى ${recipientIds.length} مشترك (${audience})`,
            metadata: {
                audience,
                ...(targetId ? { targetId: String(targetId) } : {}),
                recipientRole,
                targetUrl: safeTargetUrl,
                targetedCount: recipientIds.length,
                pushEnabled: Boolean(pushEnabled),
            },
        });
    }

    return {
        campaignId: String(campaignId),
        targetedCount: recipientIds.length,
        recipientRole,
        pushEnabled: Boolean(pushEnabled),
        audience,
        targetUrl: safeTargetUrl,
    };
}

module.exports = {
    notifyCustomer,
    notifyTaskCancelled,
    createNotification,
    notifyAdmins,
    getNotifications,
    getUnreadCount,
    markNotificationRead,
    getPromoStats,
    sendPromoCampaign,
    normalizePromoTargetUrl,
    PROMO_AUDIENCE,
};
