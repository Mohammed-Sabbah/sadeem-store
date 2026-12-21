const Category = require('../models/Category');
const Product = require('../models/Product');
const Store = require('../models/Store');
const Variant = require('../models/Variant');
const { ROLE, RESTAURANT_FOOD_SLUG } = require('../constants/enums');
const { success, error } = require('../utils/responses');
const { recordAuditLog } = require('../services/auditLog.service');
const { cleanupCategoryImage } = require('../services/cloudinary.service');
const { validateVariantsAgainstCategoryDefinitions } = require('../utils/variant');
const {
    slugify,
    mergeVariantAttributes,
    removeVariantAttribute,
} = require('../utils/category');

async function getVariantAttributeCompatibilityError(categoryId, definitions) {
    const products = await Product.find({ categoryId, isDeleted: false }).select('_id').lean();
    if (!products.length) return null;

    const productIds = products.map((p) => p._id);
    const variants = await Variant.find({ productId: { $in: productIds }, isDeleted: false })
        .select('_id attributes')
        .lean();
    return validateVariantsAgainstCategoryDefinitions(variants, definitions);
}

async function getAllCategories(req, res, next) {
    try {
        const filter = req.user?.role === ROLE.ADMIN ? {} : { isActive: true, slug: { $ne: RESTAURANT_FOOD_SLUG } };
        const categories = await Category.find(filter)
            .sort({ order: 1, title: 1, createdAt: 1 })
            .lean();

        return success(res, 200, {
            categories,
            count: categories.length,
        });
    } catch (err) {
        return next(err);
    }
}

async function getCategoryBySlug(req, res, next) {
    try {
        const { slug } = req.params;
        const category = await Category.findOne({ slug, isActive: true }).lean();

        if (!category) {
            return error(res, 404, 'Category not found');
        }

        return success(res, 200, {
            category,
        });
    } catch (err) {
        return next(err);
    }
}

async function createCategory(req, res, next) {
    const uploaded = req.uploadedImages?.[0];
    const publicId = req.uploadedImageIds?.[0];
    let saved = false;
    try {
        const { title, variantAttributes } = req.body;
        const slug = slugify(title);
        if (slug === RESTAURANT_FOOD_SLUG) return error(res, 409, 'معرّف تصنيف وجبات المطاعم محجوز.');

        const existingCategory = await Category.findOne({ slug });
        if (existingCategory) {
            return error(res, 409, 'Category with this slug already exists');
        }

        const category = await Category.create({
            title,
            slug,
            image: uploaded ?? req.body.image ?? '',
            imagePublicId: publicId,
            variantAttributes: variantAttributes || [],
            isActive: true,
        });
        saved = true;
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'category_created',
            targetModel: 'Category',
            targetId: category._id,
            summary: `إضافة تصنيف "${category.title}"`,
        });

        return success(res, 201, {
            message: 'تم إنشاء التصنيف.',
            category: category.toObject({ useProjection: true }),
        });
    } catch (err) {
        if (err.code === 11000) return error(res, 409, 'Category with this slug already exists');
        return next(err);
    } finally {
        if (!saved && uploaded) await cleanupCategoryImage(uploaded, publicId);
    }
}

