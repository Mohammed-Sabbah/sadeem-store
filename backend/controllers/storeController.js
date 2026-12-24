const Store = require('../models/Store');
const User = require('../models/User');
const Region = require('../models/Region');
const { STATUS, APPROVE_STATUS } = require('../constants/enums');
const { success, error } = require('../utils/responses');
const { recordAuditLog } = require('../services/auditLog.service');
const { withMongoTransaction } = require('../config/db');
const { buildAdminStoresFilter, escapeRegex } = require('../utils/adminStoreFilters');
const { getStoreType, isStoreOpenNow } = require('../utils/storeHours');
const storeBalanceService = require('../services/storeBalance.service');
const storeService = require('../services/store.service');
const sellerDashboardService = require('../services/sellerDashboard.service');
const { revokeRefreshFamiliesForUser } = require('../utils/token');

async function getMyStore(req, res, next) {
    try {
        const store = req.store
        if (!store) return error(res, 404, "Store Not Found")
        const storeObj = store.toObject ? store.toObject() : { ...store };
        storeObj.storeType = getStoreType(storeObj);
        storeObj.isOpen = isStoreOpenNow(storeObj);
        return success(res, 200, { store: storeObj })
    } catch (err) {
        next(err)
    }
}

// Uploads go through uploadToCloudinary first; this only returns the hosted
// URL. Persisting it stays with PATCH /me (single logo write path).
async function uploadStoreLogo(req, res, next) {
    try {
        const logo = req.uploadedImages && req.uploadedImages[0];
        if (!logo) return error(res, 400, 'Store logo image is required');
        return success(res, 200, { logo });
    } catch (err) {
        next(err);
    }
}

async function updateMyStore(req, res, next) {
    try {
        const store = await storeService.updateStoreProfile({
            storeId: req.store._id,
            ownerId: req.user._id,
            storeType: req.store.storeType,
            updates: req.body,
        });
        if (!store) return error(res, 404, 'Store not found');
        return success(res, 200, { store });
    } catch (err) {
        return next(err);
    }
}

function payoutAccountsResponse(res, store) {
    res.set('Cache-Control', 'private, no-store');
    return success(res, 200, {
        storeId: store._id,
        accounts: store.payoutAccounts || [],
        revision: store.payoutAccountsRevision || 0,
    });
}

async function getPayoutAccounts(req, res, next) {
    try {
        const store = await Store.findOne({ _id: req.params.id || req.store._id, isDeleted: false })
            .select('_id payoutAccounts payoutAccountsRevision').lean();
        if (!store) return error(res, 404, 'Store not found');
        return payoutAccountsResponse(res, store);
    } catch (err) {
        return next(err);
    }
}

async function updatePayoutAccounts(req, res, next) {
    try {
        const { accounts, storeId, revision } = req.body;
        if (String(req.store._id) !== storeId) return error(res, 409, 'Store changed');
        const store = await Store.findOneAndUpdate(
            {
                _id: req.store._id,
                ownerId: req.user._id,
                status: STATUS.ACTIVE,
                approveStatus: APPROVE_STATUS.APPROVED,
                isDeleted: false,
                payoutAccountsRevision: revision === 0 ? { $in: [null, 0] } : revision,
            },
            { $set: { payoutAccounts: accounts }, $inc: { payoutAccountsRevision: 1 } },
            { new: true, runValidators: true }
        ).select('_id payoutAccounts payoutAccountsRevision').lean();
        if (!store) return error(res, 409, 'Payout accounts changed. Reload before saving.');
        return payoutAccountsResponse(res, store);
    } catch (err) {
        return next(err);
    }
}

async function getMyStoreBalance(req, res, next) {
    try {
        const balance = await storeBalanceService.getStoreBalance(req.store._id);
        return success(res, 200, { balance });
    } catch (err) {
        return next(err);
    }
}

async function getMyStoreDashboard(req, res, next) {
    try {
        const dashboard = await sellerDashboardService.getDashboardOverview({
            storeId: req.store._id,
            period: req.query,
        });
        return success(res, 200, { dashboard });
    } catch (err) {
        return next(err);
    }
}

