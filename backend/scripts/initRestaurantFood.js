// Manual rollout only. No environment file fallback, startup hook or product writes.
const { MongoClient } = require('mongoose').mongo;
const { newCategory } = require('./migrateRestaurantFood');
const { STORE_TYPE, RESTAURANT_FOOD_SLUG } = require('../constants/enums');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');

function parseArgs(args, database) {
    const [flag, name, mode, confirmation] = args;
    if (flag !== '--db' || !name || name !== database ||
        ['admin', 'local', 'config', 'test'].includes(name)) {
        throw new Error('Check --db and the database in RESTAURANT_FOOD_URI');
    }
    if (args.length === 2 || (args.length === 3 && mode === '--dry-run')) return false;
    if (args.length === 4 && mode === '--apply' && confirmation === RESTAURANT_FOOD_SLUG) return true;
    throw new Error('Expected --db <name> [--dry-run | --apply restaurant-food]');
}

async function initialize(db, apply = false) {
    const categories = db.collection(Category.collection.name);
    const stores = db.collection(Store.collection.name);
    const products = db.collection(Product.collection.name);
    const draft = newCategory();
    await draft.validate();
    const indexes = await categories.indexes();
    const conflicts = [];
    if (!indexes.some(i => i.unique && !i.partialFilterExpression &&
        Object.keys(i.key).length === 1 && i.key.slug === 1)) {
        conflicts.push('Missing unique slug index');
    }
    const existing = await categories.findOne({ slug: RESTAURANT_FOOD_SLUG });
    const category = existing || draft.toObject();
    if (existing) {
        if (!existing.isActive || existing.isDeleting || !Array.isArray(existing.variantAttributes)) {
            conflicts.push('Review existing category configuration');
        }
    } else if (await categories.findOne({ title: draft.title })) {
        conflicts.push('Reserved title already in use');
    }
    const ids = await stores.distinct('_id', { storeType: STORE_TYPE.RESTAURANT });
    const meals = { storeId: { $in: ids }, isDeleted: { $ne: true } };
    const mealCount = await products.countDocuments(meals);
    const unlinked = existing
        ? await products.countDocuments({ ...meals, categoryId: { $ne: category._id } })
        : mealCount;
    if (unlinked) conflicts.push('Unlinked meals require separate review');
    if (existing) {
        const refs = { categoryId: { $in: [category._id, String(category._id)] } };
        if (await stores.findOne(refs) || await products.findOne({ ...refs, storeId: { $nin: ids } })) {
            conflicts.push('Category referenced by a store or unrelated product');
        }
    }
    const report = {
        database: db.databaseName, slug: RESTAURANT_FOOD_SLUG,
        restaurantCount: ids.length, mealCount, unlinked, conflicts,
        attributes: category.variantAttributes?.map?.(attr => attr.key),
        action: conflicts.length ? 'blocked' : existing ? 'unchanged' : 'would-create',
    };
    if (!existing && !conflicts.length && apply === true) {
        await categories.insertOne(category, { writeConcern: { w: 'majority' } });
        report.action = 'created';
    }
    return report;
}

async function main() {
    const uri = process.env.RESTAURANT_FOOD_URI;
    if (!uri) throw new Error('Set RESTAURANT_FOOD_URI in the deployment secret environment');
    const client = new MongoClient(uri, { readPreference: 'primary', serverSelectionTimeoutMS: 10000 });
    try {
        const db = client.db();
        const apply = parseArgs(process.argv.slice(2), db.databaseName);
        const report = await initialize(db, apply);
        console.log(JSON.stringify(report, null, 2));
        if (report.conflicts.length) process.exitCode = 2;
    } finally {
        await client.close();
    }
}

module.exports = { parseArgs, initialize };
if (require.main === module) main().catch(error => {
    // MongoDB errors can include sensitive connection details.
    console.error(error.name === 'Error' ? error.message : 'Initialization failed. Check connection, permissions and indexes. Repeat the preview.');
    process.exitCode = 1;
});
