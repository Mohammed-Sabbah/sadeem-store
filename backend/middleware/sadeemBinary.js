const express = require("express");
const {
    SADEEM_BIN_MIME,
    decodeSadeemBinaryPayload,
} = require("../utils/sadeemBinary");

const parseRawBinary = express.raw({
    type: SADEEM_BIN_MIME,
    limit: "64kb",
});

/**
 * Decodes `application/x-sadeem-bin` requests into `req.body`
 * so existing express-validator schemas and controllers work unchanged.
 */
function sadeemBinaryBody(req, res, next) {
    if (!req.is(SADEEM_BIN_MIME)) {
        return next();
    }

    return parseRawBinary(req, res, (err) => {
        if (err) {
            return res.status(400).json({
                status: "fail",
                message: "Invalid binary request payload",
            });
        }

        try {
            req.body = decodeSadeemBinaryPayload(req.body);
            return next();
        } catch (decodeErr) {
            return res.status(400).json({
                status: "fail",
                message: decodeErr.message || "Malformed binary payload",
            });
        }
    });
}

module.exports = sadeemBinaryBody;
