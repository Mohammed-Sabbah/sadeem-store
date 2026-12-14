const Store = require('../models/Store');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const Category = require('../models/Category');
const Transaction = require('../models/Transaction.model');
const Order = require('../models/order.model');
const DeliveryTask = require('../models/delivery.model');
const User = require('../models/User');
const { getAuditLogs } = require('../services/auditLog.service');
const { success } = require('../utils/responses');
const {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    ORDER_STATUS,
    DELIVERY_TASK_STATUS,
} = require('../constants/enums');

async function getAdminOverview(req, res, next) {
    try {
        const [
            stores,
            totalProducts,
            rejectedProducts,
            inStockProductIds,
            totalCategories,
            activeCategories,
            pendingWalletItems,
            orderCounts,
            revenueAgg,
            totalCustomers,
            drivers,
            inProgressDeliveries,
            pendingDispatchOrders,
        ] = await Promise.all([
            Store.find({ isDeleted: false })
                .select('name status approveStatus address balance ownerId createdAt')
                .populate('ownerId', 'name phoneNumber')
                .sort({ createdAt: -1 })
                .lean(),
            Product.countDocuments({ isDeleted: false }),
            Product.countDocuments({ isDeleted: false, approveStatus: APPROVE_STATUS.REJECTED }),
            Variant.distinct('productId', { isDeleted: false, stock: { $gt: 0 } }),
            Category.countDocuments({}),
            Category.countDocuments({ isActive: true }),
            Transaction.find({
                status: TRANSACTION_STATUS.PENDING,
                type: { $in: [TRANSACTION_TYPE.DEPOSIT, TRANSACTION_TYPE.WITHDRAWAL] },
            })
                .populate('userId', 'name phoneNumber')
                .sort({ createdAt: -1 })
                .limit(50)
                .lean(),
            Order.aggregate([
                { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            Order.aggregate([
                { $match: { status: { $ne: ORDER_STATUS.CANCELLED } } },
                { $group: { _id: null, total: { $sum: '$subtotal' } } },
            ]),
            User.countDocuments({ role: ROLE.USER, isDeleted: { $ne: true } }),
            User.find({ role: ROLE.DRIVER, isDeleted: { $ne: true } }).select('status').lean(),
            DeliveryTask.countDocuments({ status: DELIVERY_TASK_STATUS.IN_PROGRESS }),
            Order.find({
                status: { $in: [ORDER_STATUS.PENDING, ORDER_STATUS.READY, ORDER_STATUS.COLLECTED] },
            })
                .select('orderNumber orderGroupId storeId storeType userId status subtotal deliveryAddress createdAt')
                .populate('storeId', 'name')
                .populate('userId', 'name phoneNumber')
                .sort({ createdAt: -1 })
                .limit(15)
                .lean(),
        ]);

        const pendingStoresList = stores.filter((s) => s.approveStatus === APPROVE_STATUS.PENDING);
        const cityMap = new Map();
        for (const s of stores) {
            const city = s.address?.city || s.address?.region || 'غير محدد';
            cityMap.set(city, (cityMap.get(city) || 0) + 1);
        }

        const countByStatus = new Map(orderCounts.map((c) => [c._id, c.count]));
        const totalOrders = orderCounts.reduce((sum, c) => sum + c.count, 0);
        const pendingOrders = (countByStatus.get(ORDER_STATUS.PENDING) || 0) + (countByStatus.get(ORDER_STATUS.READY) || 0);
        const inTransitOrders = (countByStatus.get(ORDER_STATUS.COLLECTING) || 0) +
            (countByStatus.get(ORDER_STATUS.COLLECTED) || 0) +
            (countByStatus.get(ORDER_STATUS.IN_DELIVERY) || 0);

        const pendingWalletAmount = pendingWalletItems.reduce(
            (sum, t) => sum + (Number(t.amount) || Number(t.requestedAmount) || 0),
            0
        );

        const metrics = {
            totalStores: stores.length,
            pendingStores: pendingStoresList.length,
            activeStores: stores.filter((s) => s.status === STATUS.ACTIVE && s.approveStatus === APPROVE_STATUS.APPROVED).length,
            totalProducts,
            rejectedProducts,
            outOfStockProducts: Math.max(0, totalProducts - inStockProductIds.length),
            totalCategories,
            activeCategories,
            totalPayableBalance: stores.reduce((sum, s) => sum + Number(s.balance?.available || 0), 0),
            totalPendingStoreBalance: stores.reduce((sum, s) => sum + Number(s.balance?.pending || 0), 0),
            storesByCity: Array.from(cityMap.entries()).map(([city, count]) => ({ city, count })),
            pendingWalletRequestsCount: pendingWalletItems.length,
            pendingWalletAmount,
            totalOrders,
            pendingOrders,
            inTransitOrders,
            deliveredOrders: countByStatus.get(ORDER_STATUS.DELIVERED) || 0,
            cancelledOrders: countByStatus.get(ORDER_STATUS.CANCELLED) || 0,
            totalSalesRevenue: Number(revenueAgg[0]?.total || 0),
            totalCustomers,
            activeDrivers: drivers.filter((d) => d.status === STATUS.ACTIVE).length,
            totalDrivers: drivers.length,
            inProgressDeliveries,
        };

        return success(res, 200, {
            metrics,
            pendingStoresList,
            pendingDispatchOrders,
            pendingWalletItems,
        });
    } catch (err) {
        return next(err);
    }
}

async function listAuditLogs(req, res, next) {
    try {
        const result = await getAuditLogs({
            page: req.query.page,
            limit: req.query.limit,
            action: req.query.action,
            targetModel: req.query.targetModel,
            search: req.query.search,
        });
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

module.exports = { getAdminOverview, listAuditLogs };
