const Cart = require('../models/Cart');
const Variant = require('../models/Variant');
const Product = require('../models/Product');
const Store = require('../models/Store');
const Category = require('../models/Category');
const User = require('../models/User');
const { STATUS, APPROVE_STATUS, ROLE, STORE_TYPE } = require('../constants/enums');
const error = require('../utils/error');
const { getStoreType, isRestaurantStore, isStoreOpenNow } = require('../utils/storeHours');

const MAX_ITEMS = 50;
const MAX_QUANTITY = 1000;
const variantKey = value => String(value).toLowerCase();

function assertItem(item) {
    if (!item || !/^[0-9a-f]{24}$/i.test(String(item.variantId)) ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY ||
        (item.price !== undefined && (!Number.isFinite(item.price) || item.price < 0))) {
        throw error('Invalid cart item', 400);
    }
}

function mergeItems(target, incoming) {
    const result = target.map(item => ({ ...item, variantId: variantKey(item.variantId) }));
    for (const item of incoming) {
        assertItem(item);
        const existing = result.find(entry => entry.variantId === variantKey(item.variantId));
        if (existing) {
            existing.quantity += item.quantity;
            assertItem(existing);
        } else {
            result.push({ ...item, variantId: variantKey(item.variantId) });
        }
    }
    if (result.length > MAX_ITEMS) throw error('Cart cannot contain more than 50 items', 400);
    return result;
}

function applyOperation(items, operation) {
    const { action, quantity, price } = operation;
    const variantId = variantKey(operation.variantId);
    if (action === 'clear') return [];
    if (action === 'remove') return items.filter(item => variantKey(item.variantId) !== variantId);
    assertItem({ variantId, quantity, price });
    if (action === 'add') return mergeItems(items, [{ variantId, quantity, ...(price !== undefined && { price }) }]);
    if (action !== 'set') throw error('Unsupported cart action', 400);
    if (!items.some(item => variantKey(item.variantId) === variantId)) throw error('Cart item not found', 404);
    return items.map(item => variantKey(item.variantId) === variantId
        ? { ...item, quantity, ...(price !== undefined && { price }) } : item);
}

function consumeItems(items, purchased, { allowMissingOrPartial = false } = {}) {
    const result = items.map(item => ({ ...item }));
    for (const item of purchased) {
        assertItem(item);
        const existing = result.find(entry => variantKey(entry.variantId) === variantKey(item.variantId));
        if (!existing || existing.quantity < item.quantity) {
            if (allowMissingOrPartial) {
                if (existing) existing.quantity = 0;
                continue;
            }
            throw error('Cart changed. Refresh and confirm your order again.', 409);
        }
        existing.quantity -= item.quantity;
    }
    return result.filter(item => item.quantity > 0);
}

function assertOwner(userId, ownerId) {
    if (String(userId) !== String(ownerId).toLowerCase()) throw error('Account changed. Refresh your cart.', 409);
}

async function ensureCart(userId) {
    await Cart.init();
    try {
        return await Cart.findOneAndUpdate({ userId }, { $setOnInsert: { userId, items: [], revision: 0 } }, { upsert: true, new: true });
    } catch (err) {
        if (err.code !== 11000) throw err;
        return Cart.findOne({ userId });
    }
}

function isAvailable(record) {
    return record && !record.isDeleted && record.status === STATUS.ACTIVE && record.approveStatus === APPROVE_STATUS.APPROVED;
}

