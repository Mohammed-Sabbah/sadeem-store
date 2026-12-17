const error = require("../utils/error");
const { roundMoney } = require("../utils/wallet");

const DEFAULT_COMMISSION_PERCENTAGE = 7;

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

const getPlatformCommissionPercentage = () => {
    const configuredPercentage = process.env.PLATFORM_COMMISSION_PERCENTAGE;
    if (configuredPercentage === undefined) {
        return DEFAULT_COMMISSION_PERCENTAGE;
    }

    const percentage = Number(configuredPercentage);
    if (
        configuredPercentage.trim() === "" ||
        !Number.isFinite(percentage) ||
        percentage < 0 ||
        percentage > 100
    ) {
        throw error(
            "PLATFORM_COMMISSION_PERCENTAGE must be a number between 0 and 100",
            500
        );
    }
    return roundMoney(percentage);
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
    getPlatformCommissionPercentage,
    calculateStoreCommission,
};
