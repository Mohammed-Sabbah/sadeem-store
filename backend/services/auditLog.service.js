const AdminAuditLog = require('../models/AdminAuditLog.model');

async function recordAuditLog({
    actorId,
    action,
    targetModel,
    targetId,
    summary,
    metadata = null,
    session = null,
}) {
    if (!actorId || !action || !targetModel || !targetId) return null;
    try {
        const entry = {
            actorId,
            action,
            targetModel,
            targetId: String(targetId),
            summary: summary || action,
            metadata,
        };
        if (session) return (await AdminAuditLog.create([entry], { session }))[0];
        return await AdminAuditLog.create(entry);
    } catch (err) {
        if (session) throw err;
        console.error('Failed to record admin audit log:', err.message);
        return null;
    }
}

async function getAuditLogs({
    page = 1,
    limit = 30,
    action = '',
    targetModel = '',
    search = '',
} = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);
    const skip = (safePage - 1) * safeLimit;

    const filter = {};
    if (typeof action === 'string' && action.trim()) {
        filter.action = action.trim();
    }
    if (typeof targetModel === 'string' && targetModel.trim()) {
        const models = targetModel.split(',').map((m) => m.trim()).filter(Boolean);
        filter.targetModel = models.length > 1 ? { $in: models } : models[0];
    }
    if (typeof search === 'string' && search.trim()) {
        const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        filter.$or = [{ summary: regex }, { targetId: regex }];
    }

    const [logs, total] = await Promise.all([
        AdminAuditLog.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(safeLimit)
            .populate('actorId', 'name phoneNumber')
            .lean(),
        AdminAuditLog.countDocuments(filter),
    ]);

    return {
        logs,
        pagination: {
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit) || 1,
        },
    };
}

module.exports = { recordAuditLog, getAuditLogs };
