const mongoose = require("mongoose");
const User = require("../models/User");
const Region = require("../models/Region");
const DeliveryTask = require("../models/delivery.model");
const Transaction = require("../models/Transaction.model");
const { calculateDistance, getFarthestPoint, normalizePoint } = require("./gps.service");
const {
    RATE_PER_KM,
    RESTAURANT_RATE_PER_KM,
    MIN_FEE,
    MAX_FEE,
    MAX_RESTAURANT_DISTANCE_KM,
    STORE_FEE,
} = require("../constants/delivery");
const { parsePositiveMoney, roundMoney } = require("../utils/wallet");
const { divideByRegion } = require("../utils/order");
const { createTransaction } = require("./transaction.service");
const { withWalletIdempotency } = require("./walletIdempotency");
const {
    ROLE,
    STATUS,
    DELIVERY_TASK_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS
} = require("../constants/enums");
const error = require("../utils/error");

const AL_NUSEIRAT_PARENT_REGION_ID = "central";
const AL_NUSEIRAT_CITY_ID = "nuseirat";
const AL_NUSEIRAT_DELIVERY_FEE = 3;

const resolveUserPoint = async (address) => {
    const coordinates = address?.coordinates;
    const hasLatitude = coordinates?.lat !== undefined &&
        coordinates?.lat !== null && coordinates?.lat !== "";
    const hasLongitude = coordinates?.lng !== undefined &&
        coordinates?.lng !== null && coordinates?.lng !== "";

    if (hasLatitude || hasLongitude) {
        if (!hasLatitude || !hasLongitude) {
            throw error("يرجى تحديد موقع التوصيل كاملاً على الخريطة.", 400);
        }

        return normalizePoint(coordinates, "User address");
    }

    const { region, city } = address || {};
    if (!region || !city) {
        throw error("يرجى اختيار المنطقة والمدينة لعنوان التوصيل.", 400);
    }

    const regionRecord = await Region.findOne({
        id: region,
        "cities.id": city
    })
        .select("cities")
        .lean();
    const cityRecord = regionRecord?.cities?.find(item => item.id === city);

    if (!cityRecord?.center) {
        throw error("تعذر تحديد موقع المدينة لهذا العنوان. حدّث العنوان أو اختر موقعاً على الخريطة.", 400);
    }

    return normalizePoint(cityRecord.center, "User city center");
};

const resolveStorePoint = (storeOrder) => {
    return storeOrder?.storePoint || storeOrder?.storeId?.address?.coordinates;
};

const clampDeliveryFee = (fee) =>
    Math.round(Math.max(MIN_FEE, Math.min(MAX_FEE, fee)));

const calculateDeliveryFee = async (storesOrders, address) => {
    if (!Array.isArray(storesOrders)) {
        throw new TypeError("stores orders must be an array");
    }
    if (storesOrders.length === 1 &&
        storesOrders[0].storeType === "restaurant" &&
        address?.region === AL_NUSEIRAT_PARENT_REGION_ID &&
        address?.city === AL_NUSEIRAT_CITY_ID) {
        return AL_NUSEIRAT_DELIVERY_FEE;
    }

    if (storesOrders.length === 1 &&
        storesOrders[0].storeType === "restaurant") {
        const restaurantPoint = normalizePoint(
            resolveStorePoint(storesOrders[0]),
            "Restaurant address"
        );
        if (!address?.coordinates ||
            address.coordinates.lat === undefined ||
            address.coordinates.lat === null ||
            address.coordinates.lng === undefined ||
            address.coordinates.lng === null) {
            throw error("يرجى تحديد موقع التوصيل على الخريطة لحساب أجرة توصيل المطعم.", 400);
        }
        const customerPoint = normalizePoint(
            address.coordinates,
            "User address"
        );
        if (!Number.isFinite(RESTAURANT_RATE_PER_KM) ||
            RESTAURANT_RATE_PER_KM < 0) {
            throw error("RESTAURANT_RATE_PER_KM is invalid", 500);
        }
        const distanceKm = calculateDistance(restaurantPoint, customerPoint);
        if (Number.isFinite(MAX_RESTAURANT_DISTANCE_KM) && distanceKm > MAX_RESTAURANT_DISTANCE_KM) {
            throw error("عنوان التوصيل خارج نطاق التوصيل لهذا المطعم. اختر عنواناً أقرب.", 400);
        }
        const computed = distanceKm * RESTAURANT_RATE_PER_KM;
        return clampDeliveryFee(computed);
    }

    // divide store orders by region
    const regionsOrders = divideByRegion(storesOrders)

    if (regionsOrders.length === 0) {
        return 0;
    }

    const addressPoint = await resolveUserPoint(address);
    const regions = regionsOrders.map(regionOrder => {
        if (!Array.isArray(regionOrder.orders)) {
            throw new TypeError("Each region order must contain an orders array");
        }

        if (regionOrder.orders.length === 0) {
            return {
                region: regionOrder.region,
                storeCount: 0,
                farthestDistanceKm: 0,
                deliveryFee: 0
            };
        }

        const storePoints = regionOrder.orders.map(order => ({
            ...normalizePoint(resolveStorePoint(order), "Store address"),
            storeId: order.storeId
        }));
        const farthestStore = getFarthestPoint(addressPoint, storePoints);
        const distanceFee = farthestStore.distance * RATE_PER_KM;
        const additionalStoresCount = Math.max(0, regionOrder.orders.length - 1);
        const storesFee = additionalStoresCount * STORE_FEE;
        const deliveryFee = roundMoney(distanceFee + storesFee);

        return {
            region: regionOrder.region,
            storeCount: regionOrder.orders.length,
            farthestDistanceKm: roundMoney(farthestStore.distance),
            deliveryFee
        };
    });

    const totalFee = roundMoney(
        regions.reduce((total, region) => total + region.deliveryFee, 0)
    );

    return clampDeliveryFee(totalFee);
};

