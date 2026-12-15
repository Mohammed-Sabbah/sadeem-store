const User = require("../models/User");
const Wallet = require("../models/Wallet");
const Store = require("../models/Store");
const OrderGroup = require("../models/OrderGroup.model");
const DeliveryTask = require("../models/delivery.model");
const Transaction = require("../models/Transaction.model");
const {
    ROLE,
    STATUS,
    WALLET_STATUS,
    ORDER_GROUP_STATUS,
    DELIVERY_TASK_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
} = require("../constants/enums");
const { escapeRegex } = require("../utils");
const error = require("../utils/error");
const { hasActiveTask } = require("./delivery.service");
const { revokeRefreshFamiliesForUser } = require("../utils/token");
const { normalizePalestinianPhone } = require("../utils/phone");

const changeStatus = async (_id, role, status) => {
    const user = await User.findOneAndUpdate(
        { _id, role, isDeleted: { $ne: true } },
        { $set: { status } },
        { new: true, runValidators: true }
    );
    if (!user) {
        throw error("User not found", 404);
    }
    if (status !== STATUS.ACTIVE) {
        await revokeRefreshFamiliesForUser(user._id);
    }
    return user;
};

exports.findRegistrationConflict = async (phoneNumber, excludeUserId = null) => {
    const excludeFilter = excludeUserId ? { _id: { $ne: excludeUserId } } : {};

    if (phoneNumber) {
        const normalizedPhone = normalizePalestinianPhone(phoneNumber) || phoneNumber.trim();
        const existingByPhone = await User.findOne({ phoneNumber: normalizedPhone, ...excludeFilter });
        if (existingByPhone) {
            if (
                !existingByPhone.isDeleted &&
                !existingByPhone.isPhoneVerified &&
                existingByPhone.status === STATUS.IN_ACTIVE
            ) {
                return {
                    conflict: 'Phone number already exists',
                    unverifiedUser: existingByPhone,
                };
            }
            return { conflict: 'Phone number already exists', unverifiedUser: null };
        }
    }

    return null;
};

exports.checkRegistrationConflicts = async (phoneNumber, excludeUserId = null) => {
    const result = await exports.findRegistrationConflict(phoneNumber, excludeUserId);
    return result ? result.conflict : null;
};

exports.createUserWithWallet = async (userData, session) => {
    const options = session ? { session } : {};
    const payload = { ...userData };

    const [user] = await User.create([payload], options);

    if (user.role === ROLE.USER) {
        await Wallet.create([{
            userId: user._id,
            withdrawableBalance: 0,
            storeCreditBalance: 0,
            balance: 0,
            currency: 'ILS',
            status: WALLET_STATUS.ACTIVE,
        }], options);
    }

    return user;
};

