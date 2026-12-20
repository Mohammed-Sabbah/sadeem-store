// Pause catalog writes for linking and rollback. Initialization only inserts a unique slug.
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: equal } = require('node:util');
const { BSON } = require('mongoose').mongo;
const { localClient } = require('./migrateCategories');
const { STORE_TYPE, RESTAURANT_FOOD_SLUG } = require('../constants/enums');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Store = require('../models/Store');
const Variant = require('../models/Variant');
const { prepareProductVariants } = require('../utils/variant');

const title = 'وجبات المطاعم';
const scratch = path.resolve(__dirname, '../../.scratch');

function newCategory() {
    const now = new Date();
    return new Category({
        title, slug: RESTAURANT_FOOD_SLUG, createdAt: now, updatedAt: now,
        variantAttributes: [
            { name: 'الحجم', key: 'size', type: 'string', values: ['صغير', 'وسط', 'كبير', 'عائلي'] },
            { name: 'النكهة', key: 'flavor', type: 'string', values: [] },
            { name: 'عدد القطع', key: 'piece_count', type: 'number', values: ['2', '3', '4', '6', '8', '12'] },
            { name: 'الوزن', key: 'weight', type: 'string', values: ['ربع كيلو', 'نصف كيلو', 'كيلو'] },
        ],
    });
}

function classify(product, variants, category) {
    if (product.isDeleted) return 'deleted';
    if (product.categoryId != null && !equal(product.categoryId, category._id)) return 'otherCategory';
    const rows = variants.filter(v => !v.isDeleted);
    if (!rows.length || rows.some(v => !Number.isFinite(v.price) || v.price <= 0 ||
        typeof v.image !== 'string' || !v.image.trim())) return 'invalidVariants';
    // Validate the complete combination set via the same rules as product creation.
    // Keep the original variant documents untouched.
    const { err } = prepareProductVariants(rows.map((row, imageIndex) => ({ ...row, imageIndex })),
        category, false, rows.map(row => row.image), { storeType: STORE_TYPE.RESTAURANT });
    if (err) return 'incompatible';
    return product.categoryId == null ? 'link' : 'linked';
}

function parseArgs(args, database) {
    if (!args.length || equal(args, ['--dry-run'])) return { mode: 'dry-run' };
    if (equal(args, ['--apply', database, '--writes-paused'])) return { mode: 'apply' };
    if (equal(args, ['--init-only', database])) return { mode: 'init-only' };
    if (args[2] && equal(args, ['--rollback', database, args[2], '--writes-paused'])) {
        return { mode: 'rollback', snapshot: args[2] };
    }
    throw new Error('Use --dry-run, --init-only <database>, --apply <database> --writes-paused or --rollback <database> <snapshot> --writes-paused');
}

function saveSnapshot(data) {
    const bytes = BSON.serialize(data);
    fs.mkdirSync(scratch, { recursive: true });
    const file = path.join(fs.mkdtempSync(path.join(scratch, 'restaurant-food-')), 'migration.bson');
    fs.writeFileSync(file, bytes, { flag: 'wx', mode: 0o600, flush: true });
    if (!fs.readFileSync(file).equals(bytes)) throw new Error('Snapshot verification failed');
    return file;
}

function checkSnapshot(snapshot, database, category) {
    if (snapshot.version !== 1 || snapshot.database !== database ||
        typeof snapshot.created !== 'boolean' || !Array.isArray(snapshot.rows) ||
        !category || category.slug !== RESTAURANT_FOOD_SLUG || !equal(snapshot.category, category)) {
        throw new Error('Snapshot does not match the database or category');
    }
}

