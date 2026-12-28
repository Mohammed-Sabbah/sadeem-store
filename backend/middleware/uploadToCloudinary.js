const cloudinary = require("../config/cloudinary");
const streamifier = require("streamifier");
const sharp = require("sharp");
const createError = require("../utils/error");

const SUPPORTED_FORMATS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const WEBP_PASSTHROUGH_SIZE = 512 * 1024;
const productImage = { size: 1600, quality: 82 };
const imageOptions = {
    products: productImage,
    variants: productImage,
    returns: productImage,
    "store-logos": { size: 512, quality: 85 },
    categories: { size: 512, quality: 85 },
};

const prepareImage = async (buffer, options) => {
    const image = sharp(buffer);
    const metadata = await image.metadata();
    if (!SUPPORTED_FORMATS.has(metadata.format)) {
        throw createError("Unsupported image format", 400);
    }
    if (!options) return buffer;

    const { size, quality } = options;
    const fits = metadata.format === "webp" && metadata.width <= size && metadata.height <= size &&
        !metadata.exif && !metadata.xmp && !metadata.iptc;
    if (fits && buffer.length <= WEBP_PASSTHROUGH_SIZE) return buffer;

    const optimized = await image
        .rotate()
        .resize(size, size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
    return fits && buffer.length <= optimized.length ? buffer : optimized;
};

const uploadBuffer = (buffer, folder) => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder,
            },
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        );

        streamifier.createReadStream(buffer).pipe(stream);
    });
};

const uploadImages = (folder) => {
    return async (req, res, next) => {
        try {
            let files = [];
            if (Array.isArray(req.files)) {
                files = req.files;
            } else if (req.files && typeof req.files === "object") {
                files = Object.values(req.files).flat();
            } else if (req.file) {
                files = [req.file];
            }

            if (!files?.length) {
                return next();
            }

            const buffers = [];
            for (const file of files) {
                if (file.size > MAX_IMAGE_SIZE) {
                    throw createError("Image size must not exceed 10 MB", 400);
                }
                try {
                    buffers.push(await prepareImage(file.buffer, imageOptions[folder]));
                } catch (err) {
                    if (err.statusCode === 400) throw err;
                    throw createError("Invalid or corrupted image file", 400);
                }
            }

            const uploads = [];
            try {
                for (const buffer of buffers) {
                    uploads.push(await uploadBuffer(buffer, folder));
                }
            } catch (error) {
                await Promise.allSettled(
                    uploads.map((upload) => cloudinary.uploader.destroy(upload.public_id, { resource_type: 'image' }))
                );
                throw error;
            }
            const urls = uploads.map((image) => image.secure_url);
            const publicIds = uploads.map((image) => image.public_id);
            req.uploadedImages = urls;
            req.uploadedImageIds = publicIds;
            req.body.uploadedImages = urls;

            next();
        } catch (error) {
            next(error);
        }
    };
};

module.exports = uploadImages;
