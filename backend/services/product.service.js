const mongoose = require("mongoose")
const Product = require("../models/Product")
const Variant = require("../models/Variant")
const Category = require("../models/Category")
const { withMongoTransaction } = require("../config/db")
const { deleteProductWithVariantsImages, deleteImages } = require("./cloudinary.service")
const { validateNewProductImages } = require("../utils/images")
const { getVariantKey } = require("../utils/variant")
const { getProductsWithVariants } = require("../utils/product")
const { escapeRegex } = require("../utils")
const { STATUS } = require("../constants/enums")
const { LOW_STOCK_THRESHOLD } = require("../constants/sellerDashboard")

const findProduct = async (req, { populateCategory = false } = {}) => {
    const filter = { _id: req.params.id, storeId: req.store._id, isDeleted: false };
    let query = Product.findOne(filter);
    if (populateCategory) query = query.populate('categoryId', 'variantAttributes');
    return query;
}

const reserveActiveCategory = async (categoryId) => {
    return Category.findOneAndUpdate(
        {
            _id: categoryId,
            isActive: true,
            isDeleting: { $ne: true },
        },
        { $inc: { assignmentCount: 1 } },
        { new: true, runValidators: true }
    ).select('title slug variantAttributes isActive');
}

const releaseCategoryReservation = async (categoryId) => {
    await Category.updateOne(
        { _id: categoryId, assignmentCount: { $gt: 0 } },
        { $inc: { assignmentCount: -1 } }
    );
}

function getSellerProductFilters(storeId, filters) {
    const match = {
        storeId: new mongoose.Types.ObjectId(storeId),
        isDeleted: false,
    };
    if (filters.categoryId) {
        match.categoryId = new mongoose.Types.ObjectId(filters.categoryId);
    }
    if (filters.status) match.status = filters.status;
    if (filters.approveStatus) match.approveStatus = filters.approveStatus;
    if (filters.search) {
        const search = new RegExp(escapeRegex(filters.search.trim()), 'i');
        match.$or = [{ title: search }, { description: search }];
    }
    return match;
}

function getSellerProductInventoryLookup() {
    return [
        {
            $lookup: {
                from: Variant.collection.name,
                let: { productId: '$_id' },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ['$productId', '$$productId'] },
                                    { $ne: ['$isDeleted', true] },
                                ],
                            },
                        },
                    },
                ],
                as: 'variants',
            },
        },
        {
            $addFields: {
                inventory: {
                    $reduce: {
                        input: '$variants',
                        initialValue: {
                            totalStock: 0,
                            inStockVariants: 0,
                            lowStockVariants: 0,
                        },
                        in: {
                            totalStock: { $add: ['$$value.totalStock', '$$this.stock'] },
                            inStockVariants: {
                                $add: [
                                    '$$value.inStockVariants',
                                    { $cond: [{ $gt: ['$$this.stock', 0] }, 1, 0] },
                                ],
                            },
                            lowStockVariants: {
                                $add: [
                                    '$$value.lowStockVariants',
                                    {
                                        $cond: [
                                            {
                                                $and: [
                                                    { $gt: ['$$this.stock', 0] },
                                                    { $lte: ['$$this.stock', LOW_STOCK_THRESHOLD] },
                                                ],
                                            },
                                            1,
                                            0,
                                        ],
                                    },
                                ],
                            },
                        },
                    },
                },
                minimumPrice: { $min: '$variants.price' },
            },
        },
    ];
}

async function listSellerProducts(storeId, filters = {}) {
    const page = Number(filters.page || 1);
    const limit = Number(filters.limit || 20);
    const sortBy = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;
    const sortField = {
        createdAt: 'createdAt',
        title: 'title',
        price: 'minimumPrice',
        stock: 'inventory.totalStock',
    }[sortBy] || 'createdAt';
    const stockFilter = {
        in_stock: { 'inventory.inStockVariants': { $gt: 0 } },
        low_stock: { 'inventory.lowStockVariants': { $gt: 0 } },
        out_of_stock: { 'inventory.inStockVariants': 0 },
    }[filters.stockStatus];
    const needsInventoryLookup = Boolean(stockFilter) || ['price', 'stock'].includes(sortBy);

    const pipeline = [
        { $match: getSellerProductFilters(storeId, filters) },
        ...(needsInventoryLookup ? getSellerProductInventoryLookup() : []),
        ...(stockFilter ? [{ $match: stockFilter }] : []),
        {
            $facet: {
                metadata: [{ $count: 'totalCount' }],
                data: [
                    { $sort: { [sortField]: sortOrder, _id: -1 } },
                    { $skip: (page - 1) * limit },
                    { $limit: limit },
                    { $project: { _id: 1 } },
                ],
            },
        },
    ];
    const [result = { metadata: [], data: [] }] = await Product.aggregate(pipeline);
    const totalCount = result.metadata[0]?.totalCount || 0;
    const ids = result.data.map(({ _id }) => _id);
    const pageProducts = ids.length
        ? await Product.find({ _id: { $in: ids }, storeId, isDeleted: false })
            .populate('categoryId', 'title slug variantAttributes')
            .lean()
        : [];
    const productsById = new Map(pageProducts.map((product) => [String(product._id), product]));
    const orderedProducts = ids.map((id) => productsById.get(String(id))).filter(Boolean);

    return {
        products: await getProductsWithVariants(orderedProducts),
        count: totalCount,
        pagination: {
            page,
            limit,
            totalCount,
            totalPages: Math.ceil(totalCount / limit),
            hasNextPage: page * limit < totalCount,
            hasPreviousPage: page > 1,
        },
    };
}

