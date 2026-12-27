const crypto = require("crypto");
const cloudinary = require("../config/cloudinary");
const { TRANSACTION_TYPE } = require("../constants/enums");
const WalletIdempotency = require("../models/WalletIdempotency");
const { assertNoPendingUserTransaction } = require("../services/transaction.service");
const { success } = require("../utils/responses")
const { createDeposit, approveDeposit, rejectDeposit } = require("../services/deposit.service")
const { recordAuditLog } = require("../services/auditLog.service")

async function ensureNoPendingDeposit(req, res, next) {
    try {
        const key = String(req.get("Idempotency-Key") || "").trim();
        const existingIdempotency = key
            ? await WalletIdempotency.exists({ userId: req.user._id, key })
            : null;
        if (!existingIdempotency) {
            await assertNoPendingUserTransaction({
                userId: req.user._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                message: "You already have a pending deposit request",
            });
        }
        return next();
    } catch (err) {
        return next(err);
    }
}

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
            message: 'تم إرسال طلب الإيداع.',
            deposit,
        });
    } catch (err) {
        if (Array.isArray(req.uploadedImageIds) && req.uploadedImageIds.length > 0) {
            await Promise.allSettled(
                req.uploadedImageIds.map((publicId) =>
                    cloudinary.uploader.destroy(publicId, { resource_type: "image" })
                )
            );
        }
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
            message: 'تمت الموافقة على طلب الإيداع.',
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
            message: 'تم رفض طلب الإيداع.',
            transaction,
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    ensureNoPendingDeposit,
    createDepositRequest,
    approveDepositRequest,
    rejectDepositRequest
}