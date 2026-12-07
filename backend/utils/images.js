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
    validateNewProductImages
}