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
    validateAdminStoresQuery,
    validateUpdateMyStore,
    validateCreateStorePayout,
    validateSellerAnalyticsQuery,
} = require('../schemas/storeSchema');
const {
    validateIdempotencyKey,
    validateStoreTransactionHistory,
} = require('../schemas/transactionSchema');
const { getMyStoreTransactions } = require('../controllers/transaction.controller');

router.get('/', getPublicStores);

router.get("/me",
    authenticate,
    authorize(ROLE.SELLER),
    getMyStore
)

router.get('/admin',
    authenticate,
    authorize(ROLE.ADMIN),
    validateAdminStoresQuery,
    getAdminStores
);

router.get('/:id', validateStoreId, getPublicStore);

router.use(authenticate)

router.patch("/me",
    authorize(ROLE.SELLER),
    validateUpdateMyStore,
    updateMyStore
)
router.get("/me/balance",
    authorize(ROLE.SELLER),
    getMyStoreBalance
)
router.get("/me/transactions",
    authorize(ROLE.SELLER),
    validateStoreTransactionHistory,
    getMyStoreTransactions
)
router.get("/me/dashboard",
    authorize(ROLE.SELLER),
    validateSellerAnalyticsQuery,
    getMyStoreDashboard
)
router.get("/me/analytics/sales",
    authorize(ROLE.SELLER),
    validateSellerAnalyticsQuery,
    getMyStoreSalesAnalytics
)
router.get("/me/analytics/orders",
    authorize(ROLE.SELLER),
    validateSellerAnalyticsQuery,
    getMyStoreOrdersAnalytics
)

router.patch('/me/toggle-status',
    authorize(ROLE.SELLER),
    toggleStoreStatus);
router.use(authorize(ROLE.ADMIN))

router.patch('/:id/toggle-status', validateStoreId, toggleStoreStatus);

router.get('/:id/balance', validateStoreId, getStoreBalance);
router.post(
    '/:id/payouts',
    validateIdempotencyKey,
    validateCreateStorePayout,
    createStorePayout
);
router.patch('/:id/approve', validateStoreId, approveStore);
router.patch('/:id/reject', validateStoreId, rejectStore);

module.exports = router;
