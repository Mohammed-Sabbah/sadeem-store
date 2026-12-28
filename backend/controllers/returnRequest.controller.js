const mongoose = require("mongoose");
const Store = require("../models/Store");
const ReturnRequest = require("../models/ReturnRequest.model");
const returnService = require("../services/returnRequest.service");
const { getStoreBalance } = require("../services/storeBalance.service");
const { ROLE } = require("../constants/enums");
const error = require("../utils/error");

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

exports.getSettings = asyncHandler(async (req, res) => {
    const settings = await returnService.getPlatformSettings();
    res.status(200).json({ status: "success", data: settings });
});

exports.updateSettings = asyncHandler(async (req, res) => {
    const settings = await returnService.updatePlatformSettings({
        adminId: req.user._id,
        returnsEnabled: req.body.returnsEnabled,
        returnWindowHours: req.body.returnWindowHours,
        earningHoldHours: req.body.earningHoldHours,
    });
    res.status(200).json({ status: "success", data: settings });
});

exports.getMyReturnRequests = asyncHandler(async (req, res) => {
    const filter = { userId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.type) filter.type = req.query.type;
    if (req.query.orderId && mongoose.Types.ObjectId.isValid(String(req.query.orderId))) {
        filter.orderId = req.query.orderId;
    }
    const result = await returnService.listReturnRequests({
        filter,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ status: "success", ...result });
});

exports.getStoreReturnRequests = asyncHandler(async (req, res) => {
    const store = await Store.findOne({ ownerId: req.user._id, isDeleted: false }).select("_id").lean();
    if (!store) throw error("المتجر غير موجود.", 404);

    const filter = { storeId: store._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.type) filter.type = req.query.type;

    const [result, balance] = await Promise.all([
        returnService.listReturnRequests({
            filter,
            page: req.query.page,
            limit: req.query.limit,
        }),
        getStoreBalance(store._id),
    ]);
    res.status(200).json({ status: "success", ...result, storeBalance: balance });
});

exports.getAdminReturnRequests = asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.type) filter.type = req.query.type;
    if (req.query.storeId && mongoose.Types.ObjectId.isValid(String(req.query.storeId))) {
        filter.storeId = req.query.storeId;
    }

    const result = await returnService.listReturnRequests({
        filter,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ status: "success", ...result });
});

exports.lookupOrdersForSettlement = asyncHandler(async (req, res) => {
    const orders = await returnService.lookupOrdersForSettlement({
        query: req.query.query || "",
    });
    res.status(200).json({ status: "success", data: orders });
});

exports.toggleOrderEarningHold = asyncHandler(async (req, res) => {
    const result = await returnService.toggleOrderEarningHold({
        adminId: req.user._id,
        orderId: req.params.orderId,
        frozen: Boolean(req.body.frozen),
        reason: req.body.reason,
    });
    res.status(200).json({ status: "success", data: result });
});

exports.executeAdminSettlement = asyncHandler(async (req, res) => {
    const settled = await returnService.executeAdminSettlement({
        adminId: req.user._id,
        type: req.body.type,
        orderId: req.body.orderId,
        reason: req.body.reason,
        items: req.body.items,
        exchangeItems: req.body.exchangeItems,
        restoreStock: req.body.restoreStock !== undefined ? Boolean(req.body.restoreStock) : true,
        liabilityParty: req.body.liabilityParty || "merchant",
        faultParty: req.body.faultParty || "merchant",
        baseDeliveryFee: req.body.baseDeliveryFee,
        driverId: req.body.driverId || null,
        refundTarget: req.body.refundTarget || "storeCredit",
        customRefundAmount: req.body.customRefundAmount,
        compensationAmount: req.body.compensationAmount,
        note: req.body.note,
        idempotencyKey: req.get("Idempotency-Key") || req.body.idempotencyKey,
    });
    res.status(201).json({ status: "success", data: settled });
});

exports.closeLegacyReturnRequest = asyncHandler(async (req, res) => {
    const closed = await returnService.closeLegacyReturnRequest({
        adminId: req.user._id,
        returnRequestId: req.params.id,
        note: req.body.note,
    });
    res.status(200).json({ status: "success", data: closed });
});

exports.getReturnRequestById = asyncHandler(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
        throw error("معرّف التسوية غير صالح.", 400);
    }
    const request = await ReturnRequest.findById(req.params.id)
        .populate("userId", "name phoneNumber")
        .populate("storeId", "name storeType balance")
        .populate("orderId", "orderNumber subtotal deliveredAt items financialSnapshot")
        .populate("driverId", "name phoneNumber")
        .lean();

    if (!request) throw error("السجل غير موجود.", 404);

    if (req.user.role === ROLE.USER && String(request.userId?._id || request.userId) !== String(req.user._id)) {
        throw error("غير مصرح بالوصول لهذا الطلب.", 403);
    }
    if (req.user.role === ROLE.SELLER) {
        const store = await Store.findOne({ ownerId: req.user._id, isDeleted: false }).select("_id").lean();
        if (!store || String(store._id) !== String(request.storeId?._id || request.storeId)) {
            throw error("غير مصرح بالوصول لهذا الطلب.", 403);
        }
    }

    res.status(200).json({ status: "success", data: request });
});
