const router = require("express").Router();
const { ROLE } = require("../constants/enums");
const { authenticate, authorize, verifyActiveStore } = require("../middleware/auth");
const controller = require("../controllers/returnRequest.controller");

// Public/authenticated settings read (returns window & enabled flag)
router.get("/settings", controller.getSettings);

router.use(authenticate);

// Admin settings update
router.patch("/settings", authorize(ROLE.ADMIN), controller.updateSettings);

// Customer routes
router.post("/", authorize(ROLE.USER), controller.createReturnRequest);
router.get("/my", authorize(ROLE.USER), controller.getMyReturnRequests);

// Merchant routes
router.get("/store", authorize(ROLE.SELLER), verifyActiveStore, controller.getStoreReturnRequests);
router.patch("/:id/merchant-response", authorize(ROLE.SELLER), verifyActiveStore, controller.respondToReturnRequest);

// Merchant or Admin inspection confirmation
router.patch("/:id/inspection", authorize(ROLE.SELLER, ROLE.ADMIN), controller.confirmInspection);

// Admin management routes
router.get("/admin", authorize(ROLE.ADMIN), controller.getAdminReturnRequests);
router.patch("/:id/review", authorize(ROLE.ADMIN), controller.reviewReturnRequest);
router.post("/:id/complete", authorize(ROLE.ADMIN), controller.completeReturnRequest);

// Shared detail route (authorization checked in controller)
router.get("/:id", authorize(ROLE.USER, ROLE.SELLER, ROLE.ADMIN), controller.getReturnRequestById);

module.exports = router;
