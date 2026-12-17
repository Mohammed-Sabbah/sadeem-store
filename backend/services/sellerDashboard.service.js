const mongoose = require('mongoose');
const Order = require('../models/order.model');
const Product = require('../models/Product');
const productService = require('./product.service');
const storeBalanceService = require('./storeBalance.service');
const transactionService = require('./transaction.service');
const { ORDER_STATUS, STATUS } = require('../constants/enums');
const { SELLER_ANALYTICS_TIMEZONE } = require('../constants/sellerDashboard');
const { roundMoney } = require('../utils/wallet');
const createError = require('../utils/error');

const localDateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: SELLER_ANALYTICS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
});

function getLocalParts(date) {
    const parts = Object.fromEntries(
        localDateFormatter.formatToParts(date).map(({ type, value }) => [type, Number(value)])
    );
    return { year: parts.year, month: parts.month, day: parts.day };
}

function getPartsFromDateString(value) {
    const [year, month, day] = value.split('-').map(Number);
    return { year, month, day };
}

function addCalendarDays(parts, days) {
    const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
    return {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate(),
    };
}

function startOfLocalDate(parts) {
    const targetAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
    let timestamp = targetAsUtc;

    for (let attempt = 0; attempt < 3; attempt += 1) {
        const zonedParts = Object.fromEntries(
            localDateFormatter.formatToParts(new Date(timestamp))
                .map(({ type, value }) => [type, Number(value)])
        );
        const localAsUtc = Date.UTC(
            zonedParts.year,
            zonedParts.month - 1,
            zonedParts.day,
            zonedParts.hour,
            zonedParts.minute,
            zonedParts.second
        );
        timestamp += targetAsUtc - localAsUtc;
    }

    return new Date(timestamp);
}

function getDateOnlyBoundary(value, endExclusive = false) {
    const parts = getPartsFromDateString(value);
    return startOfLocalDate(endExclusive ? addCalendarDays(parts, 1) : parts);
}

function getAnalyticsRange(filters = {}, now = new Date()) {
    const period = filters.period || 'last30Days';
    const today = getLocalParts(now);
    const tomorrow = addCalendarDays(today, 1);
    let start;
    let end;

    switch (period) {
        case 'today':
            start = startOfLocalDate(today);
            end = startOfLocalDate(tomorrow);
            break;
        case 'last7Days':
            start = startOfLocalDate(addCalendarDays(today, -6));
            end = startOfLocalDate(tomorrow);
            break;
        case 'last30Days':
            start = startOfLocalDate(addCalendarDays(today, -29));
            end = startOfLocalDate(tomorrow);
            break;
        case 'thisMonth':
            start = startOfLocalDate({ ...today, day: 1 });
            end = startOfLocalDate(tomorrow);
            break;
        case 'custom': {
            if (!filters.startDate || !filters.endDate) {
                throw createError('الفترة المخصصة تتطلب تاريخ بداية وتاريخ نهاية.', 400);
            }
            start = /^\d{4}-\d{2}-\d{2}$/.test(filters.startDate)
                ? getDateOnlyBoundary(filters.startDate)
                : new Date(filters.startDate);
            end = /^\d{4}-\d{2}-\d{2}$/.test(filters.endDate)
                ? getDateOnlyBoundary(filters.endDate, true)
                : new Date(new Date(filters.endDate).getTime() + 1);
            if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
                throw createError('تواريخ الفترة المخصصة غير صالحة.', 400);
            }
            break;
        }
        default:
            throw createError('فترة التحليل المطلوبة غير مدعومة.', 400);
    }

    const duration = end.getTime() - start.getTime();
    return {
        key: period,
        start,
        end,
        previousStart: new Date(start.getTime() - duration),
        timezone: SELLER_ANALYTICS_TIMEZONE,
    };
}

function getDateFormat(groupBy, range) {
    if (groupBy === 'month') return '%Y-%m';
    if (groupBy === 'week') return '%G-W%V';
    if (groupBy === 'day') return '%Y-%m-%d';

    const durationDays = (range.end.getTime() - range.start.getTime()) / (24 * 60 * 60 * 1000);
    if (durationDays <= 31) return '%Y-%m-%d';
    if (durationDays <= 180) return '%G-W%V';
    return '%Y-%m';
}

function summarizeSales(rows = []) {
    const totalSales = roundMoney(rows[0]?.totalSales || 0);
    const completedOrders = rows[0]?.completedOrders || 0;
    return {
        totalSales,
        completedOrders,
        averageOrderValue: completedOrders
            ? roundMoney(totalSales / completedOrders)
            : 0,
    };
}

