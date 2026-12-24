const mongoose = require("mongoose")
const Product = require("../models/Product")
const Variant = require("../models/Variant")
const Category = require("../models/Category")
const Store = require("../models/Store")
const { readSections } = require("./storeSections.service")
const { withMongoTransaction } = require("../config/db")
const { deleteProductWithVariantsImages, deleteImages } = require("./cloudinary.service")
const { validateNewProductImages } = require("../utils/images")
const { getVariantKey } = require("../utils/variant")
const { getProductsWithVariants } = require("../utils/product")
const { escapeRegex } = require("../utils")
const { APPROVE_STATUS, STATUS, STORE_TYPE, RESTAURANT_FOOD_SLUG } = require("../constants/enums")
const { LOW_STOCK_THRESHOLD } = require("../constants/sellerDashboard")
const createError = require("../utils/error")

const imageConflict = "تغيّرت بيانات المنتج أثناء تعديل الصور. حدّث الصفحة وحاول مجدداً."

// Gallery saves and variant image writes must agree on the same product snapshot.
const imageWriteFilter = (product) => ({
    _id: product._id,
    isDeleted: false,
    updatedAt: product.updatedAt ?? { $exists: false },
})

const nextImageTimestamp = (product) => new Date(Math.max(Date.now(), (product.updatedAt?.getTime() || 0) + 1))

const lockProductImages = async (product, session) => {
    const result = await Product.updateOne(
        imageWriteFilter(product),
        { $set: { updatedAt: nextImageTimestamp(product) } },
        { session, timestamps: false }
    )
    if (result.matchedCount !== 1) throw createError(imageConflict, 409)
}

const findProduct = async (req, { populateCategory = false } = {}) => {
    const filter = { _id: req.params.id, storeId: req.store._id, isDeleted: false };
    let query = Product.findOne(filter);
    if (populateCategory) query = query.populate('categoryId', 'variantAttributes');
    return query;
}