async function validateCartStoreRules(items, incomingItems) {
    if (!items.length) {
        return { variantsById: new Map(), productsById: new Map() };
    }

    const allVariantIds = [...new Set(items.map((item) => variantKey(item.variantId)))];
    const variants = await Variant.find({ _id: { $in: allVariantIds } }).lean();
    const variantsById = new Map(variants.map((record) => [variantKey(record._id), record]));

    const productIds = [...new Set(variants.map((record) => String(record.productId)).filter(Boolean))];
    const products = productIds.length
        ? await Product.find({ _id: { $in: productIds } }).lean()
        : [];
    const productsById = new Map(products.map((record) => [String(record._id), record]));

    const storeIds = [...new Set(products.map((record) => String(record.storeId)).filter(Boolean))];
    const stores = storeIds.length
        ? await Store.find({ _id: { $in: storeIds } }).select('_id storeType').lean()
        : [];
    const storesById = new Map(stores.map((record) => [String(record._id), record]));

    const incomingVariantIds = new Set(incomingItems.map((item) => variantKey(item.variantId)));
    const storeTypes = new Set();
    const restaurantStoreIds = new Set();

    for (const item of items) {
        const key = variantKey(item.variantId);
        const variant = variantsById.get(key);
        const product = productsById.get(String(variant?.productId));
        const store = storesById.get(String(product?.storeId));

        if (incomingVariantIds.has(key)) {
            if (!product || !variant || !store || !Number.isFinite(variant.price) || variant.price <= 0) {
                throw error('A cart item no longer exists. Please remove or reselect it.', 400);
            }
        }
        if (!store) continue;

        const storeType = getStoreType(store);
        storeTypes.add(storeType);
        if (storeType === STORE_TYPE.RESTAURANT) {
            restaurantStoreIds.add(String(store._id));
        }
    }

    if (storeTypes.size > 1) {
        throw error('Cannot mix restaurant items with general store items in the same cart', 409);
    }
    if (restaurantStoreIds.size > 1) {
        throw error('Cart can only contain items from one restaurant at a time', 409);
    }

    return { variantsById, productsById };
}

async function presentCart(cart) {
    const variants = await Variant.find({ _id: { $in: cart.items.map(item => item.variantId) } }).lean();
    const products = await Product.find({ _id: { $in: variants.map(item => item.productId) } }).lean();
    const stores = await Store.find({ _id: { $in: products.map(item => item.storeId) } }).lean();
    const categories = await Category.find({ _id: { $in: products.map(item => item.categoryId) }, isActive: true }).lean();
    const activeSellerIds = await User.find({
        _id: { $in: stores.map((store) => store.ownerId).filter(Boolean) },
        role: ROLE.SELLER,
        status: STATUS.ACTIVE,
        isDeleted: false,
    }).distinct('_id');
    const activeSellerIdSet = new Set(activeSellerIds.map(String));
    const items = cart.items.map(item => {
        const variant = variants.find(record => String(record._id) === String(item.variantId));
        const product = products.find(record => String(record._id) === String(variant?.productId));
        const store = stores.find(record => String(record._id) === String(product?.storeId));
        const category = categories.find(record => String(record._id) === String(product?.categoryId));
        const displayPrice = variant?.price ?? item.knownPrice;
        if (!Number.isFinite(displayPrice) || displayPrice <= 0) throw error('Cart price unavailable. Please review this item.', 400);
        let unavailableReason;
        if (!isAvailable(variant) || !isAvailable(product)) unavailableReason = 'الصنف غير متاح حاليًا';
        else if (!isAvailable(store)) unavailableReason = 'المتجر غير متاح حاليًا';
        else if (!activeSellerIdSet.has(String(store.ownerId))) unavailableReason = 'المتجر غير متاح حاليًا';
        else if (!isStoreOpenNow(store)) unavailableReason = isRestaurantStore(store)
            ? 'المطعم مغلق حاليًا'
            : 'المتجر متوقف مؤقتاً عن استقبال الطلبات.';
        else if (!isRestaurantStore(store) && !category) unavailableReason = 'الصنف غير متاح حاليًا';
        else if (!isRestaurantStore(store) && (variant.stock - (variant.reservedStock || 0)) <= 0) unavailableReason = 'نفدت الكمية';
        else if (!isRestaurantStore(store) && (variant.stock - (variant.reservedStock || 0)) < item.quantity) {
            unavailableReason = `الكمية المتاحة ${variant.stock - (variant.reservedStock || 0)}`;
        }
        return {
            variantId: String(item.variantId), quantity: item.quantity,
            priceChanged: item.price !== undefined && variant !== undefined && item.price !== variant.price,
            ...(unavailableReason && { unavailableReason }),
            product: {
                id: String(product?._id || item.variantId), title: product?.title || item.title || 'صنف غير متاح',
                price: displayPrice, currency: '₪',
                image: variant?.image || product?.images?.[0] || '/placeholder_product.svg',
                category: String(product?.categoryId || ''), inStock: !unavailableReason,
                vendor: {
                    id: String(store?._id || ''),
                    name: store?.name || 'متجر غير متاح',
                    city: store?.address?.city || '',
                    verified: store?.approveStatus === APPROVE_STATUS.APPROVED,
                    storeType: getStoreType(store),
                    ...(isRestaurantStore(store) && {
                        isOpen: isStoreOpenNow(store),
                        openingTime: store.openingTime,
                        closingTime: store.closingTime,
                    }),
                },
                variantId: String(item.variantId), variantAttributes: variant?.attributes || {},
            },
        };
    });
    return { ownerId: String(cart.userId), revision: cart.revision, items };
}

