const createError = require('./error');

const hasImageMapping = (variants) => variants.some(({ imageRef, uploadIndex }) =>
    imageRef !== undefined || uploadIndex !== undefined
);

function resolveVariantImages(variants, uploads = [], productImages, existingVariants) {
    // Older clients send files in row order without explicit indexes.
    if (!hasImageMapping(variants)) {
        let index = 0;
        return variants.map(({ image }) => image === undefined ? uploads[index++] : undefined);
    }

    const allowedImages = new Set([...productImages, ...existingVariants.map((variant) => variant.image)]);
    return variants.map(({ imageRef, uploadIndex }) => {
        if (imageRef !== undefined) {
            if (!allowedImages.has(imageRef)) {
                throw createError('اختر صورة من صور هذا المنتج أو خياراته.', 400);
            }
            return imageRef;
        }
        if (uploadIndex !== undefined) {
            if (!uploads[uploadIndex]) throw createError('تعذر العثور على الصورة المرفوعة.', 400);
            return uploads[uploadIndex];
        }
    });
}

const validateNewProductImages = (product, updates) => {
    const previousImages = Array.isArray(product.images)
        ? product.images
        : [];

    const containsImageFields =
        updates?.existingImages !== undefined ||
        updates?.images !== undefined ||
        Array.isArray(updates?.uploadedImages);

    if (!containsImageFields) {
        return {
            totalImages: previousImages,
            deletedImages: [],
        };
    }

    const existingImages = Array.isArray(updates.existingImages)
        ? updates.existingImages
        : previousImages;
    if (existingImages.some((image) => !previousImages.includes(image))) {
        return false;
    }

    const uploadedImageUrls = Array.isArray(updates.uploadedImages)
        ? updates.uploadedImages
        : [];
    const totalImages = [...existingImages, ...uploadedImageUrls];
    if (totalImages.length < 1 || totalImages.length > 5) {
        return false;
    }
    if (new Set(totalImages).size !== totalImages.length) {
        return false;
    }

    return {
        totalImages,
        deletedImages: previousImages.filter((image) => !totalImages.includes(image)),
    };
}

module.exports = {
    hasImageMapping,
    resolveVariantImages,
    validateNewProductImages
}
