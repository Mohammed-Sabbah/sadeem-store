const mongoose = require("mongoose");
const Store = require("../models/Store");
const ReturnRequest = require("../models/ReturnRequest.model");
const returnService = require("../services/returnRequest.service");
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
    });
    res.status(200).json({ status: "success", data: settings });
});

exports.createReturnRequest = asyncHandler(async (req, res) => {
    const request = await returnService.createReturnRequest({
        userId: req.user._id,
        orderId: req.body.orderId,
        type: req.body.type,
        reason: req.body.reason,
        customerNote: req.body.customerNote,
        items: req.body.items,
        exchangeItems: req.body.exchangeItems,
        images: req.body.images,
    });
    res.status(201).json({ status: "success", data: request });
});

exports.getMyReturnRequests = asyncHandler(async (req, res) => {
    const filter = { userId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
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

    const result = await returnService.listReturnRequests({
        filter,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ status: "success", ...result });
});

exports.respondToReturnRequest = asyncHandler(async (req, res) => {
    const updated = await returnService.respondToReturnRequest({
        sellerId: req.user._id,
        returnRequestId: req.params.id,
        decision: req.body.decision,
        note: req.body.note,
    });
    res.status(200).json({ status: "success", data: updated });
});

exports.confirmInspection = asyncHandler(async (req, res) => {
    const updated = await returnService.confirmReturnInspection({
        actorId: req.user._id,
        actorRole: req.user.role,
        returnRequestId: req.params.id,
        passed: Boolean(req.body.passed),
        note: req.body.note,
    });
    res.status(200).json({ status: "success", data: updated });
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

exports.getReturnRequestById = asyncHandler(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
        throw error("معرّف طلب الترجيع غير صالح.", 400);
    }
    const request = await ReturnRequest.findById(req.params.id)
        .populate("userId", "name phoneNumber")
        .populate("storeId", "name storeType")
        .populate("orderId", "orderNumber subtotal deliveredAt items")
        .populate("driverId", "name phoneNumber")
        .lean();

    if (!request) throw error("طلب الترجيع غير موجود.", 404);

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

exports.reviewReturnRequest = asyncHandler(async (req, res) => {
    const updated = await returnService.reviewReturnRequest({
        adminId: req.user._id,
        returnRequestId: req.params.id,
        action: req.body.action,
        faultParty: req.body.faultParty,
        baseDeliveryFee: req.body.baseDeliveryFee,
        driverId: req.body.driverId,
        refundTarget: req.body.refundTarget,
        note: req.body.note,
    });
    res.status(200).json({ status: "success", data: updated });
});

exports.completeReturnRequest = asyncHandler(async (req, res) => {
    const completed = await returnService.completeReturnRequest({
        adminId: req.user._id,
        returnRequestId: req.params.id,
    });
    res.status(200).json({ status: "success", data: completed });
});
