const test = require('node:test');
const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const sharp = require('sharp');
const cloudinary = require('../config/cloudinary');
const uploadImages = require('../middleware/uploadToCloudinary');

function mockUploads(t, failAt) {
    const buffers = [];
    t.mock.method(cloudinary.uploader, 'upload_stream', ({ folder }, done) => {
        const chunks = [];
        return new Writable({
            write(chunk, encoding, next) {
                chunks.push(chunk);
                next();
            },
            final(next) {
                const index = buffers.push(Buffer.concat(chunks));
                if (index === failAt) done(new Error('upload failed'));
                else done(null, { public_id: folder + index, secure_url: 'https://example.org/' + index });
                next();
            },
        });
    });
    return buffers;
}

async function upload(folder, ...buffers) {
    const req = { body: {}, files: buffers.map(buffer => ({ buffer, size: buffer.length })) };
    await new Promise((resolve, reject) => {
        uploadImages(folder)(req, {}, err => err ? reject(err) : resolve());
    });
    return req;
}

const photo = () => sharp({
    create: { width: 2400, height: 1200, channels: 4, background: '#abcd' },
}).png().toBuffer();

test('gallery, variant, category and logo uploads preserve transparency and proportions', async t => {
    const buffers = mockUploads(t);
    const original = await photo();
    for (const [folder, width] of [['products', 1600], ['variants', 1600], ['store-logos', 512], ['categories', 512]]) {
        await upload(folder, original);
        const metadata = await sharp(buffers.at(-1)).metadata();
        assert.equal(metadata.format, 'webp');
        assert.equal(metadata.width, width);
        assert.equal(metadata.height, width / 2);
        assert.equal(metadata.hasAlpha, true);
    }
});

test('applies orientation without upscaling, passes through optimized WebP and deposit proofs', async t => {
    const buffers = mockUploads(t);
    const jpeg = await sharp(await photo()).resize(200).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const webp = await sharp(jpeg).webp().toBuffer();
    const req = await upload('products', jpeg, webp);
    const result = await sharp(buffers[0]).metadata();
    assert.deepEqual([result.width, result.height, result.orientation], [100, 200, undefined]);
    assert.deepEqual(buffers[1], webp);
    assert.deepEqual(req.uploadedImageIds, ['products1', 'products2']);
    await upload('proofImages', jpeg);
    assert.deepEqual(buffers[2], jpeg);
});

test('validates all files before upload and cleans up a failed batch', async t => {
    const buffers = mockUploads(t, 2);
    const destroy = t.mock.method(cloudinary.uploader, 'destroy', async () => ({}));
    const png = await photo();
    await assert.rejects(upload('products', png, Buffer.from('invalid')), { statusCode: 400 });
    assert.equal(buffers.length, 0);
    await assert.rejects(upload('products', png, png), /upload failed/);
    assert.equal(destroy.mock.callCount(), 1);
    assert.equal(destroy.mock.calls[0].arguments[0], 'products1');
});
