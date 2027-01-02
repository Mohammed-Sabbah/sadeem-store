const mongoose = require("mongoose");
const { normalizeOrderNotes, resolveStoreNotes } = require("../utils/orderNotes");
const Order = require("../models/order.model");
const { assertOwner, assertCartRevision, consumeCart } = require("./cart.service");
const { withWalletIdempotency } = require("./walletIdempotency");
const { generateOrderNumber } = require("./orderNumber.service");
const Product = require("../models/Product")
const Variant = require("../models/Variant")
const Store = require("../models/Store")
const User = require("../models/User")
const Category = require("../models/Category")
const Region = require("../models/Region")
const Transaction = require("../models/Transaction.model")
const OrderGroup = require("../models/OrderGroup.model")
const DeliveryTask = require("../models/delivery.model")
const Hub = require("../models/Hub.model")
const error = require("../utils/error");
const {
    ORDER_STATUS_VALUES,
    STATUS,
    APPROVE_STATUS,
    PAYMENT_METHODS_VALUES,
    PAYMENT_METHODS,
    ORDER_STATUS,
    ORDER_GROUP_STATUS,
    PAYMENT_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    DELIVERY_MODE,
    DELIVERY_LEG_TYPE,
    DELIVERY_LEG_STATUS,
    DELIVERY_TASK_STATUS,
    STORE_TYPE,
    NOTIFICATION_TYPE,
    NOTIFICATION_REFERENCE_MODEL,
} = require("../constants/enums")
const { ROLE } = require("../constants/enums")
const { withMongoTransaction } = require("../config/db");
const { createNotification, notifyCustomer } = require("./notification.service");
const { queueOrderSms } = require("./orderSms.service");
const { escapeRegex } = require("../utils")
const { assertStoreIsOpen, getStoreType } = require("../utils/storeHours");
const { payForOrder, refundOrder, refundOrderItemsCancellation } = require("../services/walletService");
const coupons = require('./coupon.service');
const { normalizeCode } = require('../utils/coupon');
const { normalizeTiming, validateTiming, timingSummary } = require('../utils/orderTiming');
const { buildHebronCreatedAtFilter } = require('../utils/dateRange');
const SORT_FIELDS = ["createdAt", "updatedAt", "totalAmount"];
const ORDER_GROUP_SUMMARY_SELECT = "orderTiming scheduledAt subtotal deliveryFee totalAmount paymentMethod paymentStatus status storeType couponCode couponDiscountAmount couponDiscountPercentage originalPaidAmount";

const attachOrderGroupSummaries = async (orders) => {
    const orderGroupIds = [
        ...new Set(
            orders
                .map((order) => order?.orderGroupId?.toString())
                .filter(Boolean)
        ),
    ];
    const orderGroups = orderGroupIds.length > 0
        ? await OrderGroup.find({ _id: { $in: orderGroupIds } })
            .select(ORDER_GROUP_SUMMARY_SELECT)
            .lean()
        : [];
    const orderGroupsMap = new Map(
        orderGroups.map((group) => [group._id.toString(), { ...group, ...timingSummary(group) }])
    );
    return orders.map((order) => ({
        ...order,
        orderGroup: order?.orderGroupId
            ? (orderGroupsMap.get(order.orderGroupId.toString()) || null)
            : null,
    }));
};
// Sellers only receive the buyer's name and delivery address. Customer contact
// details stay private to the customer, admin and assigned-courier surfaces.
const stripCustomerContact = (order) => {
    if (!order || typeof order !== "object") return order;
    const plain = typeof order.toObject === "function" ? order.toObject() : { ...order };
    delete plain.deliveryPhone;
    if (plain.userId?.phoneNumber !== undefined) {
        const buyer = { ...plain.userId };
        delete buyer.phoneNumber;
        plain.userId = buyer;
    }
    return plain;
};

const { calculateDeliveryFee } = require("./delivery.service");
const {
    assertRegionsAreActive,
    assertStoresHaveActiveRegions,
} = require("./region.service");
const { isMoneyAmount, roundMoney } = require("../utils/wallet");
const { divideByRegion } = require("../utils/order");
const { buildDeliveryPlans, buildRestaurantDeliveryPlan } = require("../utils/deliveryPlan");
const { DELIVERY_REGION_ORDER } = require("../constants/delivery-route");
const {
    cancelTasksForOrders,
    createRestaurantDeliveryTaskForReadyOrder,
    refreshWaitAllForOrderGroup,
    syncOrderGroupStatus,
    assertDriverCanCancelUnavailableItem,
    markDriverTaskOrderCancelled,
    recalculateTaskDriverEarningsForOrderGroups,
} = require("./deliveryTask.service");
const { recordDeliveryPlatformCommissionIfDelivered } = require("./deliveryTask.orderProgression.service");
const {
    createStoreEarning,
    updatePendingStoreEarning,
    cancelPendingStoreEarning,
    reverseProcessedStoreEarning,
} = require("./storeBalance.service");
const { createTransaction } = require("./transaction.service");
const jawwalPayPaymentService = require("./jawwalPayPayment.service");

// Helpers
const resolveExternalDeliveryRouting = async ({
    storeOrders,
    destinationRegionId,
    session,
}) => {
    const hasExternalOrders = storeOrders.some(
        ({ region }) => region !== destinationRegionId
    );
    const activeHubRegionIds = new Set();

    if (!hasExternalOrders) {
        return {
            activeHubRegionIds,
            finalCollectionRegionId: null,
        };
    }

    const activeHubs = await Hub.find({ isActive: true })
        .select("address.region")
        .session(session)
        .lean();

    for (const hub of activeHubs) {
        if (hub.address?.region) {
            activeHubRegionIds.add(hub.address.region);
        }
    }

    const destinationIndex = DELIVERY_REGION_ORDER.indexOf(destinationRegionId);
    let finalCollectionRegionId = null;

    if (activeHubRegionIds.has(destinationRegionId)) {
        finalCollectionRegionId = destinationRegionId;
    } else {
        const customerwardHubRegionIds = DELIVERY_REGION_ORDER
            .slice(0, destinationIndex + 1)
            .reverse();
        const oppositeDirectionHubRegionIds = DELIVERY_REGION_ORDER
            .slice(destinationIndex + 1);

        finalCollectionRegionId = customerwardHubRegionIds
            .find((regionId) => activeHubRegionIds.has(regionId)) ||
            oppositeDirectionHubRegionIds
                .find((regionId) => activeHubRegionIds.has(regionId));
    }

    if (!finalCollectionRegionId) {
        throw error("No active Hub is available for external delivery", 409);
    }

    return {
        activeHubRegionIds,
        finalCollectionRegionId,
    };
};

const validateOrderItems = async (items, session, { reservedQuantitiesByVariantId = null } = {}) => {
    if (!Array.isArray(items) || items.length === 0) {
        throw error("Can't create an empty order");
    }

    const mergedItemsMap = new Map();
    for (const item of items) {
        const key = String(item.variantId);
        const qty = item?.quantity;
        if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1000) {
            throw error("Order item quantity must be a positive whole number", 400);
        }
        const mergedQuantity = (mergedItemsMap.get(key)?.quantity || 0) + qty;
        if (mergedQuantity > 1000) {
            throw error("Order item quantity must be a positive whole number", 400);
        }
        mergedItemsMap.set(key, {
            variantId: item.variantId,
            quantity: mergedQuantity,
        });
    }
    const normalizedItems = Array.from(mergedItemsMap.values());

    const filters = {
        isDeleted: false,
        status: STATUS.ACTIVE,
        approveStatus: APPROVE_STATUS.APPROVED,
    };

    const validatedItems = await Promise.all(
        normalizedItems.map(async ({ variantId, quantity }) => {

            // 1. Find the variant
            const variant = await Variant.findOne({
                _id: variantId,
                ...filters,
            }).session(session);

            if (!variant) {
                throw error('أحد أصناف السلة لم يعد متاحاً. راجع السلة قبل تأكيد الطلب.', 409);
            }

            // 2. Find the product associated with the variant
            const product = await Product.findOne({
                _id: variant.productId,
                ...filters,
            }).session(session);

            if (!product) {
                throw error('أحد أصناف السلة لم يعد متاحاً. راجع السلة قبل تأكيد الطلب.', 409);
            }

            const store = await Store.findById(product.storeId)
                .select("storeType")
                .session(session)
                .lean();
            if (!store) {
                throw error('أحد أصناف السلة لم يعد متاحاً. راجع السلة قبل تأكيد الطلب.', 409);
            }
            const isRestaurant = getStoreType(store) === STORE_TYPE.RESTAURANT;

            if (!isRestaurant && product.categoryId) {
                const category = await Category.findOne({
                    _id: product.categoryId,
                    isActive: true,
                }).session(session);
                if (!category) {
                    throw error('أحد أصناف السلة لم يعد متاحاً. راجع السلة قبل تأكيد الطلب.', 409);
                }
            } else if (!isRestaurant) {
                throw error('أحد أصناف السلة لم يعد متاحاً. راجع السلة قبل تأكيد الطلب.', 409);
            }

            if (!isRestaurant) {
                const ownReservedQuantity = reservedQuantitiesByVariantId
                    ? (reservedQuantitiesByVariantId.get(String(variant._id)) || 0)
                    : 0;
                const otherReservedStock = Math.max(0, (variant.reservedStock || 0) - ownReservedQuantity);
                const availableStock = variant.stock - otherReservedStock;
                if (variant.stock < quantity || availableStock < quantity) {
                    throw error("Insufficient Stock");
                }
            }

            if (!isMoneyAmount(variant.price)) {
                throw error("Product price has invalid monetary precision", 409);
            }

            const unitPrice = roundMoney(variant.price);
            return {
                productId: product._id,
                variantId: variant._id,
                productTitle: product.title,
                variantDetails: JSON.stringify(
                    variant.attributes instanceof Map
                        ? Object.fromEntries(Array.from(variant.attributes.entries()))
                        : (variant.attributes || {})
                ),
                storeId: product.storeId,
                image: variant.image,
                quantity,
                unitPrice,
                subtotal: roundMoney(unitPrice * quantity),
            };
        })
    );

    return {
        orderItems: validatedItems,
    };
};

