const Product = require('../models/Product');
const User = require('../models/User');
const Variant = require('../models/Variant');
const { APPROVE_STATUS, ROLE, STATUS, STORE_TYPE } = require('../constants/enums');

// Public Filters
const publicProductFilter = {
    isDeleted: false,
    status: STATUS.ACTIVE,
    approveStatus: APPROVE_STATUS.APPROVED,
};

const publicVariantFilter = {
    isDeleted: false,
    status: STATUS.ACTIVE,
    approveStatus: APPROVE_STATUS.APPROVED,
};

function getPublicVariantFilter(restaurantProductIds = []) {
    return {
        ...publicVariantFilter,
        ...(restaurantProductIds.length
            ? {
                $or: [
                    { stock: { $gt: 0 } },
                    { productId: { $in: restaurantProductIds } },
                ],
            }
            : { stock: { $gt: 0 } }),
    };
}

async function findPublicProduct(productId, fields) {
    const query = Product.findOne({
        _id: productId,
        ...publicProductFilter,
    })
        .populate({
            path: 'categoryId',
            select: 'title slug variantAttributes',
            match: { isActive: true },
        })
        .populate({
            path: 'storeId',
            select: 'name logo storeType openingTime closingTime isTemporarilyPaused address status approveStatus isDeleted ownerId',
            match: { status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED, isDeleted: false },
        });
    if (fields) query.select(fields);
    const product = await query;

    const isRestaurant = product?.storeId?.storeType === STORE_TYPE.RESTAURANT;
    if (!product || !product.storeId || (!isRestaurant && !product.categoryId)) {
        return null;
    }

    const variantFilter = getPublicVariantFilter(isRestaurant ? [product._id] : []);
    const hasPublicVariant = await Variant.exists({
        productId,
        ...variantFilter,
    });
    if (!hasPublicVariant) return null;

    const activeOwner = await User.exists({
        _id: product.storeId.ownerId,
        role: ROLE.SELLER,
        status: STATUS.ACTIVE,
        isDeleted: false,
    });
    if (!activeOwner) return null;
    return { product, variantFilter };
}

module.exports = { findPublicProduct, publicProductFilter, getPublicVariantFilter };
