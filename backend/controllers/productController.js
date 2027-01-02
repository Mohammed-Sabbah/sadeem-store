const { auditProduct, snapshot, checkVersion } = require('../services/productManagement');
const mongoose = require('mongoose');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Store = require('../models/Store');
const User = require('../models/User');
const Variant = require('../models/Variant');
const { APPROVE_STATUS, ROLE, STATUS, STORE_TYPE } = require('../constants/enums');
const { success, error } = require('../utils/responses');
const { deleteImages } = require('../services/cloudinary.service');
const { escapeRegex } = require('../utils');

const {
    getProductResponse,
    getProductsWithVariants,
    withRestaurantAvailability,
} = require('../utils/product');

const {
    hasActiveVariants,
    validateVariantsAgainstCategoryDefinitions,
    prepareProductVariants,
    getDefaultVariant
} = require('../utils/variant');

const { requireStoreSection } = require('../services/storeSections.service');
const productService = require("../services/product.service")
const heroSliderService = require("../services/heroSlider.service")
const { recordAuditLog } = require("../services/auditLog.service")

const { findPublicProduct, publicProductFilter, getPublicVariantFilter } = require('../services/publicProduct.service');

async function cleanupUploadedProductImages(req) {
    if (!Array.isArray(req.uploadedImages) || !req.uploadedImages.length) return;
    await deleteImages(req.uploadedImages).catch((cleanupError) =>
        console.error('Failed to clean uploaded product images:', cleanupError)
    );
}

async function getEligiblePublicStoreIds(requestedStoreId) {
    const storeQuery = {
        status: STATUS.ACTIVE,
        approveStatus: APPROVE_STATUS.APPROVED,
        isDeleted: false,
    };
    if (requestedStoreId) {
        storeQuery._id = requestedStoreId;
    }

    const activeSellers = await User.find({
        role: ROLE.SELLER,
        status: STATUS.ACTIVE,
        isDeleted: false,
    }).distinct('_id');

    storeQuery.ownerId = { $in: activeSellers };
    return Store.find(storeQuery).distinct('_id');
}

async function getPublicProducts(req, res, next) {
    try {
        const page = Number.isSafeInteger(Number(req.query.page)) && Number(req.query.page) > 0
            ? Number(req.query.page)
            : 1;
        const limit = Number.isSafeInteger(Number(req.query.limit)) && Number(req.query.limit) > 0
            ? Math.min(Number(req.query.limit), 100)
            : 20;
        const [activeStoreIds, activeCategoryIds] = await Promise.all([
            getEligiblePublicStoreIds(req.query.storeId),
            Category.find({ isActive: true }).distinct('_id'),
        ]);
        const restaurantStoreIds = await Store.distinct('_id', {
            _id: { $in: activeStoreIds },
            storeType: STORE_TYPE.RESTAURANT,
        });
        const restaurantProductIds = restaurantStoreIds.length
            ? await Product.distinct('_id', {
                storeId: { $in: restaurantStoreIds },
                ...publicProductFilter,
            })
            : [];
        const activeProductIds = await Variant.distinct(
            'productId',
            getPublicVariantFilter(restaurantProductIds)
        );

        const filter = {
            ...publicProductFilter,
            _id: { $in: activeProductIds },
            storeId: { $in: activeStoreIds },
            categoryId: req.query.categoryId
                ? { $in: activeCategoryIds.filter((id) => String(id) === String(req.query.categoryId)) }
                : { $in: [...activeCategoryIds, null] },
        };

        const [products, total] = await Promise.all([
            Product.find(filter)
                .populate({
                    path: 'categoryId',
                    select: 'title slug variantAttributes',
                    match: { isActive: true },
                })
                .populate({
                    path: 'storeId',
                    select: 'name logo storeType openingTime closingTime isTemporarilyPaused address status approveStatus isDeleted',
                    match: { status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED, isDeleted: false },
                })
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Product.countDocuments(filter),
        ]);
        const publicProducts = await getProductsWithVariants(products, getPublicVariantFilter(restaurantProductIds));
        return success(res, 200, {
            products: publicProducts.map(withRestaurantAvailability),
            count: total,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPrevPage: page > 1,
            },
        });
    } catch (err) {
        return next(err);
    }
}