const divideByStore = async (items, session) => {
    const storeMap = new Map();

    // 1. Group items by store
    for (const item of items) {
        const storeId = item.storeId.toString();

        if (!storeMap.has(storeId)) {
            storeMap.set(storeId, {
                storeId: item.storeId,
                items: [],
                subtotal: 0
            });
        }

        const storeOrder = storeMap.get(storeId);

        storeOrder.items.push(item);
        storeOrder.subtotal += item.subtotal;
    }

    // 2. Verify each unique store
    const storeIds = [...storeMap.keys()];

    const stores = await Store.find({
        _id: { $in: storeIds },
        status: STATUS.ACTIVE,
        isDeleted: false,
        approveStatus: APPROVE_STATUS.APPROVED,
    })
        .select("_id name ownerId storeType openingTime closingTime isTemporarilyPaused address.region address.coordinates")
        .session(session)
        .lean();

    if (stores.length !== storeIds.length) {
        throw error("One or more stores are invalid or inactive");
    }

    const ownerIds = [...new Set(stores.map(store => store.ownerId?.toString()).filter(Boolean))];
    const activeOwnersCount = await User.countDocuments({
        _id: { $in: ownerIds },
        role: ROLE.SELLER,
        status: STATUS.ACTIVE,
        isDeleted: false,
    }).session(session);
    if (activeOwnersCount !== ownerIds.length) {
        throw error("One or more stores are invalid or inactive");
    }

    await assertStoresHaveActiveRegions(stores, session);

    // 3. Attach regionId to each store order
    const storeRegionMap = new Map(
        stores.map(store => [
            store._id.toString(),
            {
                region: store.address.region,
                storePoint: store.address.coordinates,
                storeType: getStoreType(store),
                openingTime: store.openingTime,
                closingTime: store.closingTime,
                isTemporarilyPaused: store.isTemporarilyPaused,
                ownerId: store.ownerId,
                storeName: store.name,
            }
        ])
    );

    return Array.from(storeMap.values()).map(storeOrder => ({
        ...storeOrder,
        subtotal: roundMoney(storeOrder.subtotal),
        ...storeRegionMap.get(storeOrder.storeId.toString())
    }));
};

const createStoresOrders = async ({ orders, userId, orderGroupId, deliveryPhone, deliveryRecipientName = null, deliveryAddress, paymentStatus, notesByStore }, session) => {
    const createdOrders = [];

    for (const order of orders) {
        const [createdOrder] = await Order.create([{
            orderNumber: await generateOrderNumber(session),
            customerNote: notesByStore[String(order.storeId)] || "",
            storeId: order.storeId,
            storeType: order.storeType || STORE_TYPE.GENERAL,
            userId,
            orderGroupId,
            items: order.items,
            subtotal: order.subtotal,
            deliveryPhone,
            ...(deliveryRecipientName ? { deliveryRecipientName } : {}),
            deliveryAddress,
            deliveryPlan: order.deliveryPlan,
            paymentStatus: paymentStatus || PAYMENT_STATUS.PAID,
        }], { session });

        createdOrders.push(createdOrder);
    }

    return createdOrders;
}

const calculateTotalOrdersAmount = (storeOrders, deliveryFee) => {
    const subtotal = roundMoney(storeOrders.reduce(
        (total, order) => total + order.subtotal,
        0
    ));

    return {
        subtotal,
        totalAmount: subtotal ? roundMoney(subtotal + deliveryFee) : subtotal
    };
}

const calculateOrderTotals = async ({
    items,
    deliveryAddress,
    session,
    timing,
    submittedAt,
    isPaidSettlement = false,
    reservedQuantitiesByVariantId = null,
}) => {
    await assertRegionsAreActive([deliveryAddress?.region], session);
    const { orderItems } = await validateOrderItems(items, session, {
        reservedQuantitiesByVariantId,
    });
    const storeOrders = await divideByStore(orderItems, session);
    const hasRestaurant = storeOrders.some(
        (storeOrder) => storeOrder.storeType === STORE_TYPE.RESTAURANT
    );
    const hasGeneral = storeOrders.some(
        (storeOrder) => storeOrder.storeType !== STORE_TYPE.RESTAURANT
    );
    if (hasRestaurant && hasGeneral) {
        throw error("Cannot mix restaurant and general store items in one order", 400);
    }
    if (hasRestaurant && storeOrders.length > 1) {
        throw error("Restaurant orders must contain items from one restaurant only", 400);
    }
    if (!hasRestaurant && (
        !DELIVERY_REGION_ORDER.includes(deliveryAddress?.region) ||
        storeOrders.some(({ region }) => !DELIVERY_REGION_ORDER.includes(region))
    )) {
        throw error('التوصيل غير متاح إلى منطقة متجر أو عميل محددة.', 409);
    }
    const now = new Date();
    if (!isPaidSettlement) {
        for (const storeOrder of storeOrders) {
            // A temporary pause and restaurant hours apply to new checkouts before payment capture.
            assertStoreIsOpen(storeOrder, now);
        }
    }
    validateTiming(timing, storeOrders, submittedAt, isPaidSettlement);
    const deliveryFee = await calculateDeliveryFee(storeOrders, deliveryAddress);
    const totals = calculateTotalOrdersAmount(storeOrders, deliveryFee);

    return { orderItems, storeOrders, deliveryFee, ...totals };
};

const calculateOrderTotal = async ({ items, deliveryAddress, userId, couponCode, orderTiming, scheduledAt }) => {
    const timing = normalizeTiming({ orderTiming, scheduledAt });
    const { subtotal, deliveryFee, totalAmount, storeOrders } = await calculateOrderTotals({
        timing, submittedAt: new Date(),
        items,
        deliveryAddress
    });

    if (couponCode !== undefined) {
        const discount = await coupons.priceCoupon(couponCode, userId, { subtotal, deliveryFee, storeOrders, deliveryAddress });
        return { ...timing, subtotal, deliveryFee, ...discount };
    }
    return { ...timing, subtotal, deliveryFee, totalAmount };
};

const calculateOrderSubtotal = (order) => roundMoney(order.items
    .filter(item => item.status === STATUS.ACTIVE)
    .reduce((sum, item) => sum + item.subtotal, 0))

const cancelItem = (order, variantId, { cancellationReason, cancelledBy } = {}) => {
    const orderItem = order.items.find(
        item => item.variantId.toString() === variantId &&
            item.status === STATUS.ACTIVE
    );
    if (!orderItem)
        throw error("Order Item Not Found")
    orderItem.status = STATUS.IN_ACTIVE
    orderItem.cancellationReason = cancellationReason || orderItem.cancellationReason
    orderItem.cancelledAt = new Date()
    orderItem.cancelledBy = cancelledBy || orderItem.cancelledBy
    return {
        variantId: orderItem.variantId,
        productId: orderItem.productId,
        quantity: orderItem.quantity,
    }
}

const decreaseVariantsStock = async (items, session) => {
    const decreaseVariantStock = async (item, session) => {
        const variant = await Variant.findOneAndUpdate(
            {
                _id: item.variantId,
                productId: item.productId,
                status: STATUS.ACTIVE,
                approveStatus: APPROVE_STATUS.APPROVED,
                isDeleted: false,
                $expr: {
                    $gte: [
                        { $subtract: ["$stock", { $ifNull: ["$reservedStock", 0] }] },
                        item.quantity,
                    ],
                },
            },
            {
                $inc: { stock: -item.quantity },
            },
            { session, new: true }
        );

        if (!variant) {
            throw error("Insufficient Stock or invalid variant");
        }
    };
    await Promise.all(
        items.map(async (item) => {
            await decreaseVariantStock(item, session)
        })
    )
}

const increaseVariantsStock = async (items, session) => {
    const increaseVariantStock = async (item, session) => {
        const variant = await Variant.findOneAndUpdate(
            {
                _id: item.variantId,
                productId: item.productId,
            },
            {
                $inc: { stock: +item.quantity },
            },
            { session, new: true }
        );

        if (!variant) {
            throw error("Purchased variant no longer exists; stock cannot be restored", 409);
        }
    }

    await Promise.all(
        items.map(async (item) => {
            await increaseVariantStock(item, session)
        })
    )

}

const payWithWallet = async (orderGroup, session, idempotencyKey) => {
    await payForOrder({
        orderGroupId: orderGroup._id,
        userId: orderGroup.userId,
        amount: orderGroup.totalAmount,
        idempotencyKey,
    }, session)
}

const proccessPayment = async (orderGroup, session, idempotencyKey) => {
    if (!PAYMENT_METHODS_VALUES.includes(orderGroup.paymentMethod))
        throw error("Invalid Payment Method")

    switch (orderGroup.paymentMethod) {
        case PAYMENT_METHODS.WALLET:
            await payWithWallet(orderGroup, session, idempotencyKey)
            break;
        case PAYMENT_METHODS.JAWWALPAY:
            break;
        default: throw error("Invalid Payment Method")
    }
}

