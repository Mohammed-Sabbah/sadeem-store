const crypto = require("crypto");
const User = require("../models/User");
const Store = require("../models/Store");
const Wallet = require("../models/Wallet");
const bcrypt = require('bcryptjs');
const { ROLE } = require("../constants/enums");
const { sendSms } = require("../utils/sms");
const { success } = require("../utils/responses");
const error = require("../utils/error");
const { sanitizeUser } = require("../utils/user");
const userService = require("../services/user.service");
const { recordAuditLog } = require("../services/auditLog.service");

// user
exports.getMe = async (req, res, next) => {
    try {
        const response = {
            user: sanitizeUser(req.user),
        };

        if (req.user.role === ROLE.SELLER) {
            const store = req.store || await Store.findOne({ ownerId: req.user._id });

            if (store) {
                response.store = store.toObject ? store.toObject() : store;
            }
        }

        if (req.user.role === ROLE.USER) {
            response.user.isInfluencer = Boolean(await User.exists({
                _id: req.user._id, influencerProfile: { $type: 'object' },
            }));
            const wallet = await Wallet.findOne({ userId: req.user._id }).lean();
            if (wallet) {
                response.wallet = wallet;
            }
        }

        return success(res, 200, response);
    } catch (err) {
        return next(err);
    }
};

exports.updateProfile = async (req, res, next) => {
    try {
        const { name, addresses } = req.body;
        const updates = {};
        if (typeof name === 'string' && name.trim()) updates.name = name.trim();
        if (Array.isArray(addresses)) updates.addresses = addresses;

        const updatedUser = await User.findByIdAndUpdate(
            req.user._id,
            { $set: updates },
            { new: true, runValidators: true }
        );

        return success(res, 200, { user: sanitizeUser(updatedUser) });
    } catch (err) {
        return next(err);
    }
};

// admin
exports.listUsers = async (req, res, next) => {
    try {
        const users = await userService.listUsers(req.query);
        return success(res, 200, { users });
    } catch (err) {
        next(err);
    }
};

exports.listUser = async (req, res, next) => {
    try {
        const user = await userService.listUser(req.params.id);
        return success(res, 200, { user });
    } catch (err) {
        next(err);
    }
};

exports.changeUserStatus = async (req, res, next) => {
    try {
        const user = await userService.changeUserStatus(req.params.id, req.body.status);
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'user_status_changed',
            targetModel: 'User',
            targetId: req.params.id,
            summary: `تغيير حالة المستخدم "${user?.name || req.params.id}" إلى ${req.body.status}`,
            metadata: { status: req.body.status },
        });
        return success(res, 200, { user });
    } catch (err) {
        next(err);
    }
};

exports.changeDriverStatus = async (req, res, next) => {
    try {
        const driver = await userService.changeDriverStatus(req.params.id, req.body.status);
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'driver_status_changed',
            targetModel: 'User',
            targetId: req.params.id,
            summary: `تغيير حالة المندوب "${driver?.name || req.params.id}" إلى ${req.body.status}`,
            metadata: { status: req.body.status },
        });
        return success(res, 200, { driver });
    } catch (err) {
        next(err);
    }
};

// Driver
exports.createDriver = async (req, res, next) => {
    try {
        const { name, phoneNumber } = req.body;

        const conflicts = await userService.checkRegistrationConflicts(phoneNumber);
        if (conflicts) {
            throw error(conflicts, 409);
        }

        const temporaryPassword = `Sd${crypto.randomBytes(4).toString('hex')}9`;
        const passwordHash = await bcrypt.hash(temporaryPassword, 12);
        const driverData = {
            password: passwordHash,
            name,
            phoneNumber,
            role: ROLE.DRIVER,
            isPhoneVerified: true,
            mustChangePassword: true,
        };
        const driver = await User.create(driverData);
        await recordAuditLog({
            actorId: req.user?._id,
            action: 'driver_created',
            targetModel: 'User',
            targetId: driver._id,
            summary: `إنشاء حساب مندوب توصيل: ${driver.name}`,
            metadata: { phoneNumber: driver.phoneNumber },
        });
        const safeDriver = sanitizeUser(driver);
        const smsResult = await sendSms(
            `تم إنشاء حساب مندوب لك في سديم. كلمة المرور المؤقتة: ${temporaryPassword}`,
            phoneNumber
        );
        return success(res, 201, {
            ...safeDriver,
            smsSent: smsResult?.status !== 'error',
        });
    } catch (err) {
        next(err);
    }
};
