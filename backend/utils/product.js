const Variant = require('../models/Variant');
const { STATUS, STORE_TYPE } = require('../constants/enums');
const { getAttributeEntries } = require('./attributes');
const { isStoreOpenNow } = require('./storeHours');

function toProductResponse(product, variants = product.variants || [], storeType) {
    const result = product.toObject
        ? product.toObject({ flattenMaps: true })
        : product;
    const isRestaurant = (storeType || product.storeId?.storeType) === STORE_TYPE.RESTAURANT;
    return {
        ...result,
        variants: variants
            .map((variant) => variant.toObject
                ? variant.toObject({ flattenMaps: true })
                : variant)
            .filter((variant) => variant.isDeleted !== true)
            .map((variant) => {
                const result = { ...variant };
                delete result.productId;
                if (isRestaurant) {
                    delete result.stock;
                    delete result.reservedStock;
                    delete result.availableStock;
                } else if (result.stock !== undefined) {
                    const reservedStock = Number(result.reservedStock || 0);
                    result.availableStock = Math.max(0, Number(result.stock || 0) - reservedStock);
                }
                return {
                    ...result,
                    attributes: Object.fromEntries(getAttributeEntries(result.attributes)),
                };
            }),
    };
}

async function getProductResponse(product, variantFilter = {}, storeType) {
    const variants = await Variant.find({ productId: product._id, ...variantFilter });
    return toProductResponse(product, variants, storeType);
}

async function getProductsWithVariants(products, variantFilter = {}, storeType, compact = false) {
    if (products.length === 0) return [];

    const productsIdsThatHaveVariants =
        products.map((product) => product._id);

    const query = Variant.find({
        productId: { $in: productsIdsThatHaveVariants },
        ...variantFilter,
    }).sort({ createdAt: 1, _id: 1 });

    const variants = await (compact
        ? query.select('productId price compareAtPrice stock status approveStatus isDeleted').lean()
        : query);
    const variantsByProduct = new Map();
    for (const variant of variants) {
        const productId = String(variant.productId);
        const productVariants = variantsByProduct.get(productId) || [];
        productVariants.push(variant);
        variantsByProduct.set(productId, productVariants);
    }
    return products.map((product) =>
        toProductResponse(product, variantsByProduct.get(String(product._id)) || [], storeType)
    );
}

async function deactivateProductWithNoActiveVariants(product) {
    const hasActiveVariant = await Variant.exists({
        productId: product._id,
        status: STATUS.ACTIVE,
        isDeleted: { $ne: true },
    });
    if (!hasActiveVariant && product.status !== STATUS.IN_ACTIVE) {
        product.status = STATUS.IN_ACTIVE;
        await product.save();
    }
}



function withRestaurantAvailability(product) {
    if (!product?.storeId) return product;
    const store = { ...product.storeId };
    if (store.storeType === STORE_TYPE.RESTAURANT) {
        store.isOpen = isStoreOpenNow(store);
    }
    delete store.isTemporarilyPaused;
    return { ...product, storeId: store };
}

module.exports = {
    toProductResponse,
    getProductResponse,
    getProductsWithVariants,
    deactivateProductWithNoActiveVariants,
    withRestaurantAvailability,
};