async function getCart(userId) {
    return presentCart(await ensureCart(userId));
}

async function writeCart(userId, body, importing = false) {
    assertOwner(userId, body.ownerId);
    if (!Number.isSafeInteger(body.revision) || body.revision < 0) throw error('Cart revision is required', 400);
    const cart = (await ensureCart(userId)).toObject();
    if (cart.revision !== body.revision) throw error('Cart changed. Refresh and try again.', 409);
    const items = importing ? mergeItems(cart.items, body.items) : applyOperation(cart.items, body);
    const incomingItems = importing
        ? body.items
        : (body.action === 'add' ? [{ variantId: body.variantId }] : []);
    let variantsById = new Map();
    let productsById = new Map();
    if (incomingItems.length > 0 && items.length > 0) {
        ({ variantsById, productsById } = await validateCartStoreRules(items, incomingItems));
    }
    const missingSnapshots = items.filter(item => !item.title || item.knownPrice === undefined);
    if (missingSnapshots.length) {
        const missingIds = missingSnapshots
            .map(item => item.variantId)
            .filter(id => !variantsById.has(variantKey(id)));
        if (missingIds.length) {
            const extraVariants = await Variant.find({ _id: { $in: missingIds } }).lean();
            const extraProducts = extraVariants.length
                ? await Product.find({ _id: { $in: extraVariants.map(item => item.productId) } }).lean()
                : [];
            for (const v of extraVariants) variantsById.set(variantKey(v._id), v);
            for (const p of extraProducts) productsById.set(String(p._id), p);
        }
        for (const item of missingSnapshots) {
            const variant = variantsById.get(variantKey(item.variantId));
            const product = productsById.get(String(variant?.productId));
            if (!product || !variant || !Number.isFinite(variant.price) || variant.price <= 0) {
                throw error('A cart item no longer exists. Please remove or reselect it.', 400);
            }
            item.title = product.title;
            item.knownPrice = variant.price;
            if (item.price === undefined) item.price = variant.price;
        }
    }
    const changed = await Cart.updateOne({ userId, revision: body.revision }, {
        $set: { items }, $inc: { revision: 1 },
    }, { runValidators: true });
    if (changed.modifiedCount !== 1) throw error('Cart changed. Refresh and try again.', 409);
    return getCart(userId);
}

async function assertCartRevision(userId, revision, session = null) {
    let query = Cart.findOne({ userId });
    if (session) query = query.session(session);
    const cart = await query.lean();
    if (!cart || cart.revision !== revision) {
        throw error('Cart changed. Refresh and confirm your order again.', 409);
    }
    return cart;
}

async function consumeCart(userId, purchased, revision, session, { ignoreRevisionMismatch = false } = {}) {
    const cart = await Cart.findOne({ userId }).session(session).lean();
    if (ignoreRevisionMismatch) {
        if (!cart) return;
        const items = consumeItems(cart.items, purchased, { allowMissingOrPartial: true });
        const changed = await Cart.updateOne(
            { userId, revision: cart.revision },
            { $set: { items }, $inc: { revision: 1 } },
            { session }
        );
        if (changed.modifiedCount !== 1) {
            const latestCart = await Cart.findOne({ userId }).session(session).lean();
            if (!latestCart) return;
            await Cart.updateOne(
                { userId, revision: latestCart.revision },
                { $set: { items: consumeItems(latestCart.items, purchased, { allowMissingOrPartial: true }) }, $inc: { revision: 1 } },
                { session }
            );
        }
        return;
    }
    if (!cart || cart.revision !== revision) throw error('Cart changed. Refresh and confirm your order again.', 409);
    const items = consumeItems(cart.items, purchased);
    const changed = await Cart.updateOne({ userId, revision }, { $set: { items }, $inc: { revision: 1 } }, { session });
    if (changed.modifiedCount !== 1) throw error('Cart changed. Refresh and confirm your order again.', 409);
}

module.exports = { getCart, writeCart, consumeCart, assertCartRevision, assertOwner, mergeItems, applyOperation, consumeItems };
