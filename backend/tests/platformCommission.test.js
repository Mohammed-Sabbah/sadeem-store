const { test } = require("node:test");
const assert = require("node:assert/strict");
const { STORE_TYPE } = require("../constants/enums");
const {
    DEFAULT_COMMISSION_PERCENTAGE,
    getPlatformCommissionPercentage,
    calculateStoreCommission,
} = require("../services/platformCommission.service");

const withEnvironment = async (values, callback) => {
    const previousValues = Object.fromEntries(
        Object.keys(values).map((key) => [key, process.env[key]])
    );
    for (const [key, value] of Object.entries(values)) {
        if (value === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = value;
        }
    }

    try {
        await callback();
    } finally {
        for (const [key, value] of Object.entries(previousValues)) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    }
};

test("restaurant commission requires its environment variable and preserves zero", async () => {
    await withEnvironment({
        RESTAURANT_COMMISSION_RATE: undefined,
        PLATFORM_COMMISSION_RATE: "23",
        PLATFORM_COMMISSION_PERCENTAGE: "31",
    }, () => {
        assert.throws(
            () => getPlatformCommissionPercentage(STORE_TYPE.RESTAURANT),
            {
                message: "RESTAURANT_COMMISSION_RATE is required",
                statusCode: 500,
            }
        );
    });

    await withEnvironment({ RESTAURANT_COMMISSION_RATE: "0" }, () => {
        const commissionPercentage = getPlatformCommissionPercentage(
            STORE_TYPE.RESTAURANT
        );
        assert.equal(commissionPercentage, 0);
        assert.deepEqual(calculateStoreCommission({
            grossEligibleAmount: 100,
            commissionPercentage,
        }), {
            grossEligibleAmount: 100,
            commissionPercentage: 0,
            commissionAmount: 0,
            storeNetEarnings: 100,
        });
    });
});

test("general store commission keeps its default when environment values are unset", async () => {
    await withEnvironment({
        PLATFORM_COMMISSION_RATE: undefined,
        PLATFORM_COMMISSION_PERCENTAGE: undefined,
    }, () => {
        assert.equal(
            getPlatformCommissionPercentage(STORE_TYPE.GENERAL),
            DEFAULT_COMMISSION_PERCENTAGE
        );
    });
});