async function getMyStoreSalesAnalytics(req, res, next) {
    try {
        const analytics = await sellerDashboardService.getSalesAnalytics({
            storeId: req.store._id,
            filters: req.query,
        });
        return success(res, 200, { analytics });
    } catch (err) {
        return next(err);
    }
}

async function getMyStoreOrdersAnalytics(req, res, next) {
    try {
        const analytics = await sellerDashboardService.getOrdersAnalytics({
            storeId: req.store._id,
            filters: req.query,
        });
        return success(res, 200, { analytics });
    } catch (err) {
        return next(err);
    }
}

async function getStoreBalance(req, res, next) {
    try {
        const balance = await storeBalanceService.getStoreBalance(req.params.id);
        return success(res, 200, { balance });
    } catch (err) {
        return next(err);
    }
}

async function createStorePayout(req, res, next) {
    try {
        const transaction = await storeBalanceService.createStorePayout({
            storeId: req.params.id,
            amount: req.body.amount,
            adminId: req.user._id,
            idempotencyKey: req.get('Idempotency-Key'),
        });
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'store_payout_created',
            targetModel: 'Transaction',
            targetId: transaction._id,
            summary: `صرف مستحقات متجر بمبلغ ${transaction.amount} ₪`,
            metadata: { storeId: req.params.id, amount: transaction.amount },
        });
        return success(res, 201, { transaction });
    } catch (err) {
        return next(err);
    }
}

async function getPublicStore(req, res, next) {
    try {
        const store = await Store.findOne({
            _id: req.params.id,
            status: STATUS.ACTIVE,
            approveStatus: APPROVE_STATUS.APPROVED,
            isDeleted: false,
        })
            .select('name logo description address status approveStatus storeType openingTime closingTime isTemporarilyPaused ownerId sections')
            .populate({
                path: 'ownerId',
                select: '_id status isDeleted',
                match: { status: STATUS.ACTIVE, isDeleted: false },
            })
            .lean();

        if (!store || !store.ownerId) {
            return error(res, 404, 'Store not found');
        }

        const { ownerId: _owner, ...publicStore } = store;
        publicStore.storeType = getStoreType(publicStore);
        publicStore.isOpen = isStoreOpenNow(publicStore);
        return success(res, 200, { store: publicStore });
    } catch (err) {
        return next(err);
    }
}

async function approveStore(req, res, next) {
    const { id } = req.params;
    if (!id) return error(res, 400, 'Store ID is required');

    try {
        const result = await withMongoTransaction(async (session) => {
            const options = session ? { session } : {};
            const existingStore = await Store.findById(id)
                .select('ownerId approveStatus isDeleted')
                .setOptions(options);

            if (!existingStore || existingStore.isDeleted) {
                return { errorStatus: 404, errorMessage: 'Store not found' };
            }

            if (existingStore.approveStatus !== APPROVE_STATUS.PENDING) {
                return { errorStatus: 409, errorMessage: 'Store is not pending approval' };
            }

            const owner = await User.findById(existingStore.ownerId)
                .select('status isPhoneVerified isDeleted')
                .setOptions(options);
            if (!owner || owner.isDeleted) {
                return { errorStatus: 404, errorMessage: 'Store owner not found' };
            }
            if (owner.status === STATUS.IN_ACTIVE && !owner.isPhoneVerified) {
                return {
                    errorStatus: 409,
                    errorMessage: 'Seller phone number must be verified before store approval',
                };
            }

            const store = await Store.findOneAndUpdate(
                {
                    _id: id,
                    isDeleted: false,
                    approveStatus: APPROVE_STATUS.PENDING,
                },
                {
                    $set: {
                        approveStatus: APPROVE_STATUS.APPROVED,
                        status: STATUS.ACTIVE,
                    },
                },
                { new: true, runValidators: true, ...options }
            );

            if (!store) {
                return { errorStatus: 409, errorMessage: 'Store is not pending approval' };
            }

            await User.findByIdAndUpdate(
                store.ownerId,
                { $set: { status: STATUS.ACTIVE } },
                options
            );

            return { store };
        });

        if (result.errorStatus) {
            return error(res, result.errorStatus, result.errorMessage);
        }

        await recordAuditLog({
            actorId: req.user?._id,
            action: 'store_approved',
            targetModel: 'Store',
            targetId: result.store._id,
            summary: `اعتماد متجر "${result.store.name}"`,
        });
        return success(res, 200, {
            message: 'تمت الموافقة على المتجر.',
            store: result.store.toObject(),
        });
    } catch (err) {
        return next(err);
    }
}

