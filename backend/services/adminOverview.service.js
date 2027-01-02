const { timingSummary, deliveryWaitingSince } = require('../utils/orderTiming');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction.model');
const Order = require('../models/order.model');
const OrderGroup = require('../models/OrderGroup.model');
const DeliveryTask = require('../models/delivery.model');
const Wallet = require('../models/Wallet');
const User = require('../models/User');
const Region = require('../models/Region');
const AdminAuditLog = require('../models/AdminAuditLog.model');
const { getHebronDayStart, HEBRON_TZ } = require('./deliveryBoard.service');
const { roundMoney } = require('../utils/wallet');
const {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    STORE_TYPE,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    ORDER_STATUS,
    ORDER_GROUP_STATUS,
    DELIVERY_LEG_STATUS,
    DELIVERY_TASK_STATUS,
} = require('../constants/enums');

const DELAYED_MS = 2 * 60 * 60 * 1000;
const UNSTARTED_MS = 30 * 60 * 1000;

function formatDateKeyInTz(date, timeZone = HEBRON_TZ) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);
    const get = (type) => parts.find((part) => part.type === type)?.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
}

function buildLast7DaysSeriesFromAgg(rows = [], now = new Date()) {
    const byDateKey = new Map(rows.map((row) => [row._id, row]));
    const todayStart = getHebronDayStart(now);
    const series = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
        const dayRef = new Date(todayStart.getTime() - offset * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000);
        const dateKey = formatDateKeyInTz(dayRef, HEBRON_TZ);
        const dayLabel =
            offset === 0
                ? 'اليوم'
                : offset === 1
                ? 'أمس'
                : new Intl.DateTimeFormat('ar-EG', {
                    timeZone: HEBRON_TZ,
                    weekday: 'short',
                }).format(dayRef);
        const agg = byDateKey.get(dateKey);
        series.push({
            dateKey,
            dayLabel,
            ordersCount: Number(agg?.ordersCount || 0),
            revenue: roundMoney(agg?.revenue || 0),
        });
    }

    return series;
}

function readStoreBalances(balance) {
    if (typeof balance === 'number') {
        return { pending: 0, available: roundMoney(balance) };
    }
    return {
        pending: roundMoney(balance?.pending || 0),
        available: roundMoney(balance?.available || 0),
    };
}