async function getSellerInventoryOverview(storeId) {
    const [summary] = await Product.aggregate([
        {
            $match: {
                storeId: new mongoose.Types.ObjectId(storeId),
                isDeleted: false,
            },
        },
        ...getSellerProductInventoryLookup(),
        {
            $addFields: {
                lowStockVariantList: {
                    $filter: {
                        input: '$variants',
                        as: 'variant',
                        cond: {
                            $and: [
                                { $gt: ['$$variant.stock', 0] },
                                { $lte: ['$$variant.stock', LOW_STOCK_THRESHOLD] },
                            ],
                        },
                    },
                },
                outOfStockVariantList: {
                    $filter: {
                        input: '$variants',
                        as: 'variant',
                        cond: { $eq: ['$$variant.stock', 0] },
                    },
                },
            },
        },
        {
            $group: {
                _id: null,
                totalProducts: { $sum: 1 },
                activeProducts: {
                    $sum: { $cond: [{ $eq: ['$status', STATUS.ACTIVE] }, 1, 0] },
                },
                inactiveProducts: {
                    $sum: { $cond: [{ $eq: ['$status', STATUS.IN_ACTIVE] }, 1, 0] },
                },
                pendingProducts: {
                    $sum: { $cond: [{ $eq: ['$status', STATUS.PENDING_APPROVAL] }, 1, 0] },
                },
                totalVariants: { $sum: { $size: '$variants' } },
                lowStockVariants: { $sum: { $size: '$lowStockVariantList' } },
                outOfStockVariants: { $sum: { $size: '$outOfStockVariantList' } },
                productsWithLowStock: {
                    $sum: { $cond: [{ $gt: [{ $size: '$lowStockVariantList' }, 0] }, 1, 0] },
                },
                productsWithOutOfStockVariants: {
                    $sum: { $cond: [{ $gt: [{ $size: '$outOfStockVariantList' }, 0] }, 1, 0] },
                },
            },
        },
    ]);

    const overview = { ...summary };
    delete overview._id;
    return {
        totalProducts: 0,
        activeProducts: 0,
        inactiveProducts: 0,
        pendingProducts: 0,
        totalVariants: 0,
        lowStockVariants: 0,
        outOfStockVariants: 0,
        productsWithLowStock: 0,
        productsWithOutOfStockVariants: 0,
        ...overview,
        lowStockThreshold: LOW_STOCK_THRESHOLD,
    };
}

const createProduct = async (productData, options) => {
    const product = new Product(productData)
    await product.save(options)
    return product
}

const createProductWithVariants = async (productData, variantsData) => {
    return withMongoTransaction(async (session) => {
        const options = session ? { session } : {};
        const product = await createProduct(productData, options)
        const variants = variantsData.map((variant) => ({
            ...variant,
            attributes: new Map(Object.entries(variant.attributes || {})),
            productId: product._id,
            variantKey: getVariantKey(variant.attributes || {}),
        }))

        try {
            await Variant.insertMany(variants, options)
        } catch (error) {
            if (!session) {
                try {
                    await Variant.deleteMany({ productId: product._id });
                    await Product.deleteOne({ _id: product._id });
                } catch (rollbackError) {
                    rollbackError.cause = error;
                    throw rollbackError;
                }
            }
            throw error;
        }
        return product
    })
}

const updateProduct = async (product, updates) => {
    const { title, description, categoryId } = updates

    const result = validateNewProductImages(product, updates)

    if (!result) {
        const err = new Error("Some images do not belong to this product");
        err.statusCode = 400;
        throw err;
    }

    const { totalImages, deletedImages } = result

    if (title !== undefined) product.title = title;
    if (description !== undefined) product.description = description;
    if (categoryId !== undefined) product.categoryId = categoryId;

    if (Array.isArray(totalImages)) {
        product.images = totalImages;
    }

    await product.save();

    try {
        await deleteImages(deletedImages || []);
    } catch (error) {
        console.error("Failed to delete previous images:", error);
    }

    return product

};

const deleteProductWithVariants = async (productId, storeId) => {
    const deletedData = await withMongoTransaction(
        async (session) => {
            const options = session ? { session } : {};
            const product = await Product.findOne({
                _id: productId,
                storeId,
                isDeleted: { $ne: true },
            }).setOptions(options);

            if (!product) {
                return null;
            }

            const variants = await Variant.find({
                productId,
                isDeleted: { $ne: true },
            }).select("image").setOptions(options).lean();

            await Product.updateOne(
                { _id: productId, storeId, isDeleted: { $ne: true } },
                { $set: { isDeleted: true, images: [] } },
                options
            );

            await Variant.updateMany(
                { productId, isDeleted: { $ne: true } },
                { $set: { isDeleted: true, image: "" } },
                options
            );

            return { product, variants };
        });

    if (!deletedData) {
        return null;
    }

    await deleteProductWithVariantsImages(deletedData.product, deletedData.variants);
    return deletedData.product;
}

module.exports = {
    createProductWithVariants,
    deleteProductWithVariants,
    updateProduct,
    findProduct,
    listSellerProducts,
    getSellerInventoryOverview,
    reserveActiveCategory,
    releaseCategoryReservation
};