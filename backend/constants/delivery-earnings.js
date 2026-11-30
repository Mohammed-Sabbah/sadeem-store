const { DELIVERY_MODE, DELIVERY_LEG_TYPE } = require("./enums");

const mixedExternalStagePercentages = Object.freeze({
    [DELIVERY_LEG_TYPE.COLLECTING]: 25,
    [DELIVERY_LEG_TYPE.HUB_TRANSFER]: 35,
    [DELIVERY_LEG_TYPE.FINAL_DELIVERY]: 40,
});

const DEFAULT_STAGE_PERCENTAGES_BY_ORDER_TYPE = Object.freeze({
    [DELIVERY_MODE.LOCAL_ONLY]: Object.freeze({
        [DELIVERY_LEG_TYPE.LOCAL_DELIVERY]: 100,
    }),
    [DELIVERY_MODE.MIXED_EXTERNAL]: mixedExternalStagePercentages,
    [DELIVERY_MODE.COLLECTING_FINAL]: Object.freeze({
        [DELIVERY_LEG_TYPE.COLLECTING]:
            mixedExternalStagePercentages[DELIVERY_LEG_TYPE.COLLECTING],
        [DELIVERY_LEG_TYPE.FINAL_DELIVERY]:
            mixedExternalStagePercentages[DELIVERY_LEG_TYPE.FINAL_DELIVERY],
    }),
});

module.exports = {
    DEFAULT_STAGE_PERCENTAGES_BY_ORDER_TYPE,
};
