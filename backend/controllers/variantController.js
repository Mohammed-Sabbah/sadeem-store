const { auditProduct, snapshot } = require('../services/productManagement');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const { APPROVE_STATUS, STATUS, STORE_TYPE } = require('../constants/enums');
const { success, error } = require('../utils/responses');
const { getProductResponse } = require('../utils/product');
const { resolveVariantImages } = require('../utils/images');
const {
    findDuplicateVariant,
    hasVariantAttributes,
    normalizeAttributes,
    getVariantId,
    hasDuplicateIds,
    getRequestVariants,
    validateDocuments,
    getVariantKey
} = require('../utils/variant');
const { deactivateProductWithNoActiveVariants } = require("../utils/product")
const { findProduct, lockProductImages } = require("../services/product.service")
const { withMongoTransaction } = require("../config/db")
const { deleteImages } = require("../services/cloudinary.service")
const createError = require("../utils/error")
const { recordAuditLog } = require("../services/auditLog.service")

const stockConflictMessage = 'تغير المخزون أثناء التعديل. حدّث الصفحة وحاول مجدداً.';
const stockConflictCode = 'VARIANT_STOCK_CHANGED';

async function cleanupUploadedVariantImages(req) {
    if (!Array.isArray(req.uploadedImages) || !req.uploadedImages.length) return;
    await deleteImages(req.uploadedImages).catch((cleanupError) =>
        console.error('Failed to clean uploaded variant images:', cleanupError)
    );
}

async function createVariants(req, res, next) {
    let variantsCreated = false;
    try {
        const product = await findProduct(req, { populateCategory: true });
        if (!product) return error(res, 404, 'Product not found');
        const isRestaurant = req.store?.storeType === STORE_TYPE.RESTAURANT;
        if (!isRestaurant && !product.categoryId) {
            return error(res, 409, 'This product no longer has a valid category');
        }
        const categoryAttributes = product.categoryId?.variantAttributes || [];

        let version;
        const previous = req.adminStore && snapshot(product);
        const submittedVariants = getRequestVariants(req);
        if (!submittedVariants.length) {
            return error(res, 400, 'At least one variant is required');
        }

        const existingVariants = await Variant.find({
            productId: product._id,
            isDeleted: { $ne: true },
        });
        const images = resolveVariantImages(submittedVariants, req.uploadedImages, product.images, existingVariants);
        const variantsToCreate = [];
        for (const [index, submitted] of submittedVariants.entries()) {
            const attributes = normalizeAttributes(
                submitted.attributes,
                categoryAttributes
            );
            if (attributes.error) return error(res, 400, attributes.error);

            if (findDuplicateVariant(
                [...existingVariants, ...variantsToCreate],
                attributes.attributes
            )) {
                return error(res, 409, 'A variant with these attributes already exists');
            }

            const image = images[index] ?? product.images[0];
            if (!image) {
                return error(res, 400, 'A variant must have an image or the product must have at least one image');
            }
            const variantData = {
                productId: product._id,
                attributes: new Map(Object.entries(attributes.attributes)),
                price: submitted.price,
                compareAtPrice: submitted.compareAtPrice ?? null,
                image,
            };
            if (!isRestaurant) variantData.stock = submitted.stock;
            const variant = new Variant(variantData);
            variant.variantKey = getVariantKey(attributes.attributes);
            variantsToCreate.push(variant);
        }

        await validateDocuments(variantsToCreate);
        const createdVariants = await withMongoTransaction(async (session) => {
            version = await lockProductImages(product, session);
            const options = session ? { session } : {};
            return Variant.insertMany(variantsToCreate, options);
        });
        if (version) {
            product.updatedAt = version;
            product.unmarkModified('updatedAt');
        }
        variantsCreated = true;
        await auditProduct(req, product, 'product_variants_created', previous, createdVariants);

        return success(res, 201, {
            message: 'تمت إضافة الخيارات وإرسالها للمراجعة.',
            variants: createdVariants,
            uploadedImages: req.uploadedImages || [],
            product: await getProductResponse(product),
        });
    } catch (err) {
        return next(err);
    } finally {
        if (!variantsCreated) await cleanupUploadedVariantImages(req);
    }
}