async function updateCategory(req, res, next) {
    const uploaded = req.uploadedImages?.[0];
    const publicId = req.uploadedImageIds?.[0];
    const image = uploaded ?? req.body.image;
    let saved = false;
    try {
        const { id } = req.params;
        const { title, variantAttributes, isActive } = req.body;
        const updates = {};
        if (isActive !== undefined) updates.isActive = isActive;

        let currentCategory;
        if (title !== undefined || variantAttributes !== undefined || image !== undefined || isActive === false) {
            currentCategory = await Category.findById(id)
                .select('title slug variantAttributes image +imagePublicId')
                .lean();
            if (!currentCategory) {
                return error(res, 404, 'Category not found');
            }
        }

        const isRestaurantFood = currentCategory?.slug === RESTAURANT_FOOD_SLUG;
        if (isRestaurantFood && isActive === false) {
            return error(res, 409, 'لا يمكن تعطيل تصنيف وجبات المطاعم.');
        }
        if (title !== undefined && title !== currentCategory.title) {
            const slug = slugify(title);
            if (!isRestaurantFood && slug === RESTAURANT_FOOD_SLUG) {
                return error(res, 409, 'معرّف تصنيف وجبات المطاعم محجوز.');
            }
            const existingCategory = await Category.exists({
                _id: { $ne: id },
                slug,
            });
            if (existingCategory) {
                return error(res, 409, 'Category with this slug already exists');
            }
            updates.title = title;
            if (!isRestaurantFood) updates.slug = slug;
        }

        if (variantAttributes !== undefined) {
            const mergedDefinitions = mergeVariantAttributes(
                currentCategory.variantAttributes || [],
                variantAttributes
            );

            if (mergedDefinitions.length > 20) {
                return error(res, 400, 'A category can have at most 20 variant attributes');
            }

            updates.variantAttributes = mergedDefinitions;

            const compatibilityError = await getVariantAttributeCompatibilityError(
                id,
                updates.variantAttributes
            );
            if (compatibilityError) {
                return error(
                    res,
                    409,
                    `Category attributes cannot be changed because an existing product variant is incompatible: ${compatibilityError}`
                );
            }
        }

        const requiresNoAssignmentInProgress =
            updates.variantAttributes !== undefined || isActive === false;
        const categoryFilter = {
            _id: id,
            isDeleting: { $ne: true },
        };
        const replacingImage = image !== undefined && image !== currentCategory.image;
        if (replacingImage) {
            categoryFilter.image = currentCategory.image ?? null;
            updates.image = image;
            updates.imagePublicId = publicId ?? null;
        }
        if (requiresNoAssignmentInProgress) {
            categoryFilter.$or = [
                { assignmentCount: 0 },
                { assignmentCount: { $exists: false } },
            ];
        }

        const category = await Category.findOneAndUpdate(
            categoryFilter,
            { $set: updates },
            { new: true, runValidators: true }
        );

        if (!category) {
            const categoryExists = await Category.exists({ _id: id });
            if (!categoryExists) return error(res, 404, 'Category not found');
            if (replacingImage) return error(res, 409, 'تعذّر حفظ صورة التصنيف. حدّث الصفحة وحاول مجدداً.');
            return error(res, 409, 'Category cannot be updated while assignments are in progress or deletion is underway');
        }
        saved = true;
        if (replacingImage) {
            await cleanupCategoryImage(currentCategory.image, currentCategory.imagePublicId);
        }
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'category_updated',
            targetModel: 'Category',
            targetId: category._id,
            summary: `تعديل تصنيف "${category.title}"`,
            metadata: { isActive: category.isActive },
        });

        return success(res, 200, {
            message: 'تم تحديث التصنيف.',
            category,
        });
    } catch (err) {
        if (err.code === 11000) {
            return error(res, 409, 'Category with this slug already exists');
        }
        return next(err);
    } finally {
        if (!saved && uploaded) await cleanupCategoryImage(uploaded, publicId);
    }
}