const reserveActiveCategory = async (categoryId, storeType = STORE_TYPE.GENERAL) => {
    const filter = storeType === STORE_TYPE.RESTAURANT
        ? { slug: RESTAURANT_FOOD_SLUG }
        : { _id: categoryId, slug: { $ne: RESTAURANT_FOOD_SLUG } };
    return Category.findOneAndUpdate(
        {
            ...filter,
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
    const sellableVariant = {
        $and: [
            { $eq: ['$status', STATUS.ACTIVE] },
            { $eq: ['$approveStatus', APPROVE_STATUS.APPROVED] },
            { $eq: ['$$this.status', STATUS.ACTIVE] },
            { $eq: ['$$this.approveStatus', APPROVE_STATUS.APPROVED] },
        ],
    };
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
                            sellableStock: 0,
                            sellableVariants: 0,
                            inStockVariants: 0,
                            lowStockVariants: 0,
                            inactiveVariants: 0,
                            unapprovedVariants: 0,
                        },
                        in: {
                            totalStock: { $add: ['$$value.totalStock', { $ifNull: ['$$this.stock', 0] }] },
                            sellableStock: {
                                $add: [
                                    '$$value.sellableStock',
                                    {
                                        $cond: [
                                            sellableVariant,
                                            { $max: [{ $subtract: ['$$this.stock', { $ifNull: ['$$this.reservedStock', 0] }] }, 0] },
                                            0,
                                        ],
                                    },
                                ],
                            },
                            sellableVariants: {
                                $add: [
                                    '$$value.sellableVariants',
                                    { $cond: [sellableVariant, 1, 0] },
                                ],
                            },
                            inStockVariants: {
                                $add: [
                                    '$$value.inStockVariants',
                                    {
                                        $cond: [
                                            {
                                                $and: [
                                                    sellableVariant,
                                                    { $gt: [{ $subtract: ['$$this.stock', { $ifNull: ['$$this.reservedStock', 0] }] }, 0] },
                                                ],
                                            },
                                            1,
                                            0,
                                        ],
                                    },
                                ],
                            },
                            lowStockVariants: {
                                $add: [
                                    '$$value.lowStockVariants',
                                    {
                                        $cond: [
                                            {
                                                $and: [
                                                    sellableVariant,
                                                    { $gt: [{ $subtract: ['$$this.stock', { $ifNull: ['$$this.reservedStock', 0] }] }, 0] },
                                                    { $lte: [{ $subtract: ['$$this.stock', { $ifNull: ['$$this.reservedStock', 0] }] }, LOW_STOCK_THRESHOLD] },
                                                ],
                                            },
                                            1,
                                            0,
                                        ],
                                    },
                                ],
                            },
                            inactiveVariants: {
                                $add: [
                                    '$$value.inactiveVariants',
                                    { $cond: [{ $eq: ['$$this.status', STATUS.IN_ACTIVE] }, 1, 0] },
                                ],
                            },
                            unapprovedVariants: {
                                $add: [
                                    '$$value.unapprovedVariants',
                                    {
                                        $cond: [
                                            { $ne: ['$$this.approveStatus', APPROVE_STATUS.APPROVED] },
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

async function listSellerProducts(storeId, filters = {}, storeType = STORE_TYPE.GENERAL) {
    const page = Number(filters.page || 1);
    const limit = Number(filters.limit || 20);
    const sortBy = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;
    const sortField = {
        createdAt: 'createdAt',
        title: 'title',
        price: 'minimumPrice',
        stock: 'inventory.totalStock',
    }[storeType === STORE_TYPE.RESTAURANT && sortBy === 'stock' ? 'createdAt' : sortBy] || 'createdAt';
    const sellableProductFilter = {
        status: STATUS.ACTIVE,
        approveStatus: APPROVE_STATUS.APPROVED,
    };
    const stockFilter = storeType === STORE_TYPE.RESTAURANT ? null : {
        in_stock: { ...sellableProductFilter, 'inventory.inStockVariants': { $gt: 0 } },
        low_stock: { ...sellableProductFilter, 'inventory.lowStockVariants': { $gt: 0 } },
        out_of_stock: {
            ...sellableProductFilter,
            'inventory.sellableVariants': { $gt: 0 },
            'inventory.inStockVariants': 0,
        },
    }[filters.stockStatus];
    const needsInventoryLookup = Boolean(stockFilter) || sortBy === 'price' ||
        (storeType !== STORE_TYPE.RESTAURANT && sortBy === 'stock');

    const match = getSellerProductFilters(storeId, filters);
    if (filters.excludeSectionId) {
        match.$and = [{ sectionId: { $ne: new mongoose.Types.ObjectId(filters.excludeSectionId) } }];
    }
    if (filters.sectionId) {
        const { sections } = await readSections(storeId);
        // Deleted section references are unassigned, just like products with no sectionId.
        if (filters.sectionId === 'unassigned') {
            match.sectionId = { $nin: sections.map(section => section._id) };
        } else {
            const section = sections.find(item => String(item._id) === filters.sectionId.toLowerCase());
            if (!section) throw createError('القسم غير موجود في هذا المتجر.', 400);
            match.sectionId = section._id;
        }
    }
    const pipeline = [
        { $match: match },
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
        products: await getProductsWithVariants(orderedProducts, {}, storeType),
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
    const store = await Store.findById(storeId).select('storeType').lean();
    if (store?.storeType === STORE_TYPE.RESTAURANT) {
        const [productStats, variantStats] = await Promise.all([
            Product.aggregate([
                { $match: { storeId: new mongoose.Types.ObjectId(storeId), isDeleted: false } },
                {
                    $group: {
                        _id: null,
                        totalProducts: { $sum: 1 },
                        activeProducts: { $sum: { $cond: [{ $eq: ['$status', STATUS.ACTIVE] }, 1, 0] } },
                        inactiveProducts: { $sum: { $cond: [{ $eq: ['$status', STATUS.IN_ACTIVE] }, 1, 0] } },
                        pendingProducts: { $sum: { $cond: [{ $eq: ['$approveStatus', APPROVE_STATUS.PENDING] }, 1, 0] } },
                        unapprovedProducts: {
                            $sum: { $cond: [{ $ne: ['$approveStatus', APPROVE_STATUS.APPROVED] }, 1, 0] },
                        },
                    },
                },
            ]),
            Variant.aggregate([
                { $match: { isDeleted: { $ne: true } } },
                {
                    $lookup: {
                        from: Product.collection.name,
                        localField: 'productId',
                        foreignField: '_id',
                        as: 'product',
                    },
                },
                { $unwind: '$product' },
                {
                    $match: {
                        'product.storeId': new mongoose.Types.ObjectId(storeId),
                        'product.isDeleted': false,
                    },
                },
                {
                    $group: {
                        _id: null,
                        totalVariants: { $sum: 1 },
                        inactiveVariants: { $sum: { $cond: [{ $eq: ['$status', STATUS.IN_ACTIVE] }, 1, 0] } },
                        unapprovedVariants: {
                            $sum: { $cond: [{ $ne: ['$approveStatus', APPROVE_STATUS.APPROVED] }, 1, 0] },
                        },
                    },
                },
            ]),
        ]);
        return {
            totalProducts: productStats[0]?.totalProducts || 0,
            activeProducts: productStats[0]?.activeProducts || 0,
            inactiveProducts: productStats[0]?.inactiveProducts || 0,
            pendingProducts: productStats[0]?.pendingProducts || 0,
            totalVariants: variantStats[0]?.totalVariants || 0,
            totalPhysicalStockUnits: 0,
            sellableStockUnits: 0,
            inactiveVariants: variantStats[0]?.inactiveVariants || 0,
            unapprovedVariants: variantStats[0]?.unapprovedVariants || 0,
            unapprovedProducts: productStats[0]?.unapprovedProducts || 0,
            inStockProducts: 0,
            lowStockVariants: 0,
            outOfStockVariants: 0,
            productsWithLowStock: 0,
            productsWithOutOfStockVariants: 0,
            lowStockThreshold: LOW_STOCK_THRESHOLD,
        };
    }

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
                                { $eq: ['$status', STATUS.ACTIVE] },
                                { $eq: ['$approveStatus', APPROVE_STATUS.APPROVED] },
                                { $eq: ['$$variant.status', STATUS.ACTIVE] },
                                { $eq: ['$$variant.approveStatus', APPROVE_STATUS.APPROVED] },
                                { $gt: [{ $subtract: ['$$variant.stock', { $ifNull: ['$$variant.reservedStock', 0] }] }, 0] },
                                { $lte: [{ $subtract: ['$$variant.stock', { $ifNull: ['$$variant.reservedStock', 0] }] }, LOW_STOCK_THRESHOLD] },
                            ],
                        },
                    },
                },
                outOfStockVariantList: {
                    $filter: {
                        input: '$variants',
                        as: 'variant',
                        cond: {
                            $and: [
                                { $eq: ['$status', STATUS.ACTIVE] },
                                { $eq: ['$approveStatus', APPROVE_STATUS.APPROVED] },
                                { $eq: ['$$variant.status', STATUS.ACTIVE] },
                                { $eq: ['$$variant.approveStatus', APPROVE_STATUS.APPROVED] },
                                { $lte: [{ $subtract: ['$$variant.stock', { $ifNull: ['$$variant.reservedStock', 0] }] }, 0] },
                            ],
                        },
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
                    $sum: { $cond: [{ $eq: ['$approveStatus', APPROVE_STATUS.PENDING] }, 1, 0] },
                },
                totalVariants: { $sum: { $size: '$variants' } },
                totalPhysicalStockUnits: { $sum: '$inventory.totalStock' },
                sellableStockUnits: { $sum: '$inventory.sellableStock' },
                inactiveVariants: { $sum: '$inventory.inactiveVariants' },
                unapprovedVariants: { $sum: '$inventory.unapprovedVariants' },
                unapprovedProducts: {
                    $sum: {
                        $cond: [
                            { $ne: ['$approveStatus', APPROVE_STATUS.APPROVED] },
                            1,
                            0,
                        ],
                    },
                },
                inStockProducts: {
                    $sum: { $cond: [{ $gt: ['$inventory.sellableStock', 0] }, 1, 0] },
                },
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
        totalPhysicalStockUnits: 0,
        sellableStockUnits: 0,
        inactiveVariants: 0,
        unapprovedVariants: 0,
        unapprovedProducts: 0,
        inStockProducts: 0,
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
    const { title, description, categoryId, status, sectionId } = updates

    const result = validateNewProductImages(product, updates)

    if (!result) {
        const err = new Error("Some images do not belong to this product");
        err.statusCode = 400;
        throw err;
    }

    const { totalImages, deletedImages } = result
    if (deletedImages.length && await Variant.exists({
        productId: product._id,
        isDeleted: { $ne: true },
        image: { $in: deletedImages },
    })) {
        const err = new Error("غيّر صورة الخيارات المرتبطة بهذه الصورة قبل حذفها.");
        err.statusCode = 409;
        throw err;
    }

    if (title !== undefined) product.title = title;
    if (description !== undefined) product.description = description;
    if (categoryId !== undefined) product.categoryId = categoryId;
    if (status !== undefined) product.status = status;
    if (sectionId !== undefined) product.sectionId = sectionId;

    if (Array.isArray(totalImages)) {
        product.images = totalImages;
    }

    if (product.isModified("images")) {
        product.$where = imageWriteFilter(product)
        product.updatedAt = nextImageTimestamp(product)
        try {
            await product.save({ timestamps: false })
        } catch (err) {
            if (err instanceof mongoose.Error.DocumentNotFoundError) throw createError(imageConflict, 409)
            throw err
        }
    } else {
        await product.save();
    }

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
    lockProductImages,
    createProductWithVariants,
    deleteProductWithVariants,
    updateProduct,
    findProduct,
    listSellerProducts,
    getSellerInventoryOverview,
    reserveActiveCategory,
    releaseCategoryReservation
};
