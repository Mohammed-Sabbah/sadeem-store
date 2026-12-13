const router = require('express').Router();
const { ROLE } = require('../constants/enums');
const { authenticate, authorize } = require('../middleware/auth');
const {
    getPublicPaymentAccounts,
    getAdminPaymentAccounts,
    createPaymentAccount,
    updatePaymentAccount,
    togglePaymentAccountStatus,
} = require('../controllers/paymentAccount.controller');

router.get('/', getPublicPaymentAccounts);

router.use(authenticate, authorize(ROLE.ADMIN));
router.get('/admin', getAdminPaymentAccounts);
router.post('/admin', createPaymentAccount);
router.patch('/admin/:id', updatePaymentAccount);
router.patch('/admin/:id/status', togglePaymentAccountStatus);

module.exports = router;
