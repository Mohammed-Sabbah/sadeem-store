const Subscription = require("../models/PushSubscription.model");
const push = require("../services/push.service");
const { success, error } = require("../utils/responses");

function action(handler, needsConfig = true) {
    return async (req, res, next) => {
        if (needsConfig && !push.publicKey) return error(res, 503, "تنبيهات الأجهزة غير مفعّلة حاليًا.");
        const { endpoint, keys } = req.body || {};
        if (!push.validEndpoint(endpoint)) return error(res, 400, "عنوان الاشتراك غير صالح.");
        try {
            return await handler({ endpoint, recipientId: req.user._id }, req.authFamilyId, keys, res, req.user.role);
        } catch (err) {
            // A duplicate endpoint belongs to a different seller. Never transfer it silently.
            if (err.code === 11000) return error(res, 409, "ألغِ الاشتراك السابق ثم أعد التفعيل.");
            return next(new Error("تعذّر حفظ إعدادات الإشعارات."));
        }
    };
}

exports.subscribe = action(async (owner, familyId, keys, res) => {
    if (!push.validKeys(keys)) return error(res, 400, "مفاتيح الاشتراك غير صالحة.");
    await Subscription.updateOne(owner, {
        $set: { familyId, keys: { auth: keys.auth, p256dh: keys.p256dh } },
    }, { upsert: true, runValidators: true });
    return success(res, 200, { subscribed: true });
});

exports.unsubscribe = action(async (owner, familyId, _keys, res) => {
    await Subscription.deleteOne({ ...owner, familyId });
    return success(res, 200, { subscribed: false });
}, false);

exports.testPush = action(async (owner, familyId, _keys, res, recipientRole) => {
    const device = await Subscription.findOne({ ...owner, familyId }).lean();
    if (!device) return error(res, 404, "فعّل إشعارات الجهاز أولًا.");
    const result = await push.send(device, {
        type: "TEST", recipientRole, recipientId: String(owner.recipientId), orderId: null,
        title: "سديم", message: "تم تفعيل الإشعارات على هذا الجهاز.",
    });
    if (result !== "sent") return error(res, 502, "تعذّر إرسال إشعار الاختبار.");
    return success(res, 200, { sent: true });
});