async function findAdminStoreSearchMatches(searchExpression) {
    const [matchingOwnerIds, matchingRegions] = await Promise.all([
        User.find({
            $or: [
                { name: searchExpression },

                { phoneNumber: searchExpression },
            ],
        }).distinct('_id'),
        Region.find({
            $or: [
                { name: searchExpression },
                { 'cities.name': searchExpression },
            ],
        })
            .select('id name cities.id cities.name')
            .lean(),
    ]);

    return {
        matchingOwnerIds,
        matchingRegionIds: matchingRegions
            .filter((region) => searchExpression.test(region.name || ''))
            .map((region) => region.id),
        matchingCityIds: matchingRegions.flatMap((region) =>
            (region.cities || [])
                .filter((city) => searchExpression.test(city.name || ''))
                .map((city) => city.id)
        ),
    };
}

async function findAdminStoreOwnerIds(filters) {
    const ownerFilter = {};
    if (filters.ownerName) {
        ownerFilter.name = new RegExp(escapeRegex(filters.ownerName), 'i');
    }
    if (filters.ownerPhone) {
        ownerFilter.phoneNumber = new RegExp(escapeRegex(filters.ownerPhone), 'i');
    }

    return Object.keys(ownerFilter).length > 0
        ? User.find(ownerFilter).distinct('_id')
        : undefined;
}

async function getAdminStores(req, res, next) {
    try {
        const { search } = req.query;
        const searchExpression = search
            ? new RegExp(escapeRegex(search), 'i')
            : null;
        const [searchMatches, filteredOwnerIds] = await Promise.all([
            searchExpression
                ? findAdminStoreSearchMatches(searchExpression)
                : {},
            findAdminStoreOwnerIds(req.query),
        ]);
        const filter = buildAdminStoresFilter(req.query, {
            ...searchMatches,
            filteredOwnerIds,
        });

        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 1000);
        const skip = (page - 1) * limit;
        const [stores, total, statusCountsAgg] = await Promise.all([
            Store.find(filter)
                .populate('ownerId', 'name phoneNumber')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Store.countDocuments(filter),
            Store.aggregate([
                { $match: { isDeleted: false } },
                { $group: { _id: '$approveStatus', count: { $sum: 1 } } },
            ]),
        ]);

        const countsByApprove = new Map(statusCountsAgg.map((row) => [row._id, row.count]));
        const approvedCount = countsByApprove.get(APPROVE_STATUS.APPROVED) || 0;
        const pendingCount = countsByApprove.get(APPROVE_STATUS.PENDING) || 0;
        const rejectedCount = countsByApprove.get(APPROVE_STATUS.REJECTED) || 0;

        return success(res, 200, {
            stores,
            count: stores.length,
            counts: {
                total: approvedCount + pendingCount + rejectedCount,
                approved: approvedCount,
                pending: pendingCount,
                rejected: rejectedCount,
            },
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit) || 1,
            },
        });
    } catch (err) {
        return next(err);
    }
}

