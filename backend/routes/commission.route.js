const router = require("express").Router();
const { authenticate, authorize } = require("../middleware/auth");
const { ROLE } = require("../constants/enums");
const {
    getCommission,
    updateCommission,
} = require("../controllers/commission.controller");
const { getAdminOverview, listAuditLogs } = require("../controllers/admin.controller");
const { validateUpdateCommission } = require("../schemas/commissionSchema");

router.use(authenticate);

router.get("/overview", authorize(ROLE.ADMIN), getAdminOverview);
router.get("/audit-logs", authorize(ROLE.ADMIN), listAuditLogs);

router.get(
    "/settings/commission",
    authorize(ROLE.ADMIN),
    getCommission
);

router.patch(
    "/settings/commission",
    authorize(ROLE.ADMIN),
    validateUpdateCommission,
    updateCommission
);

module.exports = router;
