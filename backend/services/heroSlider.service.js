const mongoose = require('mongoose');
const PlatformSetting = require('../models/PlatformSetting.model');
const Product = require('../models/Product');
const Store = require('../models/Store');
const Category = require('../models/Category');
const User = require('../models/User');
const Variant = require('../models/Variant');
const { APPROVE_STATUS, ROLE, STATUS, STORE_TYPE } = require('../constants/enums');
const { getProductsWithVariants, withRestaurantAvailability } = require('../utils/product');
const { publicProductFilter, getPublicVariantFilter } = require('./publicProduct.service');
const { recordAuditLog } = require('./auditLog.service');
const error = require('../utils/error');

const MAX_HERO_SLIDER_ITEMS = 5;

function normalizeSliderEntries(rawItems = []) {
    const seen = new Set();
    const normalized = [];
    for (const entry of Array.isArray(rawItems) ? rawItems : []) {
        const productId = String(entry?.productId || '').trim();
        if (!mongoose.Types.ObjectId.isValid(productId) || seen.has(productId)) continue;
        seen.add(productId);
        normalized.push({
            productId,
            badge: typeof entry?.badge === 'string' ? entry.badge.trim().slice(0, 60) : '',
        });
        if (normalized.length >= MAX_HERO_SLIDER_ITEMS) break;
    }
    return normalized;
}

async function getEligibleProductIdSet(productIds) {
    if (!productIds.length) return { eligibleIds: new Set(), restaurantIds: [] };

    const activeSellers = await User.find({
        role: ROLE.SELLER,
        status: STATUS.ACTIVE,
        isDeleted: false,
    }).distinct('_id');

    const [activeStores, activeCategories] = await Promise.all([
        Store.find({
            status: STATUS.ACTIVE,
            approveStatus: APPROVE_STATUS.APPROVED,
            isDeleted: false,
            ownerId: { $in: activeSellers },
        })
            .select('_id storeType')
            .lean(),
        Category.find({ isActive: true }).distinct('_id'),
    ]);

    const activeStoreIds = activeStores.map((s) => s._id);
    const restaurantStoreIds = activeStores
        .filter((s) => s.storeType === STORE_TYPE.RESTAURANT)
        .map((s) => s._id);

    const eligibleProducts = await Product.find({
        _id: { $in: productIds },
        ...publicProductFilter,
        storeId: { $in: activeStoreIds },
    })
        .select('_id storeId categoryId')
        .lean();

    const restaurantSet = new Set(restaurantStoreIds.map(String));
    const activeCatSet = new Set(activeCategories.map(String));

    const categoryFiltered = eligibleProducts.filter((p) => {
        if (restaurantSet.has(String(p.storeId))) return true;
        return p.categoryId === null || activeCatSet.has(String(p.categoryId));
    });

    const restaurantProductIds = categoryFiltered
        .filter((p) => restaurantSet.has(String(p.storeId)))
        .map((p) => p._id);
    const variantFilter = getPublicVariantFilter(restaurantProductIds);

    const activeVariantProductIds = await Variant.distinct('productId', {
        productId: { $in: categoryFiltered.map((p) => p._id) },
        ...variantFilter,
    });

    return {
        eligibleIds: new Set(activeVariantProductIds.map(String)),
        restaurantProductIds,
    };
}

async function getPublicHeroSlider() {
    const settings = await PlatformSetting.findOne({ key: 'global' })
        .select('heroSliderItems')
        .lean();
    const entries = normalizeSliderEntries(settings?.heroSliderItems);
    if (!entries.length) return [];

    const objectIds = entries.map((e) => new mongoose.Types.ObjectId(e.productId));
    const { eligibleIds, restaurantProductIds } = await getEligibleProductIdSet(objectIds);
    if (!eligibleIds.size) return [];

    const products = await Product.find({
        _id: { $in: Array.from(eligibleIds) },
        ...publicProductFilter,
    })
        .populate({
            path: 'categoryId',
            select: 'title slug variantAttributes',
            match: { isActive: true },
        })
        .populate({
            path: 'storeId',
            select: 'name logo storeType openingTime closingTime isTemporarilyPaused address status approveStatus isDeleted',
            match: { status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED, isDeleted: false },
        });

    const hydrated = await getProductsWithVariants(
        products,
        getPublicVariantFilter(restaurantProductIds)
    );
    const byId = new Map(hydrated.map((p) => [String(p._id), withRestaurantAvailability(p)]));

    return entries
        .map((entry) => {
            const product = byId.get(entry.productId);
            if (!product) return null;
            return { product, badge: entry.badge || '' };
        })
        .filter(Boolean);
}