const lockDriverPayouts = async (driverId, session) => {
    const driverFilter = {
        _id: driverId,
        role: ROLE.DRIVER,
        status: STATUS.ACTIVE,
        isDeleted: { $ne: true },
    };
    const driver = await User.findOne(driverFilter)
        .select("updatedAt")
        .session(session)
        .lean();
    if (!driver) {
        throw error("السائق غير موجود أو غير نشط.", 404);
    }

    // Serialize balance checks for payouts to this driver.
    const previousUpdatedAt = driver.updatedAt
        ? driver.updatedAt.getTime()
        : 0;
    const updatedAt = new Date(
        Math.max(Date.now(), previousUpdatedAt + 1)
    );
    const lockFilter = { ...driverFilter };
    lockFilter.updatedAt = driver.updatedAt === undefined
        ? { $exists: false }
        : driver.updatedAt;
    const result = await User.updateOne(
        lockFilter,
        { $set: { updatedAt } },
        {
            session,
            timestamps: false,
        }
    );
    if (result.matchedCount !== 1) {
        throw error("تغير رصيد السائق أثناء معالجة الدفعة. حدّث الرصيد وحاول مجدداً.", 409);
    }
}

const checkPayoutBalance = async ({ amount, driverId }, session) => {
    const driverBalance = await getDriverBalance(driverId, session)
    if (amount > driverBalance.balance)
        throw error("مبلغ الدفعة أكبر من رصيد السائق المتاح.", 400)
}

const hasActiveTask = async ({ driverId }) => {
    return await DeliveryTask.findOne({
        driverId,
        status: DELIVERY_TASK_STATUS.IN_PROGRESS,
    })
}

// delivery Operations
const getDriverBalance = async (driverId, session = null) => {
    let query = Transaction.aggregate([
        {
            $match: {
                userId: new mongoose.Types.ObjectId(driverId),
                type: {
                    $in: [
                        TRANSACTION_TYPE.DRIVER_EARNING,
                        TRANSACTION_TYPE.DRIVER_PAYOUT
                    ]
                },
                status: TRANSACTION_STATUS.APPROVED
            }
        },
        {
            $group: {
                _id: null,

                totalEarnings: {
                    $sum: {
                        $cond: [
                            { $eq: ["$type", TRANSACTION_TYPE.DRIVER_EARNING] },
                            "$amount",
                            0
                        ]
                    }
                },

                totalPayouts: {
                    $sum: {
                        $cond: [
                            { $eq: ["$type", TRANSACTION_TYPE.DRIVER_PAYOUT] },
                            "$amount",
                            0
                        ]
                    }
                },

                earningsCount: {
                    $sum: {
                        $cond: [
                            { $eq: ["$type", TRANSACTION_TYPE.DRIVER_EARNING] },
                            1,
                            0
                        ]
                    }
                }
            }
        },
        {
            $project: {
                _id: 0,
                totalEarnings: 1,
                totalPayouts: 1,
                earningsCount: 1
            }
        }
    ]);

    if (session) {
        query = query.session(session);
    }

    const [result] = await query;
    const totalEarnings = roundMoney(result?.totalEarnings || 0);
    const totalPayouts = roundMoney(result?.totalPayouts || 0);

    return {
        totalEarnings,
        totalPayouts,
        balance: roundMoney(totalEarnings - totalPayouts),
        earningsCount: result?.earningsCount || 0
    };
};

const createDeliveryDriverPayout = async ({
    amount,
    driverId,
    adminId,
    idempotencyKey,
}) => {
    const payoutAmount = parsePositiveMoney(amount, "Payout amount");
    if (payoutAmount === 0) {
        throw error("يجب أن يكون مبلغ الدفعة أكبر من صفر.", 400);
    }

    return withWalletIdempotency({
        userId: driverId,
        idempotencyKey,
        operation: "driver_payout",
        payload: { driverId, amount: payoutAmount, adminId },
    }, async (session) => {
        await lockDriverPayouts(driverId, session);
        await checkPayoutBalance(
            { driverId, amount: payoutAmount },
            session
        );

        return createTransaction({
            userId: driverId,
            amount: payoutAmount,
            type: TRANSACTION_TYPE.DRIVER_PAYOUT,
            status: TRANSACTION_STATUS.APPROVED,
            createdBy: adminId,
            idempotencyKey: `driver-payout:${driverId}:${idempotencyKey}`,
        }, session);
    });
}

module.exports = {
    calculateDeliveryFee,
    createDeliveryDriverPayout,
    getDriverBalance,
    hasActiveTask,
}