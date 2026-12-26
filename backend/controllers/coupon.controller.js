const { success } = require('../utils/responses');
const coupon = require('../services/coupon.service');
const influencer = require('../services/influencer.service');

const handle = (action, status = 200) => async (req, res, next) => {
    try {
        return success(res, status, await action(req));
    } catch (err) {
        next(err);
    }
};
exports.coupons = handle(req => coupon.listCoupons(req.query));
exports.create = handle(async req => ({ coupon: await coupon.saveCoupon(null, req.body, req.user._id) }), 201);
exports.edit = handle(async req => ({ coupon: await coupon.saveCoupon(req.params.id, req.body, req.user._id) }));
exports.usages = handle(req => influencer.usageHistory({ couponId: req.params.id }, req.query.page, true));
exports.influencers = handle(req => influencer.listInfluencers(req.query));
exports.link = handle(async req => ({ user: await influencer.setProfile(req.body.userId, true, req.user._id, true) }), 201);
exports.toggle = handle(async req => ({ user: await influencer.setProfile(req.params.id, req.body.isActive, req.user._id) }));
exports.detail = handle(req => influencer.dashboard(req.params.id, req.query.page, req.query.payoutPage || 1, true));
// The service requires an existing profile but permits suspended marketers to view their own history.
exports.me = handle(req => influencer.dashboard(req.user._id, req.query.page, req.query.payoutPage || 1));
exports.payout = handle(req => influencer.recordPayout({
    ...req.body, id: req.params.id, actorId: req.user._id, idempotencyKey: req.get('Idempotency-Key'),
}), 201);
