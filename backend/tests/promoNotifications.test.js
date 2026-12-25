const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const webPush = require("web-push");

process.env.JWT_SECRET = "promo-push-unit-tests-only-no-real-secret";
const pair = webPush.generateVAPIDKeys();
process.env.VAPID_PRIVATE_KEY = pair.privateKey;
process.env.VAPID_PUBLIC_KEY = pair.publicKey;
process.env.VAPID_SUBJECT = "mailto:test@example.org";

const push = require("../services/push.service");
const Notification = require("../models/Notification.model");
const Subscription = require("../models/PushSubscription.model");
const RefreshToken = require("../models/refreshToken.model");
const OrderGroup = require("../models/OrderGroup.model");
const Store = require("../models/Store");
const User = require("../models/User");
const AdminAuditLog = require("../models/AdminAuditLog.model");
const {
    createNotification,
    sendPromoCampaign,
    getPromoStats,
    normalizePromoTargetUrl,
    PROMO_AUDIENCE,
} = require("../services/notification.service");
const {
    ROLE,
    STATUS,
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
} = require("../constants/enums");

test("normalizePromoTargetUrl allows safe app-relative paths and rejects external URLs", () => {
    assert.equal(normalizePromoTargetUrl(), "/");
    assert.equal(normalizePromoTargetUrl(""), "/");
    assert.equal(normalizePromoTargetUrl(" /explore "), "/explore");
    assert.equal(normalizePromoTargetUrl("/store/123?tab=offers"), "/store/123?tab=offers");
    assert.throws(() => normalizePromoTargetUrl("https://evil.example"), { statusCode: 400 });
    assert.throws(() => normalizePromoTargetUrl("//evil.example"), { statusCode: 400 });
    assert.throws(() => normalizePromoTargetUrl("explore"), { statusCode: 400 });
});

test("createNotification supports PROMO_CAMPAIGN with custom title, message, and targetUrl", async (t) => {
    const recipientId = new mongoose.Types.ObjectId();
    const campaignId = new mongoose.Types.ObjectId();
    let inserted = null;
    t.mock.method(Notification, "updateOne", async (_filter, update) => {
        inserted = update.$setOnInsert;
        return { acknowledged: true };
    });

    await createNotification({
        recipientId,
        recipientRole: ROLE.USER,
        type: NOTIFICATION_TYPE.PROMO_CAMPAIGN,
        reference: { model: NOTIFICATION_REFERENCE_MODEL.PROMO, id: campaignId },
        eventKey: `PROMO_CAMPAIGN:${campaignId}:${recipientId}`,
        title: "عرض خاص",
        message: "توصيلك الأول مجاني اليوم!",
        targetUrl: "/explore",
    });

    assert.equal(inserted.title, "عرض خاص");
    assert.equal(inserted.message, "توصيلك الأول مجاني اليوم!");
    assert.equal(inserted.targetUrl, "/explore");
    assert.ok(inserted.pushAt instanceof Date);
});

test("sendPromoCampaign filters no_orders audience, inserts notifications, and records audit log", async (t) => {
    const userWithOrder = new mongoose.Types.ObjectId();
    const userWithoutOrder = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();

    t.mock.method(Subscription, "distinct", async () => [userWithOrder, userWithoutOrder]);
    t.mock.method(User, "find", () => ({
        select: () => ({
            lean: async () => [{ _id: userWithOrder }, { _id: userWithoutOrder }],
        }),
    }));
    t.mock.method(OrderGroup, "distinct", async () => [userWithOrder]);

    let insertedDocs = [];
    t.mock.method(Notification, "insertMany", async (docs) => {
        insertedDocs = docs;
        return docs;
    });

    let auditPayload = null;
    t.mock.method(AdminAuditLog, "create", async (doc) => {
        auditPayload = doc;
        return doc;
    });

    const result = await sendPromoCampaign({
        title: "إلك معزّة خاصة 💛",
        message: "توصيلك الأول مجاني!",
        targetUrl: "/explore",
        audience: PROMO_AUDIENCE.NO_ORDERS,
        adminId,
    });

    assert.equal(result.targetedCount, 1);
    assert.equal(result.audience, PROMO_AUDIENCE.NO_ORDERS);
    assert.equal(result.targetUrl, "/explore");
    assert.equal(insertedDocs.length, 1);
    assert.equal(String(insertedDocs[0].recipientId), String(userWithoutOrder));
    assert.equal(insertedDocs[0].type, NOTIFICATION_TYPE.PROMO_CAMPAIGN);
    assert.equal(insertedDocs[0].reference.model, NOTIFICATION_REFERENCE_MODEL.PROMO);
    assert.equal(insertedDocs[0].targetUrl, "/explore");
    assert.equal(auditPayload.action, "SEND_PROMO_NOTIFICATION");
});

