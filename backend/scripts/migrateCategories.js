// Manual local migration. Never imported by the API.
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { MongoClient, BSON } = require('mongoose').mongo;
const { validationResult } = require('express-validator');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Store = require('../models/Store');
const { validateCategory } = require('../schemas/categorySchema');
const { slugify } = require('../utils/category');
const draft = require('../../scripts/categories.draft.json');

// Match both ID and title. Never infer replacements from similar titles.
const legacy = new Map([
    ['6b25505778ce2dc5549b23ee', 'الأزياء والملابس'],
    ['6b2552afa83f63de11f49ff5', 'الجمال والعناية الشخصية'],
    ['6b255238a83f63de11f49fd7', 'المنزل والأثاث'],
]);

async function validateDraft() {
    const slugs = new Set();
    for (const row of draft) {
        const req = { body: structuredClone(row) };
        // Run the API's validation chains without its final HTTP responder.
        for (const rule of validateCategory().slice(0, -1)) await rule.run(req);
        if (!validationResult(req).isEmpty()) throw new Error('Invalid category: ' + row.title);
        const slug = slugify(row.title);
        if (!isDeepStrictEqual(req.body, row) || slugs.has(slug)) {
            throw new Error('Duplicate or unnormalized category: ' + row.title);
        }
        slugs.add(slug);
        await new Category({ ...row, slug }).validate();
    }
    if (slugs.size !== 14) throw new Error('Expected 14 categories');
}

function planCategories(rows) {
    const add = [], remove = [], conflicts = [], keep = [];
    for (const row of rows) {
        const title = legacy.get(String(row._id));
        if (!title) continue;
        if (title !== row.title || row.slug !== slugify(title) || row.products || row.stores ||
            row.isDeleting || (row.assignmentCount ?? 0) !== 0) {
            conflicts.push('Referenced, busy or changed: ' + title);
        } else remove.push(row);
    }
    for (const entry of draft) {
        const slug = slugify(entry.title);
        const matches = rows.filter(row => row.slug === slug || row.title === entry.title);
        const [current] = matches;
        if (!current) add.push({ ...entry, slug });
        else if (matches.length !== 1 || current.slug !== slug || current.title !== entry.title ||
            !current.isActive || current.isDeleting ||
            !isDeepStrictEqual(current.variantAttributes, entry.variantAttributes)) {
            conflicts.push('Existing category differs: ' + entry.title);
        } else keep.push(entry.title);
    }
    return { add, remove, keep, conflicts };
}

async function migrate(client, db, backupDir) {
    await validateDraft();
    const categories = db.collection(Category.collection.name);
    const session = client.startSession();
    async function inspect() {
        const docs = await categories.find({}, { session }).toArray();
        const rows = [];
        for (const doc of docs) {
            const filter = { categoryId: { $in: [doc._id, String(doc._id)] } };
            const products = await db.collection(Product.collection.name).countDocuments(filter, { session });
            const stores = await db.collection(Store.collection.name).countDocuments(filter, { session });
            rows.push({ ...doc, products, stores });
        }
        return { docs, rows, plan: planCategories(rows) };
    }

    try {
        const run = async () => {
            const { docs, rows, plan } = await inspect();
            const { add, remove, keep, conflicts } = plan;
            const report = {
                database: db.databaseName,
                existing: rows.map(({ title, products, stores }) => ({ title, products, stores })),
                add: add.map(row => row.title), remove: remove.map(row => row.title), keep, conflicts,
            };
            if (!backupDir || conflicts.length || !(add.length + remove.length)) return report;

            // Save the exact pre-change documents, including BSON types and hidden fields.
            fs.mkdirSync(backupDir, { recursive: true });
            const dir = fs.mkdtempSync(path.join(backupDir, 'categories-'));
            report.snapshot = path.join(dir, 'categories.bson');
            const bytes = Buffer.concat(docs.map(doc => BSON.serialize(doc)));
            fs.writeFileSync(report.snapshot, bytes, { flag: 'wx', mode: 0o600, flush: true });
            if (!fs.readFileSync(report.snapshot).equals(bytes)) throw new Error('Snapshot verification failed');

            const now = new Date();
            if (add.length) await categories.insertMany(add.map(entry =>
                new Category({ ...entry, createdAt: now, updatedAt: now }).toObject()), { session });
            for (const { _id } of remove) {
                const result = await categories.deleteOne({ _id }, { session });
                if (result.deletedCount !== 1) throw new Error('Legacy category changed');
            }
            const after = (await inspect()).plan;
            if (after.keep.length !== draft.length || after.remove.length || after.conflicts.length) {
                throw new Error('Unexpected category state after migration');
            }
            return report;
        };
        return backupDir ? await session.withTransaction(run, {
            readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' },
        }) : await run();
    } finally {
        await session.endSession();
    }
}

function localClient() {
    const env = require('dotenv').parse(fs.readFileSync(path.join(__dirname, '../.env')));
    const uri = env.DB_URL || env.MONGODB_URI || '';
    if (!uri.startsWith('mongodb://')) throw new Error('Expected a local MongoDB URI');
    const client = new MongoClient(uri, { directConnection: true, serverSelectionTimeoutMS: 5000 });
    if (!['localhost', '127.0.0.1', '::1'].includes(client.options.hosts[0].host)) {
        throw new Error('Local connections only');
    }
    return client;
}

async function main(args) {
    const client = localClient();
    const db = client.db();
    const apply = isDeepStrictEqual(args, ['--apply', db.databaseName, '--writes-paused']);
    if (!apply && args.length && !isDeepStrictEqual(args, ['--dry-run'])) {
        throw new Error('Use --dry-run or --apply <local database name> --writes-paused');
    }
    try {
        const report = await migrate(client, db, apply ? path.resolve(__dirname, '../../.scratch') : null);
        console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', ...report }, null, 2));
        if (report.conflicts.length) process.exitCode = 2;
    } finally {
        await client.close();
    }
}

module.exports = { validateDraft, planCategories, migrate, localClient };
if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.name, error.code || '', error.name === 'Error' ? error.message : 'Migration failed');
    process.exitCode = 1;
});
