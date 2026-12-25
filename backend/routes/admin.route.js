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

module.exports = router;