test("getPromoStats returns counts for all subscribed and no-order customers", async (t) => {
    const u1 = new mongoose.Types.ObjectId();
    const u2 = new mongoose.Types.ObjectId();

    t.mock.method(Subscription, "distinct", async () => [u1, u2]);
    t.mock.method(User, "find", () => ({
        select: () => ({
            lean: async () => [{ _id: u1 }, { _id: u2 }],
        }),
    }));
    t.mock.method(OrderGroup, "distinct", async () => [u1]);
    t.mock.method(Store, "find", () => ({
        select: () => ({
            lean: async () => [{ ownerId: u1 }],
        }),
    }));

    const stats = await getPromoStats();
    assert.equal(stats.pushEnabled, true);
    assert.equal(stats.totalSubscribedCustomers, 2);
    assert.equal(stats.noOrdersSubscribedCustomers, 1);
    assert.equal(stats.audiences.sellers_restaurant, 1);
    assert.equal(stats.audiences.drivers, 2);
});

test("sendPromoCampaign targets restaurants and drivers with matching recipientRole", async (t) => {
    const sellerId = new mongoose.Types.ObjectId();
    const driverId = new mongoose.Types.ObjectId();

    t.mock.method(Subscription, "distinct", async () => [sellerId, driverId]);
    t.mock.method(User, "find", (query) => ({
        select: () => ({
            lean: async () => (query.role === ROLE.SELLER ? [{ _id: sellerId }] : [{ _id: driverId }]),
        }),
    }));
    t.mock.method(Store, "find", (query) => ({
        select: () => ({
            lean: async () => {
                assert.equal(query.storeType, "restaurant");
                return [{ ownerId: sellerId }];
            },
        }),
    }));

    const batches = [];
    t.mock.method(Notification, "insertMany", async (docs) => {
        batches.push(...docs);
        return docs;
    });

    const restaurantRes = await sendPromoCampaign({
        title: "تنبيه للمطاعم",
        message: "تحديث ساعات العمل",
        targetUrl: "/merchant/orders",
        audience: PROMO_AUDIENCE.SELLERS_RESTAURANT,
    });
    assert.equal(restaurantRes.recipientRole, ROLE.SELLER);
    assert.equal(restaurantRes.targetedCount, 1);
    assert.equal(batches[0].recipientRole, ROLE.SELLER);

    const driverRes = await sendPromoCampaign({
        title: "تنبيه للمناديب",
        message: "مكافأة توصيل اليوم",
        targetUrl: "/driver",
        audience: PROMO_AUDIENCE.DRIVERS,
    });
    assert.equal(driverRes.recipientRole, ROLE.DRIVER);
    assert.equal(driverRes.targetedCount, 1);
    assert.equal(batches[1].recipientRole, ROLE.DRIVER);
});

