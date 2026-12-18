const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { ObjectId, BSON } = require('mongoose').mongo;
const { validateDraft, planCategories, migrate, localClient } = require('../scripts/migrateCategories');
const { normalizeAttributes } = require('../utils/variant');
const { slugify } = require('../utils/category');
const draft = require('../../scripts/categories.draft.json');

const old = [
    ['6b25505778ce2dc5549b23ee', 'الأزياء والملابس'],
    ['6b2552afa83f63de11f49ff5', 'الجمال والعناية الشخصية'],
    ['6b255238a83f63de11f49fd7', 'المنزل والأثاث'],
].map(([id, title]) => ({ _id: new ObjectId(id), title, slug: slugify(title), isActive: true }));

test('the 14 definitions and their suggested values pass API validation', async () => {
    await validateDraft();
    for (const { variantAttributes } of draft) {
        for (const { key, type, values } of variantAttributes) {
            for (const value of values) {
                const attributes = { [key]: type === 'number' ? Number(value) : value };
                assert.equal(normalizeAttributes(attributes, variantAttributes).error, null);
            }
        }
    }
});

test('only exact legacy IDs and titles are eligible for removal', () => {
    assert.equal(planCategories(old).remove.length, 3);
    assert.equal(planCategories([{ ...old[0], _id: new ObjectId() }]).remove.length, 0);
    for (const change of [{ products: 1 }, { stores: 1 }, { assignmentCount: 1 },
        { isDeleting: true }, { title: 'Edited' }, { slug: 'edited' }]) {
        const plan = planCategories([{ ...old[0], ...change }]);
        assert.equal(plan.conflicts.length, 1);
        assert.equal(plan.remove.length, 0);
    }
});

test('reruns keep existing IDs and refuse to overwrite changed definitions', () => {
    const rows = planCategories([]).add.map(row => ({ ...row, isActive: true }));
    assert.equal(planCategories(rows).keep.length, 14);
    assert.equal(planCategories(rows).add.length, 0);
    for (const change of [{ variantAttributes: [] }, { isActive: false }, { slug: 'edited' }]) {
        assert.equal(planCategories([{ ...rows[0], ...change }]).conflicts.length, 1);
    }
});

test('local replica set: dry-run, blocked references, rollback, snapshot and safe rerun', {
    skip: process.env.TEST_CATEGORY_MIGRATION !== '1',
}, async () => {
    const client = localClient();
    const name = 'test_categories_' + randomUUID().replaceAll('-', '');
    const db = client.db(name);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sadeem-test-'));
    let created = false;
    try {
        assert.notEqual(name, client.db().databaseName);
        const categories = await db.createCollection('categories');
        created = true;
        await categories.createIndex({ slug: 1 }, { unique: true });
        await categories.insertMany(old);
        const stores = await db.createCollection('stores');
        const products = await db.createCollection('products');
        const preview = await migrate(client, db);
        assert.equal(preview.add.length, 14);
        assert.equal(preview.remove.length, 3);
        assert.equal(await categories.countDocuments(), 3);
        await stores.insertOne({ categoryId: old[0]._id });
        await products.insertOne({ categoryId: old[1]._id, isDeleted: true });
        assert.equal((await migrate(client, db, dir)).conflicts.length, 2);
        assert.equal(await categories.countDocuments(), 3);
        assert.deepEqual(fs.readdirSync(dir), []);
        await stores.deleteOne({ categoryId: old[0]._id });
        await products.deleteOne({ categoryId: old[1]._id });

        await db.command({ collMod: 'categories', validator: { title: { $ne: draft[4].title } } });
        await assert.rejects(migrate(client, db, dir), { code: 121 });
        assert.equal(await categories.countDocuments(), 3);
        await db.command({ collMod: 'categories', validator: {} });
        const report = await migrate(client, db, dir);
        const bytes = fs.readFileSync(report.snapshot);
        const restored = [];
        assert.equal(BSON.deserializeStream(bytes, 0, 3, restored, 0), bytes.length);
        assert.deepEqual(restored.map(row => String(row._id)).sort(), old.map(row => String(row._id)).sort());
        const before = await categories.find().sort({ _id: 1 }).toArray();
        assert.equal(before.length, 14);
        assert.equal((await migrate(client, db, dir)).keep.length, 14);
        assert.deepEqual(await categories.find().sort({ _id: 1 }).toArray(), before);
    } finally {
        try {
            if (created && db.databaseName === name) await db.dropDatabase();
        } finally {
            await client.close();
        }
    }
});