async function updateVariants(req, res, next) {
    let variantsUpdated = false;
    try {
        const product = await findProduct(req, { populateCategory: true });
        if (!product) return error(res, 404, 'Product not found');
        const isRestaurant = req.store?.storeType === STORE_TYPE.RESTAURANT;
        if (!isRestaurant && !product.categoryId) {
            return error(res, 409, 'This product no longer has a valid category');
        }
        const categoryAttributes = product.categoryId?.variantAttributes || [];

        const updates = getRequestVariants(req);
        if (!updates.length) return error(res, 400, 'At least one variant is required');
        if (hasDuplicateIds(updates)) {
            return error(res, 400, 'A variant can only be updated once per request');
        }

        const activeVariants = await Variant.find({
            productId: product._id,
            isDeleted: { $ne: true },
        });
        const activeById = new Map(activeVariants.map((variant) => [String(variant._id), variant]));
        const originalStockById = new Map(activeVariants.map((variant) => [String(variant._id), variant.stock]));
        const targetVariants = updates.map((update) => activeById.get(String(getVariantId(update))));
        if (targetVariants.some((variant) => !variant)) {
            return error(res, 404, 'Variant not found');
        }

        let version;
        const previous = req.adminStore && snapshot(product);
        const before = req.adminStore && targetVariants.map(snapshot);
        const updateById = new Map(updates.map((update) => [String(getVariantId(update)), update]));
        const images = resolveVariantImages(updates, req.uploadedImages, product.images, activeVariants);
        const replacedImageUrls = [];
        for (const [index, variant] of targetVariants.entries()) {
            const update = updates[index];
            if (update.image !== undefined && update.image !== variant.image) {
                return error(res, 400, 'Variant images must be uploaded as image files');
            }
            if (update.attributes !== undefined) {
                const result = normalizeAttributes(update.attributes, categoryAttributes);
                if (result.error) return error(res, 400, result.error);
                variant.attributes = new Map(Object.entries(result.attributes));
                variant.variantKey = getVariantKey(result.attributes);
            }
            if (update.price !== undefined) variant.price = update.price;
            if (update.compareAtPrice !== undefined) variant.compareAtPrice = update.compareAtPrice;
            if (!isRestaurant && update.stock !== undefined) {
                if (update.expectedStock !== undefined && update.expectedStock !== variant.stock) {
                    return error(res, 409, stockConflictMessage, stockConflictCode);
                }
                if (update.stock < (variant.reservedStock || 0)) {
                    return error(res, 409, 'Variant stock cannot be lower than reserved stock', 'VARIANT_STOCK_RESERVED');
                }
                variant.stock = update.stock;
            }
            if (update.status !== undefined) variant.status = update.status;
            const image = images[index];
            if (image !== undefined && image !== variant.image) {
                replacedImageUrls.push(variant.image);
                variant.image = image;
            }
        }

        const hasChanges = targetVariants.some((variant) =>
            ['price', 'compareAtPrice', 'stock', 'attributes', 'status', 'image']
                .some((field) => variant.isModified(field))
        );
        if (!hasChanges) {
            return error(res, 400, 'No variant fields changed');
        }

        for (const variant of targetVariants) {
            if (findDuplicateVariant(activeVariants, variant.attributes, variant._id)) {
                return error(res, 409, 'A variant with these attributes already exists');
            }
        }

        await validateDocuments(targetVariants);
        await withMongoTransaction(async (session) => {
            version = await lockProductImages(product, session);
            const options = session ? { session } : {};
            for (const variant of targetVariants) {
                const variantId = String(variant._id);
                const expectedStock = isRestaurant
                    ? undefined
                    : updateById.get(variantId).expectedStock;
                const setFields = {};
                if (variant.isModified('price')) setFields.price = variant.price;
                if (variant.isModified('compareAtPrice')) setFields.compareAtPrice = variant.compareAtPrice;
                if (variant.isModified('attributes')) setFields.attributes = variant.attributes;
                if (variant.isModified('variantKey')) setFields.variantKey = variant.variantKey;
                if (variant.isModified('status')) setFields.status = variant.status;
                if (variant.isModified('image')) setFields.image = variant.image;

                const stockUpdate = variant.isModified('stock');
                if (stockUpdate) {
                    setFields.stock = variant.stock;
                }

                const checksStock = stockUpdate || expectedStock !== undefined;
                const filter = {
                    _id: variant._id,
                    productId: product._id,
                    isDeleted: { $ne: true },
                    ...(checksStock && { stock: expectedStock ?? originalStockById.get(variantId) }),
                    ...(stockUpdate && {
                        $expr: { $lte: [{ $ifNull: ['$reservedStock', 0] }, variant.stock] },
                    }),
                };
                const updated = await Variant.findOneAndUpdate(
                    filter,
                    { $set: setFields },
                    { ...options, new: true, runValidators: true }
                );
                if (!updated) {
                    if (!checksStock) throw createError('Variant not found', 404);
                    const conflict = createError(stockConflictMessage, 409);
                    conflict.code = stockConflictCode;
                    throw conflict;
                }
                Object.assign(variant, updated.toObject());
            }
        });
        if (version) {
            product.updatedAt = version;
            product.unmarkModified('updatedAt');
        }
        variantsUpdated = true;
        const persistedImageUrls = new Set(targetVariants.map((variant) => variant.image));
        const unusedUploadedImages = (req.uploadedImages || [])
            .filter((image) => !persistedImageUrls.has(image));
        if (unusedUploadedImages.length) {
            await deleteImages(unusedUploadedImages).catch((cleanupError) =>
                console.error('Failed to clean unused variant images:', cleanupError)
            );
        }
        const replacedImages = [...new Set(replacedImageUrls.filter((url) =>
            typeof url === 'string' &&
            url &&
            !(product.images || []).includes(url)
        ))];
        const referencedImages = replacedImages.length
            ? await Variant.distinct('image', {
                productId: product._id,
                isDeleted: { $ne: true },
                image: { $in: replacedImages },
            })
            : [];
        const referencedImageSet = new Set(referencedImages);
        const removedImages = replacedImages.filter((url) => !referencedImageSet.has(url));
        if (removedImages.length) {
            await deleteImages(removedImages).catch((cleanupError) =>
                console.error('Failed to delete replaced variant images:', cleanupError)
            );
        }
        if (updates.some((update) => update.status === STATUS.IN_ACTIVE)) {
            await deactivateProductWithNoActiveVariants(product);
        }

        await auditProduct(req, product, 'product_variants_updated', previous, targetVariants, before);
        return success(res, 200, {
            message: 'تم تحديث الخيارات.',
            variants: targetVariants,
            uploadedImages: req.uploadedImages || [],
            product: await getProductResponse(product),
        });
    } catch (err) {
        if (err.code === stockConflictCode) {
            return error(res, 409, stockConflictMessage, stockConflictCode);
        }
        return next(err);
    } finally {
        if (!variantsUpdated) await cleanupUploadedVariantImages(req);
    }
}

