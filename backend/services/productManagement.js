const Product = require('../models/Product');
const Store = require('../models/Store');
const { recordAuditLog } = require('./auditLog.service');
const { error, success } = require('../utils/responses');
const createError = require('../utils/error');

const conflict = 'تم تعديل هذا المنتج بواسطة مستخدم آخر، يرجى تحديث الصفحة قبل حفظ التعديلات.';
const validId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

function checkVersion(req, product) {
    if (!product || (!req.adminStore && req.query?.version === undefined)) return;
    if (req.query?.version !== (product.updatedAt?.toISOString() || 'legacy')) {
        throw createError(conflict, 409);
    }
}

// Called only after authenticate + authorize(ROLE.ADMIN). Never change req.user.
async function resolveAdminStore(req, res, next) {
    try {
        let storeId = req.params.storeId;
        if (req.params.id) {
            const product = await Product.findOne({
                _id: req.params.id,
                ...(req.body?.archived === false && req.route.path.endsWith('/archive')
                    ? { isDeleted: true, archivedAt: { $type: 'date' } } : { isDeleted: false }),
            }).select('storeId updatedAt archivedAt status');
            if (!product) return error(res, 404, 'المنتج غير موجود');
            req.adminProduct = product;
            storeId = product.storeId;
        } else if (!validId(storeId)) return error(res, 400, 'معرّف المتجر غير صالح');
        const store = await Store.findOne({ _id: storeId, isDeleted: false })
            .select('name storeType categoryId sections').lean();
        if (!store) return error(res, 404, 'المتجر غير موجود');
        req.store = req.adminStore = store;
        checkVersion(req, req.adminProduct);
        if (req.method === 'POST' && req.params.storeId && req.query.sourceId !== undefined) {
            if (!validId(req.query.sourceId) || !await Product.exists({
                _id: req.query.sourceId, storeId, isDeleted: false,
            })) return error(res, 400, 'المنتج الأصلي غير موجود في المتجر');
            req.sourceId = req.query.sourceId;
        }
        next();
    } catch (err) { next(err); }
}

function snapshot(record) {
    const data = record.toObject ? record.toObject({ flattenMaps: true }) : record;
    const fields = ['title', 'description', 'categoryId', 'sectionId', 'status', 'price',
        'compareAtPrice', 'stock', 'attributes', 'archivedAt', 'image', 'images'];
    return Object.fromEntries(fields.filter(key => data[key] !== undefined).map(key => [key, data[key]]));
}

async function auditProduct(req, product, action, previous = {}, variants = [], before = []) {
    if (!req.adminStore) return;
    const changes = [];
    function diff(old, current, variantId) {
        for (const field of new Set([...Object.keys(old), ...Object.keys(current)])) {
            if (JSON.stringify(old[field]) === JSON.stringify(current[field])) continue;
            changes.push({ variantId, field, from: old[field] ?? null, to: current[field] ?? null });
        }
    }
    diff(previous, snapshot(product));
    variants.forEach((variant, i) => diff(before[i] || {}, variant.isDeleted ? {} : snapshot(variant), variant._id));
    if (!changes.length) return;
    await recordAuditLog({
        actorId: req.user._id, action, targetModel: 'Product', targetId: product._id,
        summary: action + ' · ' + product._id,
        metadata: { role: req.user.role, storeId: req.store._id, sourceId: req.sourceId, changes },
    });
}

async function archiveProduct(req, res, next) {
    try {
        const { archived } = req.body || {};
        if (typeof archived !== 'boolean' || Object.keys(req.body).length !== 1) {
            return error(res, 400, 'طلب أرشفة غير صالح');
        }
        const product = req.adminProduct;
        const updated = await Product.findOneAndUpdate({
            _id: product._id, storeId: req.store._id, isDeleted: !archived,
            updatedAt: product.updatedAt ?? { $exists: false },
            ...(!archived && { archivedAt: { $type: 'date' } }),
        }, archived ? { $set: { isDeleted: true, archivedAt: new Date() } }
            : { $set: { isDeleted: false }, $unset: { archivedAt: 1 } },
        { new: true }).select('storeId updatedAt archivedAt status');
        if (!updated) return error(res, 409, conflict);
        await auditProduct(req, updated, archived ? 'product_archived' : 'product_restored', snapshot(product));
        return success(res, 200, { product: updated });
    } catch (err) { next(err); }
}

module.exports = { resolveAdminStore, archiveProduct, auditProduct, snapshot, checkVersion, conflict };
