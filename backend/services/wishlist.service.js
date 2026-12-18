const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const Store = require('../models/Store');
const Category = require('../models/Category');
const User = require('../models/User');
const { STATUS, APPROVE_STATUS, ROLE, STORE_TYPE } = require('../constants/enums');
const error = require('../utils/error');

const MAX_ITEMS = 50;
const productKey = (value) => String(value).toLowerCase();

function assertItem(item) {
    if (!item || !/^[0-9a-f]{24}$/i.test(String(item.productId))) {
        throw error('Invalid wishlist item', 400);
    }
}

function mergeItems(target, incoming) {
    const result = target.map((item) => ({ ...item, productId: productKey(item.productId) }));
    const seen = new Set(result.map((entry) => entry.productId));

    for (const item of incoming) {
        assertItem(item);
        const key = productKey(item.productId);
        if (!seen.has(key)) {
            seen.add(key);
            result.unshift({ productId: key });
        }
    }

    if (result.length > MAX_ITEMS) {
        throw error('Wishlist cannot contain more than 50 items', 400);
    }

    return result;
}

function applyOperation(items, operation) {
    const { action } = operation;
    if (action === 'clear') return [];

    const productId = productKey(operation.productId);
    assertItem({ productId });

    if (action === 'remove') {
        return items.filter((item) => productKey(item.productId) !== productId);
    }
    if (action === 'add') {
        return mergeItems(items, [{ productId }]);
    }

    throw error('Unsupported wishlist action', 400);
}

function assertOwner(userId, ownerId) {
    if (String(userId) !== String(ownerId).toLowerCase()) {
        throw error('Account changed. Refresh your wishlist.', 409);
    }
}

async function ensureWishlist(userId) {
    await Wishlist.init();
    try {
        return await Wishlist.findOneAndUpdate(
            { userId },
            { $setOnInsert: { userId, items: [], revision: 0 } },
            { upsert: true, new: true }
        );
    } catch (err) {
        if (err.code !== 11000) throw err;
        return Wishlist.findOne({ userId });
    }
}

function isAvailable(record) {
    return record && !record.isDeleted && record.status === STATUS.ACTIVE && record.approveStatus === APPROVE_STATUS.APPROVED;
}

async function presentWishlist(wishlist) {
    const productIds = wishlist.items.map((item) => item.productId);
    if (productIds.length === 0) {
        return { ownerId: String(wishlist.userId), revision: wishlist.revision, items: [] };
    }

    const [products, variants] = await Promise.all([
        Product.find({ _id: { $in: productIds } }).lean(),
        Variant.find({ productId: { $in: productIds } }).lean(),
    ]);

    const stores = await Store.find({
        _id: { $in: products.map((product) => product.storeId).filter(Boolean) },
    }).lean();
    const categories = await Category.find({
        _id: { $in: products.map((product) => product.categoryId).filter(Boolean) },
        isActive: true,
    }).lean();
    const activeSellerIds = await User.find({
        _id: { $in: stores.map((store) => store.ownerId).filter(Boolean) },
        role: ROLE.SELLER,
        status: STATUS.ACTIVE,
        isDeleted: false,
    }).distinct('_id');
    const activeSellerIdSet = new Set(activeSellerIds.map(String));

    const items = wishlist.items.map((item) => {
        const product = products.find((record) => String(record._id) === String(item.productId));
        const store = stores.find((record) => String(record._id) === String(product?.storeId));
        const category = categories.find((record) => String(record._id) === String(product?.categoryId));
        const productVariants = variants.filter((record) => String(record.productId) === String(item.productId));
        const validVariants = productVariants.filter((v) => isAvailable(v));
        const isRestaurant = store?.storeType === STORE_TYPE.RESTAURANT;
        const inStockVariants = isRestaurant
            ? validVariants
            : validVariants.filter((v) => Number(v.stock) > 0);
        const preferredVariant =
            [...inStockVariants].sort((a, b) => Number(a.price) - Number(b.price))[0] ||
            validVariants[0] ||
            productVariants[0];

        let unavailableReason;
        if (!isAvailable(product)) unavailableReason = 'المنتج غير متاح حالياً';
        else if (!isAvailable(store) || !activeSellerIdSet.has(String(store.ownerId))) unavailableReason = 'المتجر غير متاح حالياً';
        else if (store?.storeType !== STORE_TYPE.RESTAURANT && !category) unavailableReason = 'التصنيف غير متاح حالياً';
        else if (!isRestaurant && inStockVariants.length === 0) unavailableReason = 'نفدت الكمية';

        const price = Number(preferredVariant?.price || 0);
        const compareAtPrice = preferredVariant?.compareAtPrice;
        const originalPrice = compareAtPrice && compareAtPrice > price ? compareAtPrice : undefined;
        const discountAmount = originalPrice ? Math.round(originalPrice - price) : undefined;

        return {
            productId: String(item.productId),
            ...(unavailableReason && { unavailableReason }),
            product: {
                id: String(product?._id || item.productId),
                title: product?.title || item.title || 'صنف غير متاح',
                price,
                ...(originalPrice !== undefined && { originalPrice }),
                ...(discountAmount !== undefined && { discountAmount }),
                currency: '₪',
                image: product?.images?.[0] || preferredVariant?.image || '/placeholder_product.svg',
                category: category?.title || '',
                inStock: !unavailableReason,
                vendor: {
                    id: String(store?._id || ''),
                    name: store?.name || 'متجر غير متاح',
                    city: store?.address?.city || '',
                    verified: store?.approveStatus === APPROVE_STATUS.APPROVED,
                },
                ...(inStockVariants[0]?._id && { variantId: String(inStockVariants[0]._id) }),
                ...(preferredVariant?.attributes && { variantAttributes: preferredVariant.attributes }),
                isFeatured: Boolean(product?.isFeatured),
                soldCount: Number(product?.soldCount) || 0,
                createdAt: product?.createdAt ? new Date(product.createdAt).toISOString() : undefined,
            },
        };
    });

    return { ownerId: String(wishlist.userId), revision: wishlist.revision, items };
}

async function getWishlist(userId) {
    return presentWishlist(await ensureWishlist(userId));
}

async function writeWishlist(userId, body, importing = false) {
    assertOwner(userId, body.ownerId);
    if (!Number.isSafeInteger(body.revision) || body.revision < 0) {
        throw error('Wishlist revision is required', 400);
    }

    const wishlist = (await ensureWishlist(userId)).toObject();
    if (wishlist.revision !== body.revision) {
        throw error('Wishlist changed. Refresh and try again.', 409);
    }

    const items = importing
        ? mergeItems(wishlist.items, body.items)
        : applyOperation(wishlist.items, body);

    const missingSnapshots = items.filter((item) => !item.title);
    if (missingSnapshots.length) {
        const products = await Product.find({
            _id: { $in: missingSnapshots.map((item) => item.productId) },
            isDeleted: false,
        })
            .select('_id title')
            .lean();

        const titleById = new Map(products.map((p) => [String(p._id), p.title]));
        for (const item of missingSnapshots) {
            const title = titleById.get(String(item.productId));
            if (!title) {
                throw error('Product not found', 404);
            }
            item.title = title;
        }
    }

    const changed = await Wishlist.updateOne(
        { userId, revision: body.revision },
        { $set: { items }, $inc: { revision: 1 } },
        { runValidators: true }
    );
    if (changed.modifiedCount !== 1) {
        throw error('Wishlist changed. Refresh and try again.', 409);
    }

    return getWishlist(userId);
}

module.exports = { getWishlist, writeWishlist, assertOwner, mergeItems, applyOperation };
