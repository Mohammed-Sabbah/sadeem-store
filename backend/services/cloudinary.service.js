const Product = require("../models/Product")
const Variant = require("../models/Variant")
const cloudinary = require('../config/cloudinary');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Order = require('../models/order.model');
const Transaction = require('../models/Transaction.model');

const getPublicId = (imageUrl) => {
    try {
        const url = new URL(imageUrl);
        const cloudName = cloudinary.config().cloud_name;
        if (url.hostname !== 'res.cloudinary.com' || !cloudName) {
            return null;
        }

        const pathPrefix = `/${cloudName}/image/upload/`;
        if (!url.pathname.startsWith(pathPrefix)) {
            return null;
        }

        const path = decodeURIComponent(url.pathname.slice(pathPrefix.length));
        const pathSegments = path.split('/');
        const versionIndex = pathSegments.findIndex((segment) => /^v\d+$/.test(segment));
        const publicIdWithVersion = versionIndex === -1
            ? path
            : pathSegments.slice(versionIndex + 1).join('/');
        const publicId = publicIdWithVersion.replace(/\.[^/.]+$/, '');
        return publicId || null;
    } catch (err) {
        if (err instanceof TypeError || err instanceof URIError) {
            return null;
        }
        throw err;
    }
}

const deleteImage = async (publicId) => {
    const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    if (result.result !== 'ok' && result.result !== 'not found') {
        throw new Error(`Cloudinary failed to delete image ${publicId}: ${result.result}`);
    }
    return result;
}

// Only category uploads made by this server carry a trusted public ID.
async function cleanupCategoryImage(imageUrl, publicId) {
    if (!publicId || !/^categories\/[\w-]+$/.test(publicId)) return;
    try {
        if (getPublicId(imageUrl) !== publicId) return;
        // Match the asset even if a saved URL has a different transformation or extension.
        const asset = new RegExp('/' + publicId + '(?:\\.[a-zA-Z0-9]+)?(?:[?#]|$)');
        const references = await Promise.all([
            Category.exists({ $or: [{ imagePublicId: publicId }, { image: asset }] }),
            Product.exists({ images: asset }),
            Variant.exists({ image: asset }),
            Store.exists({ logo: asset }),
            Order.exists({ 'items.image': asset }),
            Transaction.exists({ proofImage: asset }),
        ]);
        if (!references.some(Boolean)) await deleteImage(publicId);
    } catch (err) {
        console.error('Category image cleanup failed:', publicId, err.message);
    }
}

const deleteImages = async (imageUrls) => {
    const urls = [...new Set(imageUrls.filter((url) => typeof url === 'string' && url))];

    if (!urls.length) {
        return;
    }

    for (const imageUrl of urls) {
        const publicId = getPublicId(imageUrl);

        if (!publicId) {
            continue;
        }

        const [productReference, variantReference] = await Promise.all([
            Product.exists({ images: imageUrl, isDeleted: false }),
            Variant.exists({ image: imageUrl, isDeleted: false }),
        ]);
        if (productReference || variantReference) {
            continue;
        }

        await deleteImage(publicId);
    }
}

const deleteProductWithVariantsImages = async (product, variants) => {
    const productImages = product?.images || [];
    const productVariants = variants || await Variant.find({
        productId: product._id,
        isDeleted: false,
    }).select('image').lean();
    const imageUrls = [...productImages, ...productVariants.map((variant) => variant.image)];
    await deleteImages(imageUrls);
}

module.exports = {
    cleanupCategoryImage,
    deleteProductWithVariantsImages,
    deleteImages,
}