async function getAdminHeroSlider() {
    const settings = await PlatformSetting.findOne({ key: 'global' })
        .select('heroSliderItems')
        .lean();
    const entries = normalizeSliderEntries(settings?.heroSliderItems);
    if (!entries.length) return [];

    const objectIds = entries.map((e) => new mongoose.Types.ObjectId(e.productId));
    const [products, eligibility] = await Promise.all([
        Product.find({ _id: { $in: objectIds } })
            .populate('categoryId', 'title slug variantAttributes')
            .populate({ path: 'storeId', select: 'name logo storeType status approveStatus isDeleted' }),
        getEligibleProductIdSet(objectIds),
    ]);

    const hydrated = await getProductsWithVariants(products);
    const byId = new Map(hydrated.map((p) => [String(p._id), p]));

    return entries.map((entry) => {
        const product = byId.get(entry.productId) || null;
        const isEligible = Boolean(product && eligibility.eligibleIds.has(entry.productId));
        let ineligibleReason = null;
        if (!product || product.isDeleted) {
            ineligibleReason = 'المنتج محذوف';
        } else if (product.approveStatus !== APPROVE_STATUS.APPROVED) {
            ineligibleReason = 'المنتج غير معتمد';
        } else if (product.status !== STATUS.ACTIVE) {
            ineligibleReason = 'المنتج متوقف';
        } else if (!product.storeId || product.storeId.isDeleted || product.storeId.status !== STATUS.ACTIVE || product.storeId.approveStatus !== APPROVE_STATUS.APPROVED) {
            ineligibleReason = 'المتجر غير نشط أو غير معتمد';
        } else if (!isEligible) {
            ineligibleReason = 'نافد المخزون أو بدون خيار نشط';
        }
        return {
            productId: entry.productId,
            badge: entry.badge || '',
            isEligible,
            ineligibleReason,
            product,
        };
    });
}

async function updateAdminHeroSlider({ adminId, items }) {
    if (!Array.isArray(items)) {
        throw error('قائمة منتجات السلايدر غير صالحة.', 400);
    }
    if (items.length > MAX_HERO_SLIDER_ITEMS) {
        throw error(`الحد الأقصى لمنتجات السلايدر هو ${MAX_HERO_SLIDER_ITEMS} منتجات.`, 400);
    }

    const seen = new Set();
    const normalized = [];
    for (const item of items) {
        const productId = String(item?.productId || '').trim();
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw error('أحد معرّفات المنتجات في السلايدر غير صالح.', 400);
        }
        if (seen.has(productId)) {
            throw error('لا يمكن تكرار نفس المنتج في السلايدر.', 400);
        }
        seen.add(productId);
        const badge = typeof item?.badge === 'string' ? item.badge.trim() : '';
        if (badge.length > 60) {
            throw error('الشارة الترويجية يجب ألا تتجاوز 60 حرفاً.', 400);
        }
        normalized.push({ productId, badge });
    }

    if (normalized.length > 0) {
        const objectIds = normalized.map((n) => new mongoose.Types.ObjectId(n.productId));
        const { eligibleIds } = await getEligibleProductIdSet(objectIds);
        const missingOrIneligible = normalized.filter((n) => !eligibleIds.has(n.productId));
        if (missingOrIneligible.length > 0) {
            throw error('أحد المنتجات المختارة غير متاح أو غير معتمد أو نافد المخزون ولا يمكن عرضه في السلايدر.', 409);
        }
    }

    await PlatformSetting.findOneAndUpdate(
        { key: 'global' },
        {
            $set: {
                heroSliderItems: normalized,
                updatedBy: adminId,
            },
            $setOnInsert: {
                key: 'global',
                returnsEnabled: true,
                returnWindowHours: 24,
                earningHoldHours: 36,
                driverDeliverySharePercentage: 70,
            },
        },
        { new: true, upsert: true }
    );

    await recordAuditLog({
        actorId: adminId,
        action: 'hero_slider_updated',
        targetModel: 'PlatformSetting',
        targetId: 'global',
        summary: `تحديث منتجات السلايدر الرئيسي (${normalized.length} من ${MAX_HERO_SLIDER_ITEMS})`,
        metadata: { count: normalized.length },
    });

    return getAdminHeroSlider();
}

module.exports = {
    MAX_HERO_SLIDER_ITEMS,
    getPublicHeroSlider,
    getAdminHeroSlider,
    updateAdminHeroSlider,
};
