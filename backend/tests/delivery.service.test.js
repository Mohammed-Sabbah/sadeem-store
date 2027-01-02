process.env.MIN_FEE = "8";
process.env.MAX_FEE = "60";
process.env.STORE_RATE_PER_KM = "1";
process.env.RESTAURANT_RATE_PER_KM = "1";
process.env.MAX_RESTAURANT_DISTANCE_KM = "25";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateDeliveryFee } = require("../services/delivery.service");

const pointAtDistance = (distanceKm) => ({
    lat: distanceKm / 6371 * 180 / Math.PI,
    lng: 0,
});

for (const [deliveryType, storeType] of [
    ["general", "general"],
    ["restaurant", "restaurant"],
]) {
    for (const [distanceKm, expectedFee] of [
        [10.49, 10],
        [10.5, 11],
        [10.51, 11],
    ]) {
        test(`${deliveryType} delivery rounds ${distanceKm} to ${expectedFee}`, async () => {
            const store = {
                storeType,
                region: "gaza",
                storePoint: pointAtDistance(distanceKm),
            };

            const fee = await calculateDeliveryFee(
                [store],
                { coordinates: { lat: 0, lng: 0 } }
            );

            assert.equal(fee, expectedFee);
            assert.equal(Number.isInteger(fee), true);
        });
    }
}

test("Al-Nuseirat restaurant delivery uses the standard distance rate", async () => {
    const fee = await calculateDeliveryFee(
        [{ storeType: "restaurant", storePoint: pointAtDistance(12) }],
        { region: "central", city: "nuseirat", coordinates: { lat: 0, lng: 0 } }
    );

    assert.equal(fee, 12);
});

test("Al-Nuseirat general multi-store delivery keeps normal pricing", async () => {
    const fee = await calculateDeliveryFee(
        [
            {
                storeType: "general",
                region: "central",
                storePoint: pointAtDistance(10),
            },
            {
                storeType: "general",
                region: "central",
                storePoint: pointAtDistance(6),
            },
        ],
        {
            region: "central",
            city: "nuseirat",
            coordinates: { lat: 0, lng: 0 },
        }
    );

    assert.equal(fee, 13);
});

test("restaurant delivery asks for a map location when coordinates are missing", async () => {
    await assert.rejects(
        calculateDeliveryFee(
            [{ storeType: "restaurant", storePoint: pointAtDistance(1) }],
            { region: "central", city: "nuseirat" }
        ),
        {
            message: "يرجى تحديد موقع التوصيل على الخريطة لحساب أجرة توصيل المطعم.",
            statusCode: 400,
        }
    );
});

test("restaurant delivery explains when an address is outside the delivery range", async () => {
    await assert.rejects(
        calculateDeliveryFee(
            [{ storeType: "restaurant", storePoint: pointAtDistance(30) }],
            { coordinates: { lat: 0, lng: 0 } }
        ),
        {
            message: "عنوان التوصيل خارج نطاق التوصيل لهذا المطعم. اختر عنواناً أقرب.",
            statusCode: 400,
        }
    );
});
