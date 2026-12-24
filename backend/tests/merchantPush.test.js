const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const webPush = require("web-push");
process.env.JWT_SECRET = "merchant-push-unit-tests-only-no-real-secret";
const pair = webPush.generateVAPIDKeys();
process.env.VAPID_PRIVATE_KEY = pair.privateKey;
process.env.VAPID_PUBLIC_KEY = pair.publicKey;
process.env.VAPID_SUBJECT = "mailto:test@example.org";
const push = require("../services/push.service");
const Notification = require("../models/Notification.model");
const Subscription = require("../models/PushSubscription.model");
const RefreshToken = require("../models/refreshToken.model");
const User = require("../models/User");
const Store = require("../models/Store");
const { createNotification, notifyCustomer, notifyTaskCancelled } = require("../services/notification.service");
const { ROLE, STATUS, APPROVE_STATUS, NOTIFICATION_TYPE, NOTIFICATION_REFERENCE_MODEL } = require("../constants/enums");
const recipientId = new mongoose.Types.ObjectId();
const reference = { model: NOTIFICATION_REFERENCE_MODEL.ORDER, id: new mongoose.Types.ObjectId() };
const type = NOTIFICATION_TYPE.STORE_NEW_ORDER;
const keys = { p256dh: pair.publicKey, auth: Buffer.alloc(16).toString("base64url") };
const device = id => ({ _id: id, familyId: id, keys, endpoint: "https://fcm.googleapis.com/fcm/send/" + id });

test("only browser endpoints and subscription key shapes are accepted", () => {
    assert.equal(push.publicKey, pair.publicKey);
    assert.ok(push.validKeys(keys));
    assert.ok(!push.validKeys({ auth: {}, p256dh: keys.p256dh }));
    for (const host of ["fcm.googleapis.com", "web.push.apple.com", "updates.push.services.mozilla.com", "wns2-x.notify.windows.com"]) {
        assert.ok(push.validEndpoint("https://" + host + "/test"));
    }
    for (const host of ["localhost", "127.0.0.1", "push.apple.com.other.org", "push.apple.com@localhost", "push.apple.com:8080"]) {
        assert.ok(!push.validEndpoint("https://" + host + "/test"));
    }
});

test("order notification schedules delivery in the original transaction without sending", async t => {
    const session = {};
    const eventKey = type + ":" + reference.id;
    const remote = t.mock.method(webPush, "sendNotification", async () => {});
    t.mock.method(Notification, "create", async (rows, options) => {
        assert.equal(options.session, session);
        return rows;
    });
    const row = await createNotification({ recipientId, recipientRole: ROLE.SELLER, type, reference, session, eventKey });
    assert.equal(row.eventKey, eventKey);
    assert.ok(row.pushAt instanceof Date);
    assert.equal(row.pushAttempts, 0);
    assert.equal(remote.mock.callCount(), 0);
});

test("retry excludes successful, expired and signed-out devices and stops after four tries", async t => {
    const job = { _id: "job", createdAt: new Date(), type, reference, recipientId, recipientRole: ROLE.SELLER, pushAttempts: 1 };
    const lean = data => ({ lean: async () => data });
    t.mock.method(Notification, "findOneAndUpdate", () => lean(job));
    const saved = t.mock.method(Notification, "updateOne", async () => {});
    t.mock.method(User, "exists", async () => true);
    t.mock.method(Store, "findOne", async () => ({ status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED }));
    t.mock.method(RefreshToken, "exists", async q => q.familyId !== "logout");
    t.mock.method(Subscription, "find", q => lean(["ok", "expired", "busy", "logout"]
        .filter(id => !q._id.$nin.includes(id)).map(device)));
    const removed = t.mock.method(Subscription, "deleteOne", async () => {});
    const remote = t.mock.method(webPush, "sendNotification", async ({ endpoint }) => {
        if (endpoint.endsWith("expired")) throw { statusCode: 410 };
        if (endpoint.endsWith("busy")) throw { statusCode: 503 };
    });
    await push.dispatchOne();
    assert.equal(remote.mock.callCount(), 3);
    assert.equal(removed.mock.callCount(), 2);
    job.pushedDevices = saved.mock.calls[0].arguments[1].$addToSet.pushedDevices.$each;
    assert.deepEqual(job.pushedDevices, ["ok", "expired", "logout"]);
    job.pushAttempts = 4;
    await push.dispatchOne();
    assert.equal(remote.mock.callCount(), 4);
    assert.equal(saved.mock.calls[1].arguments[1].$unset.pushAt, 1);
});

test("new task cancellation and customer events use idempotent writes in the caller session", async t => {
    const session = {};
    const record = { _id: reference.id, userId: recipientId };
    const saved = t.mock.method(Notification, "updateOne", async () => ({}));
    await notifyTaskCancelled(record, session);
    assert.equal(saved.mock.callCount(), 0);
    await notifyTaskCancelled({ ...record, driverId: recipientId }, session);
    for (const event of ["ORDER_CONFIRMED", "ORDER_PREPARING", "ORDER_OUT_FOR_DELIVERY",
        "ORDER_DELIVERED", "ORDER_CANCELLED", "WALLET_DEPOSIT_APPROVED"]) {
        await notifyCustomer(event, record, session);
    }
    assert.equal(saved.mock.callCount(), 7);
    for (const { arguments: [filter, update, options] } of saved.mock.calls) {
        const row = update.$setOnInsert;
        assert.equal(row.recipientId, recipientId);
        assert.equal(row.recipientRole, row.type.startsWith("DELIVERY") ? ROLE.DRIVER : ROLE.USER);
        assert.equal(row.reference.model, row.type.startsWith("ORDER_") ? "Order" :
            row.type.startsWith("WALLET") ? "Transaction" : "DeliveryTask");
        assert.equal(filter.eventKey, row.type + ":" + record._id);
        assert.ok(row.pushAt instanceof Date);
        assert.equal(options.session, session);
        assert.equal(options.upsert, true);
        assert.equal(update.$set, undefined);
    }
});