async function migrate(client, db, options) {
    const categories = db.collection(Category.collection.name);
    const stores = db.collection(Store.collection.name);
    const products = db.collection(Product.collection.name);
    const variants = db.collection(Variant.collection.name);
    const database = db.databaseName;
    const session = client.startSession();
    const readVariants = productId => variants.find({ productId }, { session }).sort({ _id: 1 }).toArray();
    async function rollback(category) {
        const data = BSON.deserialize(fs.readFileSync(options.snapshot));
        checkSnapshot(data, database, category);
        for (const { product, previousVariants } of data.rows) {
            if (!(product._id instanceof BSON.ObjectId) || product.categoryId != null) throw new Error('Invalid product snapshot');
            const current = await products.findOne({ _id: product._id }, { session });
            if (!equal(current, { ...product, categoryId: category._id }) ||
                !equal(await readVariants(product._id), previousVariants)) {
                throw new Error('Product or variants changed since migration: ' + product._id);
            }
            const update = Object.hasOwn(product, 'categoryId') ? { $set: { categoryId: null } } : { $unset: { categoryId: '' } };
            const result = await products.updateOne({ _id: product._id, categoryId: category._id }, update, { session });
            if (result.modifiedCount !== 1) throw new Error('Product changed');
        }
        if (data.created) {
            const ref = { categoryId: { $in: [category._id, String(category._id)] } };
            if (await products.findOne(ref, { session }) || await stores.findOne(ref, { session })) {
                throw new Error('Category is still referenced');
            }
            const result = await categories.deleteOne({ _id: category._id, slug: category.slug }, { session });
            if (result.deletedCount !== 1) throw new Error('Category changed');
        }
        return { database, restored: data.rows.length, removedCategory: data.created };
    }

    async function run() {
        if (!RESTAURANT_FOOD_SLUG) throw new Error('Missing restaurant category slug');
        const existing = await categories.findOne({ slug: RESTAURANT_FOOD_SLUG }, { session });
        if (options.mode === 'rollback') return rollback(existing);
        const draft = newCategory();
        await draft.validate();
        const category = existing || draft.toObject();
        const report = { database, createCategory: !existing, link: [], linked: [], deleted: [], conflicts: [] };
        if (!category.isActive || category.isDeleting || category.assignmentCount ||
            (!existing && await categories.findOne({ title }, { session }))) {
            report.conflicts.push('Conflicting, inactive or busy restaurant category');
            return report;
        }
        if (options.mode === 'init-only') {
            if (!existing) {
                report.snapshot = saveSnapshot({ version: 1, database, category, created: true, rows: [] });
                await categories.insertOne(category, { session });
            }
            return report;
        }
        const ids = await stores.distinct('_id', { storeType: STORE_TYPE.RESTAURANT }, { session });
        const refs = { categoryId: { $in: [category._id, String(category._id)] } };
        if (await stores.findOne(refs, { session }) || await products.findOne({ ...refs, storeId: { $nin: ids } }, { session })) {
            report.conflicts.push('Restaurant category used by a store or unrelated product');
        }
        const rows = [];
        for await (const product of products.find({ storeId: { $in: ids } }, { session })) {
            const previousVariants = product.isDeleted ? [] : await readVariants(product._id);
            const state = classify(product, previousVariants, category);
            if (state === 'link') rows.push({ product, previousVariants });
            if (['link', 'linked', 'deleted'].includes(state)) report[state].push(product._id);
            else report.conflicts.push({ productId: product._id, reason: state });
        }
        if (options.mode !== 'apply' || report.conflicts.length || (existing && !rows.length)) return report;
        report.snapshot = saveSnapshot({ version: 1, database, category, created: !existing, rows });
        if (!existing) await categories.insertOne(category, { session });
        for (const { product } of rows) {
            const result = await products.updateOne(
                { _id: product._id, storeId: product.storeId, categoryId: null, isDeleted: { $ne: true } },
                { $set: { categoryId: category._id } }, { session }
            );
            if (result.modifiedCount !== 1) throw new Error('Product changed: ' + product._id);
        }
        return report;
    }
    try {
        return options.mode === 'dry-run' ? await run() : await session.withTransaction(run, {
            readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' },
        });
    } finally {
        await session.endSession();
    }
}

async function main(args) {
    const client = localClient();
    try {
        const db = client.db();
        const options = parseArgs(args, db.databaseName);
        const report = await migrate(client, db, options);
        console.log(JSON.stringify({ mode: options.mode, ...report }, null, 2));
        if (report.conflicts?.length) process.exitCode = 2;
    } finally {
        await client.close();
    }
}

module.exports = { newCategory, classify, parseArgs, checkSnapshot, migrate };
if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.name, error.code || '', error.name === 'Error' ? error.message : 'Migration failed');
    process.exitCode = 1;
});