const listOrders = async ({
    actor,
    status,
    search,
    startDate,
    endDate,
    createdFrom,
    createdTo,
    userId,
    buyerId,
    orderNumber,
    storeId,
    page = 1,
    offset,
    limit = 10,
    sortBy = "createdAt",
    sortOrder = "desc",
}, { sellerOpenStatus = false } = {}) => {
    if (!actor?.id || !actor?.role) {
        throw error("Authentication required", 401);
    }

    const query = {};

    // 1. Apply access restrictions based on the authenticated role.
    switch (actor.role) {
        case ROLE.USER:
            query.userId = actor._id;
            break;

        case ROLE.SELLER:
            if (!storeId) {
                throw error("Store not found", 404);
            }

            query.storeId = storeId;
            break;

        case ROLE.ADMIN:
            // Admin can list orders across the marketplace.
            const buyerFilter = userId || buyerId;
            if (buyerFilter) {
                if (!mongoose.isValidObjectId(buyerFilter)) {
                    throw error("Invalid user ID", 400);
                }

                query.userId = buyerFilter;
            }

            if (storeId) {
                if (!mongoose.isValidObjectId(storeId)) {
                    throw error("Invalid store ID", 400);
                }

                query.storeId = storeId;
            }
            break;

        default:
            throw error("Forbidden", 403);
    }

    // 2. Filter by order status.
    if (sellerOpenStatus) {
        if (actor.role !== ROLE.SELLER || status) {
            throw error("Invalid order status", 400);
        }
        query.status = { $in: ORDER_STATUS_VALUES.filter(value =>
            value !== ORDER_STATUS.DELIVERED && value !== ORDER_STATUS.CANCELLED
        ) };
    } else if (status) {
        if (!ORDER_STATUS_VALUES.includes(status)) {
            throw error("Invalid order status", 400);
        }
        query.status = status;
    }

    // 3. Search by order number, product title, customer, store, or phone.
    if (search?.trim()) {
        const trimmedSearch = search.trim();
        const searchRegex = new RegExp(
            escapeRegex(trimmedSearch),
            "i"
        );
        const searchOr = [
            { orderNumber: searchRegex },
            { "items.productTitle": searchRegex },
        ];
        if (actor.role === ROLE.ADMIN) {
            searchOr.push({ deliveryPhone: searchRegex });
            const [matchingStoreIds, matchingUserIds] = await Promise.all([
                Store.find({ name: searchRegex }).distinct("_id"),
                User.find({
                    $or: [{ name: searchRegex }, { phoneNumber: searchRegex }],
                }).distinct("_id"),
            ]);
            if (matchingStoreIds.length) {
                searchOr.push({ storeId: { $in: matchingStoreIds } });
            }
            if (matchingUserIds.length) {
                searchOr.push({ userId: { $in: matchingUserIds } });
            }
            const hexCandidate = trimmedSearch.replace(/^#/, "");
            if (/^[a-f0-9]{4,24}$/i.test(hexCandidate)) {
                searchOr.push({
                    $expr: {
                        $regexMatch: {
                            input: { $toString: "$orderGroupId" },
                            regex: `${hexCandidate}$`,
                            options: "i",
                        },
                    },
                });
            }
        }
        query.$or = searchOr;
    }

    if (orderNumber?.trim()) {
        query.orderNumber = new RegExp(
            `^${escapeRegex(orderNumber.trim())}$`,
            "i"
        );
    }

    // 4. Filter by creation date (Asia/Hebron calendar boundaries for YYYY-MM-DD).
    const dateFrom = startDate || createdFrom;
    const dateTo = endDate || createdTo;
    if (dateFrom || dateTo) {
        const { filter: dateFilter, invalid } = buildHebronCreatedAtFilter(dateFrom, dateTo);
        if (invalid === "start") throw error("Invalid start date", 400);
        if (invalid === "end") throw error("Invalid end date", 400);
        if (invalid === "range") throw error("Start date must be before end date", 400);
        query.createdAt = dateFilter;
    }

    // 5. Validate pagination.
    page = Number(page);
    limit = Number(limit);

    if (
        !Number.isInteger(page) ||
        !Number.isInteger(limit) ||
        page < 1 ||
        limit < 1
    ) {
        throw error("Invalid pagination parameters", 400);
    }

    limit = Math.min(limit, 100);
    const skip = offset === undefined
        ? (page - 1) * limit
        : Number(offset);

    if (!Number.isInteger(skip) || skip < 0) {
        throw error("Invalid pagination parameters", 400);
    }

    // 6. Whitelist sorting fields and direction.
    if (!SORT_FIELDS.includes(sortBy)) {
        sortBy = "createdAt";
    }

    const sortDirection = sortOrder === "asc" ? 1 : -1;
    const sortField = sortBy === "totalAmount" ? "_effectiveTotalAmount" : sortBy;

    // 7. Fetch results and total count.
    const baseQueryWithoutStatus = { ...query };
    delete baseQueryWithoutStatus.status;

    let orders;
    let totalOrders;
    if (sortBy === "totalAmount") {
        const pipeline = [
            { $match: query },
            {
                $lookup: {
                    from: "ordergroups",
                    localField: "orderGroupId",
                    foreignField: "_id",
                    as: "_orderGroup",
                },
            },
            {
                $addFields: {
                    _effectiveTotalAmount: {
                        $ifNull: [
                            { $arrayElemAt: ["$_orderGroup.totalAmount", 0] },
                            "$subtotal",
                        ],
                    },
                },
            },
            {
                $lookup: {
                    from: "stores",
                    localField: "storeId",
                    foreignField: "_id",
                    as: "_store",
                },
            },
            {
                $lookup: {
                    from: "users",
                    localField: "userId",
                    foreignField: "_id",
                    as: "_user",
                },
            },
            {
                $set: {
                    storeId: {
                        $arrayElemAt: [
                            {
                                $map: {
                                    input: "$_store",
                                    as: "store",
                                    in: {
                                        _id: "$$store._id",
                                        name: "$$store.name",
                                        logo: "$$store.logo",
                                        storeType: "$$store.storeType",
                                    },
                                },
                            },
                            0,
                        ],
                    },
                    userId: {
                        $arrayElemAt: [
                            {
                                $map: {
                                    input: "$_user",
                                    as: "user",
                                    in: {
                                        _id: "$$user._id",
                                        name: "$$user.name",
                                        phoneNumber: "$$user.phoneNumber",
                                    },
                                },
                            },
                            0,
                        ],
                    },
                    orderGroup: {
                        $arrayElemAt: [
                            {
                                $map: {
                                    input: "$_orderGroup",
                                    as: "group",
                                    in: {
                                        _id: "$$group._id",
                                        orderTiming: { $ifNull: ["$$group.orderTiming", "immediate"] },
                                        scheduledAt: { $ifNull: ["$$group.scheduledAt", null] },
                                        subtotal: "$$group.subtotal",
                                        couponCode: "$$group.couponCode",
                                        originalPaidAmount: "$$group.originalPaidAmount",
                                        couponDiscountAmount: "$$group.couponDiscountAmount",
                                        couponDiscountPercentage: "$$group.couponDiscountPercentage",
                                        deliveryFee: "$$group.deliveryFee",
                                        totalAmount: "$$group.totalAmount",
                                        paymentMethod: "$$group.paymentMethod",
                                        paymentStatus: "$$group.paymentStatus",
                                        status: "$$group.status",
                                    },
                                },
                            },
                            0,
                        ],
                    },
                },
            },
            { $sort: { [sortField]: sortDirection, _id: -1 } },
            { $skip: skip },
            { $limit: limit },
            { $unset: ["_orderGroup", "_store", "_user", "_effectiveTotalAmount"] },
        ];
        [orders, totalOrders] = await Promise.all([
            Order.aggregate(pipeline),
            Order.countDocuments(query),
        ]);
    } else {
        [orders, totalOrders] = await Promise.all([
            Order.find(query)
                .select("+customerNote")
                .sort({ [sortField]: sortDirection, _id: -1 })
                .skip(skip)
                .limit(limit)
                .populate("storeId", "name logo storeType")
                .populate("userId", "name phoneNumber")
                .lean(),
            Order.countDocuments(query),
        ]);
        orders = await attachOrderGroupSummaries(orders);
    }

    let adminMeta = {};
    if (actor.role === ROLE.ADMIN) {
        const [regions, statusAgg, financialAgg, deliveryFeesAgg] = await Promise.all([
            Region.find({}).select("id name cities").lean(),
            Order.aggregate([
                { $match: baseQueryWithoutStatus },
                { $group: { _id: "$status", count: { $sum: 1 } } },
            ]),
            Order.aggregate([
                { $match: query },
                {
                    $group: {
                        _id: null,
                        totalOrdersCount: { $sum: 1 },
                        deliveredOrdersCount: {
                            $sum: { $cond: [{ $eq: ["$status", ORDER_STATUS.DELIVERED] }, 1, 0] },
                        },
                        cancelledOrdersCount: {
                            $sum: { $cond: [{ $eq: ["$status", ORDER_STATUS.CANCELLED] }, 1, 0] },
                        },
                        totalGrossSubtotal: {
                            $sum: {
                                $cond: [{ $ne: ["$status", ORDER_STATUS.CANCELLED] }, "$subtotal", 0],
                            },
                        },
                        deliveredSubtotal: {
                            $sum: {
                                $cond: [{ $eq: ["$status", ORDER_STATUS.DELIVERED] }, "$subtotal", 0],
                            },
                        },
                        totalPlatformCommission: {
                            $sum: {
                                $cond: [
                                    { $ne: ["$status", ORDER_STATUS.CANCELLED] },
                                    { $ifNull: ["$financialSnapshot.commissionAmount", 0] },
                                    0,
                                ],
                            },
                        },
                        realizedPlatformCommission: {
                            $sum: {
                                $cond: [
                                    { $eq: ["$status", ORDER_STATUS.DELIVERED] },
                                    { $ifNull: ["$financialSnapshot.commissionAmount", 0] },
                                    0,
                                ],
                            },
                        },
                        totalStoreNetEarnings: {
                            $sum: {
                                $cond: [
                                    { $ne: ["$status", ORDER_STATUS.CANCELLED] },
                                    { $ifNull: ["$financialSnapshot.storeNetEarnings", 0] },
                                    0,
                                ],
                            },
                        },
                        totalRefundedAmount: {
                            $sum: { $ifNull: ["$financialSnapshot.refundedEligibleAmount", 0] },
                        },
                    },
                },
            ]),
            query.status === ORDER_STATUS.CANCELLED
                ? Promise.resolve([])
                : Order.aggregate([
                    {
                        $match: query.status
                            ? query
                            : { ...query, status: { $ne: ORDER_STATUS.CANCELLED } },
                    },
                    { $group: { _id: "$orderGroupId" } },
                    {
                        $lookup: {
                            from: "ordergroups",
                            localField: "_id",
                            foreignField: "_id",
                            as: "og",
                        },
                    },
                    { $unwind: { path: "$og", preserveNullAndEmptyArrays: false } },
                    { $match: { "og.status": { $ne: ORDER_GROUP_STATUS.CANCELLED } } },
                    {
                        $project: {
                            _id: 1,
                            deliveryFee: { $ifNull: ["$og.deliveryFee", 0] },
                            totalAmount: { $ifNull: ["$og.totalAmount", 0] },
                            paymentMethod: "$og.paymentMethod",
                            couponDiscountAmount: "$og.couponDiscountAmount",
                            returnedCouponDiscount: "$og.returnedCouponDiscount",
                            status: "$og.status",
                        },
                    },
                ]),
        ]);

        const regionNameById = new Map();
        const cityNameById = new Map();
        for (const reg of regions) {
            if (reg.id && reg.name) regionNameById.set(reg.id, reg.name);
            for (const city of reg.cities || []) {
                if (city.id && city.name) cityNameById.set(city.id, city.name);
            }
        }

        orders = orders.map((o) => {
            const regId = o.deliveryAddress?.region;
            const cityId = o.deliveryAddress?.city;
            return {
                ...o,
                deliveryRegionName: regionNameById.get(regId) || regId || "",
                deliveryCityName: cityNameById.get(cityId) || regionNameById.get(regId) || cityId || "",
            };
        });

        const byStatus = new Map(statusAgg.map((r) => [r._id, r.count]));
        const statusCounts = {
            all: statusAgg.reduce((sum, r) => sum + r.count, 0),
            pending: byStatus.get(ORDER_STATUS.PENDING) || 0,
            preparing: byStatus.get(ORDER_STATUS.PREPARING) || 0,
            ready: byStatus.get(ORDER_STATUS.READY) || 0,
            collecting: byStatus.get(ORDER_STATUS.COLLECTING) || 0,
            collected: byStatus.get(ORDER_STATUS.COLLECTED) || 0,
            in_delivery: byStatus.get(ORDER_STATUS.IN_DELIVERY) || 0,
            delivered: byStatus.get(ORDER_STATUS.DELIVERED) || 0,
            cancelled: byStatus.get(ORDER_STATUS.CANCELLED) || 0,
        };

        const matchingOgRows = deliveryFeesAgg || [];
        const totalDeliveryFees = matchingOgRows.reduce((s, r) => s + Number(r.deliveryFee || 0), 0);
        const walletGroups = matchingOgRows.filter((r) => r.paymentMethod === PAYMENT_METHODS.WALLET);
        const jawwalGroups = matchingOgRows.filter((r) => r.paymentMethod === PAYMENT_METHODS.JAWWALPAY);
        const deliveredOgIds = new Set(
            matchingOgRows
                .filter((r) => r.status === ORDER_GROUP_STATUS.DELIVERED)
                .map((r) => r._id.toString())
        );
        const deliveredDeliveryCommission = matchingOgRows
            .filter((r) => r.status === ORDER_GROUP_STATUS.DELIVERED)
            .reduce((sum, r) => {
                const fee = Number(r.deliveryFee || 0);
                const driverPool = Math.round(Math.round(fee * 100) * 70 / 100) / 100;
                return Number((sum + (fee - driverPool)).toFixed(2));
            }, 0);

        const jawwalGroupIds = jawwalGroups.map((r) => r._id.toString());
        const jawwalTxRows = jawwalGroupIds.length
            ? await Transaction.find({
                  type: TRANSACTION_TYPE.JAWAL_PAY_COMMISSION,
                  status: TRANSACTION_STATUS.APPROVED,
                  referenceId: { $in: jawwalGroupIds },
              })
                  .select("amount referenceId")
                  .lean()
            : [];
        const jawwalCommissionAmount = jawwalTxRows.reduce((s, t) => s + Number(t.amount || 0), 0);
        const deliveredJawwalCommission = jawwalTxRows
            .filter((t) => deliveredOgIds.has(String(t.referenceId)))
            .reduce((s, t) => s + Number(t.amount || 0), 0);

        const fin = financialAgg[0] || {};
        const totalOrdersCount = Number(fin.totalOrdersCount || 0);
        const deliveredOrdersCount = Number(fin.deliveredOrdersCount || 0);
        const cancelledOrdersCount = Number(fin.cancelledOrdersCount || 0);
        const realizedPlatformCommission = Number((fin.realizedPlatformCommission || 0).toFixed(2));
        const campaign = await coupons.campaignCosts(matchingOgRows.filter(g => g.status === ORDER_GROUP_STATUS.DELIVERED));
        const netPlatformProfit = Number(
            (realizedPlatformCommission + deliveredDeliveryCommission - deliveredJawwalCommission - campaign.campaignCost).toFixed(2)
        );

        adminMeta = {
            statusCounts,
            summary: {
                totalOrdersCount,
                activeOrdersCount: Math.max(0, totalOrdersCount - deliveredOrdersCount - cancelledOrdersCount),
                deliveredOrdersCount,
                cancelledOrdersCount,
                totalGrossSubtotal: Number((fin.totalGrossSubtotal || 0).toFixed(2)),
                deliveredSubtotal: Number((fin.deliveredSubtotal || 0).toFixed(2)),
                totalDeliveryFees: Number(totalDeliveryFees.toFixed(2)),
                totalPlatformCommission: Number((fin.totalPlatformCommission || 0).toFixed(2)),
                realizedPlatformCommission,
                deliveredDeliveryCommission: Number(deliveredDeliveryCommission.toFixed(2)),
                jawwalCommissionAmount: Number(jawwalCommissionAmount.toFixed(2)),
                deliveredJawwalCommission: Number(deliveredJawwalCommission.toFixed(2)),
                netPlatformProfit,
                ...campaign,
                walletOrdersCount: walletGroups.length,
                walletTotalAmount: Number(
                    walletGroups.reduce((s, r) => s + Number(r.totalAmount || 0), 0).toFixed(2)
                ),
                jawwalOrdersCount: jawwalGroups.length,
                jawwalTotalAmount: Number(
                    jawwalGroups.reduce((s, r) => s + Number(r.totalAmount || 0), 0).toFixed(2)
                ),
                totalStoreNetEarnings: Number((fin.totalStoreNetEarnings || 0).toFixed(2)),
                totalRefundedAmount: Number((fin.totalRefundedAmount || 0).toFixed(2)),
            },
        };
    }

    if (actor.role === ROLE.SELLER) {
        orders = orders.map(stripCustomerContact);
    }

    return {
        orders,
        pagination: {
            page: Math.floor(skip / limit) + 1,
            offset: skip,
            limit,
            totalOrders,
            totalPages: Math.ceil(totalOrders / limit),
            hasNextPage: skip + limit < totalOrders,
            hasPreviousPage: skip > 0,
        },
        ...adminMeta,
    };
};

const listOrder = async ({ orderId, actor, storeId }) => {
    const filter = { _id: orderId };
    switch (actor.role) {
        case ROLE.USER:
            filter.userId = actor._id;
            break;

        case ROLE.SELLER:
            if (!storeId) throw error("Store Not Found");
            filter.storeId = storeId;
            break;

        case ROLE.ADMIN:
            // Admin can access any order
            break;

        default:
            throw error("Forbidden", 403);
    }

    const order = await Order.findOne(filter)
        .select("+customerNote")
        .populate("storeId", "name logo storeType")
        .populate("userId", "name phoneNumber")
        .lean();

    if (!order) throw error("Order Not Found");

    const [enrichedOrder] = await attachOrderGroupSummaries([order]);
    return actor.role === ROLE.SELLER
        ? stripCustomerContact(enrichedOrder)
        : enrichedOrder;
};

const prepareAndValidateCheckout = async ({
    items,
    deliveryAddress,
    expectedSubtotal,
    session,
    timing,
    submittedAt,
    isPaidSettlement = false,
    reservedQuantitiesByVariantId = null,
}) => {
    const { orderItems, storeOrders, deliveryFee, totalAmount, subtotal } =
        await calculateOrderTotals({
            items,
            deliveryAddress,
            session,
            timing, submittedAt,
            isPaidSettlement,
            reservedQuantitiesByVariantId,
        });
    const isRestaurantOrder = storeOrders.length === 1 &&
        storeOrders[0].storeType === STORE_TYPE.RESTAURANT;

    let plannedStoreOrders;
    if (isRestaurantOrder) {
        plannedStoreOrders = [
            buildRestaurantDeliveryPlan(storeOrders[0], deliveryAddress),
        ];
    } else {
        if (!DELIVERY_REGION_ORDER.includes(deliveryAddress.region) ||
            storeOrders.some(({ region }) => !DELIVERY_REGION_ORDER.includes(region))) {
            throw error('التوصيل غير متاح إلى منطقة متجر أو عميل محددة.', 409);
        }

        const {
            activeHubRegionIds,
            finalCollectionRegionId,
        } = await resolveExternalDeliveryRouting({
            storeOrders,
            destinationRegionId: deliveryAddress.region,
            session,
        });

        try {
            plannedStoreOrders = buildDeliveryPlans(
                storeOrders,
                deliveryAddress.region,
                activeHubRegionIds,
                finalCollectionRegionId
            );
        } catch (planError) {
            if (planError instanceof TypeError) {
                throw error(planError.message, 409);
            }
            throw planError;
        }
    }
    if (!isPaidSettlement && items.some(item => item.expectedUnitPrice !== undefined &&
        orderItems.find(row => String(row.variantId) === String(item.variantId))?.unitPrice !== item.expectedUnitPrice)) {
        throw error('تغير سعر أحد الأصناف. راجع الأسعار والإجمالي ثم أكّد الطلب مجدداً.', 409);
    }
    if (expectedSubtotal !== undefined &&
        (!Number.isFinite(expectedSubtotal) || Number(expectedSubtotal) !== subtotal)) {
        throw error('تغيرت السلة. حدّثها ثم راجع طلبك وأكّده مجدداً.', 409);
    }

    return {
        orderItems,
        storeOrders,
        deliveryFee,
        totalAmount,
        subtotal,
        isRestaurantOrder,
        plannedStoreOrders,
        deliveryAddress,
        timing,
    };
};

const persistOrderGroupAndOrders = async ({
    notesByStore,
    timing,
    userId,
    cartRevision,
    deliveryAddress,
    deliveryPhone,
    deliveryRecipientName = null,
    paymentMethod,
    paymentStatus,
    externalPaymentReference = null,
    plannedStoreOrders,
    orderItems,
    subtotal,
    deliveryFee,
    totalAmount,
    isRestaurantOrder,
    idempotencyKey,
    reservation = null,
    paymentUsage = null,
    inventoryMode = "decrement",
    reservationPaymentId = null,
    session,
}) => {
    const groupId = new mongoose.Types.ObjectId();
    const usage = reservation
        ? await coupons.reserve(reservation, { orderGroupId: groupId }, session)
        : paymentUsage;
    if (paymentUsage) {
        paymentUsage.orderGroupId = groupId;
        await paymentUsage.save({ session });
    }
    const [orderGroup] = await OrderGroup.create(
        [{
            userId,
            _id: groupId,
            ...timing,
            ...(usage ? {
                originalPaidAmount: usage.snapshot.originalTotalAmount,
                couponUsageId: usage._id,
                couponCode: usage.snapshot.code,
                couponDiscountAmount: usage.snapshot.originalDiscountAmount,
                couponDiscountPercentage: usage.snapshot.discountPercentage,
            } : {}),
            storeType: isRestaurantOrder ? STORE_TYPE.RESTAURANT : STORE_TYPE.GENERAL,
            deliveryAddress,
            deliveryPhone,
            ...(deliveryRecipientName ? { deliveryRecipientName } : {}),
            paymentMethod,
            subtotal,
            deliveryFee,
            totalAmount,
            paymentStatus,
            externalPaymentReference,
        }],
        { session }
    );

    await proccessPayment(orderGroup, session, idempotencyKey);

    const subOrders = await createStoresOrders({
        notesByStore,
        orders: plannedStoreOrders,
        userId,
        orderGroupId: orderGroup._id,
        deliveryAddress,
        deliveryPhone,
        deliveryRecipientName,
        paymentStatus,
    }, session);

    const ownerByStoreId = new Map(
        plannedStoreOrders.map((storeOrder) => [
            storeOrder.storeId.toString(),
            storeOrder.ownerId,
        ])
    );
    for (const order of subOrders) {
        const storeOwnerId = ownerByStoreId.get(order.storeId.toString());
        if (!storeOwnerId) {
            throw error("Store owner could not be resolved", 409);
        }
        await notifyCustomer(NOTIFICATION_TYPE.ORDER_CONFIRMED, order, session);
        await createNotification({
            recipientId: storeOwnerId,
            recipientRole: ROLE.SELLER,
            type: NOTIFICATION_TYPE.STORE_NEW_ORDER,
            orderGroup,
            reference: {
                model: NOTIFICATION_REFERENCE_MODEL.ORDER,
                id: order._id,
            },
            eventKey: `STORE_NEW_ORDER:${order._id.toString()}`,
            session,
        });
    }

    for (const order of subOrders) {
        await createStoreEarning({ order, session });
    }

    orderGroup.orders = subOrders.map((subOrder) => subOrder._id);
    await orderGroup.save({ session });

    if (inventoryMode === "reservation") {
        if (!reservationPaymentId) throw error("Jawwal Pay reservation is required", 409);
        await jawwalPayPaymentService.convertJawwalReservation({
            paymentId: reservationPaymentId,
            orderItems,
            skipInventory: isRestaurantOrder,
            session,
        });
    } else if (!isRestaurantOrder) {
        await decreaseVariantsStock(orderItems, session);
    }
    await consumeCart(userId, orderItems, cartRevision, session, {
        ignoreRevisionMismatch: inventoryMode === "reservation",
    });

    await queueOrderSms(orderGroup, plannedStoreOrders, session);
    return { createdOrderGroup: orderGroup, createdOrders: subOrders };
};

const finalizeJawwalPaidOrder = async ({ payment, session }) => {
    const payload = payment?.checkoutPayload || {};
    const {
        cartRevision,
        expectedSubtotal,
        items,
        deliveryAddress,
        deliveryPhone,
        deliveryRecipientName = null,
        idempotencyKey,
    } = payload;
    const reservedQuantitiesByVariantId = new Map();
    if (!payment?.reservationReleasedAt && !payment?.reservationConvertedAt) {
        for (const item of payment?.reservationItems || []) {
            const key = String(item.variantId);
            reservedQuantitiesByVariantId.set(
                key,
                (reservedQuantitiesByVariantId.get(key) || 0) + Number(item.quantity || 0)
            );
        }
    }
    const prepared = await prepareAndValidateCheckout({
        items,
        deliveryAddress,
        expectedSubtotal,
        session,
        timing: normalizeTiming(payload),
        isPaidSettlement: true,
        reservedQuantitiesByVariantId,
    });
    const paymentUsage = payload.couponCode ? await coupons.loadReservation(payment, prepared, session) : null;
    if (paymentUsage) prepared.totalAmount = paymentUsage.snapshot.originalTotalAmount;
    if (roundMoney(prepared.totalAmount) !== roundMoney(payment.amount)) {
        throw error("Captured payment amount does not match current order total", 409);
    }
    return persistOrderGroupAndOrders({
        notesByStore: payload.customerNotesByStore || {},
        userId: payment.userId,
        cartRevision,
        deliveryAddress,
        deliveryPhone,
        deliveryRecipientName,
        paymentMethod: PAYMENT_METHODS.JAWWALPAY,
        paymentStatus: PAYMENT_STATUS.PAID,
        externalPaymentReference: payment.externalReference || payment.paymentReference || null,
        plannedStoreOrders: prepared.plannedStoreOrders,
        orderItems: prepared.orderItems,
        subtotal: prepared.subtotal,
        deliveryFee: prepared.deliveryFee,
        totalAmount: prepared.totalAmount,
        timing: prepared.timing,
        isRestaurantOrder: prepared.isRestaurantOrder,
        idempotencyKey: idempotencyKey || payment.providerIdempotencyKey,
        inventoryMode: "reservation",
        reservationPaymentId: payment._id,
        paymentUsage,
        session,
    });
};

const createOrder = async ({ orderTiming, scheduledAt, userId, ownerId, cartRevision, expectedSubtotal, expectedTotalAmount, couponCode, items, deliveryAddress, deliveryPhone, deliveryRecipientName, customerNote, customerNotesByStore, jawwalMobile, paymentMethod, idempotencyKey }) => {
    const submittedAt = new Date();
    assertOwner(userId, ownerId);
    const notes = normalizeOrderNotes({ customerNote, customerNotesByStore });
    const timing = normalizeTiming({ orderTiming, scheduledAt });
    const code = couponCode === undefined ? undefined : normalizeCode(couponCode);
    const normalizedRecipientName = typeof deliveryRecipientName === "string" && deliveryRecipientName.trim()
        ? deliveryRecipientName.trim()
        : null;
    const checkoutResult = await withWalletIdempotency({
        userId,
        idempotencyKey,
        operation: "order_checkout",
        payload: {
            ownerId: String(ownerId),
            ...notes,
            // Keep the original hash for legacy and explicit immediate checkouts.
            ...(timing.orderTiming === 'scheduled' ? timing : {}),
            ...(code ? { couponCode: code, expectedTotalAmount } : {}),
            cartRevision,
            expectedSubtotal,
            items,
            deliveryAddress,
            deliveryPhone,
            ...(normalizedRecipientName ? { deliveryRecipientName: normalizedRecipientName } : {}),
            ...(jawwalMobile ? { jawwalMobile } : {}),
            paymentMethod,
        },
    }, async (session, key) => {
        const prepared = await prepareAndValidateCheckout({
            timing, submittedAt,
            items,
            deliveryAddress,
            expectedSubtotal,
            session,
        });

        const notesByStore = resolveStoreNotes(notes, prepared.plannedStoreOrders);
        let reservation = null;
        if (code) {
            const priced = await coupons.priceCoupon(code, userId, prepared, session);
            if (expectedTotalAmount !== priced.totals.totalAmount) {
                throw error('تغيّر إجمالي الطلب بعد الخصم. راجع الطلب وأكده مجدداً.', 409);
            }
            prepared.totalAmount = priced.totals.totalAmount;
            reservation = priced.reservation;
        }

        if (paymentMethod === PAYMENT_METHODS.JAWWALPAY) {
            await assertCartRevision(userId, cartRevision, session);
            const jawwalPayment = await jawwalPayPaymentService.createJawwalPayment({
                userId,
                orderGroupId: null,
                amount: prepared.totalAmount,
                mobile: jawwalMobile || deliveryPhone,
                idempotencyKey: key,
                reservationItems: prepared.isRestaurantOrder ? [] : prepared.orderItems,
                checkoutPayload: {
                    ...(Object.keys(notesByStore).length ? { customerNotesByStore: notesByStore } : {}),
                    ...prepared.timing,
                    ...(code ? { couponCode: code } : {}),
                    ownerId,
                    cartRevision,
                    expectedSubtotal,
                    items,
                    deliveryAddress,
                    deliveryPhone,
                    ...(normalizedRecipientName ? { deliveryRecipientName: normalizedRecipientName } : {}),
                    jawwalMobile: jawwalMobile || deliveryPhone,
                    idempotencyKey: key,
                },
                session,
            });
            if (reservation) await coupons.reserve(reservation, { jawwalPaymentId: jawwalPayment._id }, session);
            return {
                createdOrderGroup: null,
                createdOrders: [],
                jawwalPaymentId: jawwalPayment._id,
            };
        }

        const persisted = await persistOrderGroupAndOrders({
            notesByStore,
            reservation,
            userId,
            cartRevision,
            deliveryAddress,
            deliveryPhone,
            deliveryRecipientName: normalizedRecipientName,
            paymentMethod,
            paymentStatus: PAYMENT_STATUS.PAID,
            plannedStoreOrders: prepared.plannedStoreOrders,
            orderItems: prepared.orderItems,
            subtotal: prepared.subtotal,
            deliveryFee: prepared.deliveryFee,
            totalAmount: prepared.totalAmount,
            timing: prepared.timing,
            isRestaurantOrder: prepared.isRestaurantOrder,
            idempotencyKey: key,
            session,
        });
        return { ...persisted, jawwalPaymentId: null };
    });

    if (paymentMethod === PAYMENT_METHODS.JAWWALPAY && checkoutResult?.jawwalPaymentId) {
        try {
            const providerPayment = await jawwalPayPaymentService.initiateCheckoutPayment(
                checkoutResult.jawwalPaymentId
            );
            if (providerPayment?.status === "failed" || providerPayment?.status === "cancelled") {
                throw error(
                    providerPayment.failureMessage || "Payment is no longer active",
                    providerPayment.failureCode ? 422 : 409
                );
            }
            if (providerPayment?.status === "paid" && providerPayment?.orderGroupId) {
                const [createdOrderGroup, createdOrders] = await Promise.all([
                    OrderGroup.findById(providerPayment.orderGroupId).lean(),
                    Order.find({ orderGroupId: providerPayment.orderGroupId }).select("+customerNote").lean(),
                ]);
                return {
                    createdOrderGroup,
                    createdOrders,
                    jawwalPaymentId: checkoutResult.jawwalPaymentId,
                    jawwalPayment: providerPayment,
                };
            }
            return {
                ...checkoutResult,
                jawwalPayment: providerPayment,
            };
        } catch (providerError) {
            const currentPayment = await mongoose.model("JawwalPayment")
                .findById(checkoutResult.jawwalPaymentId)
                .lean();
            if (!currentPayment?.paymentReference && currentPayment?.status !== "unknown") {
                await jawwalPayPaymentService
                    .failUnreferencedPayment(checkoutResult.jawwalPaymentId)
                    .catch(() => {});
                if (providerError.message === "Insufficient Jawwal Pay balance") {
                    throw error(providerError.message, providerError.statusCode || 422);
                }
                throw error(
                    providerError.statusCode
                        ? (providerError.message && providerError.message !== "Jawwal Pay request failed"
                            ? `Jawwal Pay request failed (${providerError.statusCode}): ${providerError.message}`
                            : `Jawwal Pay request failed (${providerError.statusCode})`)
                        : (providerError.message || "Jawwal Pay request failed"),
                    providerError.statusCode && providerError.statusCode >= 400 && providerError.statusCode < 500
                        ? providerError.statusCode
                        : 502
                );
            }
            return {
                ...checkoutResult,
                jawwalPayment: currentPayment,
                providerError: providerError.statusCode
                    ? `تعذر بدء الدفع عبر جوال باي (رمز الحالة ${providerError.statusCode}). حاول مرة أخرى.`
                    : 'تعذر بدء الدفع عبر جوال باي. حاول مرة أخرى.',
            };
        }
    }
    return checkoutResult;
}

const cancelOrderItem = async ({
    orderId,
    storeId,
    variantId,
    driverTaskId,
    driver,
    actorId,
    cancellationReason,
    idempotencyKey,
}) => {
    if (!driverTaskId && !storeId) {
        throw error("Store authentication is required", 401);
    }

    const actingUserId = actorId || driver?._id;
    const operationKey = idempotencyKey ||
        `order-item-cancel:${orderId}:${variantId}`;
    const sellerInitiated = Boolean(storeId) && !driverTaskId;
    const result = await withWalletIdempotency({
        userId: actingUserId,
        idempotencyKey: operationKey,
        operation: "order_item_cancel",
        payload: {
            orderId: String(orderId),
            storeId: storeId ? String(storeId) : "",
            variantId: String(variantId),
            driverTaskId: driverTaskId ? String(driverTaskId) : "",
            cancellationReason: cancellationReason || "",
        },
    }, async (session, key) => {
        let updatedOrder;
        // Find Order
        const orderFilter = {
            _id: orderId,
        };
        if (!driverTaskId) orderFilter.storeId = storeId;
        const order = await Order.findOne(orderFilter).session(session)
        if (!order) throw error("Order Not Found")

        if (driverTaskId) {
            if (!cancellationReason?.trim()) {
                throw error("A cancellation reason is required", 400);
            }
            await assertDriverCanCancelUnavailableItem({
                taskId: driverTaskId,
                orderId: order._id,
                actor: driver,
                session,
            });
        } else {
            const localOrder = order.deliveryPlan?.mode === DELIVERY_MODE.LOCAL_ONLY;
            if (order.storeType === STORE_TYPE.RESTAURANT) {
                if (order.status !== ORDER_STATUS.PENDING) {
                    throw error("Restaurant order items cannot be cancelled after preparation has started", 409);
                }
                const lockResult = await Order.updateOne(
                    { _id: order._id, status: ORDER_STATUS.PENDING },
                    { $currentDate: { updatedAt: true } },
                    { session, timestamps: false }
                );
                if (lockResult.matchedCount !== 1) {
                    throw error("Order status changed before item cancellation", 409);
                }
            } else if (localOrder) {
                if (![ORDER_STATUS.PENDING, ORDER_STATUS.IN_DELIVERY].includes(order.status)) {
                    throw error("Order items cannot be cancelled in the current local delivery state", 409);
                }
                const localLeg = order.deliveryPlan?.legs?.find(
                    (leg) => leg.type === DELIVERY_LEG_TYPE.LOCAL_DELIVERY
                );
                if (
                    (order.status === ORDER_STATUS.PENDING &&
                        localLeg?.status !== DELIVERY_LEG_STATUS.READY) ||
                    (order.status === ORDER_STATUS.IN_DELIVERY &&
                        localLeg?.status !== DELIVERY_LEG_STATUS.IN_PROGRESS)
                ) {
                    throw error("Order local delivery leg is not in an eligible cancellation state", 409);
                }
                if (order.status === ORDER_STATUS.IN_DELIVERY || order.status === ORDER_STATUS.PENDING) {
                    const activePickupTask = await DeliveryTask.findOne({
                        type: DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
                        items: {
                            $elemMatch: {
                                orderId: order._id,
                                pickedUpAt: { $ne: null },
                            },
                        },
                    }).select("_id").session(session).lean();
                    if (activePickupTask) {
                        throw error(
                            "Order items cannot be cancelled after the driver confirms pickup",
                            409
                        );
                    }
                }
            } else if (![ORDER_STATUS.PENDING, ORDER_STATUS.COLLECTING].includes(order.status)) {
                throw error("Order items cannot be cancelled in the current delivery state", 409);
            }
        }

        // cancel item
        const orderItem = cancelItem(order, variantId, {
            cancellationReason,
            cancelledBy: driverTaskId ? driver?._id : undefined,
        })

        const allItemsCancelled = order.items.every(
            item => item.status === STATUS.IN_ACTIVE
        );
        if (
            order.deliveryPlan?.legs?.some(
                (leg) => leg.status === DELIVERY_LEG_STATUS.COMPLETED
            )
        ) {
            throw error(
                "Order items cannot be cancelled after delivery work has completed",
                409
            )
        }

        const releasedLegs = driverTaskId
            ? []
            : await cancelTasksForOrders({
                orderIds: [order._id],
                cancelledOrderIds: allItemsCancelled ? [order._id] : [],
                orderGroupId: order.orderGroupId,
                cancelRelatedTasks: allItemsCancelled,
                allowInProgressCollecting: order.status === ORDER_STATUS.COLLECTING,
                session,
            })
        for (const releasedLeg of releasedLegs) {
            if (releasedLeg.orderId.toString() !== order._id.toString()) continue;
            const leg = order.deliveryPlan?.legs?.find(
                ({ _id }) => _id.toString() === releasedLeg.legId.toString()
            );
            if (leg) leg.status = releasedLeg.status;
        }

        if (order.storeType !== STORE_TYPE.RESTAURANT) {
            await increaseVariantsStock([orderItem], session)
        }

        // check if all items are cancelled, then cancel the order
        const wasOrderPaid = order.paymentStatus === PAYMENT_STATUS.PAID;
        const hasStoreEarningSnapshot =
            order.financialSnapshot?.grossEligibleAmount !== undefined &&
            order.financialSnapshot?.grossEligibleAmount !== null;
        if (allItemsCancelled) {
            order.status = ORDER_STATUS.CANCELLED
            order.paymentStatus = wasOrderPaid
                ? PAYMENT_STATUS.REFUNDED
                : PAYMENT_STATUS.CANCELLED
            order.cancelledBy = driverTaskId
                ? driver._id.toString()
                : storeId
            order.cancelledAt = new Date()
            order.cancellationReason = cancellationReason || "All Order items were cancelled"
            for (const leg of order.deliveryPlan?.legs || []) {
                if (leg.status !== DELIVERY_LEG_STATUS.COMPLETED) {
                    leg.status = DELIVERY_LEG_STATUS.CANCELLED
                }
            }
        }

        // calculate the new subtotal and amount and refund the user
        const previousSubtotal = roundMoney(order.subtotal);
        const newSubtotal = calculateOrderSubtotal(order)
        order.subtotal = newSubtotal;
        if (order.financialSnapshot?.financiallyProcessedAt) {
            await reverseProcessedStoreEarning({
                order,
                refundedEligibleAmount: roundMoney(previousSubtotal - newSubtotal),
                nextGrossEligibleAmount: newSubtotal,
                session,
            });
        } else if (hasStoreEarningSnapshot) {
            if (allItemsCancelled) {
                await cancelPendingStoreEarning({ order, session });
            } else {
                await updatePendingStoreEarning({ order, session });
            }
        }

        // save the order
        await order.save({ session })

        if (allItemsCancelled) await notifyCustomer(NOTIFICATION_TYPE.ORDER_CANCELLED, order, session);

        if (driverTaskId && allItemsCancelled) {
            await markDriverTaskOrderCancelled({
                taskId: driverTaskId,
                orderId: order._id,
                actor: driver,
                session,
            });
        }

        if (
            allItemsCancelled &&
            [
                DELIVERY_MODE.MIXED_EXTERNAL,
                DELIVERY_MODE.COLLECTING_FINAL,
            ].includes(order.deliveryPlan?.mode)
        ) {
            await refreshWaitAllForOrderGroup({
                orderGroupId: order.orderGroupId,
                collectionRegionId: order.deliveryPlan.legs.find(
                    ({ type }) => type === DELIVERY_LEG_TYPE.FINAL_DELIVERY
                )?.origin?.regionId,
                session,
            })
        }

        // find order group
        const orderGroup = await OrderGroup.findOne({
            _id: order.orderGroupId,
            status: {
                $in: [
                    ORDER_STATUS.PENDING,
                    ORDER_STATUS.PREPARING,
                    ORDER_STATUS.READY,
                    ORDER_STATUS.COLLECTING,
                    ORDER_STATUS.COLLECTED,
                    ORDER_STATUS.IN_DELIVERY,
                    ORDER_GROUP_STATUS.PARTIALLY_CANCELLED,
                ],
            },
        }).session(session)

        if (!orderGroup)
            throw error("Order Group not found")

        // get the old total amount
        const oldTotalAmount = orderGroup.totalAmount

        // find subOrders of the order group
        const subOrders = await Order.find({ orderGroupId: orderGroup._id }).populate("storeId").session(session)

        // check all orders cancelled 
        const allOrdersCancelled = subOrders.every(
            subOrder => subOrder.status === ORDER_STATUS.CANCELLED
        );

        if (allOrdersCancelled) {
            orderGroup.status = ORDER_GROUP_STATUS.CANCELLED;
            orderGroup.paymentStatus = orderGroup.paymentStatus === PAYMENT_STATUS.PAID
                ? PAYMENT_STATUS.REFUNDED
                : PAYMENT_STATUS.CANCELLED;
            orderGroup.cancelledAt = new Date();
            orderGroup.cancellationReason = "All Orders were cancelled";
        }

        // calculate the new deliveryfee
        const remainingStoreOrders = subOrders.filter(
            subOrder =>
                subOrder.status !== ORDER_STATUS.CANCELLED &&
                calculateOrderSubtotal(subOrder) > 0
        )
        const hasCompletedSiblingLeg = remainingStoreOrders.some((subOrder) =>
            subOrder.deliveryPlan?.legs?.some(
                (leg) => leg.status === DELIVERY_LEG_STATUS.COMPLETED
            )
        );
        const deliveryFee = remainingStoreOrders.length === 0
            ? 0
            : hasCompletedSiblingLeg
                ? roundMoney(orderGroup.deliveryFee || 0)
                : Math.min(
                    roundMoney(orderGroup.deliveryFee || 0),
                    await calculateDeliveryFee(
                        remainingStoreOrders,
                        orderGroup.deliveryAddress
                    )
                );

        // calculate the new subtotal and amount of the order group
        const { subtotal, totalAmount } = calculateTotalOrdersAmount(subOrders, deliveryFee)

        // update the order group
        orderGroup.subtotal = subtotal
        orderGroup.totalAmount = totalAmount
        orderGroup.deliveryFee = deliveryFee
        if (orderGroup.couponUsageId) await coupons.adjustGroup(orderGroup, subOrders, session);
        await orderGroup.save({ session })
        await syncOrderGroupStatus(orderGroup._id, session)
        await recordDeliveryPlatformCommissionIfDelivered(orderGroup._id, session)

        // refund the user 
        const refundAmount = roundMoney(oldTotalAmount - orderGroup.totalAmount)
        if (refundAmount > 0) {
            if (orderGroup.paymentMethod === PAYMENT_METHODS.JAWWALPAY) {
                if (orderGroup.paymentStatus === PAYMENT_STATUS.PAID || orderGroup.paymentStatus === PAYMENT_STATUS.REFUNDED) {
                    await jawwalPayPaymentService.refundJawwalItemsCancellation({
                        orderGroupId: orderGroup._id,
                        userId: orderGroup.userId,
                        externalPaymentReference: orderGroup.externalPaymentReference || null,
                        amount: refundAmount,
                        idempotencyKey: key,
                    }, session);
                }
            } else {
                await refundOrderItemsCancellation({
                    orderGroupId: orderGroup._id,
                    userId: orderGroup.userId,
                    amount: refundAmount,
                    idempotencyKey: key,
                }, session);
            }
        }
        await recalculateTaskDriverEarningsForOrderGroups({
            orderGroupIds: [orderGroup._id],
            session,
        });
        updatedOrder = orderGroup
        return updatedOrder;
    });
    return sellerInitiated ? stripCustomerContact(result) : result;
}

const updateRestaurantOrderStatus = async ({
    orderId,
    storeId,
    nextStatus,
    actor = { role: ROLE.SELLER },
}) => {
    const allowedTransitions = {
        [ORDER_STATUS.PREPARING]: ORDER_STATUS.PENDING,
        [ORDER_STATUS.READY]: ORDER_STATUS.PREPARING,
    };
    const expectedStatus = allowedTransitions[nextStatus];
    if (!expectedStatus) {
        throw error("Unsupported restaurant order status transition", 400);
    }
    await withMongoTransaction(async (session) => {
        const orderFilter = {
            _id: orderId,
            storeType: STORE_TYPE.RESTAURANT,
            ...(storeId ? { storeId } : {}),
        };
        const existingOrder = await Order.findOne(orderFilter)
            .select("_id storeId storeType status paymentStatus")
            .session(session)
            .lean();
        if (!existingOrder) {
            throw error("Order Not Found", 404);
        }

        const store = await Store.findOne({ _id: existingOrder.storeId, isDeleted: false })
            .select("storeType")
            .session(session)
            .lean();
        if (!store) {
            throw error("Store not found", 404);
        }
        if (getStoreType(store) !== STORE_TYPE.RESTAURANT) {
            throw error("Only restaurant stores can perform this order status transition", 403);
        }

        const updatedOrder = await Order.findOneAndUpdate(
            {
                ...orderFilter,
                status: expectedStatus,
                paymentStatus: PAYMENT_STATUS.PAID,
            },
            { $set: { status: nextStatus } },
            { session, new: true, runValidators: true }
        );

        if (!updatedOrder) {
            const existing = await Order.findById(orderId)
                .select("storeId storeType status paymentStatus")
                .session(session)
                .lean();
            if (!existing || (storeId && existing.storeId.toString() !== storeId.toString())) {
                throw error("Order Not Found", 404);
            }
            if (existing.storeType !== STORE_TYPE.RESTAURANT) {
                throw error("This status transition is only supported for restaurant orders", 409);
            }
            if (existing.paymentStatus !== PAYMENT_STATUS.PAID) {
                throw error("Order payment has not been settled yet", 409);
            }
            throw error(
                `Order cannot transition from ${existing.status} to ${nextStatus}`,
                409
            );
        }

        if (nextStatus === ORDER_STATUS.PREPARING) {
            await notifyCustomer(NOTIFICATION_TYPE.ORDER_PREPARING, updatedOrder, session);
        }
        if (nextStatus === ORDER_STATUS.READY) {
            await createRestaurantDeliveryTaskForReadyOrder({
                orderId: updatedOrder._id,
                storeId: updatedOrder.storeId,
                session,
            });
        }

        await syncOrderGroupStatus(updatedOrder.orderGroupId, session);
    });

    return listOrder({
        orderId,
        actor,
        storeId,
    });
};

const cancelOrder = async ({ user, storeId, orderGroupId, idempotencyKey }) => {
    const precheckGroup = await OrderGroup.findOne({
        _id: orderGroupId,
        ...(user?.role === ROLE.USER && user?._id ? { userId: user._id } : {}),
    }).lean();
    if (precheckGroup?.paymentMethod === PAYMENT_METHODS.JAWWALPAY &&
        precheckGroup.status === ORDER_GROUP_STATUS.PENDING &&
        precheckGroup.paymentStatus !== PAYMENT_STATUS.PAID) {
        const precheckOrders = await Order.find({ orderGroupId: precheckGroup._id })
            .select("storeType storeId status")
            .lean();
        const isAuthorizedSeller = user?.role === ROLE.SELLER &&
            storeId &&
            precheckGroup.storeType === STORE_TYPE.RESTAURANT &&
            precheckOrders.length === 1 &&
            precheckOrders[0].storeType === STORE_TYPE.RESTAURANT &&
            precheckOrders[0].storeId.toString() === storeId.toString();
        const isAuthorizedActor = user?.role === ROLE.ADMIN ||
            (user?.role === ROLE.USER && String(precheckGroup.userId) === String(user?._id)) ||
            isAuthorizedSeller;
        const canCancelInState = precheckOrders.length > 0 &&
            precheckOrders.every((order) => order.status === ORDER_STATUS.PENDING);
        if (isAuthorizedActor && canCancelInState) {
            const jawwalPayment = await mongoose.model("JawwalPayment").findOne({
                orderGroupId: precheckGroup._id,
                userId: precheckGroup.userId,
            }).lean();
            if (jawwalPayment && jawwalPayment.status !== "paid") {
                try {
                    await jawwalPayPaymentService.cancelCheckoutPayment({
                        paymentId: jawwalPayment._id,
                        userId: precheckGroup.userId,
                    });
                } catch (providerError) {
                    if (providerError.statusCode !== 409) {
                        throw providerError;
                    }
                }
            }
        }
    }
    const operationKey = idempotencyKey ||
        `order-cancel:${String(orderGroupId)}`;
    const isSeller = user?.role === ROLE.SELLER;
    const result = await withWalletIdempotency({
        userId: user?._id,
        idempotencyKey: operationKey,
        operation: "order_cancel",
        payload: {
            orderGroupId: String(orderGroupId),
            role: user?.role || "",
            storeId: storeId ? String(storeId) : "",
        },
    }, async (session, key) => {
        let cancelledOrder;
        const userRole = user?.role

        let userId;
        switch (userRole) {
            case ROLE.ADMIN:
                break;
            case ROLE.USER:
                if (!user._id) {
                    throw error("Authenticated customer not found", 401);
                }
                userId = user._id
                break;
            case ROLE.SELLER:
                if (!storeId) {
                    throw error("Store authentication is required", 401);
                }
                break;
            default:
                throw error("Invalid User Role", 403)
        }

        const orderFilters = {
            _id: orderGroupId,
            ...(userId ? { userId } : {}),
        }
        const existingOrderGroup = await OrderGroup.findOne(orderFilters).session(session)
        const subOrders = existingOrderGroup
            ? await Order.find({ orderGroupId: existingOrderGroup._id }).session(session)
            : null
        const orderGroupIdForCancellation = existingOrderGroup?._id

        if (!existingOrderGroup || !subOrders) {
            throw error("Order Not Found")
        }
        if (userRole === ROLE.SELLER) {
            const isOwnRestaurantGroup =
                existingOrderGroup.storeType === STORE_TYPE.RESTAURANT &&
                subOrders.length === 1 &&
                subOrders[0].storeType === STORE_TYPE.RESTAURANT &&
                subOrders[0].storeId.toString() === storeId.toString();
            if (!isOwnRestaurantGroup) {
                throw error("Order Not Found", 404);
            }
        }
        const allowAdminRestaurantPreDeliveryCancel =
            userRole === ROLE.ADMIN &&
            existingOrderGroup.storeType === STORE_TYPE.RESTAURANT &&
            subOrders.length === 1;
        const allowedSubOrderStatuses = allowAdminRestaurantPreDeliveryCancel
            ? [ORDER_STATUS.PENDING, ORDER_STATUS.PREPARING, ORDER_STATUS.READY]
            : [ORDER_STATUS.PENDING];
        const allowedGroupStatuses = allowAdminRestaurantPreDeliveryCancel
            ? [
                ORDER_GROUP_STATUS.PENDING,
                ORDER_GROUP_STATUS.PREPARING,
                ORDER_GROUP_STATUS.READY,
                ORDER_GROUP_STATUS.PARTIALLY_CANCELLED,
            ]
            : [
                ORDER_GROUP_STATUS.PENDING,
                ORDER_GROUP_STATUS.PARTIALLY_CANCELLED,
            ];
        const pendingSubOrders = subOrders.filter(
            (order) => allowedSubOrderStatuses.includes(order.status)
        );
        const subOrderIds = pendingSubOrders.map(({ _id }) => _id);
        const pickedUpLocalTask = subOrderIds.length > 0
            ? await DeliveryTask.findOne({
                type: DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
                items: {
                    $elemMatch: {
                        orderId: { $in: subOrderIds },
                        pickedUpAt: { $ne: null },
                    },
                },
            }).select("_id").session(session).lean()
            : null;
        if (pickedUpLocalTask) {
            throw error(
                "Order items cannot be cancelled after the driver confirms pickup",
                409
            );
        }
        const sharedTasks = subOrderIds.length > 0
            ? await DeliveryTask.find({
                "items.orderId": { $in: subOrderIds },
                status: {
                    $in: [
                        DELIVERY_TASK_STATUS.PENDING,
                        DELIVERY_TASK_STATUS.ASSIGNED,
                        DELIVERY_TASK_STATUS.IN_PROGRESS,
                    ],
                },
            }).session(session)
            : [];
        for (const task of sharedTasks) {
            const taskOrders = await Order.find({
                _id: { $in: task.items.map(({ orderId }) => orderId) },
            })
                .select("orderGroupId")
                .session(session)
                .lean();
            if (taskOrders.some(
                ({ orderGroupId }) =>
                    orderGroupId.toString() !== existingOrderGroup._id.toString()
            )) {
                throw error(
                    "An OrderGroup cannot be cancelled while it is in a shared DeliveryTask",
                    409
                );
            }
        }
        const hasNonPendingActiveOrder = subOrders.some(
            (order) =>
                !allowedSubOrderStatuses.includes(order.status) &&
                order.status !== ORDER_STATUS.CANCELLED
        );
        const hasCompletedLeg = subOrders.some((order) =>
            order.deliveryPlan?.legs?.some(
                (leg) => leg.status === DELIVERY_LEG_STATUS.COMPLETED
            )
        );
        if (
            !allowedGroupStatuses.includes(existingOrderGroup.status) ||
            pendingSubOrders.length === 0 ||
            hasNonPendingActiveOrder ||
            hasCompletedLeg
        ) {
            throw error(
                "OrderGroup cancellation is not allowed in the current delivery state",
                409
            )
        }

        const wasGroupPaid = existingOrderGroup.paymentStatus === PAYMENT_STATUS.PAID;
        const nextCancelledPaymentStatus = wasGroupPaid
            ? PAYMENT_STATUS.REFUNDED
            : PAYMENT_STATUS.CANCELLED;
        const cancelledAt = new Date();
        const orderGroup = await OrderGroup.findOneAndUpdate(
            {
                ...orderFilters,
                _id: orderGroupIdForCancellation,
                status: { $in: allowedGroupStatuses },
            },
            {
                $unset: { pendingRestaurantDispatch: 1 },
                $set: {
                    status: ORDER_GROUP_STATUS.CANCELLED,
                    paymentStatus: nextCancelledPaymentStatus,
                    cancelledAt,
                    cancellationReason: "OrderGroup cancelled",
                    subtotal: 0,
                    deliveryFee: 0,
                    totalAmount: 0,
                    ...(existingOrderGroup.couponUsageId ? { couponDiscountAmount: 0 } : {}),
                },
            },
            { session, new: true }
        )
        if (!orderGroup)
            throw error("OrderGroup cancellation is not allowed in the current delivery state", 409)

        if (existingOrderGroup.couponUsageId) await coupons.release({ orderGroupId: orderGroup._id }, session);
        // refund order
        if (wasGroupPaid) {
            if (existingOrderGroup.paymentMethod === PAYMENT_METHODS.JAWWALPAY) {
                await jawwalPayPaymentService.refundJawwalOrder({
                    orderGroupId: orderGroup._id,
                    userId: orderGroup.userId,
                    externalPaymentReference: existingOrderGroup.externalPaymentReference || null,
                    idempotencyKey: key,
                }, session);
            } else {
                await refundOrder({
                    orderGroupId: orderGroup._id,
                    userId: orderGroup.userId,
                    idempotencyKey: key,
                }, session)
            }
        }

        const generalStoreItems = pendingSubOrders
            .filter((order) => order.storeType !== STORE_TYPE.RESTAURANT)
            .flatMap((order) => order.items)
            .filter((item) => item.status === STATUS.ACTIVE);
        await increaseVariantsStock(generalStoreItems, session)

        // cancel orders 
        for (const subOrder of pendingSubOrders) {
            const hasStoreEarningSnapshot =
                subOrder.financialSnapshot?.grossEligibleAmount !== undefined &&
                subOrder.financialSnapshot?.grossEligibleAmount !== null;
            const order = await Order.findOneAndUpdate(
                {
                    _id: subOrder._id,
                    status: { $in: allowedSubOrderStatuses },
                },
                {
                    $set: {
                        status: ORDER_STATUS.CANCELLED,
                        paymentStatus: nextCancelledPaymentStatus,
                        cancelledAt,
                        cancelledBy: String(user._id),
                        cancellationReason: "OrderGroup cancelled",
                    },
                },
                { session, new: true }
            );
            if (!order) {
                throw error("Order status changed before cancellation could complete", 409);
            }
            for (const item of order.items) {
                if (item.status === STATUS.ACTIVE) {
                    item.status = STATUS.IN_ACTIVE;
                    item.cancellationReason = "OrderGroup cancelled";
                    item.cancelledAt = cancelledAt;
                    item.cancelledBy = user._id;
                }
            }
            for (const leg of order.deliveryPlan?.legs || []) {
                if (leg.status !== DELIVERY_LEG_STATUS.COMPLETED) {
                    leg.status = DELIVERY_LEG_STATUS.CANCELLED
                }
            }
            if (order.financialSnapshot?.financiallyProcessedAt) {
                await reverseProcessedStoreEarning({
                    order,
                    refundedEligibleAmount: roundMoney(
                        order.financialSnapshot.grossEligibleAmount -
                        (order.financialSnapshot.refundedEligibleAmount || 0)
                    ),
                    nextGrossEligibleAmount: 0,
                    session,
                });
            } else if (hasStoreEarningSnapshot) {
                await cancelPendingStoreEarning({ order, session });
            }
            await order.save({ session })
            await notifyCustomer(NOTIFICATION_TYPE.ORDER_CANCELLED, order, session);
        }

        await cancelTasksForOrders({
            orderIds: subOrderIds,
            cancelledOrderIds: subOrderIds,
            orderGroupId: existingOrderGroup._id,
            cancellationReason: "OrderGroup cancelled",
            session,
        });
        await recalculateTaskDriverEarningsForOrderGroups({
            orderGroupIds: [orderGroup._id],
            session,
        });

        cancelledOrder = orderGroup
        return cancelledOrder;
    });
    return isSeller ? stripCustomerContact(result) : result;
}

const cancelRestaurantStoreOrder = async ({ orderId, storeId, user, idempotencyKey }) => {
    if (!storeId) {
        throw error("Store authentication is required", 401);
    }
    const order = await Order.findOne({ _id: orderId, storeId })
        .select("_id orderGroupId storeType status")
        .lean();
    if (!order) {
        throw error("Order Not Found", 404);
    }
    if (order.storeType !== STORE_TYPE.RESTAURANT) {
        throw error("Only restaurant stores can cancel an order through this route", 403);
    }

    return cancelOrder({
        user,
        storeId,
        orderGroupId: order.orderGroupId,
        idempotencyKey: idempotencyKey || `order-cancel:${order.orderGroupId.toString()}`,
    });
};

module.exports = {
    listOrders,
    listOrder,
    calculateOrderTotal,
    createOrder,
    finalizeJawwalPaidOrder,
    updateRestaurantOrderStatus,
    cancelOrder,
    cancelRestaurantStoreOrder,
    cancelOrderItem,
    divideByRegion
}