async function buildAdminOverview() {
    const now = new Date();
    const todayStart = getHebronDayStart(now);
    const sevenDaysAgoStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
    const delayedCutoff = new Date(now.getTime() - DELAYED_MS);
    const unstartedCutoff = new Date(now.getTime() - UNSTARTED_MS);
    const activeTaskStatuses = [
        DELIVERY_TASK_STATUS.PENDING,
        DELIVERY_TASK_STATUS.ASSIGNED,
        DELIVERY_TASK_STATUS.IN_PROGRESS,
    ];

    const [
        stores,
        regions,
        productFacets,
        inStockProductIds,
        categoryFacets,
        walletAgg,
        transactionFacets,
        pendingWalletItems,
        orderFacets,
        orderGroupFeesAgg,
        userFacets,
        deliveryTaskFacets,
        activeTaskOrderIds,
        failedDeliveryTasks,
        pendingAssignTasks,
        recentAuditLogs,
    ] = await Promise.all([
        Store.find({ isDeleted: false })
            .select('name logo storeType status approveStatus address balance ownerId createdAt')
            .populate('ownerId', 'name phoneNumber')
            .sort({ createdAt: -1 })
            .lean(),
        Region.find({}).select('id name cities').lean(),
        Product.aggregate([
            { $match: { isDeleted: false } },
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    pending: {
                        $sum: { $cond: [{ $eq: ['$approveStatus', APPROVE_STATUS.PENDING] }, 1, 0] },
                    },
                    rejected: {
                        $sum: { $cond: [{ $eq: ['$approveStatus', APPROVE_STATUS.REJECTED] }, 1, 0] },
                    },
                },
            },
        ]),
        Variant.aggregate([
            { $match: { isDeleted: false } },
            {
                $lookup: {
                    from: Product.collection.name,
                    localField: 'productId',
                    foreignField: '_id',
                    as: 'product',
                },
            },
            { $unwind: '$product' },
            {
                $lookup: {
                    from: Store.collection.name,
                    localField: 'product.storeId',
                    foreignField: '_id',
                    as: 'store',
                },
            },
            { $unwind: '$store' },
            {
                $match: {
                    $or: [
                        { stock: { $gt: 0 } },
                        { 'store.storeType': STORE_TYPE.RESTAURANT },
                    ],
                },
            },
            { $group: { _id: '$productId' } },
        ]),
        Category.aggregate([
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    active: { $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] } },
                },
            },
        ]),
        Wallet.aggregate([
            {
                $group: {
                    _id: null,
                    withdrawable: { $sum: { $ifNull: ['$withdrawableBalance', 0] } },
                    storeCredit: { $sum: { $ifNull: ['$storeCreditBalance', 0] } },
                },
            },
        ]),
        Transaction.aggregate([
            {
                $facet: {
                    pendingWallet: [
                        {
                            $match: {
                                status: TRANSACTION_STATUS.PENDING,
                                type: { $in: [TRANSACTION_TYPE.DEPOSIT, TRANSACTION_TYPE.WITHDRAWAL] },
                            },
                        },
                        {
                            $group: {
                                _id: '$type',
                                count: { $sum: 1 },
                                amount: { $sum: '$amount' },
                            },
                        },
                    ],
                    driverBalance: [
                        {
                            $match: {
                                status: TRANSACTION_STATUS.APPROVED,
                                type: {
                                    $in: [TRANSACTION_TYPE.DRIVER_EARNING, TRANSACTION_TYPE.DRIVER_PAYOUT],
                                },
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                earnings: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ['$type', TRANSACTION_TYPE.DRIVER_EARNING] },
                                            '$amount',
                                            0,
                                        ],
                                    },
                                },
                                payouts: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ['$type', TRANSACTION_TYPE.DRIVER_PAYOUT] },
                                            '$amount',
                                            0,
                                        ],
                                    },
                                },
                            },
                        },
                    ],
                    storePayouts: [
                        {
                            $match: {
                                status: TRANSACTION_STATUS.APPROVED,
                                type: TRANSACTION_TYPE.STORE_PAYOUT,
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                total: { $sum: '$amount' },
                            },
                        },
                    ],
                    jawwalCommissions: [
                        {
                            $match: {
                                status: TRANSACTION_STATUS.APPROVED,
                                type: TRANSACTION_TYPE.JAWAL_PAY_COMMISSION,
                            },
                        },
                        {
                            $project: {
                                amount: 1,
                                referenceId: 1,
                            },
                        },
                    ],
                },
            },
        ]),
        Transaction.find({
            status: TRANSACTION_STATUS.PENDING,
            type: { $in: [TRANSACTION_TYPE.DEPOSIT, TRANSACTION_TYPE.WITHDRAWAL] },
        })
            .select('type status amount balanceType transferProvider payoutDetails userId createdAt')
            .populate('userId', 'name phoneNumber')
            .sort({ createdAt: -1 })
            .limit(10)
            .lean(),
        Order.aggregate([
            {
                $facet: {
                    byStatus: [
                        { $group: { _id: '$status', count: { $sum: 1 } } },
                    ],
                    revenueAndCommission: [
                        { $match: { status: { $ne: ORDER_STATUS.CANCELLED } } },
                        {
                            $group: {
                                _id: null,
                                totalSales: { $sum: '$subtotal' },
                                deliveredSales: {
                                    $sum: {
                                        $cond: [{ $eq: ['$status', ORDER_STATUS.DELIVERED] }, '$subtotal', 0],
                                    },
                                },
                                activeSales: {
                                    $sum: {
                                        $cond: [{ $ne: ['$status', ORDER_STATUS.DELIVERED] }, '$subtotal', 0],
                                    },
                                },
                                realizedCommission: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ['$status', ORDER_STATUS.DELIVERED] },
                                            { $ifNull: ['$financialSnapshot.commissionAmount', 0] },
                                            0,
                                        ],
                                    },
                                },
                                pendingCommission: {
                                    $sum: {
                                        $cond: [
                                            { $ne: ['$status', ORDER_STATUS.DELIVERED] },
                                            { $ifNull: ['$financialSnapshot.commissionAmount', 0] },
                                            0,
                                        ],
                                    },
                                },
                                deliveredStoreNetEarnings: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ['$status', ORDER_STATUS.DELIVERED] },
                                            { $ifNull: ['$financialSnapshot.storeNetEarnings', 0] },
                                            0,
                                        ],
                                    },
                                },
                            },
                        },
                    ],
                    todayCreated: [
                        {
                            $match: {
                                createdAt: { $gte: todayStart },
                                status: { $ne: ORDER_STATUS.CANCELLED },
                            },
                        },
                        {
                            $group: {
                                _id: null,
                                count: { $sum: 1 },
                                sales: { $sum: '$subtotal' },
                            },
                        },
                    ],
                    todayDelivered: [
                        {
                            $match: {
                                status: ORDER_STATUS.DELIVERED,
                                deliveredAt: { $gte: todayStart },
                            },
                        },
                        { $count: 'count' },
                    ],
                    weeklySeries: [
                        {
                            $match: {
                                createdAt: { $gte: sevenDaysAgoStart },
                                status: { $ne: ORDER_STATUS.CANCELLED },
                            },
                        },
                        {
                            $group: {
                                _id: {
                                    $dateToString: {
                                        format: '%Y-%m-%d',
                                        date: '$createdAt',
                                        timezone: HEBRON_TZ,
                                    },
                                },
                                ordersCount: { $sum: 1 },
                                revenue: { $sum: '$subtotal' },
                            },
                        },
                        { $sort: { _id: 1 } },
                    ],
                },
            },
        ]),
        OrderGroup.aggregate([
            { $match: { status: { $ne: ORDER_GROUP_STATUS.CANCELLED } } },
            {
                $facet: {
                    totals: [
                        {
                            $group: {
                                _id: null,
                                totalDeliveryFees: { $sum: { $ifNull: ['$deliveryFee', 0] } },
                            },
                        },
                    ],
                    byPaymentMethod: [
                        {
                            $group: {
                                _id: '$paymentMethod',
                                ordersCount: { $sum: 1 },
                                totalAmount: { $sum: { $ifNull: ['$totalAmount', 0] } },
                                deliveredCount: {
                                    $sum: { $cond: [{ $eq: ['$status', ORDER_GROUP_STATUS.DELIVERED] }, 1, 0] },
                                },
                                deliveredAmount: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ['$status', ORDER_GROUP_STATUS.DELIVERED] },
                                            { $ifNull: ['$totalAmount', 0] },
                                            0,
                                        ],
                                    },
                                },
                            },
                        },
                    ],
                    deliveredGroups: [
                        { $match: { status: ORDER_GROUP_STATUS.DELIVERED } },
                        { $project: { _id: 1, deliveryFee: 1, paymentMethod: 1, couponDiscountAmount: 1, returnedCouponDiscount: 1 } },
                    ],
                },
            },
        ]),
        User.aggregate([
            { $match: { isDeleted: { $ne: true }, role: { $in: [ROLE.USER, ROLE.DRIVER] } } },
            {
                $group: {
                    _id: { role: '$role', status: '$status' },
                    count: { $sum: 1 },
                },
            },
        ]),
        DeliveryTask.aggregate([
            {
                $facet: {
                    byStatus: [
                        { $group: { _id: '$status', count: { $sum: 1 } } },
                    ],
                    delayed: [
                        {
                            $match: {
                                status: DELIVERY_TASK_STATUS.IN_PROGRESS,
                                startedAt: { $ne: null, $lt: delayedCutoff },
                            },
                        },
                        { $count: 'count' },
                    ],
                    unstarted: [
                        {
                            $match: {
                                status: DELIVERY_TASK_STATUS.ASSIGNED,
                                assignedAt: { $ne: null, $lt: unstartedCutoff },
                            },
                        },
                        { $count: 'count' },
                    ],
                    completedToday: [
                        {
                            $match: {
                                status: DELIVERY_TASK_STATUS.COMPLETED,
                                completedAt: { $gte: todayStart },
                            },
                        },
                        { $count: 'count' },
                    ],
                },
            },
        ]),
        DeliveryTask.distinct('items.orderId', {
            status: { $in: activeTaskStatuses },
        }),
        DeliveryTask.find({ status: DELIVERY_TASK_STATUS.FAILED })
            .select('type driverId failedAt failureReason items createdAt')
            .populate('driverId', 'name phoneNumber')
            .sort({ failedAt: -1, createdAt: -1 })
            .limit(5)
            .lean(),
        DeliveryTask.find({ status: DELIVERY_TASK_STATUS.PENDING })
            .select('type origins destinations items createdAt')
            .sort({ createdAt: 1 })
            .limit(8)
            .lean(),
        AdminAuditLog.find({})
            .select('actorId action targetModel targetId summary createdAt')
            .populate('actorId', 'name')
            .sort({ createdAt: -1, _id: -1 })
            .limit(6)
            .lean(),
    ]);

    // Build Region & City lookup maps for Arabic display names
    const regionNameById = new Map();
    const cityNameById = new Map();
    for (const region of regions) {
        if (region.id && region.name) {
            regionNameById.set(region.id, region.name);
        }
        for (const city of region.cities || []) {
            if (city.id && city.name) {
                cityNameById.set(city.id, city.name);
            }
        }
    }

    const resolveRegionName = (regionId) => regionNameById.get(regionId) || regionId || 'غير محدد';
    const resolveCityName = (cityId, regionId) =>
        cityNameById.get(cityId) || regionNameById.get(regionId) || cityId || 'غير محدد';

    // Fetch real ready-to-dispatch orders (excluding orders already in an active task, and excluding restaurant orders still preparing)
    const futureGroups = await OrderGroup.distinct('_id', {
        orderTiming: 'scheduled', status: ORDER_STATUS.READY,
        $or: [{ scheduledAt: { $gt: now } }, { scheduledAt: null }],
    });
    const readyOrderQuery = {
        orderGroupId: { $nin: futureGroups },
        _id: { $nin: activeTaskOrderIds },
        status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.DELIVERED] },
        'deliveryPlan.legs.status': DELIVERY_LEG_STATUS.READY,
        $or: [
            { storeType: { $ne: STORE_TYPE.RESTAURANT } },
            { status: ORDER_STATUS.READY },
        ],
    };

    const [readyForDispatchCount, rawPendingDispatchOrders] = await Promise.all([
        Order.countDocuments(readyOrderQuery),
        Order.find(readyOrderQuery)
            .select('orderNumber orderGroupId storeId storeType userId status subtotal deliveryAddress deliveryPlan createdAt updatedAt')
            .populate('orderGroupId', 'orderTiming scheduledAt')
            .populate('storeId', 'name')
            .populate('userId', 'name phoneNumber')
            .sort({ updatedAt: 1, createdAt: 1 })
            .limit(12)
            .lean(),
    ]);

    const pendingDispatchOrders = rawPendingDispatchOrders.map((ord) => {
        const readyLeg = ord.deliveryPlan?.legs?.find((l) => l.status === DELIVERY_LEG_STATUS.READY);
        const waitingBase = deliveryWaitingSince(ord, ord.orderGroupId);
        const waitingMinutes = waitingBase
            ? Math.max(0, Math.floor((now.getTime() - new Date(waitingBase).getTime()) / 60_000))
            : 0;
        return {
            _id: ord._id,
            orderNumber: ord.orderNumber || `#${String(ord._id).slice(-5).toUpperCase()}`,
            orderGroupId: ord.orderGroupId?._id,
            ...timingSummary(ord.orderGroupId),
            storeId: ord.storeId,
            storeType: ord.storeType,
            userId: ord.userId,
            status: ord.status,
            subtotal: ord.subtotal,
            deliveryAddress: ord.deliveryAddress,
            legType: readyLeg?.type || null,
            destinationCityName: resolveCityName(ord.deliveryAddress?.city, ord.deliveryAddress?.region),
            destinationRegionName: resolveRegionName(ord.deliveryAddress?.region),
            waitingMinutes,
            createdAt: ord.createdAt,
        };
    });

    // Stores & regional distribution
    const pendingStoresList = stores
        .filter((s) => s.approveStatus === APPROVE_STATUS.PENDING)
        .map((s) => ({
            ...s,
            regionName: resolveRegionName(s.address?.region),
            cityName: resolveCityName(s.address?.city, s.address?.region),
        }));

    const cityMap = new Map();
    const regionMap = new Map();
    let totalPayableBalance = 0;
    let totalPendingStoreBalance = 0;
    let activeStores = 0;
    let inactiveStores = 0;
    let rejectedStores = 0;

    for (const s of stores) {
        const bal = readStoreBalances(s.balance);
        totalPayableBalance += bal.available;
        totalPendingStoreBalance += bal.pending;

        if (s.approveStatus === APPROVE_STATUS.APPROVED) {
            if (s.status === STATUS.ACTIVE) activeStores += 1;
            else inactiveStores += 1;
        } else if (s.approveStatus === APPROVE_STATUS.REJECTED) {
            rejectedStores += 1;
        }

        const cityLabel = resolveCityName(s.address?.city, s.address?.region);
        cityMap.set(cityLabel, (cityMap.get(cityLabel) || 0) + 1);

        const regId = s.address?.region || 'unknown';
        const prevReg = regionMap.get(regId) || {
            regionId: regId,
            region: resolveRegionName(s.address?.region),
            count: 0,
        };
        prevReg.count += 1;
        regionMap.set(regId, prevReg);
    }

    // Orders metrics
    const orderFacet = orderFacets[0] || {};
    const countByStatus = new Map((orderFacet.byStatus || []).map((row) => [row._id, row.count]));
    const orderStatusBreakdown = {
        pending: countByStatus.get(ORDER_STATUS.PENDING) || 0,
        preparing: countByStatus.get(ORDER_STATUS.PREPARING) || 0,
        ready: countByStatus.get(ORDER_STATUS.READY) || 0,
        collecting: countByStatus.get(ORDER_STATUS.COLLECTING) || 0,
        collected: countByStatus.get(ORDER_STATUS.COLLECTED) || 0,
        in_delivery: countByStatus.get(ORDER_STATUS.IN_DELIVERY) || 0,
        delivered: countByStatus.get(ORDER_STATUS.DELIVERED) || 0,
        cancelled: countByStatus.get(ORDER_STATUS.CANCELLED) || 0,
    };
    const totalOrders = Object.values(orderStatusBreakdown).reduce((sum, n) => sum + n, 0);
    const awaitingStoreOrders = orderStatusBreakdown.pending + orderStatusBreakdown.preparing;
    const pendingOrders = awaitingStoreOrders + orderStatusBreakdown.ready;
    const inTransitOrders =
        orderStatusBreakdown.collecting +
        orderStatusBreakdown.collected +
        orderStatusBreakdown.in_delivery;

    const revRow = orderFacet.revenueAndCommission?.[0] || {};
    const todayRow = orderFacet.todayCreated?.[0] || {};
    const weeklySeries = buildLast7DaysSeriesFromAgg(orderFacet.weeklySeries || [], now);

    // Wallet & driver balances
    const txFacet = transactionFacets[0] || {};
    const pendingWalletByType = new Map((txFacet.pendingWallet || []).map((row) => [row._id, row]));
    const pendingDepositsRow = pendingWalletByType.get(TRANSACTION_TYPE.DEPOSIT) || { count: 0, amount: 0 };
    const pendingWithdrawalsRow = pendingWalletByType.get(TRANSACTION_TYPE.WITHDRAWAL) || { count: 0, amount: 0 };
    const pendingDepositsCount = Number(pendingDepositsRow.count || 0);
    const pendingDepositsAmount = roundMoney(pendingDepositsRow.amount || 0);
    const pendingWithdrawalsCount = Number(pendingWithdrawalsRow.count || 0);
    const pendingWithdrawalsAmount = roundMoney(pendingWithdrawalsRow.amount || 0);

    const driverBalRow = txFacet.driverBalance?.[0] || {};
    const totalDriverEarnings = roundMoney(Number(driverBalRow.earnings || 0));
    const totalDriverPayouts = roundMoney(Number(driverBalRow.payouts || 0));
    const totalDriverPayableBalance = roundMoney(
        Math.max(0, totalDriverEarnings - totalDriverPayouts)
    );
    const totalStorePayouts = roundMoney(Number(txFacet.storePayouts?.[0]?.total || 0));

    // OrderGroup payment method comparison & delivered 30% delivery commission + Jawwal Pay commission
    const ogFacet = orderGroupFeesAgg[0] || {};
    const deliveredGroups = ogFacet.deliveredGroups || [];
    const deliveredGroupIds = new Set(deliveredGroups.map((g) => g._id.toString()));
    let deliveredDeliveryCommission = 0;
    for (const grp of deliveredGroups) {
        const fee = roundMoney(grp.deliveryFee || 0);
        const driverPool = roundMoney(Math.round(roundMoney(fee * 100) * 70 / 100) / 100);
        deliveredDeliveryCommission = roundMoney(deliveredDeliveryCommission + roundMoney(fee - driverPool));
    }

    const jawwalCommissionRows = txFacet.jawwalCommissions || [];
    let totalJawwalPayCommission = 0;
    let deliveredJawwalPayCommission = 0;
    for (const row of jawwalCommissionRows) {
        const amt = roundMoney(row.amount || 0);
        totalJawwalPayCommission = roundMoney(totalJawwalPayCommission + amt);
        if (row.referenceId && deliveredGroupIds.has(String(row.referenceId))) {
            deliveredJawwalPayCommission = roundMoney(deliveredJawwalPayCommission + amt);
        }
    }

    const ogByMethod = new Map((ogFacet.byPaymentMethod || []).map((r) => [r._id, r]));
    const walletMethodRow = ogByMethod.get('wallet') || {};
    const jawwalMethodRow = ogByMethod.get('jawwalpay') || {};
    const paymentComparison = {
        wallet: {
            ordersCount: Number(walletMethodRow.ordersCount || 0),
            deliveredCount: Number(walletMethodRow.deliveredCount || 0),
            totalAmount: roundMoney(walletMethodRow.totalAmount || 0),
            deliveredAmount: roundMoney(walletMethodRow.deliveredAmount || 0),
        },
        jawwalpay: {
            ordersCount: Number(jawwalMethodRow.ordersCount || 0),
            deliveredCount: Number(jawwalMethodRow.deliveredCount || 0),
            totalAmount: roundMoney(jawwalMethodRow.totalAmount || 0),
            deliveredAmount: roundMoney(jawwalMethodRow.deliveredAmount || 0),
            totalCommission: totalJawwalPayCommission,
            deliveredCommission: deliveredJawwalPayCommission,
        },
    };

    const deliveredOrderCommission = roundMoney(revRow.realizedCommission || 0);
    const campaign = await require('./coupon.service').campaignCosts(deliveredGroups);
    const netPlatformProfit = roundMoney(
        deliveredOrderCommission + deliveredDeliveryCommission - deliveredJawwalPayCommission - campaign.campaignCost
    );

    const walletRow = walletAgg[0] || {};
    const totalWithdrawableBalance = roundMoney(walletRow.withdrawable || 0);
    const totalStoreCreditBalance = roundMoney(walletRow.storeCredit || 0);
    const totalUserWalletBalance = roundMoney(totalWithdrawableBalance + totalStoreCreditBalance);

    // Users & drivers
    let totalCustomers = 0;
    let activeCustomers = 0;
    let totalDrivers = 0;
    let activeDrivers = 0;
    for (const row of userFacets) {
        if (row._id.role === ROLE.USER) {
            totalCustomers += row.count;
            if (row._id.status === STATUS.ACTIVE) activeCustomers += row.count;
        } else if (row._id.role === ROLE.DRIVER) {
            totalDrivers += row.count;
            if (row._id.status === STATUS.ACTIVE) activeDrivers += row.count;
        }
    }

    // Delivery task metrics
    const taskFacet = deliveryTaskFacets[0] || {};
    const taskCountByStatus = new Map((taskFacet.byStatus || []).map((row) => [row._id, row.count]));

    // Catalog metrics
    const prodRow = productFacets[0] || {};
    const totalProducts = Number(prodRow.total || 0);
    const catRow = categoryFacets[0] || {};

    const metrics = {
        totalStores: stores.length,
        pendingStores: pendingStoresList.length,
        activeStores,
        inactiveStores,
        rejectedStores,
        totalProducts,
        pendingProducts: Number(prodRow.pending || 0),
        rejectedProducts: Number(prodRow.rejected || 0),
        outOfStockProducts: Math.max(0, totalProducts - inStockProductIds.length),
        totalCategories: Number(catRow.total || 0),
        activeCategories: Number(catRow.active || 0),
        totalPayableBalance: roundMoney(totalPayableBalance),
        totalPendingStoreBalance: roundMoney(totalPendingStoreBalance),
        totalStorePayouts,
        totalDeliveredStoreNetEarnings: roundMoney(revRow.deliveredStoreNetEarnings || 0),
        totalDriverEarnings,
        totalDriverPayouts,
        totalDriverPayableBalance,
        totalUserWalletBalance,
        totalWithdrawableBalance,
        totalStoreCreditBalance,
        storesByCity: Array.from(cityMap.entries())
            .map(([city, count]) => ({ city, count }))
            .sort((a, b) => b.count - a.count),
        storesByRegion: Array.from(regionMap.values()).sort((a, b) => b.count - a.count),
        pendingWalletRequestsCount: pendingDepositsCount + pendingWithdrawalsCount,
        pendingWalletAmount: roundMoney(pendingDepositsAmount + pendingWithdrawalsAmount),
        pendingDepositsCount,
        pendingDepositsAmount,
        pendingWithdrawalsCount,
        pendingWithdrawalsAmount,
        totalOrders,
        awaitingStoreOrders,
        pendingOrders,
        inTransitOrders,
        deliveredOrders: orderStatusBreakdown.delivered,
        cancelledOrders: orderStatusBreakdown.cancelled,
        orderStatusBreakdown,
        totalSalesRevenue: roundMoney(revRow.totalSales || 0),
        deliveredSalesRevenue: roundMoney(revRow.deliveredSales || 0),
        activeSalesRevenue: roundMoney(revRow.activeSales || 0),
        totalDeliveryFees: roundMoney(ogFacet.totals?.[0]?.totalDeliveryFees || 0),
        realizedPlatformCommission: deliveredOrderCommission,
        deliveredOrderCommission,
        deliveredDeliveryCommission,
        deliveredJawwalPayCommission,
        totalJawwalPayCommission,
        netPlatformProfit,
        ...campaign,
        pendingPlatformCommission: roundMoney(revRow.pendingCommission || 0),
        paymentComparison,
        todayOrdersCount: Number(todayRow.count || 0),
        todaySalesRevenue: roundMoney(todayRow.sales || 0),
        todayDeliveredOrdersCount: Number(orderFacet.todayDelivered?.[0]?.count || 0),
        totalCustomers,
        activeCustomers,
        activeDrivers,
        totalDrivers,
        inProgressDeliveries: taskCountByStatus.get(DELIVERY_TASK_STATUS.IN_PROGRESS) || 0,
        pendingAssignDeliveries: taskCountByStatus.get(DELIVERY_TASK_STATUS.PENDING) || 0,
        assignedDeliveries: taskCountByStatus.get(DELIVERY_TASK_STATUS.ASSIGNED) || 0,
        failedDeliveries: taskCountByStatus.get(DELIVERY_TASK_STATUS.FAILED) || 0,
        delayedDeliveries: Number(taskFacet.delayed?.[0]?.count || 0),
        unstartedDeliveries: Number(taskFacet.unstarted?.[0]?.count || 0),
        completedDeliveriesToday: Number(taskFacet.completedToday?.[0]?.count || 0),
        readyForDispatchCount,
    };

    return {
        generatedAt: now.toISOString(),
        timezone: HEBRON_TZ,
        metrics,
        weeklySeries,
        pendingStoresList,
        pendingDispatchOrders,
        failedDeliveryTasks: failedDeliveryTasks.map((t) => ({
            _id: t._id,
            type: t.type,
            driver: t.driverId
                ? { _id: t.driverId._id, name: t.driverId.name, phoneNumber: t.driverId.phoneNumber }
                : null,
            failedAt: t.failedAt || t.createdAt,
            failureReason: t.failureReason || null,
            itemsCount: Array.isArray(t.items) ? t.items.length : 0,
        })),
        pendingAssignTasks: pendingAssignTasks.map((t) => ({
            _id: t._id,
            type: t.type,
            itemsCount: Array.isArray(t.items) ? t.items.length : 0,
            originRegion: resolveRegionName(t.origins?.[0]?.regionId),
            destinationRegion: resolveRegionName(t.destinations?.[0]?.regionId),
            createdAt: t.createdAt,
        })),
        pendingWalletItems,
        recentAuditLogs,
    };
}

module.exports = { buildAdminOverview };
