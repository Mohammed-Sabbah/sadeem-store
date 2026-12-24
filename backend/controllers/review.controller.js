const reviewService = require('../services/review.service');
const { success } = require('../utils/responses');

async function createReview(req, res, next) {
    try {
        const review = await reviewService.createReview({
            ...req.body,
            userId: req.user._id,
        });
        return success(res, 201, { review });
    } catch (err) {
        return next(err);
    }
}

async function updateReview(req, res, next) {
    try {
        const review = await reviewService.updateReview({
            ...req.body,
            reviewId: req.params.reviewId,
            userId: req.user._id,
        });
        return success(res, 200, { review });
    } catch (err) {
        return next(err);
    }
}

async function deleteReview(req, res, next) {
    try {
        await reviewService.deleteReview({
            reviewId: req.params.reviewId,
            userId: req.user._id,
        });
        return success(res, 200, { message: 'تم حذف التقييم.' });
    } catch (err) {
        return next(err);
    }
}

async function getProductReviews(req, res, next) {
    try {
        const result = await reviewService.getProductReviews(req.params.productId, req.query);
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

async function getProductReviewStatus(req, res, next) {
    try {
        const result = await reviewService.getProductReviewStatus({
            productId: req.params.productId,
            userId: req.user._id,
        });
        res.set('Cache-Control', 'private, no-store');
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

async function getMyReviews(req, res, next) {
    try {
        const result = await reviewService.getMyReviews(req.user._id, req.query);
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

async function getEligibleProducts(req, res, next) {
    try {
        const result = await reviewService.getEligibleProducts(req.user._id, req.query);
        return success(res, 200, result);
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    createReview,
    updateReview,
    deleteReview,
    getProductReviews,
    getMyReviews,
    getProductReviewStatus,
    getEligibleProducts,
};
