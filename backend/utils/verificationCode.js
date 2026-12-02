const {
    createCipheriv,
    createDecipheriv,
    createHmac,
    randomBytes,
    randomInt,
    timingSafeEqual,
} = require("crypto");
const { JWT_SECRET } = require("./token");

const HASH_KEY = createHmac("sha256", JWT_SECRET)
    .update("delivery-verification-hash-v1")
    .digest();
const ENCRYPTION_KEY = createHmac("sha256", JWT_SECRET)
    .update("delivery-verification-encryption-v1")
    .digest();

function generateVerificationCode() {
    return randomInt(100000, 1000000).toString();
}

function hashVerificationCode(code, context) {
    return createHmac("sha256", HASH_KEY)
        .update(context)
        .update("\0")
        .update(code)
        .digest("hex");
}

function encryptVerificationCode(code, context) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    cipher.setAAD(Buffer.from(context));
    const encryptedCode = Buffer.concat([
        cipher.update(code, "utf8"),
        cipher.final(),
    ]);

    return {
        encryptedCode: encryptedCode.toString("hex"),
        encryptionIv: iv.toString("hex"),
        encryptionTag: cipher.getAuthTag().toString("hex"),
    };
}

function protectVerificationCode(code, context) {
    return {
        codeHash: hashVerificationCode(code, context),
        ...encryptVerificationCode(code, context),
    };
}

function verifyVerificationCode(code, { codeHash }, context) {
    if (
        typeof code !== "string" ||
        !/^\d{6}$/.test(code) ||
        typeof codeHash !== "string" ||
        !/^[a-f\d]{64}$/i.test(codeHash)
    ) {
        return false;
    }

    const expectedHash = Buffer.from(codeHash, "hex");
    const submittedHash = Buffer.from(
        hashVerificationCode(code, context),
        "hex"
    );
    return timingSafeEqual(expectedHash, submittedHash);
}

function decryptVerificationCode(
    { encryptedCode, encryptionIv, encryptionTag },
    context
) {
    const decipher = createDecipheriv(
        "aes-256-gcm",
        ENCRYPTION_KEY,
        Buffer.from(encryptionIv, "hex")
    );
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(Buffer.from(encryptionTag, "hex"));
    return Buffer.concat([
        decipher.update(Buffer.from(encryptedCode, "hex")),
        decipher.final(),
    ]).toString("utf8");
}

module.exports = {
    generateVerificationCode,
    protectVerificationCode,
    verifyVerificationCode,
    decryptVerificationCode,
};
