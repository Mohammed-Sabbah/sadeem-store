const router = require("express").Router();
const { authenticate, authorize } = require("../middleware/auth");
const { ROLE } = require("../constants/enums");
const { getAdminOverview, listAuditLogs } = require("../controllers/admin.controller");

router.use(authenticate);

router.get("/overview", authorize(ROLE.ADMIN), getAdminOverview);
router.get("/audit-logs", authorize(ROLE.ADMIN), listAuditLogs);

module.exports = router;
