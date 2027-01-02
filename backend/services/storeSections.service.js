const { Types } = require('mongoose');
const Store = require('../models/Store');
const Product = require('../models/Product');
const { STATUS, APPROVE_STATUS } = require('../constants/enums');
const { withMongoTransaction } = require('../config/db');
const error = require('../utils/error');

const MAX_SECTIONS = 50;
const MAX_PRODUCTS = 100;
const isId = (value) => typeof value === 'string' && /^[\da-f]{24}$/i.test(value);

function storeFilter(storeId) {
    return { _id: storeId, isDeleted: false, status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED };
}

async function readSections(storeId, session) {
    const store = await Store.findOne(storeFilter(storeId))
        .select('sections +sectionsRevision')
        .session(session || null)
        .lean();
    if (!store) throw error('المتجر غير متاح.', 404);
    return { sections: store.sections || [], revision: store.sectionsRevision ?? 0 };
}

async function countSectionProducts(storeId) {
    const rows = await Product.aggregate([
        { $match: { storeId: new Types.ObjectId(storeId), isDeleted: false } },
        { $group: { _id: '$sectionId', count: { $sum: 1 } } },
    ]);
    return { counts: Object.fromEntries(rows.map(row => [String(row._id), row.count])) };
}

function validateSectionDraft(current, draft) {
    if (!Array.isArray(draft) || draft.length > MAX_SECTIONS) {
        throw error('أضف ٥٠ قسمًا كحد أقصى.', 400);
    }
    const ids = new Set(current.map(section => String(section._id)));
    const names = new Set();
    return draft.map(entry => {
        if (!entry || Object.keys(entry).some(key => key !== '_id' && key !== 'name')) {
            throw error('بيانات القسم غير صالحة.', 400);
        }
        const name = typeof entry.name === 'string' ? entry.name.trim() : '';
        if (!name || name.length > 80) throw error('أدخل اسم قسم من ١ إلى ٨٠ حرفًا.', 400);
        if (names.has(name.toLowerCase())) throw error('اسم القسم موجود بالفعل.', 400);
        names.add(name.toLowerCase());
        if (entry._id === undefined) return { _id: new Types.ObjectId(), name };
        if (!isId(entry._id) || !ids.delete(entry._id.toLowerCase())) {
            throw error('القسم غير موجود في هذا المتجر أو مكرر.', 400);
        }
        return { _id: entry._id.toLowerCase(), name };
    });
}

const changed = () => error('تغيّرت أقسام المتجر. أعد تحميلها ثم حاول مجددًا.', 409);

async function replaceSections(storeId, { sections: draft, revision }) {
    if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER) {
        throw error('نسخة أقسام المتجر غير صالحة.', 400);
    }
    const current = await readSections(storeId);
    if (current.revision !== revision) throw changed();
    const sections = validateSectionDraft(current.sections, draft);
    const filter = storeFilter(storeId);
    if (revision === 0) filter.$or = [{ sectionsRevision: 0 }, { sectionsRevision: { $exists: false } }];
    else filter.sectionsRevision = revision;
    const result = await Store.updateOne(filter, { $set: { sections, sectionsRevision: revision + 1 } }, { runValidators: true });
    if (result.matchedCount !== 1) throw changed();
    return { sections, revision: revision + 1 };
}

async function requireStoreSection(storeId, sectionId, session, adminStore) {
    if (sectionId === undefined || sectionId === null) return;
    if (!isId(sectionId)) throw error('معرّف القسم غير صالح.', 400);
    const current = adminStore || await readSections(storeId, session);
    if (!current.sections.some(section => String(section._id) === sectionId.toLowerCase())) {
        throw error('القسم غير موجود في هذا المتجر.', 400);
    }
}

async function moveProducts(storeId, { productIds, sectionId }) {
    if (!Array.isArray(productIds) || !productIds.length || productIds.length > MAX_PRODUCTS ||
        !productIds.every(isId) || new Set(productIds.map(id => id.toLowerCase())).size !== productIds.length ||
        sectionId === undefined) {
        throw error('حدد من ١ إلى ١٠٠ منتج مختلف وقسمًا صالحًا.', 400);
    }
    const filter = { _id: { $in: productIds }, storeId, isDeleted: false };
    return withMongoTransaction(async (session) => {
        await requireStoreSection(storeId, sectionId, session);
        if (await Product.countDocuments(filter).session(session) !== productIds.length) {
            throw error('بعض المنتجات غير موجودة في هذا المتجر.', 404);
        }
        const result = await Product.updateMany(filter, { $set: { sectionId } }, { session });
        if (result.matchedCount !== productIds.length) {
            throw error('تغيّرت قائمة المنتجات. أعد المحاولة.', 409);
        }
        return { count: result.matchedCount };
    });
}

module.exports = { readSections, replaceSections, requireStoreSection, moveProducts, countSectionProducts };
