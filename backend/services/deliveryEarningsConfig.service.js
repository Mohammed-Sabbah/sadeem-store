const DeliveryEarningsConfig = require("../models/DeliveryEarningsConfig.model");
const {
    DELIVERY_EARNINGS_STAGE_KEYS,
    DEFAULT_STAGE_PERCENTAGES_BY_ORDER_TYPE,
} = require("../constants/delivery-earnings");

function toApiStagePercentages(deliveryType, stagePercentages) {
    return Object.fromEntries(
        Object.entries(DELIVERY_EARNINGS_STAGE_KEYS[deliveryType]).map(
            ([apiStage, legType]) => [apiStage, stagePercentages[legType]]
        )
    );
}

async function getStagePercentagesByDeliveryType(session = null) {
    let query = DeliveryEarningsConfig.find().lean();
    if (session) query = query.session(session);
    const storedConfigs = await query;

    const stagePercentagesByType = Object.fromEntries(
        Object.entries(DEFAULT_STAGE_PERCENTAGES_BY_ORDER_TYPE).map(
            ([deliveryType, stagePercentages]) => [
                deliveryType,
                { ...stagePercentages },
            ]
        )
    );

    for (const config of storedConfigs) {
        const stageKeys = DELIVERY_EARNINGS_STAGE_KEYS[config.deliveryType];
        if (!stageKeys) continue;

        for (const [apiStage, legType] of Object.entries(stageKeys)) {
            const value = config.stagePercentages?.[apiStage];
            if (value !== undefined) {
                stagePercentagesByType[config.deliveryType][legType] = value;
            }
        }
    }

    return stagePercentagesByType;
}

async function getDeliveryEarningsConfig() {
    const stagePercentagesByType = await getStagePercentagesByDeliveryType();
    return Object.fromEntries(
        Object.entries(stagePercentagesByType).map(
            ([deliveryType, stagePercentages]) => [
                deliveryType,
                toApiStagePercentages(deliveryType, stagePercentages),
            ]
        )
    );
}

async function updateDeliveryEarningsConfig({
    deliveryType,
    stagePercentages,
}) {
    await DeliveryEarningsConfig.findOneAndUpdate(
        { deliveryType },
        { $set: { stagePercentages } },
        {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
        }
    );

    return {
        deliveryType,
        stagePercentages: { ...stagePercentages },
    };
}

module.exports = {
    getDeliveryEarningsConfig,
    getStagePercentagesByDeliveryType,
    updateDeliveryEarningsConfig,
};
