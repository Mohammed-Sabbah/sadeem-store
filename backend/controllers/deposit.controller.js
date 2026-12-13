const crypto = require("crypto");
const { success } = require("../utils/responses")
const { createDeposit, approveDeposit, rejectDeposit } = require("../services/deposit.service")
const { recordAuditLog } = require("../services/auditLog.service")

async function createDepositRequest(req, res, next) {
    try {
        const uploadedProof = req.uploadedImages && req.uploadedImages[0];
        const deposit = await createDeposit({
            userId: req.user._id,
            amount: req.body.amount,
            transferProvider: req.body.transferProvider,
            proofImage: uploadedProof || req.body.proofImage,
            proofDigest: req.file
                ? crypto.createHash("sha256").update(req.file.buffer).digest("hex")
                : undefined,
            referenceId: req.body.referenceId,
            idempotencyKey: req.get("Idempotency-Key"),
        })
        return success(res, 201, {
            message: 'Deposit request created successfully',
            deposit,
        });
    } catch (err) {
        return next(err);
    }
}

async function approveDepositRequest(req, res, next) {
    try {
        const transaction = await approveDeposit({
            transactionId: req.params.id,
            amount: req.body.amount,
            verifiedBy: req.user._id,
            proofReviewed: req.body.proofReviewed === true || req.body.proofReviewed === "true",
            idempotencyKey: req.get("Idempotency-Key"),
        })
        await recordAuditLog({
            actorId: req.user?._id,
            action: "deposit_approved",
            targetModel: "Transaction",
            targetId: transaction._id,
            summary: `اعتماد طلب إيداع بمبلغ ${transaction.amount} ₪`,
            metadata: {
                amount: transaction.amount,
                userId: transaction.userId,
                transferProvider: transaction.transferProvider || null,
                referenceId: transaction.referenceId || null,
            },
        });
        return success(res, 200, {
            message: 'Deposit approved successfully',
            transaction,
        });
    } catch (err) {
        return next(err);
    }
}

async function rejectDepositRequest(req, res, next) {
    try {
        const transaction = await rejectDeposit({
            transactionId: req.params.id,
            verifiedBy: req.user._id,
            rejectReason: req.body.rejectReason,
            idempotencyKey: req.get("Idempotency-Key"),
        })
        await recordAuditLog({
            actorId: req.user?._id,
            action: "deposit_rejected",
            targetModel: "Transaction",
            targetId: transaction._id,
            summary: `رفض طلب إيداع بمبلغ ${transaction.requestedAmount || transaction.amount || 0} ₪${req.body.rejectReason ? `: ${req.body.rejectReason}` : ""}`,
            metadata: {
                amount: transaction.requestedAmount || transaction.amount || 0,
                userId: transaction.userId,
                rejectReason: req.body.rejectReason || null,
            },
        });
        return success(res, 200, {
            message: 'Deposit rejected successfully',
            transaction,
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    createDepositRequest,
    approveDepositRequest,
    rejectDepositRequest
}