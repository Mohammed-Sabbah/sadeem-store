const router = require('express').Router();
const {
    approveStore,
    getPublicStore,
    getPublicStores,
    getMyStore,
    updateMyStore,
    getMyStoreBalance,
    getMyStoreDashboard,
    getMyStoreSalesAnalytics,
    getMyStoreOrdersAnalytics,
    getStoreBalance,
    createStorePayout,
    getAdminStores,
    toggleStoreStatus,
    rejectStore,
} = require('../controllers/storeController');
const { authenticate, authorize } = require('../middleware/auth');
const { ROLE } = require('../constants/enums');
const {
    validateStoreId,
    validateUpdateMyStore,
    validateCreateStorePayout,
    validateSellerAnalyticsQuery,
} = require('../schemas/storeSchema');
const { validateStoreTransactionHistory } = require('../schemas/transactionSchema');
const { getMyStoreTransactions } = require('../controllers/transaction.controller');

router.get("/me", authenticate, authorize(ROLE.SELLER), getMyStore)
router.patch("/me", authenticate, authorize(ROLE.SELLER), validateUpdateMyStore, updateMyStore)
router.get("/me/balance", authenticate, authorize(ROLE.SELLER), getMyStoreBalance)
router.get("/me/transactions", authenticate, authorize(ROLE.SELLER), validateStoreTransactionHistory, getMyStoreTransactions)
router.get("/me/dashboard", authenticate, authorize(ROLE.SELLER), validateSellerAnalyticsQuery, getMyStoreDashboard)
router.get("/me/analytics/sales", authenticate, authorize(ROLE.SELLER), validateSellerAnalyticsQuery, getMyStoreSalesAnalytics)
router.get("/me/analytics/orders", authenticate, authorize(ROLE.SELLER), validateSellerAnalyticsQuery, getMyStoreOrdersAnalytics)
router.get('/', getPublicStores);
router.get('/admin', authenticate, authorize(ROLE.ADMIN), getAdminStores);
router.get('/:id/balance', authenticate, authorize(ROLE.ADMIN), validateStoreId, getStoreBalance);
router.post('/:id/payouts', authenticate, authorize(ROLE.ADMIN), validateCreateStorePayout, createStorePayout);
router.get('/:id', validateStoreId, getPublicStore);
router.patch('/:id/approve', authenticate, authorize(ROLE.ADMIN), validateStoreId, approveStore);
router.patch('/:id/reject', authenticate, authorize(ROLE.ADMIN), validateStoreId, rejectStore);
router.patch('/:id/toggle-status', authenticate, authorize(ROLE.ADMIN), validateStoreId, toggleStoreStatus);

module.exports = router;
