const paymentService = require("../services/jawwalPayPayment.service");
const { success } = require("../utils/responses");

const confirmPayment = async (req, res, next) => {
    try {
        const payment = await paymentService.confirmCheckoutPayment({
            paymentId: req.params.paymentId,
            userId: req.user._id,
            otp: req.body.otp,
        });
        return success(res, 200, { payment });
    } catch (err) {
        next(err);
    }
};

const getPayment = async (req, res, next) => {
    try {
        const payment = await paymentService.queryCheckoutPayment({
            paymentId: req.params.paymentId,
            userId: req.user._id,
        });
        return success(res, 200, { payment });
    } catch (err) {
        next(err);
    }
};

const cancelPayment = async (req, res, next) => {
    try {
        const payment = await paymentService.cancelCheckoutPayment({
            paymentId: req.params.paymentId,
            userId: req.user._id,
        });
        return success(res, 200, { payment });
    } catch (err) {
        next(err);
    }
};

module.exports = { confirmPayment, getPayment, cancelPayment };