async function toggleStoreStatus(req, res, next) {
    try {
        // Admin route (PATCH /:id/toggle-status): freeze/activate by store id.
        // The seller self-pause route (PATCH /me/toggle-status) has no :id
        // param and keeps the pause logic below.
        if (req.params.id) {
            const store = await Store.findOne({ _id: req.params.id, isDeleted: false });
            if (!store) return error(res, 404, 'Store not found');
            if (store.approveStatus !== APPROVE_STATUS.APPROVED) {
                return error(res, 409, 'Only approved stores can have their active status toggled');
            }
            const nextStatus = store.status === STATUS.ACTIVE ? STATUS.IN_ACTIVE : STATUS.ACTIVE;
            store.status = nextStatus;
            if (nextStatus === STATUS.IN_ACTIVE) {
                const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
                store.freezeReason = rawReason || null;
                store.frozenAt = new Date();
            } else {
                store.freezeReason = null;
                store.frozenAt = null;
            }
            await store.save();
            if (store.status === STATUS.IN_ACTIVE && store.ownerId) {
                await revokeRefreshFamiliesForUser(store.ownerId);
            }
            await recordAuditLog({
                actorId: req.user?._id,
                action: nextStatus === STATUS.IN_ACTIVE ? 'store_frozen' : 'store_activated',
                targetModel: 'Store',
                targetId: store._id,
                summary: nextStatus === STATUS.IN_ACTIVE
                    ? `تجميد متجر "${store.name}"${store.freezeReason ? `: ${store.freezeReason}` : ''}`
                    : `تفعيل متجر "${store.name}"`,
                metadata: { freezeReason: store.freezeReason },
            });
            return success(res, 200, {
                message: nextStatus === STATUS.ACTIVE
                    ? 'تم تفعيل المتجر.'
                    : 'تم إيقاف المتجر.',
                store: store.toObject(),
            });
        }

        const store = await Store.findOneAndUpdate(
            {
                _id: req.store._id,
                ownerId: req.user._id,
                isDeleted: false,
                approveStatus: APPROVE_STATUS.APPROVED,
                status: STATUS.ACTIVE,
            },
            { $set: { isTemporarilyPaused: !req.store.isTemporarilyPaused } },
            { new: true, runValidators: true }
        );
        if (!store) return error(res, 404, 'Store not found');
        return success(res, 200, {
            message: store.isTemporarilyPaused
                ? 'تم إيقاف استقبال الطلبات مؤقتاً.'
                : 'عاد المتجر لاستقبال الطلبات.',
            store: store.toObject(),
        });
    } catch (err) {
        return next(err);
    }
}

async function rejectStore(req, res, next) {
    const { id } = req.params;
    try {
        const store = await Store.findOneAndUpdate(
            { _id: id, isDeleted: false, approveStatus: APPROVE_STATUS.PENDING },
            { $set: { approveStatus: APPROVE_STATUS.REJECTED, status: STATUS.IN_ACTIVE } },
            { new: true }
        );
        if (!store) return error(res, 404, 'Pending store not found');
        if (store.ownerId) {
            await revokeRefreshFamiliesForUser(store.ownerId);
        }
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'store_rejected',
            targetModel: 'Store',
            targetId: store._id,
            summary: `رفض طلب متجر "${store.name}"`,
        });
        return success(res, 200, { message: 'تم رفض المتجر.', store: store.toObject() });
    } catch (err) {
        return next(err);
    }
}


async function getPublicStores(req, res, next) {
    try {
        const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 1000);

        const stores = await Store.find({
            status: STATUS.ACTIVE,
            approveStatus: APPROVE_STATUS.APPROVED,
            isDeleted: false,
        })
            .select('name logo description address status approveStatus storeType openingTime closingTime isTemporarilyPaused ownerId createdAt')
            .populate({
                path: 'ownerId',
                select: '_id status isDeleted',
                match: { status: STATUS.ACTIVE, isDeleted: false },
            })
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit)
            .lean();

        const activeStores = stores
            .filter((store) => Boolean(store.ownerId))
            .map(({ ownerId: _owner, ...store }) => ({
                ...store,
                storeType: getStoreType(store),
                isOpen: isStoreOpenNow(store),
            }));

        return success(res, 200, { stores: activeStores });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getPayoutAccounts,
    updatePayoutAccounts,
    getPublicStores,
    getPublicStore,
    approveStore,
    getMyStore,
    updateMyStore,
    uploadStoreLogo,
    getMyStoreBalance,
    getMyStoreDashboard,
    getMyStoreSalesAnalytics,
    getMyStoreOrdersAnalytics,
    getStoreBalance,
    createStorePayout,
    getAdminStores,
    toggleStoreStatus,
    rejectStore
};
