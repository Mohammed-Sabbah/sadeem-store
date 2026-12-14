const { createWithdrawal, approveWithdrawal, rejectWithdrawal } = require("../services/withdrawal.service");
const { success } = require("../utils/responses")
const { recordAuditLog } = require("../services/auditLog.service");

async function createWithdrawalRequest(req, res, next) {
    try {
        const transaction = await createWithdrawal({
            userId: req.user._id,
            amount: req.body.amount,
            payoutDetails: req.body.payoutDetails || {},
            idempotencyKey: req.get("Idempotency-Key"),
        });
        return success(res, 201, {
            message: 'Withdrawal request created successfully',
            transaction,
        });
    } catch (err) {
        return next(err);
    }
}

async function approveWithdrawalRequest(req, res, next) {
    try {
        const transaction = await approveWithdrawal({
            adminId: req.user._id,
            transactionId: req.params.id,
            amount: req.body.amount,
            payoutReference: req.body.payoutReference,
            idempotencyKey: req.get("Idempotency-Key"),
        });
        await recordAuditLog({
            actorId: req.user?._id,
            action: "withdrawal_approved",
            targetModel: "Transaction",
            targetId: transaction._id,
            summary: `اعتماد طلب سحب رصيد بمبلغ ${transaction.amount} ₪`,
            metadata: {
                amount: transaction.amount,
                userId: transaction.userId,
                payoutReference: req.body.payoutReference || null,
            },
        });

        return success(res, 200, {
            message: 'Withdrawal approved successfully',
            transaction,
        });
    } catch (err) {
        return next(err);
    }
}

async function rejectWithdrawalRequest(req, res, next) {
    try {
        const transaction = await rejectWithdrawal({
            adminId: req.user._id,
            transactionId: req.params.id,
            rejectReason: req.body.rejectReason,
            idempotencyKey: req.get("Idempotency-Key"),
        });
        await recordAuditLog({
            actorId: req.user?._id,
            action: "withdrawal_rejected",
            targetModel: "Transaction",
            targetId: transaction._id,
            summary: `رفض طلب سحب رصيد بمبلغ ${transaction.requestedAmount || transaction.amount || 0} ₪${req.body.rejectReason ? `: ${req.body.rejectReason}` : ""}`,
            metadata: {
                amount: transaction.requestedAmount || transaction.amount || 0,
                userId: transaction.userId,
                rejectReason: req.body.rejectReason || null,
            },
        });

        return success(res, 200, {
            message: 'Withdrawal rejected successfully',
            transaction,
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    createWithdrawalRequest,
    approveWithdrawalRequest,
    rejectWithdrawalRequest
}