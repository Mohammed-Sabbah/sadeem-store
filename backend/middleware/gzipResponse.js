const zlib = require("zlib");

const MIN_COMPRESS_BYTES = 512;

/**
 * Compresses JSON responses with gzip when accepted by the client
 * and payload size exceeds MIN_COMPRESS_BYTES (helps 2G/3G bandwidth).
 */
function gzipJsonResponse(req, res, next) {
    const acceptEncoding = String(req.headers["accept-encoding"] || "");
    if (!acceptEncoding.includes("gzip")) {
        return next();
    }

    const originalJson = res.json.bind(res);

    res.json = (body) => {
        if (res.headersSent || req.method === "HEAD") {
            return originalJson(body);
        }

        const serialized = JSON.stringify(body);
        if (!serialized || Buffer.byteLength(serialized, "utf8") < MIN_COMPRESS_BYTES) {
            return originalJson(body);
        }

        const rawBuffer = Buffer.from(serialized, "utf8");
        zlib.gzip(rawBuffer, { level: zlib.constants.Z_BEST_SPEED }, (err, compressed) => {
            if (err || !compressed || compressed.length >= rawBuffer.length) {
                return originalJson(body);
            }
            if (res.headersSent) return undefined;

            res.setHeader("Content-Encoding", "gzip");
            res.setHeader("Vary", "Accept-Encoding");
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Content-Length", compressed.length);
            return res.end(compressed);
        });

        return res;
    };

    return next();
}

module.exports = gzipJsonResponse;