test("delivery confirmation requires a successful transition with every leg completed", async t => {
    const Order = require("../models/order.model");
    const { markOrderDeliveredIfComplete } = require("../services/deliveryTask.orderProgression.service");
    const { DELIVERY_LEG_STATUS, ORDER_STATUS } = require("../constants/enums");
    const session = {};
    const leg = { status: DELIVERY_LEG_STATUS.READY };
    const order = { _id: reference.id, userId: recipientId, status: ORDER_STATUS.IN_DELIVERY, deliveryPlan: { legs: [leg] } };
    t.mock.method(Order, "findById", () => ({ select: () => ({ session: () => ({ lean: async () => order }) }) }));
    let matchedCount = 0;
    t.mock.method(Order, "updateOne", async () => ({ matchedCount }));
    const saved = t.mock.method(Notification, "updateOne", async () => ({}));
    assert.equal(await markOrderDeliveredIfComplete(order._id, session), false);
    leg.status = DELIVERY_LEG_STATUS.COMPLETED;
    assert.equal(await markOrderDeliveredIfComplete(order._id, session), false);
    assert.equal(saved.mock.callCount(), 0);
    matchedCount = 1;
    assert.equal(await markOrderDeliveredIfComplete(order._id, session), true);
    assert.equal(saved.mock.calls[0].arguments[1].$setOnInsert.type, "ORDER_DELIVERED");
    assert.equal(saved.mock.calls[0].arguments[2].session, session);
});

test("dispatcher checks driver assignment and routes by role without seller lookups", async t => {
    const DeliveryTask = require("../models/delivery.model");
    const event = new mongoose.Types.ObjectId().toString();
    const job = { _id: "job", createdAt: new Date(), type: "DELIVERY_TASK_ASSIGNED",
        eventKey: "DELIVERY_TASK_ASSIGNED:" + event, reference: { id: reference.id, model: "DeliveryTask" },
        recipientId, recipientRole: ROLE.DRIVER, pushAttempts: 1 };
    const lean = data => ({ lean: async () => data });
    t.mock.method(Notification, "findOneAndUpdate", () => lean(job));
    t.mock.method(Notification, "updateOne", async () => {});
    t.mock.method(User, "exists", async q => q.role === job.recipientRole);
    t.mock.method(RefreshToken, "exists", async () => true);
    t.mock.method(Subscription, "find", () => lean([device("ok")]));
    let assignment = false;
    t.mock.method(DeliveryTask, "exists", async q => assignment && q.assignmentEventId === event && q.driverId === recipientId);
    const calls = [];
    t.mock.method(webPush, "sendNotification", async (_, body) => calls.push(JSON.parse(body)));
    await push.dispatchOne();
    assert.equal(calls.length, 0);
    assignment = true;
    await push.dispatchOne();
    assert.equal(calls[0].taskId, String(reference.id));
    assert.equal(calls[0].recipientRole, ROLE.DRIVER);
    job.type = "ORDER_CONFIRMED";
    job.recipientRole = ROLE.USER;
    job.reference.model = "Order";
    await push.dispatchOne();
    assert.equal(calls[1].orderId, String(reference.id));
    assert.equal(calls[1].recipientRole, ROLE.USER);
    job.type = "WALLET_DEPOSIT_APPROVED";
    job.reference.model = "Transaction";
    await push.dispatchOne();
    assert.equal(calls[2].transactionId, String(reference.id));
    assert.equal(calls[2].orderId, undefined);
});

test("deposit approval queues only the actual approved transaction in the wallet session", async t => {
    const Transaction = require("../models/Transaction.model");
    const wallet = require("../services/walletService");
    const operations = require("../services/transaction.service");
    const idempotency = require("../services/walletIdempotency");
    const session = {};
    const original = { _id: reference.id, userId: recipientId, amount: 10 };
    const corrected = new mongoose.Types.ObjectId();
    t.mock.method(Transaction, "findOne", () => ({ session: async () => original }));
    t.mock.method(idempotency, "withWalletIdempotency", (_, operation) => operation(session));
    t.mock.method(wallet, "getEligibleWallet", async () => ({}));
    const credit = t.mock.method(wallet, "increaseWalletBalance", async () => {});
    t.mock.method(operations, "updateTransaction", async ({ updates }) => ({ ...original, ...updates }));
    t.mock.method(operations, "createTransaction", async data => ({ ...data, _id: corrected }));
    const saved = t.mock.method(Notification, "updateOne", async () => ({}));
    const { approveDeposit } = require("../services/deposit.service");
    const input = { transactionId: original._id, verifiedBy: new mongoose.Types.ObjectId() };
    await assert.rejects(approveDeposit({ ...input, proofReviewed: false }));
    assert.equal(saved.mock.callCount(), 0);
    for (const amount of [10, 12]) {
        const approved = await approveDeposit({ ...input, proofReviewed: true, amount });
        assert.equal(approved._id, amount === 10 ? original._id : corrected);
        const [, { $setOnInsert: event }, options] = saved.mock.calls.at(-1).arguments;
        assert.equal(options.session, session);
        assert.equal(event.reference.id, approved._id);
        assert.equal(event.type, NOTIFICATION_TYPE.WALLET_DEPOSIT_APPROVED);
        assert.equal(event.recipientId, recipientId);
    }
    assert.equal(credit.mock.callCount(), 2);
    assert.equal(saved.mock.callCount(), 2);
});
