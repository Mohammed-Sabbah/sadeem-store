const router = require("express").Router();
const { authenticate, authorize } = require("../middleware/auth");
const { ROLE } = require("../constants/enums");
const {
    getAdminOverview,
    listAuditLogs,
    getPromoNotificationStats,
    sendPromoNotification,
} = require("../controllers/admin.controller");
const { validatePromoCampaign } = require("../schemas/notificationSchema");

router.use(authenticate);

router.get("/overview", authorize(ROLE.ADMIN), getAdminOverview);
router.get("/audit-logs", authorize(ROLE.ADMIN), listAuditLogs);
router.get("/notifications/promo-stats", authorize(ROLE.ADMIN), getPromoNotificationStats);
router.post("/notifications/promo", authorize(ROLE.ADMIN), validatePromoCampaign, sendPromoNotification);

const handlers = require('../controllers/coupon.controller');
const rules = require('../schemas/couponSchema');
const { validateIdempotencyKey } = require('../schemas/transactionSchema');
const admin = authorize(ROLE.ADMIN);
router.get('/coupons', admin, rules.pagination, handlers.coupons);
router.post('/coupons', admin, rules.couponRules(true), handlers.create);
router.patch('/coupons/:id', admin, rules.couponRules(false), handlers.edit);
router.get('/coupons/:id/usages', admin, rules.id, rules.pagination, handlers.usages);
router.get('/influencers', admin, rules.pagination, handlers.influencers);
router.post('/influencers', admin, rules.link, handlers.link);
router.patch('/influencers/:id', admin, rules.toggle, handlers.toggle);
router.get('/influencers/:id', admin, rules.id, rules.pagination, handlers.detail);
router.post('/influencers/:id/payouts', admin, validateIdempotencyKey, rules.payout, handlers.payout);

module.exports = router;
