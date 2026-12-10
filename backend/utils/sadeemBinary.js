const mongoose = require("mongoose");

const SADEEM_BIN_MIME = "application/x-sadeem-bin";
const MAGIC_BYTE = 0x53; // 'S'
const PROTOCOL_VERSION = 0x01;

const MESSAGE_TYPE = Object.freeze({
    COMPLETE_TASK: 0x01,
    CANCEL_UNAVAILABLE: 0x02,
});

const COMPLETE_FLAGS = Object.freeze({
    HAS_ITEMS: 0x01,
    HAS_VERIFICATION_CODE: 0x02,
    HAS_ORDER_GROUP_ID: 0x04,
});

function bytesToObjectIdHex(buffer, offset) {
    return buffer.subarray(offset, offset + 12).toString("hex");
}

function objectIdHexToBytes(hex) {
    if (typeof hex !== "string" || !mongoose.Types.ObjectId.isValid(hex)) {
        throw new Error(`Invalid ObjectId: ${hex}`);
    }
    return Buffer.from(hex, "hex");
}

/**
 * Decodes a compact Sadeem binary payload (`application/x-sadeem-bin`)
 * into a standard JavaScript object compatible with express-validator schemas.
 */
function decodeSadeemBinaryPayload(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
        throw new Error("Invalid binary payload header");
    }

    if (buffer[0] !== MAGIC_BYTE || buffer[1] !== PROTOCOL_VERSION) {
        throw new Error("Unsupported binary protocol magic or version");
    }

    const messageType = buffer[2];

    if (messageType === MESSAGE_TYPE.COMPLETE_TASK) {
        const flags = buffer[3];
        let offset = 4;
        const result = {};

        if (flags & COMPLETE_FLAGS.HAS_ORDER_GROUP_ID) {
            if (buffer.length < offset + 12) {
                throw new Error("Truncated orderGroupId in binary payload");
            }
            result.orderGroupId = bytesToObjectIdHex(buffer, offset);
            offset += 12;
        }

        if (flags & COMPLETE_FLAGS.HAS_VERIFICATION_CODE) {
            if (buffer.length < offset + 4) {
                throw new Error("Truncated verificationCode in binary payload");
            }
            const numericCode = buffer.readUInt32BE(offset);
            if (numericCode > 999999) {
                throw new Error("Invalid verificationCode range in binary payload");
            }
            result.verificationCode = String(numericCode).padStart(6, "0");
            offset += 4;
        }

        if (flags & COMPLETE_FLAGS.HAS_ITEMS) {
            if (buffer.length < offset + 1) {
                throw new Error("Truncated items count in binary payload");
            }
            const itemCount = buffer[offset];
            offset += 1;
            const expectedBytes = itemCount * 13;
            if (buffer.length < offset + expectedBytes) {
                throw new Error("Truncated items array in binary payload");
            }
            const items = [];
            for (let i = 0; i < itemCount; i += 1) {
                const orderId = bytesToObjectIdHex(buffer, offset);
                const outcomeByte = buffer[offset + 12];
                if (outcomeByte !== 0x00 && outcomeByte !== 0x01) {
                    throw new Error("Invalid item outcome byte in binary payload");
                }
                items.push({
                    orderId,
                    outcome: outcomeByte === 0x01 ? "succeeded" : "failed",
                });
                offset += 13;
            }
            result.items = items;
        }

        if (offset !== buffer.length) {
            throw new Error("Unexpected trailing bytes in binary payload");
        }

        return result;
    }

    if (messageType === MESSAGE_TYPE.CANCEL_UNAVAILABLE) {
        if (buffer.length < 5) {
            throw new Error("Truncated cancel-unavailable header");
        }
        const reasonLen = buffer.readUInt16BE(3);
        if (buffer.length !== 5 + reasonLen) {
            throw new Error("Invalid cancel-unavailable reason length");
        }
        const cancellationReason = buffer.subarray(5, 5 + reasonLen).toString("utf8");
        return { cancellationReason };
    }

    throw new Error(`Unsupported binary message type: ${messageType}`);
}

/**
 * Encodes a complete or cancel-unavailable payload into Sadeem binary format.
 * Useful for backend tests and round-trip verification.
 */
function encodeSadeemBinaryPayload(messageType, payload) {
    if (messageType === MESSAGE_TYPE.COMPLETE_TASK) {
        const chunks = [];
        let flags = 0;

        if (payload.orderGroupId !== undefined) {
            flags |= COMPLETE_FLAGS.HAS_ORDER_GROUP_ID;
            chunks.push(objectIdHexToBytes(payload.orderGroupId));
        }

        if (payload.verificationCode !== undefined) {
            if (!/^\d{6}$/.test(String(payload.verificationCode))) {
                throw new Error("verificationCode must be 6 digits");
            }
            flags |= COMPLETE_FLAGS.HAS_VERIFICATION_CODE;
            const codeBuf = Buffer.allocUnsafe(4);
            codeBuf.writeUInt32BE(Number(payload.verificationCode), 0);
            chunks.push(codeBuf);
        }

        if (Array.isArray(payload.items)) {
            if (payload.items.length > 255) {
                throw new Error("Too many items for binary encoding");
            }
            flags |= COMPLETE_FLAGS.HAS_ITEMS;
            chunks.push(Buffer.from([payload.items.length]));
            for (const item of payload.items) {
                chunks.push(objectIdHexToBytes(item.orderId));
                chunks.push(
                    Buffer.from([item.outcome === "succeeded" ? 0x01 : 0x00])
                );
            }
        }

        const header = Buffer.from([MAGIC_BYTE, PROTOCOL_VERSION, messageType, flags]);
        return Buffer.concat([header, ...chunks]);
    }

    if (messageType === MESSAGE_TYPE.CANCEL_UNAVAILABLE) {
        const reasonBuf = Buffer.from(String(payload.cancellationReason || ""), "utf8");
        const header = Buffer.allocUnsafe(5);
        header[0] = MAGIC_BYTE;
        header[1] = PROTOCOL_VERSION;
        header[2] = messageType;
        header.writeUInt16BE(reasonBuf.length, 3);
        return Buffer.concat([header, reasonBuf]);
    }

    throw new Error(`Unsupported binary message type: ${messageType}`);
}

module.exports = {
    SADEEM_BIN_MIME,
    MESSAGE_TYPE,
    decodeSadeemBinaryPayload,
    encodeSadeemBinaryPayload,
};