async function deleteCategoryVariantAttribute(req, res, next) {
    try {
        const { id, attributeKey } = req.params;
        const currentCategory = await Category.findById(id).select('variantAttributes');
        if (!currentCategory) {
            return error(res, 404, 'Category not found');
        }

        const updatedDefinitions = removeVariantAttribute(
            currentCategory.variantAttributes || [],
            attributeKey
        );
        if (updatedDefinitions.length === (currentCategory.variantAttributes || []).length) {
            return error(res, 404, 'Variant attribute not found');
        }

        const compatibilityError = await getVariantAttributeCompatibilityError(id, updatedDefinitions);
        if (compatibilityError) {
            return error(
                res,
                409,
                `Category attributes cannot be changed because an existing product variant is incompatible: ${compatibilityError}`
            );
        }

        const updatedCategory = await Category.findOneAndUpdate(
            {
                _id: id,
                isDeleting: { $ne: true },
                $or: [
                    { assignmentCount: 0 },
                    { assignmentCount: { $exists: false } },
                ],
            },
            { $set: { variantAttributes: updatedDefinitions } },
            { new: true, runValidators: true }
        );
        if (!updatedCategory) {
            const categoryExists = await Category.exists({ _id: id });
            if (!categoryExists) return error(res, 404, 'Category not found');
            return error(res, 409, 'Category cannot be updated while assignments are in progress or deletion is underway');
        }
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'category_attribute_deleted',
            targetModel: 'Category',
            targetId: updatedCategory._id,
            summary: `حذف سمة "${attributeKey}" من تصنيف "${updatedCategory.title}"`,
        });

        return success(res, 200, {
            message: 'تم حذف سمة الخيار.',
            category: updatedCategory,
        });
    } catch (err) {
        return next(err);
    }
}

async function deleteCategory(req, res, next) {
    let deletionLockAcquired = false;
    const releaseDeletionLock = async (id) => {
        if (!deletionLockAcquired) return;
        const result = await Category.updateOne(
            { _id: id, isDeleting: true },
            { $set: { isDeleting: false } }
        );
        if (result.matchedCount !== 1) {
            throw new Error('Failed to release the category deletion lock');
        }
        deletionLockAcquired = false;
    };

    try {
        const { id } = req.params;
        const category = await Category.findOneAndUpdate(
            {
                _id: id,
                slug: { $ne: RESTAURANT_FOOD_SLUG },
                isDeleting: { $ne: true },
                $or: [
                    { assignmentCount: 0 },
                    { assignmentCount: { $exists: false } },
                ],
            },
            { $set: { isDeleting: true } },
            { new: true }
        );
        if (!category) {
            const existing = await Category.findById(id).select('slug').lean();
            if (!existing) return error(res, 404, 'Category not found');
            if (existing.slug === RESTAURANT_FOOD_SLUG) return error(res, 409, 'لا يمكن حذف تصنيف وجبات المطاعم.');
            return error(res, 409, 'Category cannot be deleted while assignments are in progress');
        }
        deletionLockAcquired = true;

        const hasProducts = await Product.exists({ categoryId: id });
        if (hasProducts) {
            await releaseDeletionLock(id);
            return error(res, 409, 'Category cannot be deleted while it has products');
        }

        if (await Store.exists({ categoryId: id })) {
            await releaseDeletionLock(id);
            return error(res, 409, 'لا يمكن حذف التصنيف لارتباطه بمتجر. غيّر تصنيف المتجر أولاً.');
        }

        const deletedCategory = await Category.findOneAndDelete({
            _id: id,
            isDeleting: true,
            $or: [
                { assignmentCount: 0 },
                { assignmentCount: { $exists: false } },
            ],
        }).select('+imagePublicId');
        if (!deletedCategory) {
            await releaseDeletionLock(id);
            return error(res, 409, 'Category could not be deleted because its state changed');
        }
        deletionLockAcquired = false;
        await cleanupCategoryImage(deletedCategory.image, deletedCategory.imagePublicId);
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'category_deleted',
            targetModel: 'Category',
            targetId: deletedCategory._id,
            summary: `حذف تصنيف "${deletedCategory.title}"`,
        });

        return success(res, 200, {
            message: 'تم حذف التصنيف.',
        });
    } catch (err) {
        if (deletionLockAcquired) {
            try {
                await releaseDeletionLock(req.params.id);
            } catch (releaseError) {
                releaseError.cause = err;
                return next(releaseError);
            }
        }
        return next(err);
    }
}

module.exports = {
    getAllCategories,
    getCategoryBySlug,
    createCategory,
    updateCategory,
    deleteCategoryVariantAttribute,
    deleteCategory,
};
