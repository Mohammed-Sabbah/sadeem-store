const router = require('express').Router();
const upload = require("../middleware/upload");
const uploadToCloudinary = require("../middleware/uploadToCloudinary");
const {
    approveStore,
    getPublicStore,
    getPublicStores,
    getMyStore,
    updateMyStore,
    uploadStoreLogo,
    getMyStoreBalance,
    getPayoutAccounts,
    updatePayoutAccounts,
    getMyStoreDashboard,
    getMyStoreSalesAnalytics,
    getMyStoreOrdersAnalytics,
    getStoreBalance,
    createStorePayout,
    getAdminStores,
    toggleStoreStatus,
    rejectStore,
} = require('../controllers/storeController');
const { authenticate, authorize, verifyActiveStore } = require('../middleware/auth');
const storeSections = require('../services/storeSections.service');
const { success } = require('../utils/responses');
const { ROLE } = require('../constants/enums');
const {
    validateStoreId,
    validateAdminStoresQuery,
    validateUpdateMyStore,
    validateCreateStorePayout,
    validatePayoutAccounts,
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
router.post('/me/logo',
    authorize(ROLE.SELLER),
    upload.single('logo'),
    uploadToCloudinary('store-logos'),
    uploadStoreLogo
);
const manageSections = [authorize(ROLE.SELLER), verifyActiveStore];
function sectionsAction(action) {
    return async (req, res, next) => {
        try {
            res.set('Cache-Control', 'private, no-store');
            const result = await action(req.store._id, req.body || {});
            return success(res, 200, result);
        } catch (err) {
            return next(err);
        }
    };
}
router.get('/me/sections', ...manageSections, sectionsAction((id) => storeSections.readSections(id)));
router.get('/me/sections/counts', ...manageSections, sectionsAction(storeSections.countSectionProducts));
router.patch('/me/sections', ...manageSections, sectionsAction(storeSections.replaceSections));
router.patch('/me/sections/products', ...manageSections, sectionsAction(storeSections.moveProducts));

router.get('/me/payout-accounts', authorize(ROLE.SELLER), getPayoutAccounts);
router.patch('/me/payout-accounts', authorize(ROLE.SELLER), validatePayoutAccounts, updatePayoutAccounts);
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
router.get('/:id/payout-accounts', validateStoreId, getPayoutAccounts);
router.post(
    '/:id/payouts',
    validateIdempotencyKey,
    validateCreateStorePayout,
    createStorePayout
);
router.patch('/:id/approve', validateStoreId, approveStore);
router.patch('/:id/reject', validateStoreId, rejectStore);

module.exports = router;
