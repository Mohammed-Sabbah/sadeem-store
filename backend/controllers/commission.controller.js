const commissionService = require("../services/platformCommission.service");
const { recordAuditLog } = require("../services/auditLog.service");
const { success } = require("../utils/responses");

const getCommission = async (req, res, next) => {
    try {
        const config = await commissionService.getCommissionConfig();
        return success(res, 200, { commission: config });
    } catch (err) {
        next(err);
    }
};

const updateCommission = async (req, res, next) => {
    try {
        const config = await commissionService.updateCommissionConfig({
            commissionPercentage: req.body.commissionPercentage,
        });
        await recordAuditLog({
            actorId: req.user?._id,
            action: "commission_updated",
            targetModel: "PlatformCommissionConfig",
            targetId: "global",
            summary: `تعديل عمولة المنصة إلى ${req.body.commissionPercentage}%`,
            metadata: { commissionPercentage: req.body.commissionPercentage },
        });
        return success(res, 200, { commission: config });
    } catch (err) {
        next(err);
    }
};

module.exports = { getCommission, updateCommission };
