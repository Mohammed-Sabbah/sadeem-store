const paymentAccountService = require('../services/paymentAccount.service');
const { recordAuditLog } = require('../services/auditLog.service');
const { success } = require('../utils/responses');

async function getPublicPaymentAccounts(req, res, next) {
    try {
        const accounts = await paymentAccountService.getPublicPaymentAccounts();
        return success(res, 200, { accounts });
    } catch (err) {
        return next(err);
    }
}

async function getAdminPaymentAccounts(req, res, next) {
    try {
        const accounts = await paymentAccountService.getAdminPaymentAccounts();
        return success(res, 200, { accounts });
    } catch (err) {
        return next(err);
    }
}

async function createPaymentAccount(req, res, next) {
    try {
        const account = await paymentAccountService.createPaymentAccount(req.body);
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'payment_account_created',
            targetModel: 'PaymentAccount',
            targetId: account._id,
            summary: `إضافة حساب دفع "${account.name}"`,
        });
        return success(res, 201, { account });
    } catch (err) {
        return next(err);
    }
}

async function updatePaymentAccount(req, res, next) {
    try {
        const account = await paymentAccountService.updatePaymentAccount(req.params.id, req.body);
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'payment_account_updated',
            targetModel: 'PaymentAccount',
            targetId: account._id,
            summary: `تعديل حساب دفع "${account.name}"`,
        });
        return success(res, 200, { account });
    } catch (err) {
        return next(err);
    }
}

async function togglePaymentAccountStatus(req, res, next) {
    try {
        const account = await paymentAccountService.togglePaymentAccountStatus(req.params.id);
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'payment_account_toggled',
            targetModel: 'PaymentAccount',
            targetId: account._id,
            summary: `${account.isActive ? 'تفعيل' : 'تعطيل'} حساب دفع "${account.name}"`,
        });
        return success(res, 200, { account });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getPublicPaymentAccounts,
    getAdminPaymentAccounts,
    createPaymentAccount,
    updatePaymentAccount,
    togglePaymentAccountStatus,
};