test("sendPromoCampaign targets a specific store or driver by targetId and rejects missing targets", async (t) => {
    const storeId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const driverId = new mongoose.Types.ObjectId();

    t.mock.method(Store, "findOne", (query) => ({
        select: () => ({
            lean: async () => (String(query._id) === String(storeId) ? { ownerId } : null),
        }),
    }));
    t.mock.method(User, "exists", async (query) => {
        if (query.role === ROLE.SELLER) return String(query._id) === String(ownerId);
        if (query.role === ROLE.DRIVER) return String(query._id) === String(driverId);
        return false;
    });

    const inserted = [];
    t.mock.method(Notification, "insertMany", async (docs) => {
        inserted.push(...docs);
        return docs;
    });

    const storeRes = await sendPromoCampaign({
        title: "تنبيه خاص للمتجر",
        message: "يرجى مراجعة الطلبات المعلقة",
        targetUrl: "/merchant/orders",
        audience: PROMO_AUDIENCE.SPECIFIC_STORE,
        targetId: String(storeId),
    });
    assert.equal(storeRes.targetedCount, 1);
    assert.equal(storeRes.recipientRole, ROLE.SELLER);
    assert.equal(String(inserted[0].recipientId), String(ownerId));

    const driverRes = await sendPromoCampaign({
        title: "تنبيه خاص للمندوب",
        message: "تواصل مع الإدارة بخصوص المهمة",
        targetUrl: "/driver",
        audience: PROMO_AUDIENCE.SPECIFIC_DRIVER,
        targetId: String(driverId),
    });
    assert.equal(driverRes.targetedCount, 1);
    assert.equal(driverRes.recipientRole, ROLE.DRIVER);
    assert.equal(String(inserted[1].recipientId), String(driverId));

    await assert.rejects(
        () =>
            sendPromoCampaign({
                title: "تنبيه",
                message: "رسالة",
                audience: PROMO_AUDIENCE.SPECIFIC_STORE,
                targetId: String(new mongoose.Types.ObjectId()),
            }),
        { statusCode: 404 }
    );

    await assert.rejects(
        () =>
            sendPromoCampaign({
                title: "تنبيه",
                message: "رسالة",
                audience: PROMO_AUDIENCE.SPECIFIC_DRIVER,
                targetId: "not-an-id",
            }),
        { statusCode: 400 }
    );
});

test("push dispatcher delivers PROMO_CAMPAIGN with promoId and targetUrl", async (t) => {
    const recipientId = new mongoose.Types.ObjectId();
    const promoId = new mongoose.Types.ObjectId();
    const deviceId = new mongoose.Types.ObjectId();
    const keys = { p256dh: pair.publicKey, auth: Buffer.alloc(16).toString("base64url") };

    const job = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        type: NOTIFICATION_TYPE.PROMO_CAMPAIGN,
        reference: { model: NOTIFICATION_REFERENCE_MODEL.PROMO, id: promoId },
        recipientId,
        recipientRole: ROLE.USER,
        title: "عرض سديم",
        message: "اطلب الآن!",
        targetUrl: "/explore",
        pushAttempts: 1,
    };

    const lean = (data) => ({ lean: async () => data });
    t.mock.method(Notification, "findOneAndUpdate", () => lean(job));
    t.mock.method(Notification, "updateOne", async () => ({}));
    t.mock.method(User, "exists", async () => true);
    t.mock.method(RefreshToken, "exists", async () => true);
    t.mock.method(Subscription, "find", () =>
        lean([{
            _id: deviceId,
            familyId: deviceId,
            keys,
            endpoint: "https://fcm.googleapis.com/fcm/send/promo-test",
        }])
    );

    let sentPayload = null;
    t.mock.method(webPush, "sendNotification", async (_sub, rawPayload) => {
        sentPayload = JSON.parse(rawPayload);
    });

    await push.dispatchOne();
    assert.equal(sentPayload.type, NOTIFICATION_TYPE.PROMO_CAMPAIGN);
    assert.equal(sentPayload.promoId, String(promoId));
    assert.equal(sentPayload.targetUrl, "/explore");
    assert.equal(sentPayload.title, "عرض سديم");
    assert.equal(sentPayload.message, "اطلب الآن!");
});