exports.listUsers = async (filters = {}) => {
    const {
        role,
        status,
        isDeleted = false,
        search,
        name,
        phoneNumber,
        createdFrom,
        createdTo,
        page = 1,
        limit = 20,
        sortBy = 'createdAt',
        sortOrder = 'desc',
    } = filters;

    const query = { isDeleted: isDeleted ? true : { $ne: true } };
    if (role) query.role = role;
    if (status) query.status = status;

    const searchPattern = (value) => new RegExp(escapeRegex(value.trim()), 'i');
    if (search) {
        const pattern = searchPattern(search);
        query.$or = [
            { name: pattern },
            { phoneNumber: pattern },
        ];
    }

    for (const [field, value] of [['name', name], ['phoneNumber', phoneNumber]]) {
        if (value) query[field] = searchPattern(value);
    }

    if (createdFrom || createdTo) {
        query.createdAt = {};
        if (createdFrom) query.createdAt.$gte = new Date(createdFrom);
        if (createdTo) query.createdAt.$lte = new Date(createdTo);
    }

    const pageNumber = Number(page);
    const pageSize = Number(limit);
    const sortDirection = sortOrder === 'asc' ? 1 : -1;
    const skip = (pageNumber - 1) * pageSize;

    const baseQueryWithoutStatus = { ...query };
    delete baseQueryWithoutStatus.status;

    const [users, total, statusAgg] = await Promise.all([
        User.find(query)
            .select('-password')
            .sort({ [sortBy]: sortDirection, _id: -1 })
            .skip(skip)
            .limit(pageSize)
            .lean(),
        User.countDocuments(query),
        User.aggregate([
            { $match: baseQueryWithoutStatus },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
    ]);

    const statusMap = new Map(statusAgg.map((r) => [r._id, r.count]));
    const statusCounts = {
        all: statusAgg.reduce((s, r) => s + r.count, 0),
        active: statusMap.get(STATUS.ACTIVE) || 0,
        inActive: statusMap.get(STATUS.IN_ACTIVE) || 0,
    };

    const sellers = users.filter((user) => user.role === ROLE.SELLER);
    if (sellers.length) {
        const stores = await Store.find({
            ownerId: { $in: sellers.map((user) => user._id) },
            isDeleted: { $ne: true },
        })
            .select('ownerId name logo status approveStatus')
            .lean();
        const storesByOwnerId = new Map(stores.map((store) => [store.ownerId.toString(), store]));
        for (const user of sellers) {
            user.store = storesByOwnerId.get(user._id.toString()) || null;
        }
    }

    const customers = users.filter((user) => user.role === ROLE.USER);
    if (customers.length) {
        const customerIds = customers.map((u) => u._id);
        const [wallets, orderStats] = await Promise.all([
            Wallet.find({ userId: { $in: customerIds } })
                .select('userId withdrawableBalance storeCreditBalance')
                .lean(),
            OrderGroup.aggregate([
                { $match: { userId: { $in: customerIds }, status: { $ne: ORDER_GROUP_STATUS.CANCELLED } } },
                {
                    $group: {
                        _id: '$userId',
                        ordersCount: { $sum: 1 },
                        totalSpent: { $sum: { $ifNull: ['$totalAmount', 0] } },
                    },
                },
            ]),
        ]);
        const walletByUser = new Map(wallets.map((w) => [w.userId.toString(), w]));
        const orderStatsByUser = new Map(orderStats.map((s) => [s._id.toString(), s]));
        for (const user of customers) {
            const w = walletByUser.get(user._id.toString());
            const o = orderStatsByUser.get(user._id.toString());
            const withdrawable = Number(w?.withdrawableBalance || 0);
            const storeCredit = Number(w?.storeCreditBalance || 0);
            user.withdrawableBalance = Number(withdrawable.toFixed(2));
            user.storeCreditBalance = Number(storeCredit.toFixed(2));
            user.walletBalance = Number((withdrawable + storeCredit).toFixed(2));
            user.ordersCount = Number(o?.ordersCount || 0);
            user.totalSpent = Number((o?.totalSpent || 0).toFixed(2));
        }
    }

    const drivers = users.filter((user) => user.role === ROLE.DRIVER);
    if (drivers.length) {
        const driverIds = drivers.map((u) => u._id);
        const [txStats, taskStats] = await Promise.all([
            Transaction.aggregate([
                {
                    $match: {
                        userId: { $in: driverIds },
                        status: TRANSACTION_STATUS.APPROVED,
                        type: { $in: [TRANSACTION_TYPE.DRIVER_EARNING, TRANSACTION_TYPE.DRIVER_PAYOUT] },
                    },
                },
                {
                    $group: {
                        _id: '$userId',
                        earnings: {
                            $sum: { $cond: [{ $eq: ['$type', TRANSACTION_TYPE.DRIVER_EARNING] }, '$amount', 0] },
                        },
                        payouts: {
                            $sum: { $cond: [{ $eq: ['$type', TRANSACTION_TYPE.DRIVER_PAYOUT] }, '$amount', 0] },
                        },
                    },
                },
            ]),
            DeliveryTask.aggregate([
                { $match: { driverId: { $in: driverIds } } },
                {
                    $group: {
                        _id: '$driverId',
                        completedTasksCount: {
                            $sum: { $cond: [{ $eq: ['$status', DELIVERY_TASK_STATUS.COMPLETED] }, 1, 0] },
                        },
                        activeTasksCount: {
                            $sum: {
                                $cond: [
                                    {
                                        $in: [
                                            '$status',
                                            [
                                                DELIVERY_TASK_STATUS.PENDING,
                                                DELIVERY_TASK_STATUS.ASSIGNED,
                                                DELIVERY_TASK_STATUS.IN_PROGRESS,
                                            ],
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                        failedTasksCount: {
                            $sum: { $cond: [{ $eq: ['$status', DELIVERY_TASK_STATUS.FAILED] }, 1, 0] },
                        },
                    },
                },
            ]),
        ]);
        const txByDriver = new Map(txStats.map((r) => [r._id.toString(), r]));
        const taskByDriver = new Map(taskStats.map((r) => [r._id.toString(), r]));
        for (const user of drivers) {
            const tx = txByDriver.get(user._id.toString());
            const tk = taskByDriver.get(user._id.toString());
            const earnings = Number((tx?.earnings || 0).toFixed(2));
            const payouts = Number((tx?.payouts || 0).toFixed(2));
            user.driverEarnings = earnings;
            user.driverPayouts = payouts;
            user.driverBalance = Number(Math.max(0, earnings - payouts).toFixed(2));
            user.completedTasksCount = Number(tk?.completedTasksCount || 0);
            user.activeTasksCount = Number(tk?.activeTasksCount || 0);
            user.failedTasksCount = Number(tk?.failedTasksCount || 0);
        }
    }

    return {
        users,
        statusCounts,
        pagination: {
            page: pageNumber,
            limit: pageSize,
            total,
            totalPages: Math.ceil(total / pageSize) || 1,
            hasNextPage: pageNumber * pageSize < total,
            hasPreviousPage: pageNumber > 1,
        },
    };
};

exports.listUser = async (userId) => {
    const user = await User.findOne({ _id: userId });
    if (!user) throw error("User not found", 404);
    return user;
};

exports.changeUserStatus = async (userId, status) => {
    const user = await User.findOne({ _id: userId, isDeleted: false });
    if (!user) throw error("User not found", 404);
    return changeStatus(userId, ROLE.USER, status);
};

exports.changeDriverStatus = async (driverId, status) => {
    if (await hasActiveTask({ driverId })) {
        throw error("Cant change status of this driver because he has an active task", 409);
    }

    return changeStatus(driverId, ROLE.DRIVER, status);
};
