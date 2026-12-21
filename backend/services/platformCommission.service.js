const error = require("../utils/error");
const { roundMoney } = require("../utils/wallet");
const { STORE_TYPE } = require("../constants/enums");

const DEFAULT_COMMISSION_PERCENTAGE = 7;
const DEFAULT_RESTAURANT_COMMISSION_PERCENTAGE = 7;
const LEGACY_PLATFORM_COMMISSION_ENV = "PLATFORM_COMMISSION_PERCENTAGE";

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

const getPlatformCommissionPercentage = (storeType = STORE_TYPE.GENERAL) => {
    const isRestaurant = storeType === STORE_TYPE.RESTAURANT;
    let environmentVariable = isRestaurant
        ? "RESTAURANT_COMMISSION_RATE"
        : "PLATFORM_COMMISSION_RATE";
    let configuredPercentage = process.env[environmentVariable];

    if (!isRestaurant && configuredPercentage === undefined) {
        environmentVariable = LEGACY_PLATFORM_COMMISSION_ENV;
        configuredPercentage = process.env[environmentVariable];
    }

    if (configuredPercentage === undefined) {
        return isRestaurant
            ? DEFAULT_RESTAURANT_COMMISSION_PERCENTAGE
            : DEFAULT_COMMISSION_PERCENTAGE;
    }

    const percentage = Number(configuredPercentage);
    if (
        configuredPercentage.trim() === "" ||
        !Number.isFinite(percentage) ||
        percentage < 0 ||
        percentage > 100
    ) {
        throw error(
            `${environmentVariable} must be a number between 0 and 100`,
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
    DEFAULT_RESTAURANT_COMMISSION_PERCENTAGE,
    getPlatformCommissionPercentage,
    calculateStoreCommission,
};
