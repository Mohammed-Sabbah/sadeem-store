const router = require("express").Router();
const { ROLE } = require("../constants/enums");
const { authenticate, authorize } = require("../middleware/auth");
const {
    getNotifications,
    getUnreadCount,
    markNotificationRead,
} = require("../controllers/notification.controller");
const {
    validateNotificationId,
    validateNotificationList,
} = require("../schemas/notificationSchema");

router.use(authenticate);
router.use("/push", authorize(ROLE.SELLER, ROLE.DRIVER, ROLE.USER), require("./push.route"));
router.use(authorize(ROLE.DRIVER, ROLE.SELLER, ROLE.ADMIN));

router.get("/", validateNotificationList, getNotifications);
router.get("/unread-count", getUnreadCount);
router.patch("/:id/read", validateNotificationId, markNotificationRead);

module.exports = router;