async function getPublicProduct(req, res, next) {
    try {
        const result = await findPublicProduct(req.params.id);
        if (!result) return error(res, 404, 'Product not found');
        const { product, variantFilter } = result;
        const publicProduct = await getProductResponse(product, variantFilter);

        return success(res, 200, { product: withRestaurantAvailability(publicProduct) });
    } catch (err) {
        return next(err);
    }
}

async function getSellerProducts(req, res, next) {
    try {
        const result = await productService.listSellerProducts(
            req.store._id,
            req.query,
            req.store.storeType
        );
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

async function getAdminProducts(req, res, next) {
    try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 1000);
        const skip = (page - 1) * limit;

        const filter = { isDeleted: false };
        const andClauses = [];

        if (req.query.approveStatus && req.query.approveStatus !== 'all') {
            filter.approveStatus = req.query.approveStatus;
        }
        if (req.query.storeId && req.query.storeId !== 'all' && mongoose.Types.ObjectId.isValid(String(req.query.storeId))) {
            filter.storeId = new mongoose.Types.ObjectId(String(req.query.storeId));
        }
        if (req.query.categoryId && req.query.categoryId !== 'all' && mongoose.Types.ObjectId.isValid(String(req.query.categoryId))) {
            filter.categoryId = new mongoose.Types.ObjectId(String(req.query.categoryId));
        }
        if (req.query.isFeatured === 'true') {
            filter.isFeatured = true;
        } else if (req.query.isFeatured === 'false') {
            filter.isFeatured = { $ne: true };
        }

        if (typeof req.query.search === 'string' && req.query.search.trim()) {
            const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
            const [matchingStoreIds, matchingCategoryIds] = await Promise.all([
                Store.find({ isDeleted: false, name: regex }).distinct('_id'),
                Category.find({ title: regex }).distinct('_id'),
            ]);
            const orClauses = [{ title: regex }, { description: regex }];
            if (matchingStoreIds.length) orClauses.push({ storeId: { $in: matchingStoreIds } });
            if (matchingCategoryIds.length) orClauses.push({ categoryId: { $in: matchingCategoryIds } });
            andClauses.push({ $or: orClauses });
        }

        const scope = filter.storeId ? { storeId: filter.storeId } : {};
        const normal = { ...scope, isDeleted: false };
        if (req.query.archived === 'true') {
            filter.isDeleted = true;
            filter.archivedAt = { $type: 'date' };
        }
        if (req.query.availability) filter.status = req.query.availability;
        if (req.query.storeType) {
            const stores = await Store.distinct('_id', { ... (scope.storeId && { _id: scope.storeId }),
                isDeleted: false, storeType: req.query.storeType });
            andClauses.push({ storeId: { $in: stores } });
        }
        const compact = req.query.compact === 'true';
        const order = req.query.sortOrder === 'asc' ? 1 : -1;
        const [restaurantStoreIds, inStockGeneralProductIds] = await Promise.all([
            Store.find({ isDeleted: false, storeType: STORE_TYPE.RESTAURANT }).distinct('_id'),
            Variant.distinct('productId', { isDeleted: false, stock: { $gt: 0 } }),
        ]);
        if (req.query.discounted) {
            const discounted = await Variant.distinct('productId', {
                isDeleted: false, $expr: { $gt: ['$compareAtPrice', '$price'] },
            });
            andClauses.push({ _id: { [req.query.discounted === 'true' ? '$in' : '$nin']: discounted } });
        }
        const direction = { createdAt: order, _id: order };

        if (req.query.stockStatus === 'out_of_stock') {
            if (restaurantStoreIds.length) {
                andClauses.push({ storeId: { $nin: restaurantStoreIds } });
            }
            if (inStockGeneralProductIds.length) {
                andClauses.push({ _id: { $nin: inStockGeneralProductIds } });
            }
        }

        if (andClauses.length > 0) {
            filter.$and = andClauses;
        }

        const outOfStockGlobalFilter = {
            ...normal,
            ...(restaurantStoreIds.length ? { storeId: { $nin: restaurantStoreIds } } : {}),
            ...(inStockGeneralProductIds.length ? { _id: { $nin: inStockGeneralProductIds } } : {}),
        };

        const [products, total, approveAgg, featuredCount, outOfStockCount, archived, available] = await Promise.all([
            Product.find(filter)
                .select(compact ? 'title images status approveStatus storeId categoryId isFeatured rejectReason createdAt updatedAt archivedAt' : '')
                .populate('categoryId', compact ? 'title' : 'title slug variantAttributes')
                .populate({ path: 'storeId', select: 'name storeType' })
                .sort(direction)
                .skip(skip)
                .limit(limit),
            Product.countDocuments(filter),
            Product.aggregate([
                { $match: normal },
                { $group: { _id: '$approveStatus', count: { $sum: 1 } } },
            ]),
            Product.countDocuments({ ...normal, isFeatured: true }),
            Product.countDocuments(outOfStockGlobalFilter),
            Product.countDocuments({ ...scope, isDeleted: true, archivedAt: { $type: 'date' } }),
            Product.countDocuments({ ...normal, status: STATUS.ACTIVE }),
        ]);

        const byApprove = new Map(approveAgg.map((row) => [row._id, row.count]));
        const pendingCount = byApprove.get(APPROVE_STATUS.PENDING) || 0;
        const approvedCount = byApprove.get(APPROVE_STATUS.APPROVED) || 0;
        const rejectedCount = byApprove.get(APPROVE_STATUS.REJECTED) || 0;

        return success(res, 200, {
            products: await getProductsWithVariants(products, {}, undefined, compact),
            count: products.length,
            counts: {
                total: pendingCount + approvedCount + rejectedCount,
                archived, available,
                pending: pendingCount,
                approved: approvedCount,
                rejected: rejectedCount,
                outOfStock: outOfStockCount,
                featured: featuredCount,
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

async function getAdminProductById(req, res, next) {
    try {
        const product = await Product.findOne({ _id: req.params.id, isDeleted: false })
            .populate('categoryId', 'title slug variantAttributes')
            .populate({ path: 'storeId', select: 'name logo storeType address status approveStatus balance' });

        if (!product) {
            return error(res, 404, 'Product not found');
        }

        const productWithVariants = await getProductResponse(product);

        return success(res, 200, {
            product: productWithVariants,
        });
    } catch (err) {
        return next(err);
    }
}


async function createProduct(req, res, next) {
    let productCreated = false;
    try {
        const { title, description, price, compareAtPrice, stock, variants, categoryId, sectionId } = req.body || {}
        const isRestaurant = req.store?.storeType === STORE_TYPE.RESTAURANT;
        if (isRestaurant && categoryId !== undefined && categoryId !== null && String(categoryId).trim() !== '') {
            return error(res, 400, 'Category cannot be set for restaurant products');
        }

        await requireStoreSection(req.store._id, sectionId, undefined, req.adminStore);
        const category = await productService.reserveActiveCategory(categoryId || req.store?.categoryId, req.store.storeType);
        if (!category) {
            if (isRestaurant) return error(res, 409, 'تصنيف وجبات المطاعم غير متاح حالياً.');
            return error(res, 400, 'Select an active category');
        }

        try {
            const images = Array.isArray(req.uploadedImages)
                ? req.uploadedImages
                : [];
            if (!images.length) {
                return error(res, 400, 'At least one product image is required');
            }

            const hasCustomizedVariants = Array.isArray(variants) && variants.length > 0;

            const submittedVariants = hasCustomizedVariants
                ? variants
                : [getDefaultVariant(price, stock, compareAtPrice)];

            const { variantsToCreate, err } = prepareProductVariants(
                submittedVariants,
                category,
                hasCustomizedVariants,
                images,
                { storeType: req.store.storeType }
            );
            if (err) {
                return error(res, err.code, err.msg);
            }

            const product = await productService.createProductWithVariants({
                storeId: req.store._id,
                ...(req.adminStore && req.body.status && { status: req.body.status }),
                title: title,
                description: description || '',
                categoryId: category._id,
                sectionId,
                images,
            }, variantsToCreate);
            productCreated = true;
            const response = await getProductResponse(product, {}, req.store.storeType);
            await auditProduct(req, product, req.sourceId ? 'product_duplicated' : 'product_created', {}, response.variants);

            return success(res, 201, {
                message: 'تم إنشاء المنتج.',
                product: response,
            });
        } finally {
            if (category?._id) {
                await productService.releaseCategoryReservation(category._id);
            }
        }
    } catch (err) {
        return next(err);
    } finally {
        if (!productCreated) await cleanupUploadedProductImages(req);
    }
}

async function updateProduct(req, res, next) {
    let productUpdated = false;
    try {
        const product = await Product.findOne({
            _id: req.params.id,
            storeId: req.store._id,
            isDeleted: false,
        });
        if (!product) {
            return error(res, 404, 'Product not found');
        }

        checkVersion(req, product);
        const previous = req.adminStore && snapshot(product);
        if (
            req.body.status === STATUS.ACTIVE &&
            !(await hasActiveVariants(product._id))
        ) {
            return error(res, 409, 'Add at least one variant before activating this product');
        }
        const isRestaurant = req.store?.storeType === STORE_TYPE.RESTAURANT;
        if (isRestaurant && req.body.categoryId !== undefined && req.body.categoryId !== null && String(req.body.categoryId).trim() !== '') {
            return error(res, 400, 'Category cannot be set for restaurant products');
        }

        await requireStoreSection(req.store._id, req.body.sectionId, undefined, req.adminStore);
        let targetCategory;
        if (!isRestaurant && req.body.categoryId && String(req.body.categoryId) !== String(product.categoryId)) {
            targetCategory = await productService.reserveActiveCategory(req.body.categoryId);
            if (!targetCategory) {
                return error(res, 400, 'Select an active category');
            }
        }

        try {
            if (targetCategory) {
                const variants = await Variant.find({ productId: product._id, isDeleted: false })
                    .select('_id attributes')
                    .lean();
                const compatibilityError = validateVariantsAgainstCategoryDefinitions(
                    variants,
                    targetCategory.variantAttributes
                );
                if (compatibilityError) {
                    return error(
                        res,
                        409,
                        `Category cannot be changed because an existing product variant is incompatible: ${compatibilityError}`
                    );
                }
            }

            const updates = isRestaurant ? { ...req.body, categoryId: undefined } : req.body;
            const updatedProduct = await productService.updateProduct(product, updates);
            productUpdated = true;
            await auditProduct(req, updatedProduct, previous && previous.status !== updatedProduct.status
                ? 'product_availability_changed' : 'product_updated', previous);

            return success(res, 200, {
                message: 'تم تحديث المنتج.',
                product: await getProductResponse(updatedProduct, {}, req.store.storeType),
            });
        } finally {
            if (targetCategory) {
                await productService.releaseCategoryReservation(targetCategory._id);
            }
        }
    } catch (err) {
        return next(err);
    } finally {
        if (!productUpdated) await cleanupUploadedProductImages(req);
    }
}

async function updateProductApproval(req, res, next) {
    try {
        if (
            req.body.approveStatus === APPROVE_STATUS.REJECTED &&
            (typeof req.body.reason !== 'string' || !req.body.reason.trim())
        ) {
            return error(res, 400, 'Rejection reason is required');
        }

        const product = await Product.findOneAndUpdate(
            { _id: req.params.id, isDeleted: false },
            {
                $set: {
                    approveStatus: req.body.approveStatus,
                    rejectReason: req.body.approveStatus === APPROVE_STATUS.REJECTED
                        ? req.body.reason.trim()
                        : '',
                },
            },
            { new: true, runValidators: true }
        )
            .populate('categoryId', 'title slug variantAttributes')
            .populate({ path: 'storeId', select: 'name storeType' });
        if (!product) {
            return error(res, 404, 'Product not found');
        }
        await recordAuditLog({
            actorId: req.user?._id,
            action: req.body.approveStatus === APPROVE_STATUS.APPROVED ? 'product_approved' : 'product_rejected',
            targetModel: 'Product',
            targetId: product._id,
            summary: req.body.approveStatus === APPROVE_STATUS.APPROVED
                ? `اعتماد منتج "${product.title}"`
                : `رفض منتج "${product.title}"${req.body.reason ? `: ${req.body.reason}` : ''}`,
            metadata: { reason: req.body.reason || null },
        });
        return success(res, 200, { product: await getProductResponse(product) });
    } catch (err) {
        return next(err);
    }
}

async function deactivateAdminRestaurantProduct(req, res, next) {
    try {
        const product = await Product.findOne({
            _id: req.params.id,
            isDeleted: false,
        }).populate({ path: 'storeId', select: 'name storeType', match: { isDeleted: false } });
        if (!product || !product.storeId) {
            return error(res, 404, 'Product not found');
        }
        if (product.storeId.storeType !== STORE_TYPE.RESTAURANT) {
            return error(res, 409, 'This action is only supported for restaurant products');
        }

        const previousStatus = product.status;
        const updatedProduct = await productService.updateProduct(product, {
            status: STATUS.IN_ACTIVE,
        });
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'restaurant_menu_item_deactivated',
            metadata: { role: req.user?.role, storeId: product.storeId._id, changes: [{ field: 'status', from: previousStatus, to: STATUS.IN_ACTIVE }] },
            targetModel: 'Product',
            targetId: updatedProduct._id,
            summary: `إيقاف منتج مطعم "${updatedProduct.title}"`,
        });
        return success(res, 200, {
            product: await getProductResponse(updatedProduct, {}, STORE_TYPE.RESTAURANT),
        });
    } catch (err) {
        return next(err);
    }
}

async function deleteProduct(req, res, next) {
    try {
        const deletedProduct = await productService.deleteProductWithVariants(
            req.params.id,
            req.store._id
        );
        if (!deletedProduct) {
            return error(res, 404, 'Product not found');
        }
        return success(res, 200, { msg: 'تم حذف المنتج.' });
    } catch (err) {
        return next(err);
    }
}

async function updateProductFeatured(req, res, next) {
    try {
        const isFeatured = Boolean(req.body.isFeatured);
        const product = await Product.findOneAndUpdate(
            { _id: req.params.id, isDeleted: false },
            { $set: { isFeatured } },
            { new: true, runValidators: true }
        )
            .populate('categoryId', 'title slug variantAttributes')
            .populate({ path: 'storeId', select: 'name storeType' });

        if (!product) {
            return error(res, 404, 'Product not found');
        }

        await recordAuditLog({
            actorId: req.user?._id,
            action: isFeatured ? 'product_featured' : 'product_unfeatured',
            targetModel: 'Product',
            targetId: product._id,
            summary: isFeatured
                ? `تمييز منتج "${product.title}" للعرض المفضل`
                : `إلغاء تمييز منتج "${product.title}"`,
            metadata: { isFeatured },
        });

        return success(res, 200, { product: await getProductResponse(product) });
    } catch (err) {
        return next(err);
    }
}

async function getPublicHeroSlider(req, res, next) {
    try {
        const slides = await heroSliderService.getPublicHeroSlider();
        return success(res, 200, { slides });
    } catch (err) {
        return next(err);
    }
}

async function getAdminHeroSlider(req, res, next) {
    try {
        const items = await heroSliderService.getAdminHeroSlider();
        return success(res, 200, { items, maxItems: heroSliderService.MAX_HERO_SLIDER_ITEMS });
    } catch (err) {
        return next(err);
    }
}

async function updateAdminHeroSlider(req, res, next) {
    try {
        const items = await heroSliderService.updateAdminHeroSlider({
            adminId: req.user._id,
            items: req.body.items,
        });
        return success(res, 200, {
            message: 'تم تحديث منتجات السلايدر الرئيسي بنجاح.',
            items,
            maxItems: heroSliderService.MAX_HERO_SLIDER_ITEMS,
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getPublicProducts,
    getPublicProduct,
    getSellerProducts,
    getAdminProducts,
    getAdminProductById,
    createProduct,
    updateProduct,
    deleteProduct,
    updateProductApproval,
    updateProductFeatured,
    getPublicHeroSlider,
    getAdminHeroSlider,
    updateAdminHeroSlider,
    deactivateAdminRestaurantProduct,
};
