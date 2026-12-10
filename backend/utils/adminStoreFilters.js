const { STORE_TYPE } = require('../constants/enums');

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildAdminStoresFilter(filters, searchMatches = {}) {
    const mongoFilter = { isDeleted: false };

    if (filters.region) mongoFilter['address.region'] = filters.region;
    if (filters.city) mongoFilter['address.city'] = filters.city;
    if (filters.status) mongoFilter.status = filters.status;
    if (filters.approveStatus) mongoFilter.approveStatus = filters.approveStatus;
    if (filters.storeType === STORE_TYPE.RESTAURANT) {
        mongoFilter.storeType = STORE_TYPE.RESTAURANT;
    } else if (filters.storeType === STORE_TYPE.GENERAL) {
        mongoFilter.storeType = { $ne: STORE_TYPE.RESTAURANT };
    }

    const textFilters = {
        name: 'name',
        description: 'description',
        address: 'address.detailedAddress',
    };
    for (const [filterName, fieldName] of Object.entries(textFilters)) {
        if (filters[filterName]) {
            mongoFilter[fieldName] = new RegExp(escapeRegex(filters[filterName]), 'i');
        }
    }

    if (searchMatches.filteredOwnerIds) {
        mongoFilter.ownerId = { $in: searchMatches.filteredOwnerIds };
    }

    const createdAtFilter = {};
    if (filters.createdFrom) createdAtFilter.$gte = new Date(filters.createdFrom);
    if (filters.createdTo) {
        const createdTo = new Date(filters.createdTo);
        if (/^\d{4}-\d{2}-\d{2}$/.test(filters.createdTo)) {
            createdTo.setUTCDate(createdTo.getUTCDate() + 1);
            createdAtFilter.$lt = createdTo;
        } else {
            createdAtFilter.$lte = createdTo;
        }
    }
    if (Object.keys(createdAtFilter).length > 0) {
        mongoFilter.createdAt = createdAtFilter;
    }

    const availableBalanceFilter = {};
    const pendingBalanceFilter = {};
    const balanceFilters = {
        minAvailableBalance: [availableBalanceFilter, '$gte'],
        maxAvailableBalance: [availableBalanceFilter, '$lte'],
        minPendingBalance: [pendingBalanceFilter, '$gte'],
        maxPendingBalance: [pendingBalanceFilter, '$lte'],
    };
    for (const [filterName, [rangeFilter, operator]] of Object.entries(balanceFilters)) {
        if (filters[filterName] !== undefined) {
            rangeFilter[operator] = filters[filterName];
        }
    }
    if (Object.keys(availableBalanceFilter).length > 0) {
        mongoFilter.$and = [{
            $or: [
                { 'balance.available': availableBalanceFilter },
                { balance: { $type: 'number', ...availableBalanceFilter } },
            ],
        }];
    }
    if (Object.keys(pendingBalanceFilter).length > 0) {
        mongoFilter['balance.pending'] = pendingBalanceFilter;
    }

    if (filters.search) {
        const searchExpression = new RegExp(escapeRegex(filters.search), 'i');
        const searchConditions = [
            { name: searchExpression },
            { description: searchExpression },
            { 'address.detailedAddress': searchExpression },
            { 'address.region': searchExpression },
            { 'address.city': searchExpression },
        ];

        if (searchMatches.matchingOwnerIds?.length > 0) {
            searchConditions.push({ ownerId: { $in: searchMatches.matchingOwnerIds } });
        }
        if (searchMatches.matchingRegionIds?.length > 0) {
            searchConditions.push({ 'address.region': { $in: searchMatches.matchingRegionIds } });
        }
        if (searchMatches.matchingCityIds?.length > 0) {
            searchConditions.push({ 'address.city': { $in: searchMatches.matchingCityIds } });
        }

        mongoFilter.$or = searchConditions;
    }

    return mongoFilter;
}

module.exports = {
    buildAdminStoresFilter,
    escapeRegex,
};
