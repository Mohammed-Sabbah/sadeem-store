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
const { createNotification } = require("../services/notification.service");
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
    const job = { _id: "job", createdAt: new Date(), type, reference, recipientId, pushAttempts: 1 };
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
