const webPush = require("web-push");
const Subscription = require("../models/PushSubscription.model");
const Notification = require("../models/Notification.model");
const RefreshToken = require("../models/refreshToken.model");
const User = require("../models/User");
const DeliveryTask = require("../models/delivery.model");
const { STATUS, ROLE, NOTIFICATION_TYPE, NOTIFICATION_REFERENCE_MODEL, DELIVERY_TASK_STATUS } = require("../constants/enums");
const { getSellerEligibility } = require("../middleware/auth");

const { publicKey } = require("../config/push");

// Only accept browser push providers. Never send requests to arbitrary user URLs.
function validEndpoint(value) {
    if (typeof value !== "string" || value.length > 2048) return false;
    try {
        const url = new URL(value);
        return url.href === value && url.protocol === "https:" && !url.port &&
            !url.username && !url.password && !url.hash && url.pathname.length > 1 &&
            /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/.test(url.hostname);
    } catch {
        return false;
    }
}

function validKeys(keys) {
    return typeof keys?.auth === "string" && /^[\w-]{22}$/.test(keys.auth) &&
        typeof keys.p256dh === "string" && /^[\w-]{87}$/.test(keys.p256dh) &&
        Buffer.from(keys.p256dh, "base64url")[0] === 4;
}

async function send(device, payload) {
    if (!validEndpoint(device.endpoint) || !validKeys(device.keys)) return "invalid";
    try {
        await webPush.sendNotification({ endpoint: device.endpoint, keys: device.keys },
            JSON.stringify(payload), { TTL: 300, urgency: "high", timeout: 5000 });
        return "sent";
    } catch (err) {
        if ([404, 410].includes(err.statusCode)) {
            await Subscription.deleteOne({ _id: device._id, familyId: device.familyId });
            return "expired";
        }
        return !err.statusCode || err.statusCode === 408 || err.statusCode === 429 ||
            err.statusCode >= 500 ? "retry" : "invalid";
    }
}

async function deliver(job) {
    const { recipientId, recipientRole, reference } = job;
    const devices = await Subscription.find({
        recipientId, createdAt: { $lte: job.createdAt }, _id: { $nin: job.pushedDevices || [] },
    }).lean();
    if (!devices.length) return false;
    const active = await User.exists({ _id: recipientId, role: recipientRole, status: STATUS.ACTIVE,
        isDeleted: { $ne: true } });
    if (!active || (recipientRole === ROLE.SELLER && !(await getSellerEligibility(recipientId)).eligible)) return false;
    if (job.type === NOTIFICATION_TYPE.DELIVERY_TASK_ASSIGNED && !await DeliveryTask.exists({
        _id: reference.id, driverId: recipientId, assignmentEventId: job.eventKey.split(":")[1],
        status: { $in: [DELIVERY_TASK_STATUS.ASSIGNED, DELIVERY_TASK_STATUS.PENDING] },
    })) return false;
    const field = {
        [NOTIFICATION_REFERENCE_MODEL.DELIVERY_TASK]: "taskId",
        [NOTIFICATION_REFERENCE_MODEL.ORDER]: "orderId",
        [NOTIFICATION_REFERENCE_MODEL.TRANSACTION]: "transactionId",
        [NOTIFICATION_REFERENCE_MODEL.PROMO]: "promoId",
    }[reference.model];
    if (!field) return false;

    const results = await Promise.all(devices.map(async (device) => {
        const session = await RefreshToken.exists({
            userId: recipientId, familyId: device.familyId, revokedAt: null, expiresAt: { $gt: new Date() },
        });
        if (!session) {
            await Subscription.deleteOne({ _id: device._id, familyId: device.familyId });
            return "expired";
        }
        return send(device, {
            type: job.type,
            recipientRole,
            [field]: String(reference.id),
            recipientId: String(recipientId),
            title: job.title,
            message: job.message,
            ...(job.targetUrl ? { targetUrl: job.targetUrl } : {}),
        });
    }));
    const completed = devices.filter((_, i) => results[i] !== "retry").map(d => d._id);
    return { completed, retry: results.includes("retry") };
}

async function dispatchOne() {
    // A lease lets another process recover work after a crash, without polling uncommitted orders.
    const job = await Notification.findOneAndUpdate({
        recipientRole: { $in: [ROLE.SELLER, ROLE.DRIVER, ROLE.USER] }, pushAt: { $lte: new Date() },
    }, {
        $set: { pushAt: new Date(Date.now() + 60000) }, $inc: { pushAttempts: 1 },
    }, { new: true, sort: { pushAt: 1 }, timestamps: false }).lean();
    if (!job) return false;
    const fresh = Date.now() - job.createdAt.getTime() < 300000;
    const result = fresh && job.pushAttempts <= 4 && await deliver(job);
    const update = result?.retry && job.pushAttempts < 4 ? {
        $set: { pushAt: new Date(Date.now() + 5000 * 2 ** (job.pushAttempts - 1)) },
        $addToSet: { pushedDevices: { $each: result.completed } },
    } : { $unset: { pushAt: 1, pushAttempts: 1, pushedDevices: 1 } };
    await Notification.updateOne({ _id: job._id, pushAttempts: job.pushAttempts }, update, { timestamps: false });
    return true;
}

function startDispatcher() {
    if (!publicKey) return null;
    let busy = false;
    const run = async () => {
        if (busy) return;
        busy = true;
        try {
            for (let i = 0; i < 25; i++) {
                if (!await dispatchOne()) break;
            }
        } catch {
            console.warn("[push] Dispatch interrupted. Pending jobs will resume after lease expiry.");
        } finally {
            busy = false;
        }
    };
    void run();
    return setInterval(run, 3000).unref();
}

module.exports = { publicKey, validEndpoint, validKeys, send, startDispatcher, dispatchOne };