async function getSalesSummary(storeId, filters = {}) {
    const range = getAnalyticsRange(filters);
    const previousEnd = range.start;
    const todayParts = getLocalParts(new Date());
    const todayRange = {
        start: startOfLocalDate(todayParts),
        end: startOfLocalDate(addCalendarDays(todayParts, 1)),
    };
    const mondayOffset = (new Date(Date.UTC(
        todayParts.year,
        todayParts.month - 1,
        todayParts.day
    )).getUTCDay() + 6) % 7;
    const weekRange = {
        start: startOfLocalDate(addCalendarDays(todayParts, -mondayOffset)),
        end: todayRange.end,
    };
    const monthRange = {
        start: startOfLocalDate({ ...todayParts, day: 1 }),
        end: todayRange.end,
    };
    const earliestStart = [
        range.previousStart,
        range.start,
        todayRange.start,
        weekRange.start,
        monthRange.start,
    ].reduce((earliest, value) => value < earliest ? value : earliest);
    const latestEnd = [range.end, todayRange.end, weekRange.end, monthRange.end]
        .reduce((latest, value) => value > latest ? value : latest);
    const groupFormat = getDateFormat(filters.groupBy, range);
    const storeObjectId = new mongoose.Types.ObjectId(storeId);

    const [result = {}] = await Order.aggregate([
        {
            $match: {
                storeId: storeObjectId,
                status: ORDER_STATUS.DELIVERED,
                deliveredAt: { $gte: earliestStart, $lt: latestEnd },
            },
        },
        {
            $facet: {
                selectedPeriod: [
                    { $match: { deliveredAt: { $gte: range.start, $lt: range.end } } },
                    { $group: { _id: null, totalSales: { $sum: '$subtotal' }, completedOrders: { $sum: 1 } } },
                ],
                previousPeriod: [
                    { $match: { deliveredAt: { $gte: range.previousStart, $lt: previousEnd } } },
                    { $group: { _id: null, totalSales: { $sum: '$subtotal' }, completedOrders: { $sum: 1 } } },
                ],
                today: [
                    { $match: { deliveredAt: { $gte: todayRange.start, $lt: todayRange.end } } },
                    { $group: { _id: null, totalSales: { $sum: '$subtotal' } } },
                ],
                thisWeek: [
                    { $match: { deliveredAt: { $gte: weekRange.start, $lt: weekRange.end } } },
                    { $group: { _id: null, totalSales: { $sum: '$subtotal' } } },
                ],
                thisMonth: [
                    { $match: { deliveredAt: { $gte: monthRange.start, $lt: monthRange.end } } },
                    { $group: { _id: null, totalSales: { $sum: '$subtotal' } } },
                ],
                chart: [
                    { $match: { deliveredAt: { $gte: range.start, $lt: range.end } } },
                    {
                        $group: {
                            _id: {
                                $dateToString: {
                                    format: groupFormat,
                                    date: '$deliveredAt',
                                    timezone: SELLER_ANALYTICS_TIMEZONE,
                                },
                            },
                            sales: { $sum: '$subtotal' },
                            orders: { $sum: 1 },
                        },
                    },
                    { $sort: { _id: 1 } },
                ],
            },
        },
    ]);

    const selected = summarizeSales(result.selectedPeriod);
    const previous = summarizeSales(result.previousPeriod);
    const previousSales = previous.totalSales;

    return {
        range: {
            period: range.key,
            start: range.start.toISOString(),
            endExclusive: range.end.toISOString(),
            timezone: range.timezone,
        },
        totalSales: selected.totalSales,
        completedOrders: selected.completedOrders,
        averageOrderValue: selected.averageOrderValue,
        previousPeriodSales: previousSales,
        growthPercentage: previousSales === 0
            ? null
            : roundMoney(((selected.totalSales - previousSales) / previousSales) * 100),
        todaySales: roundMoney(result.today?.[0]?.totalSales || 0),
        thisWeekSales: roundMoney(result.thisWeek?.[0]?.totalSales || 0),
        thisMonthSales: roundMoney(result.thisMonth?.[0]?.totalSales || 0),
        chart: (result.chart || []).map((bucket) => ({
            period: bucket._id,
            sales: roundMoney(bucket.sales),
            orders: bucket.orders,
        })),
        basis: 'Order subtotal for delivered store orders',
    };
}

async function getTopProducts(storeId, range, limit = 5) {
    const storeObjectId = new mongoose.Types.ObjectId(storeId);
    return Order.aggregate([
        {
            $match: {
                storeId: storeObjectId,
                status: ORDER_STATUS.DELIVERED,
                deliveredAt: { $gte: range.start, $lt: range.end },
            },
        },
        { $unwind: '$items' },
        { $match: { 'items.status': STATUS.ACTIVE } },
        {
            $group: {
                _id: '$items.productId',
                productTitle: { $first: '$items.productTitle' },
                quantitySold: { $sum: '$items.quantity' },
                sales: { $sum: '$items.subtotal' },
            },
        },
        { $sort: { quantitySold: -1, sales: -1, _id: 1 } },
        { $limit: limit },
        {
            $lookup: {
                from: Product.collection.name,
                let: { productId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ['$_id', '$$productId'] },
                                    { $eq: ['$storeId', storeObjectId] },
                                    { $eq: ['$isDeleted', false] },
                                ],
                            },
                        },
                    },
                    { $project: { title: 1, images: 1 } },
                ],
                as: 'product',
            },
        },
        {
            $project: {
                productId: '$_id',
                _id: 0,
                title: { $ifNull: [{ $arrayElemAt: ['$product.title', 0] }, '$productTitle'] },
                image: {
                    $arrayElemAt: [
                        { $arrayElemAt: ['$product.images', 0] },
                        0,
                    ],
                },
                quantitySold: 1,
                sales: 1,
            },
        },
    ]);
}

