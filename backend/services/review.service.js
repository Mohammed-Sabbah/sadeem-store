const mongoose = require('mongoose');
const Review = require('../models/Review.model');
const Product = require('../models/Product');
const Order = require('../models/order.model');
const { withMongoTransaction } = require('../config/db');
const { ORDER_STATUS, STATUS } = require('../constants/enums');
const error = require('../utils/error');
const { findPublicProduct } = require('./publicProduct.service');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;

function getPagination(filters = {}) {
    const page = Number(filters.page) || DEFAULT_PAGE;
    const limit = Math.min(Number(filters.limit) || DEFAULT_LIMIT, 50);
    return { page, limit, skip: (page - 1) * limit };
}

function buildPagination(page, limit, total) {
    return {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPrevPage: page > 1,
    };
}

async function updateProductRatingStats(productId, ratingSumDelta, ratingCountDelta, session) {
    const nextSum = {
        $max: [
            0,
            { $add: [{ $ifNull: ['$ratingSum', 0] }, ratingSumDelta] },
        ],
    };
    const nextCount = {
        $max: [
            0,
            { $add: [{ $ifNull: ['$ratingCount', 0] }, ratingCountDelta] },
        ],
    };

    const result = await Product.updateOne(
        { _id: productId },
        [{
            $set: {
                ratingSum: nextSum,
                ratingCount: nextCount,
                ratingAverage: {
                    $cond: [
                        { $gt: [nextCount, 0] },
                        { $round: [{ $divide: [nextSum, nextCount] }, 1] },
                        0,
                    ],
                },
            },
        }],
        { session }
    );

    if (result.matchedCount !== 1) {
        throw error('المنتج غير موجود.', 404);
    }
}

async function createReview({ productId, orderId, rating, comment, userId }) {
    try {
        return await withMongoTransaction(async (session) => {
            const product = await Product.findById(productId)
                .select('_id')
                .session(session)
                .lean();
            if (!product) {
                throw error('المنتج غير موجود.', 404);
            }

            const order = await Order.findById(orderId)
                .select('userId status cancelledAt items.productId items.status')
                .session(session)
                .lean();
            if (!order) {
                throw error('الطلب غير موجود.', 404);
            }
            if (String(order.userId) !== String(userId)) {
                throw error('لا تملك صلاحية استخدام هذا الطلب.', 403);
            }
            if (order.status !== ORDER_STATUS.DELIVERED || order.cancelledAt) {
                throw error('يمكن تقييم المنتجات بعد تسليم الطلب فقط.', 409);
            }

            const purchasedProduct = order.items.some((item) =>
                String(item.productId) === String(productId) &&
                item.status === STATUS.ACTIVE
            );
            if (!purchasedProduct) {
                throw error('المنتج غير موجود ضمن المنتجات المسلّمة في هذا الطلب.', 409);
            }

            const existingReview = await Review.findOne({ productId, userId })
                .select('_id')
                .session(session)
                .lean();
            if (existingReview) {
                throw error('سبق لك تقييم هذا المنتج.', 409);
            }

            const review = new Review({ productId, userId, orderId, rating, comment });
            await review.save({ session });
            await updateProductRatingStats(productId, rating, 1, session);
            return review;
        });
    } catch (err) {
        if (err.code === 11000 && err.keyPattern?.productId && err.keyPattern?.userId) {
            throw error('سبق لك تقييم هذا المنتج.', 409);
        }
        throw err;
    }
}

async function updateReview({ reviewId, userId, rating, comment }) {
    return withMongoTransaction(async (session) => {
        const review = await Review.findOne({ _id: reviewId, userId }).session(session);
        if (!review) {
            throw error('التقييم غير موجود.', 404);
        }

        const previousRating = review.rating;
        if (rating !== undefined) review.rating = rating;
        if (comment !== undefined) review.comment = comment;
        await review.save({ session });

        if (rating !== undefined && rating !== previousRating) {
            await updateProductRatingStats(
                review.productId,
                rating - previousRating,
                0,
                session
            );
        }

        return review;
    });
}

async function deleteReview({ reviewId, userId }) {
    return withMongoTransaction(async (session) => {
        const review = await Review.findOneAndDelete(
            { _id: reviewId, userId },
            { session }
        );
        if (!review) {
            throw error('التقييم غير موجود.', 404);
        }

        await updateProductRatingStats(review.productId, -review.rating, -1, session);
        return review;
    });
}

