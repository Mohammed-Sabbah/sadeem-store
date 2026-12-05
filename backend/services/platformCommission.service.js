const PlatformCommissionConfig = require("../models/PlatformCommissionConfig.model");
const error = require("../utils/error");
const { roundMoney } = require("../utils/wallet");

const DEFAULT_COMMISSION_PERCENTAGE = 5;

const normalizePercentage = (value) => {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100
    ) {
        throw error("Commission percentage must be a number between 0 and 100", 400);
    }
    return roundMoney(value);
};

const getGlobalCommissionPercentage = async (session = null) => {
    let query = PlatformCommissionConfig.findOneAndUpdate(
        { key: "global" },
        {
            $setOnInsert: {
                key: "global",
                commissionPercentage: DEFAULT_COMMISSION_PERCENTAGE,
            },
        },
        {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
        }
    );
    if (session) query = query.session(session);
    const config = await query;
    return normalizePercentage(config.commissionPercentage);
};

const getCommissionConfig = async () => ({
    commissionPercentage: await getGlobalCommissionPercentage(),
});

const updateCommissionConfig = async ({ commissionPercentage }) => {
    const percentage = normalizePercentage(commissionPercentage);
    const config = await PlatformCommissionConfig.findOneAndUpdate(
        { key: "global" },
        {
            $set: { commissionPercentage: percentage },
            $setOnInsert: { key: "global" },
        },
        {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
        }
    );
    return { commissionPercentage: config.commissionPercentage };
};

const calculateStoreCommission = ({ grossEligibleAmount, commissionPercentage }) => {
    const gross = roundMoney(grossEligibleAmount);
    const percentage = normalizePercentage(commissionPercentage);
    const commissionAmount = roundMoney(gross * percentage / 100);
    const storeNetEarnings = roundMoney(gross - commissionAmount);

    return {
        grossEligibleAmount: gross,
        commissionPercentage: percentage,
        commissionAmount,
        storeNetEarnings,
    };
};

module.exports = {
    DEFAULT_COMMISSION_PERCENTAGE,
    getGlobalCommissionPercentage,
    getCommissionConfig,
    updateCommissionConfig,
    calculateStoreCommission,
};
