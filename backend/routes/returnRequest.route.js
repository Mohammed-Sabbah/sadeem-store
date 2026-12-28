const router = require("express").Router();
const { ROLE } = require("../constants/enums");
const { authenticate, authorize, verifyActiveStore } = require("../middleware/auth");
const controller = require("../controllers/returnRequest.controller");

// Public/authenticated settings read (customer WhatsApp window & merchant earning hold hours)
router.get("/settings", controller.getSettings);

router.use(authenticate);

// Admin settings & settlement execution routes
router.patch("/settings", authorize(ROLE.ADMIN), controller.updateSettings);
router.get("/admin", authorize(ROLE.ADMIN), controller.getAdminReturnRequests);
router.get("/admin/order-lookup", authorize(ROLE.ADMIN), controller.lookupOrdersForSettlement);
router.post("/admin/orders/:orderId/hold", authorize(ROLE.ADMIN), controller.toggleOrderEarningHold);
router.post("/admin/settle", authorize(ROLE.ADMIN), controller.executeAdminSettlement);
router.patch("/admin/:id/close", authorize(ROLE.ADMIN), controller.closeLegacyReturnRequest);

// Customer read-only settlements history
router.get("/my", authorize(ROLE.USER), controller.getMyReturnRequests);

// Merchant read-only settlements & deductions history
router.get("/store", authorize(ROLE.SELLER), verifyActiveStore, controller.getStoreReturnRequests);

// Shared detail route (authorization checked in controller)
router.get("/:id", authorize(ROLE.USER, ROLE.SELLER, ROLE.ADMIN), controller.getReturnRequestById);

module.exports = router;
