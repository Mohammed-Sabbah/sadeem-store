const cloudinary = require("../config/cloudinary");
const streamifier = require("streamifier");
const sharp = require("sharp");

const SUPPORTED_FORMATS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const uploadBuffer = (file, folder) => {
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

        streamifier.createReadStream(file.buffer).pipe(stream);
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

            for (const file of files) {
                if (file.size > MAX_IMAGE_SIZE) {
                    const err = new Error("Image size must not exceed 10 MB");
                    err.statusCode = 400;
                    throw err;
                }
                let metadata;
                try {
                    metadata = await sharp(file.buffer).metadata();
                } catch {
                    const err = new Error("Invalid or corrupted image file");
                    err.statusCode = 400;
                    throw err;
                }
                if (!metadata.format || !SUPPORTED_FORMATS.has(metadata.format)) {
                    const err = new Error("Unsupported image format");
                    err.statusCode = 400;
                    throw err;
                }
            }

            const uploads = [];
            try {
                for (const file of files) {
                    uploads.push(await uploadBuffer(file, folder));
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