const { buildAdminOverview } = require('../services/adminOverview.service');
const { getAuditLogs } = require('../services/auditLog.service');
const { success } = require('../utils/responses');

async function getAdminOverview(req, res, next) {
    try {
        const overview = await buildAdminOverview();
        return success(res, 200, overview);
    } catch (err) {
        return next(err);
    }
}

async function listAuditLogs(req, res, next) {
    try {
        const result = await getAuditLogs({
            page: req.query.page,
            limit: req.query.limit,
            action: req.query.action,
            targetModel: req.query.targetModel,
            search: req.query.search,
        });
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

module.exports = { getAdminOverview, listAuditLogs };