async function getProductReviews(productId, filters = {}) {
    const { page, limit, skip } = getPagination(filters);
    const result = await findPublicProduct(productId, '_id categoryId storeId ratingAverage ratingCount');
    if (!result) {
        throw error('المنتج غير موجود.', 404);
    }

    const { product } = result;
    const filter = { productId };
    const [reviews, total] = await Promise.all([
        Review.find(filter)
            .select('productId userId rating comment createdAt updatedAt')
            .populate({ path: 'userId', select: 'name' })
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Review.countDocuments(filter),
    ]);

    return {
        reviews,
        rating: {
            average: Number(product.ratingAverage) || 0,
            count: Number(product.ratingCount) || 0,
        },
        pagination: buildPagination(page, limit, total),
    };
}

async function getProductReviewStatus({ productId, userId }) {
    const review = await Review.findOne({ productId, userId })
        .select('productId rating comment createdAt updatedAt')
        .lean();
    if (review) return { status: 'reviewed', review };

    const order = await Order.findOne({
        userId,
        status: ORDER_STATUS.DELIVERED,
        cancelledAt: null,
        items: { $elemMatch: { productId, status: STATUS.ACTIVE } },
    }).select('_id').sort({ deliveredAt: -1, _id: -1 }).lean();
    if (!order || !await Product.exists({ _id: productId })) return { status: 'ineligible' };

    return { status: 'eligible', orderId: order._id };
}

async function getMyReviews(userId, filters = {}) {
    const { page, limit, skip } = getPagination(filters);
    const filter = { userId };
    const [reviews, total] = await Promise.all([
        Review.find(filter)
            .select('productId rating comment createdAt updatedAt')
            .populate({ path: 'productId', select: 'title images' })
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Review.countDocuments(filter),
    ]);

    return { reviews, pagination: buildPagination(page, limit, total) };
}

async function getEligibleProducts(userId, filters = {}) {
    const { page, limit, skip } = getPagination(filters);
    const ownerId = new mongoose.Types.ObjectId(userId);
    const pipeline = [
        {
            $match: {
                userId: ownerId,
                status: ORDER_STATUS.DELIVERED,
                cancelledAt: null,
            },
        },
        { $unwind: '$items' },
        { $match: { 'items.status': STATUS.ACTIVE } },
        {
            $lookup: {
                from: Product.collection.name,
                let: { purchasedProductId: '$items.productId' },
                pipeline: [
                    { $match: { $expr: { $eq: ['$_id', '$$purchasedProductId'] } } },
                    { $project: { _id: 1, title: 1, images: 1 } },
                ],
                as: 'product',
            },
        },
        { $match: { product: { $ne: [] } } },
        {
            $lookup: {
                from: Review.collection.name,
                let: { purchasedProductId: '$items.productId' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ['$productId', '$$purchasedProductId'] },
                                    { $eq: ['$userId', ownerId] },
                                ],
                            },
                        },
                    },
                    { $project: { _id: 1 } },
                ],
                as: 'existingReviews',
            },
        },
        { $match: { existingReviews: { $eq: [] } } },
        { $sort: { deliveredAt: -1, _id: -1 } },
        {
            $group: {
                _id: '$items.productId',
                orderId: { $first: '$_id' },
                orderNumber: { $first: '$orderNumber' },
                title: {
                    $first: {
                        $ifNull: [
                            { $arrayElemAt: ['$product.title', 0] },
                            '$items.productTitle',
                        ],
                    },
                },
                image: {
                    $first: {
                        $ifNull: [
                            {
                                $arrayElemAt: [
                                    { $arrayElemAt: ['$product.images', 0] },
                                    0,
                                ],
                            },
                            '$items.image',
                        ],
                    },
                },
                deliveredAt: { $first: '$deliveredAt' },
            },
        },
        { $sort: { deliveredAt: -1, title: 1, _id: 1 } },
        {
            $facet: {
                metadata: [{ $count: 'total' }],
                products: [
                    { $skip: skip },
                    { $limit: limit },
                    {
                        $project: {
                            _id: 0,
                            productId: '$_id',
                            orderId: 1,
                            orderNumber: 1,
                            title: 1,
                            image: 1,
                            deliveredAt: 1,
                        },
                    },
                ],
            },
        },
    ];

    const [result] = await Order.aggregate(pipeline);
    const total = result?.metadata?.[0]?.total || 0;
    return {
        products: result?.products || [],
        pagination: buildPagination(page, limit, total),
    };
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
