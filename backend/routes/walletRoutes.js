const router = require('express').Router();
const {
    getWallet,
} = require('../controllers/walletController');
const { authenticate, authorize } = require('../middleware/auth');
const { ROLE } = require('../constants/enums');
const {
    getTransactions,
    listTransactions,
    cancelTransaction,
} = require('../controllers/transaction.controller');
const {
    validateIdempotencyKey,
    validateHistory,
    validateTransactionFilters,
    validateTransactionId,
} = require('../schemas/transactionSchema');

router.use(authenticate);

// Get User Wallet
router.get('/', authorize(ROLE.USER), getWallet);

router.get(
    '/user/transactions',
    authorize(ROLE.USER),
    validateHistory,
    getTransactions
);

router.get(
    '/transactions',
    authorize(ROLE.ADMIN),
    validateTransactionFilters,
    listTransactions
);

router.patch(
    '/transactions/:id/cancel',
    authorize(ROLE.USER),
    validateIdempotencyKey,
    validateTransactionId,
    cancelTransaction
);

module.exports = router;
