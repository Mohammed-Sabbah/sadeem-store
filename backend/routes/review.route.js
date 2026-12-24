const router = require('express').Router();
const { ROLE } = require('../constants/enums');
const { authenticate, authorize } = require('../middleware/auth');
const {
    createReview,
    updateReview,
    deleteReview,
    getProductReviews,
    getMyReviews,
    getProductReviewStatus,
    getEligibleProducts,
} = require('../controllers/review.controller');
const {
    validateReviewProductQuery,
    validateReviewProductId,
    validateReviewId,
    validateCreateReview,
    validateUpdateReview,
    validateReviewListQuery,
} = require('../schemas/reviewSchema');

router.get('/product/:productId', validateReviewProductQuery, getProductReviews);

router.use(authenticate);
router.use(authorize(ROLE.USER));

router.post('/', validateCreateReview, createReview);
router.get('/product/:productId/status', validateReviewProductId, getProductReviewStatus);
router.get('/my-reviews', validateReviewListQuery, getMyReviews);
router.get('/eligible-products', validateReviewListQuery, getEligibleProducts);
router.patch('/:reviewId', validateReviewId, validateUpdateReview, updateReview);
router.delete('/:reviewId', validateReviewId, deleteReview);

module.exports = router;