async function updateVariantsApproval(req, res, next) {
    try {
        const product = await Product.findOne({ _id: req.params.id, isDeleted: false });
        if (!product) return error(res, 404, 'Product not found');

        const updates = getRequestVariants(req);
        if (!updates.length) return error(res, 400, 'At least one variant is required');
        if (hasDuplicateIds(updates)) {
            return error(res, 400, 'A variant can only be updated once per request');
        }
        for (const update of updates) {
            if (
                update.approveStatus === APPROVE_STATUS.REJECTED &&
                (typeof update.reason !== 'string' || !update.reason.trim())
            ) {
                return error(res, 400, 'Rejection reason is required');
            }
        }

        const ids = updates.map(getVariantId);
        const variants = await Variant.find({
            _id: { $in: ids },
            productId: product._id,
            isDeleted: { $ne: true },
        });
        const variantById = new Map(variants.map((variant) => [String(variant._id), variant]));
        if (updates.some((update) => !variantById.has(String(getVariantId(update))))) {
            return error(res, 404, 'Variant not found');
        }

        for (const update of updates) {
            const variant = variantById.get(String(getVariantId(update)));
            variant.approveStatus = update.approveStatus;
            variant.rejectReason = update.approveStatus === APPROVE_STATUS.REJECTED
                ? update.reason.trim()
                : '';
        }
        await validateDocuments(variants);
        await Promise.all(variants.map((variant) => variant.save()));

        await product.populate('categoryId', 'title slug variantAttributes');
        await product.populate({ path: 'storeId', select: 'name storeType' });
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'variants_approval_updated',
            targetModel: 'Product',
            targetId: product._id,
            summary: `مراجعة خيارات منتج "${product.title}" (${updates.length} خيار)`,
            metadata: { count: updates.length },
        });
        return success(res, 200, { product: await getProductResponse(product) });
    } catch (err) {
        return next(err);
    }
}

async function deleteVariants(req, res, next) {
    try {
        const product = await findProduct(req);
        if (!product) return error(res, 404, 'Product not found');

        const submittedVariants = getRequestVariants(req);
        const ids = submittedVariants.map(getVariantId);
        if (!ids.length) return error(res, 400, 'At least one variant is required');

        const uniqueIds = [...new Set(ids.map(String))];
        const variants = await Variant.find({
            _id: { $in: uniqueIds },
            productId: product._id,
        });
        const variantById = new Map(variants.map((variant) => [String(variant._id), variant]));
        if (uniqueIds.some((id) => !variantById.has(id))) {
            return error(res, 404, 'Variant not found');
        }

        const variantsToDelete = uniqueIds
            .map((id) => variantById.get(id))
            .filter((variant) => !variant.isDeleted);
        let version;
        const previous = req.adminStore && snapshot(product);
        const before = req.adminStore && variantsToDelete.map(snapshot);
        const deletedImageUrls = variantsToDelete.map((variant) => variant.image).filter(Boolean);
        for (const variant of variantsToDelete) {
            variant.image = '';
            variant.isDeleted = true;
        }
        await validateDocuments(variantsToDelete);
        await withMongoTransaction(async (session) => {
            if (variantsToDelete.length) version = await lockProductImages(product, session);
            await Promise.all(variantsToDelete.map((variant) => variant.save({ session })));
        });
        if (version) {
            product.updatedAt = version;
            product.unmarkModified('updatedAt');
        }
        if (variantsToDelete.length > 0) {
            await deactivateProductWithNoActiveVariants(product);
        }

        await auditProduct(req, product, 'product_variants_deleted', previous, variantsToDelete, before);
        await product.populate('categoryId', 'title slug variantAttributes');
        await product.populate({ path: 'storeId', select: 'name' });
        if (variantsToDelete.length > 0) {
            await deleteImages(deletedImageUrls);
        }
        return success(res, 200, {
            message: variantsToDelete.length === 1
                ? 'تم حذف الخيار.'
                : 'تم حذف الخيارات.',
            product: await getProductResponse(product, {}, req.store.storeType),
        });
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    createVariants,
    updateVariants,
    updateVariantsApproval,
    deleteVariants,
};