async function getOrdersOverview(storeId) {
    const rows = await Order.aggregate([
        { $match: { storeId: new mongoose.Types.ObjectId(storeId) } },
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 },
                ordersWithCancelledItems: {
                    $sum: {
                        $cond: [
                            {
                                $gt: [
                                    {
                                        $size: {
                                            $filter: {
                                                input: '$items',
                                                as: 'item',
                                                cond: { $eq: ['$$item.status', STATUS.IN_ACTIVE] },
                                            },
                                        },
                                    },
                                    0,
                                ],
                            },
                            1,
                            0,
                        ],
                    },
                },
            },
        },
    ]);
    const counts = new Map(rows.map((row) => [row._id, row.count]));
    const ordersWithCancelledItems = rows.reduce((total, row) =>
        total + row.ordersWithCancelledItems, 0);

    return {
        totalOrders: rows.reduce((total, row) => total + row.count, 0),
        newOrders: counts.get(ORDER_STATUS.PENDING) || 0,
        processingOrders: (counts.get(ORDER_STATUS.PREPARING) || 0) +
            (counts.get(ORDER_STATUS.READY) || 0) +
            (counts.get(ORDER_STATUS.COLLECTING) || 0) +
            (counts.get(ORDER_STATUS.COLLECTED) || 0),
        inDeliveryOrders: counts.get(ORDER_STATUS.IN_DELIVERY) || 0,
        completedOrders: counts.get(ORDER_STATUS.DELIVERED) || 0,
        cancelledOrders: counts.get(ORDER_STATUS.CANCELLED) || 0,
        ordersWithCancelledItems,
    };
}

async function getOrdersAnalytics({ storeId, filters = {} }) {
    const range = getAnalyticsRange(filters);
    const groupFormat = getDateFormat(filters.groupBy, range);
    const [result = {}] = await Order.aggregate([
        {
            $match: {
                storeId: new mongoose.Types.ObjectId(storeId),
                createdAt: { $gte: range.start, $lt: range.end },
            },
        },
        {
            $facet: {
                statuses: [
                    {
                        $group: {
                            _id: '$status',
                            count: { $sum: 1 },
                        },
                    },
                ],
                chart: [
                    {
                        $group: {
                            _id: {
                                $dateToString: {
                                    format: groupFormat,
                                    date: '$createdAt',
                                    timezone: SELLER_ANALYTICS_TIMEZONE,
                                },
                            },
                            orders: { $sum: 1 },
                        },
                    },
                    { $sort: { _id: 1 } },
                ],
            },
        },
    ]);
    const statusCounts = Object.fromEntries(
        Object.values(ORDER_STATUS).map((status) => [status, 0])
    );
    for (const { _id, count } of result.statuses || []) {
        statusCounts[_id] = count;
    }

    return {
        range: {
            period: range.key,
            start: range.start.toISOString(),
            endExclusive: range.end.toISOString(),
            timezone: range.timezone,
        },
        totalOrders: Object.values(statusCounts).reduce((total, count) => total + count, 0),
        statusCounts,
        chart: (result.chart || []).map((bucket) => ({
            period: bucket._id,
            orders: bucket.orders,
        })),
    };
}

async function getSalesAnalytics({ storeId, filters = {} }) {
    const sales = await getSalesSummary(storeId, filters);
    const range = getAnalyticsRange(filters);
    const topProducts = await getTopProducts(storeId, range, 10);
    return { ...sales, topProducts };
}

async function getDashboardOverview({ storeId, period = {} }) {
    const filters = {
        ...period,
        groupBy: period.groupBy || 'day',
    };
    const [
        sales,
        orders,
        inventory,
        balance,
        ledgerSummary,
    ] = await Promise.all([
        getSalesAnalytics({ storeId, filters }),
        getOrdersOverview(storeId),
        productService.getSellerInventoryOverview(storeId),
        storeBalanceService.getStoreBalance(storeId),
        transactionService.getStoreFinancialSummary(storeId),
    ]);

    return {
        sales,
        orders,
        products: {
            inventory,
            topSellingProducts: sales.topProducts,
        },
        financial: {
            ...ledgerSummary,
            grossStoreSales: sales.totalSales,
            salesRange: sales.range,
            pendingStoreEarnings: balance.pending,
            availableBalance: balance.available,
            pendingBalance: balance.pending,
        },
    };
}

module.exports = {
    getDashboardOverview,
    getSalesAnalytics,
    getOrdersAnalytics,
};
