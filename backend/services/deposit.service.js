const { TRANSACTION_TYPE, TRANSACTION_STATUS, BALANCE_TYPE } = require("../constants/enums")
const Wallet = require("../models/Wallet")
const { parsePositiveMoney } = require("../utils/wallet")
const error = require("../utils/error")
const WalletTransaction = require("../models/Transaction.model")
const mongoose = require("mongoose")
const { createTransaction, updateTransaction } = require("./transaction.service")
const { increaseWalletBalance } = require("../services/walletService")

const createDeposit = async ({ userId, amount, transferProvider, proofImage }) => {
    const wallet = await Wallet.findOne({ userId, isFrozen: false })
    if (!wallet) throw error("Wallet Not Found", 404)

    const pureAmount = parsePositiveMoney(amount)
    return await createTransaction({
        userId: wallet.userId,
        walletId: wallet._id,
        amount: pureAmount,
        type: TRANSACTION_TYPE.DEPOSIT,
        status: TRANSACTION_STATUS.PENDING,
        balanceType: BALANCE_TYPE.WITHDRAWABLE,
        transferProvider,
        proofImage,
        createdBy: userId
    })
}

const approveDeposit = async ({ transactionId, amount, verifiedBy }) => {
    const session = await mongoose.startSession()
    try {
        let approvedDeposit;
        await session.withTransaction(async () => {
            // Find Transaction
            const deposit = await WalletTransaction.findOne({
                _id: transactionId,
                status: TRANSACTION_STATUS.PENDING
            }).session(session);
            if (!deposit) throw error("Deposit Transaction not found", 404)

            // Increase Wallet Balance
            const depositAmount = amount === undefined
                ? deposit.amount
                : parsePositiveMoney(amount, "Deposit amount")
            await increaseWalletBalance({
                userId: deposit.userId,
                withdrawableBalance: depositAmount
            }, session)

            if (depositAmount === deposit.amount) {
                approvedDeposit = await updateTransaction({
                    transactionId: deposit._id,
                    query: { status: TRANSACTION_STATUS.PENDING },
                    updates: {
                        status: TRANSACTION_STATUS.APPROVED,
                        verifiedBy,
                        reviewedAt: new Date(),
                    }
                }, session)
            } else {
                const replacement = await createTransaction({
                    userId: deposit.userId,
                    walletId: deposit.walletId,
                    amount: depositAmount,
                    type: TRANSACTION_TYPE.DEPOSIT,
                    status: TRANSACTION_STATUS.APPROVED,
                    balanceType: deposit.balanceType,
                    transferProvider: deposit.transferProvider,
                    proofImage: deposit.proofImage,
                    createdBy: deposit.createdBy,
                    verifiedBy,
                    reviewedAt: new Date(),
                    referenceId: deposit.referenceId,
                }, session)
                await updateTransaction({
                    transactionId: deposit._id,
                    query: { status: TRANSACTION_STATUS.PENDING },
                    updates: {
                        status: TRANSACTION_STATUS.CANCELLED,
                        verifiedBy,
                        reviewedAt: new Date(),
                        rejectReason: `Replaced by deposit transaction ${replacement._id}`,
                    }
                }, session)
                approvedDeposit = replacement
            }
        })
        return approvedDeposit
    }
    finally {
        session.endSession()
    }

}

const rejectDeposit = async ({ transactionId, verifiedBy, rejectReason }) => {
    const session = await mongoose.startSession()
    try {
        let rejectedDeposit;
        await session.withTransaction(async () => {
            // Find Transaction
            const deposit = await WalletTransaction.findOne({
                _id: transactionId,
                status: TRANSACTION_STATUS.PENDING
            }).session(session)
            if (!deposit)
                throw error("Deposit Transaction not found", 404)

            // Update Transaction
            const query = {
                status: TRANSACTION_STATUS.PENDING
            }
            const updates = {
                status: TRANSACTION_STATUS.REJECTED,
                verifiedBy,
                rejectReason
            }
            const updatedDeposit = await updateTransaction({
                transactionId: deposit._id,
                query,
                updates
            }, session)
            rejectedDeposit = updatedDeposit
        })
        return rejectedDeposit
    }
    finally {
        session.endSession()
    }
}

module.exports = {
    createDeposit,
    approveDeposit,
    rejectDeposit
}