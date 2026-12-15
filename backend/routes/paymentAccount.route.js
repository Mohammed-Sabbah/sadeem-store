const router = require('express').Router();
const { param, body } = require('express-validator');
const { ROLE, TRANSFER_PROVIDER_VALUES } = require('../constants/enums');
const { authenticate, authorize } = require('../middleware/auth');
const validateRequest = require('../schemas/validateRequest');
const {
    getPublicPaymentAccounts,
    getAdminPaymentAccounts,
    createPaymentAccount,
    updatePaymentAccount,
    togglePaymentAccountStatus,
} = require('../controllers/paymentAccount.controller');

const validatePaymentAccountId = [
    param('id').isMongoId().withMessage('Invalid payment account ID'),
    validateRequest,
];

const validateCreatePaymentAccount = [
    body('provider').isIn(TRANSFER_PROVIDER_VALUES).withMessage('Invalid transfer provider'),
    body('code').trim().notEmpty().withMessage('Code is required'),
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('shortName').trim().notEmpty().withMessage('Short name is required'),
    body('type').isIn(['wallet', 'bank']).withMessage('Type must be wallet or bank'),
    body('accountNumber').trim().notEmpty().withMessage('Account number is required'),
    body('accountHolder').trim().notEmpty().withMessage('Account holder is required'),
    validateRequest,
];

const validateUpdatePaymentAccount = [
    param('id').isMongoId().withMessage('Invalid payment account ID'),
    body('provider').optional().isIn(TRANSFER_PROVIDER_VALUES).withMessage('Invalid transfer provider'),
    body('type').optional().isIn(['wallet', 'bank']).withMessage('Type must be wallet or bank'),
    body('isActive').optional().isBoolean().withMessage('isActive must be a boolean'),
    body('sortOrder').optional().isInt({ min: 0 }).withMessage('sortOrder must be a non-negative integer'),
    validateRequest,
];

router.get('/', getPublicPaymentAccounts);

router.use(authenticate, authorize(ROLE.ADMIN));
router.get('/admin', getAdminPaymentAccounts);
router.post('/admin', validateCreatePaymentAccount, createPaymentAccount);
router.patch('/admin/:id', validateUpdatePaymentAccount, updatePaymentAccount);
router.patch('/admin/:id/status', validatePaymentAccountId, togglePaymentAccountStatus);

module.exports = router;
