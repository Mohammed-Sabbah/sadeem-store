const multer = require("multer");
const path = require("path");

const storage = multer.memoryStorage();
const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const allowedMimeTypes = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const fileFilter = (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const isImage = allowedMimeTypes.has((file.mimetype || "").toLowerCase());
    const isImageWithMissingMimeType =
        file.mimetype === "application/octet-stream" && imageExtensions.has(extension);

    if (isImage || isImageWithMissingMimeType) {
        cb(null, true);
    } else {
        const err = new Error(`Only JPG, PNG, or WEBP image files are allowed. Received ${file.mimetype} for ${file.originalname}.`);
        err.statusCode = 400;
        cb(err);
    }
};

module.exports = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 8,
    },
    fileFilter,
});