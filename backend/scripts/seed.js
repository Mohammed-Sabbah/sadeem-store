const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { GAZA_REGIONS } = require('../constants/gaza-regions');
const User = require('../models/User');
const Region = require('../models/Region');
const Wallet = require('../models/Wallet');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const OrderGroup = require('../models/OrderGroup.model');
const Order = require('../models/order.model');
const Delivery = require('../models/delivery.model');
const Transaction = require('../models/Transaction.model');
const JawwalPayment = require('../models/JawwalPayment.model');
const {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    ATTRIBUTE_VALUE_TYPE,
    ORDER_STATUS,
    PAYMENT_METHODS,
    PAYMENT_STATUS,
    WALLET_STATUS,
    TRANSACTION_TYPE,
    TRANSACTION_STATUS,
    TRANSFER_PROVIDER,
    BALANCE_TYPE,
    DELIVERY_STATUS,
} = require('../constants/enums');
const DELIVERY_TYPE = null;
const LEGACY_DELIVERY_TYPE = { COLLECTION: 'COLLECTION', FINAL: 'FINAL' };

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'Sadeem@123';

async function upsertUserWithWallet({
    name,
    phoneNumber,
    role,
    status = STATUS.ACTIVE,
    addresses = [],
    withdrawableBalance = 0,
    storeCreditBalance = 0,
    isFrozen = false,
    passwordHash,
}) {
    let user = await User.findOne({ phoneNumber });

    if (!user) {
        user = await User.create({
            name,
            phoneNumber,
            password: passwordHash,
            role,
            status,
            isPhoneVerified: status === STATUS.ACTIVE,
            addresses,
        });
    } else if (addresses.length > 0 && (!user.addresses || user.addresses.length === 0)) {
        user.addresses = addresses;
        await user.save();
    }

    const wallet = await Wallet.findOneAndUpdate(
        { userId: user._id },
        {
            $setOnInsert: {
                userId: user._id,
                withdrawableBalance,
                storeCreditBalance,
                currency: 'ILS',
                status: isFrozen ? WALLET_STATUS.IN_ACTIVE : WALLET_STATUS.ACTIVE,
                isFrozen,
            },
        },
        { upsert: true, new: true }
    );

    return { user, wallet };
}

async function upsertCategory(spec) {
    return Category.findOneAndUpdate(
        { slug: spec.slug },
        {
            $set: {
                title: spec.title,
                slug: spec.slug,
                ...(spec.image ? { image: spec.image } : {}),
                variantAttributes: spec.variantAttributes || [],
                isActive: true,
            },
        },
        { upsert: true, new: true, runValidators: true }
    );
}

async function upsertStore(spec) {
    return Store.findOneAndUpdate(
        { ownerId: spec.ownerId },
        {
            $set: {
                ownerId: spec.ownerId,
                name: spec.name,
                storeType: spec.storeType || 'general',
                categoryId: spec.storeType === 'restaurant' ? null : (spec.categoryId || null),
                openingTime: spec.openingTime ?? null,
                closingTime: spec.closingTime ?? null,
                logo: spec.logo,
                description: spec.description,
                address: spec.address,
                status: spec.status || STATUS.ACTIVE,
                approveStatus: spec.approveStatus || APPROVE_STATUS.APPROVED,
                isDeleted: false,
            },
            $setOnInsert: {
                balance: { pending: 0, available: spec.initialAvailableBalance || 0 },
            },
        },
        { upsert: true, new: true, runValidators: true }
    );
}

async function upsertProductWithVariants({ storeId, categoryId, title, description, images, variants, isFeatured = false, soldCount = 0 }) {
    let product = await Product.findOne({ storeId, title, isDeleted: false });
    if (!product) {
        product = await Product.create({
            storeId,
            categoryId,
            title,
            description,
            images,
            status: STATUS.ACTIVE,
            approveStatus: APPROVE_STATUS.APPROVED,
            isFeatured,
            soldCount,
            isDeleted: false,
        });
    } else {
        product.categoryId = categoryId;
        product.description = description;
        product.images = images;
        product.status = STATUS.ACTIVE;
        product.approveStatus = APPROVE_STATUS.APPROVED;
        product.isFeatured = isFeatured;
        product.soldCount = soldCount;
        await product.save();
    }

    const existingVariants = await Variant.find({ productId: product._id, isDeleted: false });
    const createdVariants = [];

    for (const vSpec of variants) {
        const targetKey = JSON.stringify(Object.entries(vSpec.attributes || {}).sort(([a], [b]) => a.localeCompare(b)));
        let variant = existingVariants.find((ev) => {
            const entries = ev.attributes instanceof Map
                ? Array.from(ev.attributes.entries())
                : Object.entries(ev.attributes || {});
            return JSON.stringify(entries.sort(([a], [b]) => a.localeCompare(b))) === targetKey;
        });

        if (!variant) {
            variant = await Variant.create({
                productId: product._id,
                attributes: vSpec.attributes || {},
                price: vSpec.price,
                compareAtPrice: vSpec.compareAtPrice ?? null,
                stock: vSpec.stock,
                image: vSpec.image || images[0] || '/placeholder_product.svg',
                status: vSpec.status || STATUS.ACTIVE,
                approveStatus: vSpec.approveStatus || APPROVE_STATUS.APPROVED,
                isDeleted: false,
            });
        } else {
            variant.price = vSpec.price;
            variant.compareAtPrice = vSpec.compareAtPrice ?? null;
            variant.stock = vSpec.stock;
            variant.image = vSpec.image || images[0] || '/placeholder_product.svg';
            variant.status = vSpec.status || STATUS.ACTIVE;
            variant.approveStatus = vSpec.approveStatus || APPROVE_STATUS.APPROVED;
            await variant.save();
        }
        createdVariants.push(variant);
    }

    return { product, variants: createdVariants };
}

function daysAgo(days, hoursOffset = 0) {
    return new Date(Date.now() - (days * 24 + hoursOffset) * 60 * 60 * 1000);
}

async function ensureTransaction(idempotencyKey, payload) {
    const existing = await Transaction.findOne({ idempotencyKey });
    if (existing) {
        return { transaction: existing, created: false };
    }
    const transaction = await Transaction.create({
        ...payload,
        idempotencyKey,
    });
    return { transaction, created: true };
}

async function ensureStoreEarningTransaction({ seedKey, store, order, status, createdAt }) {
    const { transaction, created } = await ensureTransaction(`${seedKey}-store-earning-${order._id}`, {
        userId: store.ownerId,
        storeId: store._id,
        amount: order.subtotal,
        type: TRANSACTION_TYPE.STORE_EARNING,
        status,
        referenceId: order._id.toString(),
        ...(createdAt ? { createdAt, updatedAt: createdAt } : {}),
    });

    if (created && status === TRANSACTION_STATUS.PENDING) {
        await Store.updateOne(
            { _id: store._id },
            { $inc: { 'balance.pending': order.subtotal } }
        );
    }

    return transaction;
}

async function ensureDeliveryWithEarning({
    seedKey,
    orderGroup,
    orderIds = [],
    driverUser,
    status,
    type,
    pickupLocations,
    deliveryLocation,
    driverPayment,
    adminUser,
    assignedAt,
    completedAt,
}) {
    let delivery = await Delivery.findOne({
        orderGroupId: orderGroup._id,
        type,
    });

    if (!delivery) {
        delivery = await Delivery.create({
            orderGroupId: orderGroup._id,
            orderIds,
            driverId: driverUser._id,
            status,
            pickupLocations,
            deliveryLocation,
            type,
            driverPayment,
            assignedAt: assignedAt || new Date(),
            completedAt: status === DELIVERY_STATUS.COMPLETED ? (completedAt || new Date()) : null,
            createdBy: adminUser._id,
        });
    }

    if (status === DELIVERY_STATUS.COMPLETED && driverUser) {
        await ensureTransaction(`${seedKey}-driver-earning-${type}`, {
            userId: driverUser._id,
            amount: driverPayment,
            type: TRANSACTION_TYPE.DRIVER_EARNING,
            status: TRANSACTION_STATUS.APPROVED,
            referenceId: delivery._id.toString(),
            createdAt: completedAt || new Date(),
        });
    }

    return delivery;
}

async function ensureOrderGroupScenario({
    seedKey,
    user,
    wallet,
    legacyMatchQuery = null,
    deliveryAddress,
    deliveryFee,
    paymentMethod,
    paymentStatus,
    status,
    cancelledAt = null,
    cancellationReason = null,
    createdAt,
    storeOrdersSpec,
    purchaseTxSpec = null,
    refundTxSpec = null,
    deliveriesSpec = [],
    adminUser,
}) {
    let orderGroup = await OrderGroup.findOne({ externalPaymentReference: seedKey });
    if (!orderGroup && legacyMatchQuery) {
        orderGroup = await OrderGroup.findOne(legacyMatchQuery);
        if (orderGroup && !orderGroup.externalPaymentReference) {
            orderGroup.externalPaymentReference = seedKey;
            await orderGroup.save();
        }
    }

    const subtotal = storeOrdersSpec.reduce(
        (sum, so) => sum + so.items.reduce((s, item) => s + item.variant.price * item.quantity, 0),
        0
    );
    const totalAmount = subtotal + deliveryFee;

    let orders = [];
    if (!orderGroup) {
        orderGroup = await OrderGroup.create({
            userId: user._id,
            orders: [],
            deliveryAddress,
            deliveryPhone: user.phoneNumber,
            subtotal,
            deliveryFee,
            totalAmount,
            paymentMethod,
            paymentStatus,
            externalPaymentReference: seedKey,
            status,
            cancelledAt,
            cancellationReason,
            ...(createdAt ? { createdAt, updatedAt: createdAt } : {}),
        });

        const orderDocs = storeOrdersSpec.map((so) => {
            const orderSubtotal = so.items.reduce((s, item) => s + item.variant.price * item.quantity, 0);
            return {
                orderGroupId: orderGroup._id,
                storeId: so.store._id,
                userId: user._id,
                items: so.items.map((item) => ({
                    productId: item.entry.product._id,
                    variantId: item.variant._id,
                    productTitle: item.entry.product.title,
                    variantDetails: item.variantDetails,
                    image: item.variant.image,
                    unitPrice: item.variant.price,
                    quantity: item.quantity,
                    subtotal: item.variant.price * item.quantity,
                    status: so.itemStatus || (so.status === ORDER_STATUS.CANCELLED ? STATUS.IN_ACTIVE : STATUS.ACTIVE),
                    ...(so.status === ORDER_STATUS.CANCELLED
                        ? {
                            cancellationReason: so.cancellationReason || cancellationReason,
                            cancelledAt: so.cancelledAt || cancelledAt,
                            cancelledBy: user._id,
                        }
                        : {}),
                })),
                deliveryAddress,
                deliveryPhone: user.phoneNumber,
                subtotal: orderSubtotal,
                paymentStatus: so.paymentStatus || paymentStatus,
                status: so.status,
                cancelledBy: so.status === ORDER_STATUS.CANCELLED ? (so.cancelledBy || 'user') : null,
                cancellationReason: so.status === ORDER_STATUS.CANCELLED ? (so.cancellationReason || cancellationReason) : null,
                cancelledAt: so.status === ORDER_STATUS.CANCELLED ? (so.cancelledAt || cancelledAt) : null,
                deliveredAt: so.deliveredAt || null,
                ...(createdAt ? { createdAt, updatedAt: createdAt } : {}),
            };
        });

        orders = await Order.create(orderDocs);
        orderGroup.orders = orders.map((o) => o._id);
        await orderGroup.save();
    } else {
        orders = await Order.find({ orderGroupId: orderGroup._id }).sort({ createdAt: 1 });
    }

    if (paymentMethod === PAYMENT_METHODS.JAWWALPAY) {
        const existingJawwalPayment = await JawwalPayment.findOne({ providerIdempotencyKey: seedKey });
        if (!existingJawwalPayment) {
            await JawwalPayment.create({
                userId: user._id,
                orderGroupId: orderGroup._id,
                paymentReference: seedKey,
                providerIdempotencyKey: seedKey,
                externalReference: seedKey,
                amount: orderGroup.totalAmount,
                mobile: user.phoneNumber,
                checkoutPayload: {
                    ownerId: user._id.toString(),
                    cartRevision: 0,
                    expectedSubtotal: orderGroup.subtotal,
                    items: [],
                    deliveryAddress,
                    deliveryPhone: user.phoneNumber,
                },
                status: paymentStatus === PAYMENT_STATUS.PAID ? 'paid' : 'creation_pending',
                providerStatus: paymentStatus === PAYMENT_STATUS.PAID ? 'paid' : 'pending',
                settledAt: paymentStatus === PAYMENT_STATUS.PAID ? (createdAt || new Date()) : null,
            });
        }
    }

    if (purchaseTxSpec) {
        await ensureTransaction(`${seedKey}-purchase`, {
            userId: user._id,
            walletId: wallet._id,
            amount: purchaseTxSpec.amount ?? totalAmount,
            type: TRANSACTION_TYPE.PURCHASE,
            status: purchaseTxSpec.status,
            referenceId: orderGroup._id.toString(),
            allocations: purchaseTxSpec.allocations,
            ...(createdAt ? { createdAt } : {}),
        });
    }

    if (refundTxSpec) {
        await ensureTransaction(`${seedKey}-refund`, {
            userId: user._id,
            walletId: wallet._id,
            amount: refundTxSpec.amount,
            type: TRANSACTION_TYPE.REFUND,
            status: TRANSACTION_STATUS.APPROVED,
            referenceId: orderGroup._id.toString(),
            allocations: refundTxSpec.allocations,
            createdAt: cancelledAt || createdAt || new Date(),
        });
    }

    for (let i = 0; i < storeOrdersSpec.length; i += 1) {
        const so = storeOrdersSpec[i];
        const order = orders.find((o) => o.storeId.toString() === so.store._id.toString()) || orders[i];
        if (!order) continue;

        let earningStatus = TRANSACTION_STATUS.PENDING;
        if (order.status === ORDER_STATUS.DELIVERED) {
            earningStatus = TRANSACTION_STATUS.COMPLETED;
        } else if (order.status === ORDER_STATUS.CANCELLED) {
            earningStatus = TRANSACTION_STATUS.CANCELLED;
        }

        await ensureStoreEarningTransaction({
            seedKey: `${seedKey}-so-${i}`,
            store: so.store,
            order,
            status: earningStatus,
            createdAt,
        });
    }

    // Legacy Delivery model was replaced by DeliveryTask; skip legacy deliveriesSpec creation.
    if (false) {
        for (const delSpec of deliveriesSpec) {
            const matchedOrders = delSpec.type === LEGACY_DELIVERY_TYPE.COLLECTION
                ? orders.filter((o) => o.status !== ORDER_STATUS.CANCELLED)
                : [];

            const pickupLocations = delSpec.type === LEGACY_DELIVERY_TYPE.COLLECTION
                ? matchedOrders.map((o) => {
                    const so = storeOrdersSpec.find((s) => s.store._id.toString() === o.storeId.toString());
                    return {
                        storeId: o.storeId,
                        location: so.store.address.coordinates,
                        orderIds: [o._id],
                    };
                })
                : [delSpec.hubAddress || storeOrdersSpec[0].store.address];

            await ensureDeliveryWithEarning({
                seedKey,
                orderGroup,
                orderIds: matchedOrders.map((o) => o._id),
                driverUser: delSpec.driverUser,
                status: delSpec.status,
                type: delSpec.type,
                pickupLocations,
                deliveryLocation: deliveryAddress,
                driverPayment: delSpec.driverPayment,
                adminUser,
                assignedAt: delSpec.assignedAt,
                completedAt: delSpec.completedAt,
            });
        }
    }

    return { orderGroup, orders };
}

async function seed() {
    await connectDB();
    if (process.argv.includes('--reset')) {
        await mongoose.connection.dropDatabase();
        console.log('Database cleared (--reset).');
    }
    await Region.syncIndexes();
    for (const region of GAZA_REGIONS) {
        await Region.findOneAndUpdate(
            { id: region.id },
            { $set: region },
            { upsert: true, new: true, runValidators: true }
        );
    }

    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);

    // 1. Seed Users & Wallets
    const { user: adminUser, wallet: adminWallet } = await upsertUserWithWallet({
        name: 'مدير منصة سَدِيم',
        phoneNumber: '0599000001',
        role: ROLE.ADMIN,
        withdrawableBalance: 1000,
        addresses: [
            {
                region: 'central',
                city: 'deir_albalah',
                detailedAddress: 'دير البلح، مقر إدارة سَدِيم، شارع صلاح الدين',
                coordinates: { lat: 31.420, lng: 34.355 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: customerUser, wallet: customerWallet } = await upsertUserWithWallet({
        name: 'سارة أحمد',
        phoneNumber: '0599123456',
        role: ROLE.USER,
        withdrawableBalance: 500,
        storeCreditBalance: 150,
        addresses: [
            {
                region: 'central',
                city: 'deir_albalah',
                detailedAddress: 'دير البلح، حي البلد، شارع السلام بالقرب من ملعب الدرة',
                coordinates: { lat: 31.418, lng: 34.351 },
                isDefault: true,
            },
            {
                region: 'central',
                city: 'nuseirat',
                detailedAddress: 'مخيم النصيرات، شارع السوق الرئيسي مقابل المسجد الكبير',
                coordinates: { lat: 31.448, lng: 34.391 },
                isDefault: false,
            },
        ],
        passwordHash,
    });

    const { user: customer2User, wallet: customer2Wallet } = await upsertUserWithWallet({
        name: 'محمد أبو عاصي',
        phoneNumber: '0599112233',
        role: ROLE.USER,
        withdrawableBalance: 820,
        storeCreditBalance: 90,
        addresses: [
            {
                region: 'khan_younis',
                city: 'khan_younis_city',
                detailedAddress: 'خان يونس، البلد، شارع جلال بالقرب من المسجد الكبير',
                coordinates: { lat: 31.346, lng: 34.306 },
                isDefault: true,
            },
            {
                region: 'central',
                city: 'deir_albalah',
                detailedAddress: 'دير البلح، شارع البيئة، عمارة النخيل',
                coordinates: { lat: 31.415, lng: 34.347 },
                isDefault: false,
            },
        ],
        passwordHash,
    });

    const { user: customer3User, wallet: customer3Wallet } = await upsertUserWithWallet({
        name: 'نور الهدى سالم',
        phoneNumber: '0599445566',
        role: ROLE.USER,
        withdrawableBalance: 340,
        storeCreditBalance: 200,
        addresses: [
            {
                region: 'central',
                city: 'bureij',
                detailedAddress: 'مخيم البريج، بلوك 3، بالقرب من عيادة الوكالة',
                coordinates: { lat: 31.439, lng: 34.402 },
                isDefault: true,
            },
            {
                region: 'central',
                city: 'zawayda',
                detailedAddress: 'الزوايدة، شارع البحر مقابل مفرق الدوار',
                coordinates: { lat: 31.431, lng: 34.372 },
                isDefault: false,
            },
        ],
        passwordHash,
    });

    const { user: inactiveCustomerUser, wallet: inactiveCustomerWallet } = await upsertUserWithWallet({
        name: 'محمود جودة',
        phoneNumber: '0599778899',
        role: ROLE.USER,
        status: STATUS.IN_ACTIVE,
        withdrawableBalance: 45,
        storeCreditBalance: 0,
        isFrozen: true,
        addresses: [
            {
                region: 'central',
                city: 'maghazi',
                detailedAddress: 'مخيم المغازي، الشارع العام بجوار السوق',
                coordinates: { lat: 31.423, lng: 34.385 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: driver1User, wallet: driver1Wallet } = await upsertUserWithWallet({
        name: 'حسن الدباس',
        phoneNumber: '0599881122',
        role: ROLE.DRIVER,
        withdrawableBalance: 210,
        addresses: [
            {
                region: 'central',
                city: 'deir_albalah',
                detailedAddress: 'دير البلح، حي البركة، بجانب محطة التوصيل المركزية',
                coordinates: { lat: 31.417, lng: 34.354 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: driver2User, wallet: driver2Wallet } = await upsertUserWithWallet({
        name: 'يوسف شعت',
        phoneNumber: '0599883344',
        role: ROLE.DRIVER,
        withdrawableBalance: 165,
        addresses: [
            {
                region: 'khan_younis',
                city: 'khan_younis_city',
                detailedAddress: 'خان يونس، حي الأمل، شارع 5',
                coordinates: { lat: 31.350, lng: 34.295 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: pendingDriverUser } = await upsertUserWithWallet({
        name: 'رامي حمدان',
        phoneNumber: '0599885566',
        role: ROLE.DRIVER,
        status: STATUS.PENDING_APPROVAL,
        withdrawableBalance: 0,
        addresses: [
            {
                region: 'central',
                city: 'nuseirat',
                detailedAddress: 'مخيم النصيرات، المخيم الجديد، شارع العشرين',
                coordinates: { lat: 31.446, lng: 34.388 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: sellerEnergy, wallet: sellerEnergyWallet } = await upsertUserWithWallet({
        name: 'م. طارق الخطيب',
        phoneNumber: '0599222111',
        role: ROLE.SELLER,
        withdrawableBalance: 250,
        addresses: [
            {
                region: 'central',
                city: 'deir_albalah',
                detailedAddress: 'دير البلح، شارع صلاح الدين مقابل شركة الكهرباء',
                coordinates: { lat: 31.419, lng: 34.353 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: sellerOlive, wallet: sellerOliveWallet } = await upsertUserWithWallet({
        name: 'أحمد العطار',
        phoneNumber: '0599333222',
        role: ROLE.SELLER,
        withdrawableBalance: 180,
        addresses: [
            {
                region: 'central',
                city: 'nuseirat',
                detailedAddress: 'مخيم النصيرات، شارع السوق المركزي',
                coordinates: { lat: 31.448, lng: 34.391 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: sellerFashion, wallet: sellerFashionWallet } = await upsertUserWithWallet({
        name: 'ليلى المنصور',
        phoneNumber: '0599444333',
        role: ROLE.SELLER,
        withdrawableBalance: 320,
        addresses: [
            {
                region: 'central',
                city: 'bureij',
                detailedAddress: 'مخيم البريج، المدخل الرئيسي بجانب مركز التسوق',
                coordinates: { lat: 31.439, lng: 34.402 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: sellerHome, wallet: sellerHomeWallet } = await upsertUserWithWallet({
        name: 'خالد النجار',
        phoneNumber: '0599555444',
        role: ROLE.SELLER,
        withdrawableBalance: 140,
        addresses: [
            {
                region: 'central',
                city: 'zawayda',
                detailedAddress: 'الزوايدة، الشارع العام بالقرب من الدوار الغربي',
                coordinates: { lat: 31.431, lng: 34.372 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: sellerRestaurant1 } = await upsertUserWithWallet({
        name: 'فادي أبو عاصي',
        phoneNumber: '0599777111',
        role: ROLE.SELLER,
        withdrawableBalance: 420,
        addresses: [
            {
                region: 'central',
                city: 'deir_albalah',
                detailedAddress: 'دير البلح، دوار أبو سليم مقابل البلدية',
                coordinates: { lat: 31.421, lng: 34.351 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: sellerRestaurant2 } = await upsertUserWithWallet({
        name: 'علاء الشوا',
        phoneNumber: '0599777222',
        role: ROLE.SELLER,
        withdrawableBalance: 380,
        addresses: [
            {
                region: 'central',
                city: 'nuseirat',
                detailedAddress: 'النصيرات، شارع السوق بجانب برج النخيل',
                coordinates: { lat: 31.449, lng: 34.389 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    const { user: pendingSeller } = await upsertUserWithWallet({
        name: 'نديم أبو سليم',
        phoneNumber: '0599666555',
        role: ROLE.SELLER,
        status: STATUS.PENDING_APPROVAL,
        addresses: [
            {
                region: 'central',
                city: 'maghazi',
                detailedAddress: 'مخيم المغازي، الشارع العام',
                coordinates: { lat: 31.423, lng: 34.385 },
                isDefault: true,
            },
        ],
        passwordHash,
    });

    // Regional Sellers (Khan Younis, Gaza, North, Rafah)
    const { user: sellerKyGeneral } = await upsertUserWithWallet({
        name: 'محمود الأغا',
        phoneNumber: '0599881001',
        role: ROLE.SELLER,
        withdrawableBalance: 520,
        addresses: [{
            region: 'khan_younis',
            city: 'khan_younis_city',
            detailedAddress: 'خان يونس، شارع جلال مقابل البلدية',
            coordinates: { lat: 31.346, lng: 34.306 },
            isDefault: true,
        }],
        passwordHash,
    });

    const { user: sellerKyRestaurant } = await upsertUserWithWallet({
        name: 'طارق الفرا',
        phoneNumber: '0599881002',
        role: ROLE.SELLER,
        withdrawableBalance: 310,
        addresses: [{
            region: 'khan_younis',
            city: 'qarara',
            detailedAddress: 'القرارة، الشارع العام قرب مفترق القرارة',
            coordinates: { lat: 31.375, lng: 34.335 },
            isDefault: true,
        }],
        passwordHash,
    });

    const { user: sellerGazaGeneral } = await upsertUserWithWallet({
        name: 'ليلى العلمي',
        phoneNumber: '0599882001',
        role: ROLE.SELLER,
        withdrawableBalance: 690,
        addresses: [{
            region: 'gaza',
            city: 'rimal',
            detailedAddress: 'مدينة غزة، حي الرمال، شارع عمر المختار',
            coordinates: { lat: 31.512, lng: 34.445 },
            isDefault: true,
        }],
        passwordHash,
    });

    const { user: sellerGazaRestaurant } = await upsertUserWithWallet({
        name: 'رامي حسونة',
        phoneNumber: '0599882002',
        role: ROLE.SELLER,
        withdrawableBalance: 450,
        addresses: [{
            region: 'gaza',
            city: 'sheikh_radwan',
            detailedAddress: 'مدينة غزة، الشيخ رضوان، الشارع الأول',
            coordinates: { lat: 31.525, lng: 34.465 },
            isDefault: true,
        }],
        passwordHash,
    });

    const { user: sellerNorthGeneral } = await upsertUserWithWallet({
        name: 'سمير الكحلوت',
        phoneNumber: '0599883001',
        role: ROLE.SELLER,
        withdrawableBalance: 410,
        addresses: [{
            region: 'north',
            city: 'jabalia',
            detailedAddress: 'شمال غزة، جباليا، شارع الترنس',
            coordinates: { lat: 31.528, lng: 34.485 },
            isDefault: true,
        }],
        passwordHash,
    });

    const { user: sellerNorthRestaurant } = await upsertUserWithWallet({
        name: 'أنس المصري',
        phoneNumber: '0599883002',
        role: ROLE.SELLER,
        withdrawableBalance: 290,
        addresses: [{
            region: 'north',
            city: 'beit_lahia',
            detailedAddress: 'بيت لاهيا، المشروع، بجانب الدوار الغربي',
            coordinates: { lat: 31.545, lng: 34.505 },
            isDefault: true,
        }],
        passwordHash,
    });

    const { user: sellerRafahGeneral } = await upsertUserWithWallet({
        name: 'خليل زعرب',
        phoneNumber: '0599884001',
        role: ROLE.SELLER,
        withdrawableBalance: 580,
        addresses: [{
            region: 'rafah',
            city: 'rafah_city',
            detailedAddress: 'رفح، وسط البلد، شارع البحر',
            coordinates: { lat: 31.282, lng: 34.250 },
            isDefault: true,
        }],
        passwordHash,
    });

    const { user: sellerRafahRestaurant } = await upsertUserWithWallet({
        name: 'باسم قشطة',
        phoneNumber: '0599884002',
        role: ROLE.SELLER,
        withdrawableBalance: 340,
        addresses: [{
            region: 'rafah',
            city: 'tel_sultan',
            detailedAddress: 'رفح، تل السلطان، الشارع العام',
            coordinates: { lat: 31.295, lng: 34.235 },
            isDefault: true,
        }],
        passwordHash,
    });

    // 2. Seed Categories
    const categoriesMap = {};
    const categorySpecs = [
        {
            title: 'طاقة وبدائل',
            slug: 'energy',
            variantAttributes: [
                { name: 'السعة', key: 'capacity', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['600W', '1200W', '20000mAh'] },
            ],
        },
        {
            title: 'مؤونة بلدية',
            slug: 'food',
            variantAttributes: [
                { name: 'الحجم', key: 'size', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['500 غم', '1 كغم', '1 لتر', '2 لتر'] },
            ],
        },
        {
            title: 'أزياء ومستلزمات',
            slug: 'fashion',
            variantAttributes: [
                { name: 'اللون', key: 'color', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['زيتوني', 'طيني', 'أسود', 'رمادي'] },
                { name: 'المقاس', key: 'size', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['S', 'M', 'L', 'XL'] },
            ],
        },
        {
            title: 'راوترات وشبكات',
            slug: 'network',
            variantAttributes: [],
        },
        {
            title: 'تجهيز منزلي',
            slug: 'home',
            variantAttributes: [
                { name: 'اللون', key: 'color', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['أبيض', 'رمادي', 'رملي'] },
            ],
        },
        {
            title: 'حرف وفخار',
            slug: 'crafts',
            variantAttributes: [],
        },
        {
            title: 'وجبات مطاعم',
            slug: 'meals',
            image: '/images/meals/shawarma.jpg',
            variantAttributes: [
                { name: 'الحجم', key: 'size', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['عادي', 'دبل', 'عائلي'] },
            ],
        },
    ];

    for (const spec of categorySpecs) {
        categoriesMap[spec.slug] = await upsertCategory(spec);
    }

    // 3. Seed Stores
    const storeEnergy = await upsertStore({
        ownerId: sellerEnergy._id,
        name: 'واحة الطاقة والبدائل',
        categoryId: categoriesMap.energy._id,
        logo: '/canaan_store_energy_1788865153153.jpg',
        description: 'منتجات موثوقة للطاقة والاتصال: محطات طاقة محمولة، بطاريات، مصابيح شحن وأجهزة راوتر في المحافظة الوسطى.',
        address: {
            region: 'central',
            city: 'deir_albalah',
            detailedAddress: 'دير البلح، شارع صلاح الدين مقابل شركة الكهرباء',
            coordinates: { lat: 31.419, lng: 34.353 },
            isDefault: true,
        },
        initialAvailableBalance: 1200,
    });

    const storeOlive = await upsertStore({
        ownerId: sellerOlive._id,
        name: 'خيرات الزيتون',
        categoryId: categoriesMap.food._id,
        logo: '/canaan_store_olive_1788865126935.jpg',
        description: 'زيت زيتون بكر ممتاز وزعتر بلدي طازج مع منتجات تموينية طبيعية من معاصر ومزارع المحافظة الوسطى.',
        address: {
            region: 'central',
            city: 'nuseirat',
            detailedAddress: 'مخيم النصيرات، شارع السوق المركزي',
            coordinates: { lat: 31.448, lng: 34.391 },
            isDefault: true,
        },
        initialAvailableBalance: 640,
    });

    const storeFashion = await upsertStore({
        ownerId: sellerFashion._id,
        name: 'متجر الأزياء',
        categoryId: categoriesMap.fashion._id,
        logo: '/canaan_store_fashion_cover.jpg',
        description: 'ملابس قطنية يومية بألوان هادئة وخيارات متعددة للمقاسات مع ضمان الفحص والقياس عند الباب.',
        address: {
            region: 'central',
            city: 'bureij',
            detailedAddress: 'مخيم البريج، المدخل الرئيسي بجانب مركز التسوق',
            coordinates: { lat: 31.439, lng: 34.402 },
            isDefault: true,
        },
        initialAvailableBalance: 850,
    });

    const storeHome = await upsertStore({
        ownerId: sellerHome._id,
        name: 'تفاصيل البيت',
        categoryId: categoriesMap.home._id,
        logo: '/canaan_store_pottery_1788865183231.jpg',
        description: 'قطع خزفية وفخارية مصنوعة بعناية وأدوات عملية للبيت والضيافة.',
        address: {
            region: 'central',
            city: 'zawayda',
            detailedAddress: 'الزوايدة، الشارع العام بالقرب من الدوار الغربي',
            coordinates: { lat: 31.431, lng: 34.372 },
            isDefault: true,
        },
        initialAvailableBalance: 410,
    });

    const storeRestaurant1 = await upsertStore({
        ownerId: sellerRestaurant1._id,
        name: 'مطعم الديرة للشاورما والمشويات',
        storeType: 'restaurant',
        openingTime: '10:00',
        closingTime: '23:30',
        logo: '/images/meals/shawarma.jpg',
        description: 'شاورما عربي على الفحم ومشويات فلسطينية طازجة تصل ساخنة مباشرة من المطعم.',
        address: {
            region: 'central',
            city: 'deir_albalah',
            detailedAddress: 'دير البلح، دوار أبو سليم مقابل البلدية',
            coordinates: { lat: 31.421, lng: 34.351 },
            isDefault: true,
        },
        initialAvailableBalance: 940,
    });

    const storeRestaurant2 = await upsertStore({
        ownerId: sellerRestaurant2._id,
        name: 'النخيل برغر وبيتزا',
        storeType: 'restaurant',
        openingTime: '11:00',
        closingTime: '23:59',
        logo: '/images/meals/burger.jpg',
        description: 'برغر مشوي طازج، بيتزا فرن حطب، ووجبات كريسبي سريعة بتوصيل مباشر.',
        address: {
            region: 'central',
            city: 'nuseirat',
            detailedAddress: 'النصيرات، شارع السوق بجانب برج النخيل',
            coordinates: { lat: 31.449, lng: 34.389 },
            isDefault: true,
        },
        initialAvailableBalance: 760,
    });

    await upsertStore({
        ownerId: pendingSeller._id,
        name: 'حِرف المغازي للتراث',
        categoryId: categoriesMap.crafts._id,
        logo: '/canaan_store_pottery_1788865183231.jpg',
        description: 'أشغال يدوية ومشغولات تراثية — بانتظار المراجعة الميدانية من إدارة سَدِيم.',
        address: {
            region: 'central',
            city: 'maghazi',
            detailedAddress: 'مخيم المغازي، الشارع العام',
            coordinates: { lat: 31.423, lng: 34.385 },
            isDefault: true,
        },
        status: STATUS.PENDING_APPROVAL,
        approveStatus: APPROVE_STATUS.PENDING,
    });

    const storeKyGeneral = await upsertStore({
        ownerId: sellerKyGeneral._id,
        name: 'تكنو خان يونس للطاقة والشبكات',
        categoryId: categoriesMap.network._id,
        logo: '/canaan_store_energy_1788865153153.jpg',
        description: 'راوترات 4G وبطاريات شحن ومستلزمات طاقة بديلة في محافظة خان يونس.',
        address: {
            region: 'khan_younis',
            city: 'khan_younis_city',
            detailedAddress: 'خان يونس، شارع جلال مقابل البلدية',
            coordinates: { lat: 31.346, lng: 34.306 },
            isDefault: true,
        },
        initialAvailableBalance: 520,
    });

    const storeKyRestaurant = await upsertStore({
        ownerId: sellerKyRestaurant._id,
        name: 'مطعم ومشاوي القلعة',
        storeType: 'restaurant',
        openingTime: '10:30',
        closingTime: '23:30',
        logo: '/images/meals/mixed-grill.jpg',
        description: 'مشاوي على الفحم ووجبات عائلية طازجة في خان يونس.',
        address: {
            region: 'khan_younis',
            city: 'qarara',
            detailedAddress: 'القرارة، الشارع العام قرب مفترق القرارة',
            coordinates: { lat: 31.375, lng: 34.335 },
            isDefault: true,
        },
        initialAvailableBalance: 310,
    });

    const storeGazaGeneral = await upsertStore({
        ownerId: sellerGazaGeneral._id,
        name: 'دار الرمال للأزياء والحرف',
        categoryId: categoriesMap.fashion._id,
        logo: '/canaan_store_fashion_cover.jpg',
        description: 'أزياء عصرية ومشغولات تراثية وحرفية من قلب مدينة غزة.',
        address: {
            region: 'gaza',
            city: 'rimal',
            detailedAddress: 'مدينة غزة، حي الرمال، شارع عمر المختار',
            coordinates: { lat: 31.512, lng: 34.445 },
            isDefault: true,
        },
        initialAvailableBalance: 690,
    });

    const storeGazaRestaurant = await upsertStore({
        ownerId: sellerGazaRestaurant._id,
        name: 'مذاق الرمال للشاورما والحلويات',
        storeType: 'restaurant',
        openingTime: '11:00',
        closingTime: '23:59',
        logo: '/images/meals/kunafa.jpg',
        description: 'أشهى وجبات الشاورما والكنافة النابلسية الساخنة في مدينة غزة.',
        address: {
            region: 'gaza',
            city: 'sheikh_radwan',
            detailedAddress: 'مدينة غزة، الشيخ رضوان، الشارع الأول',
            coordinates: { lat: 31.525, lng: 34.465 },
            isDefault: true,
        },
        initialAvailableBalance: 450,
    });

    const storeNorthGeneral = await upsertStore({
        ownerId: sellerNorthGeneral._id,
        name: 'سوق الشمال للمؤونة والبيت',
        categoryId: categoriesMap.food._id,
        logo: '/canaan_store_olive_1788865126935.jpg',
        description: 'منتجات غذائية بلدية وزيت زيتون وتجهيزات منزلية لشمال غزة.',
        address: {
            region: 'north',
            city: 'jabalia',
            detailedAddress: 'شمال غزة، جباليا، شارع الترنس',
            coordinates: { lat: 31.528, lng: 34.485 },
            isDefault: true,
        },
        initialAvailableBalance: 410,
    });

    const storeNorthRestaurant = await upsertStore({
        ownerId: sellerNorthRestaurant._id,
        name: 'بيتزا ومعجنات الشمال',
        storeType: 'restaurant',
        openingTime: '12:00',
        closingTime: '23:30',
        logo: '/images/meals/pizza.jpg',
        description: 'بيتزا فرن حطب وسماش برغر طازج في شمال غزة.',
        address: {
            region: 'north',
            city: 'beit_lahia',
            detailedAddress: 'بيت لاهيا، المشروع، بجانب الدوار الغربي',
            coordinates: { lat: 31.545, lng: 34.505 },
            isDefault: true,
        },
        initialAvailableBalance: 290,
    });

    const storeRafahGeneral = await upsertStore({
        ownerId: sellerRafahGeneral._id,
        name: 'واحة رفح للطاقة والتجهيز',
        categoryId: categoriesMap.energy._id,
        logo: '/canaan_store_energy_1788865153153.jpg',
        description: 'محطات طاقة ومصابيح شحن وإكسسوارات منزلية في محافظة رفح.',
        address: {
            region: 'rafah',
            city: 'rafah_city',
            detailedAddress: 'رفح، وسط البلد، شارع البحر',
            coordinates: { lat: 31.282, lng: 34.250 },
            isDefault: true,
        },
        initialAvailableBalance: 580,
    });

    const storeRafahRestaurant = await upsertStore({
        ownerId: sellerRafahRestaurant._id,
        name: 'مطعم السلطان - رفح',
        storeType: 'restaurant',
        openingTime: '10:00',
        closingTime: '23:00',
        logo: '/images/meals/burger.jpg',
        description: 'وجبات سريعة وبرغر وكريسبي طازج في محافظة رفح.',
        address: {
            region: 'rafah',
            city: 'tel_sultan',
            detailedAddress: 'رفح، تل السلطان، الشارع العام',
            coordinates: { lat: 31.295, lng: 34.235 },
            isDefault: true,
        },
        initialAvailableBalance: 340,
    });

    // 4. Seed Products & Variants
    const seededProducts = [];

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeEnergy._id,
        categoryId: categoriesMap.energy._id,
        title: 'محطة طاقة محمولة 1200W',
        isFeatured: true,
        soldCount: 18,
        description: 'محطة طاقة محمولة بقدرة 1200 واط للاستخدام في البيت أو أثناء التنقّل، مزودة بمخارج AC وUSB-C عالية الكفاءة.',
        images: ['/images/seed/power-station.png', '/canaan_power_station_1788773915636.jpg'],
        variants: [
            {
                attributes: { capacity: '1200W' },
                price: 1480,
                compareAtPrice: 1690,
                stock: 8,
                image: '/images/seed/power-station.png',
            },
            {
                attributes: { capacity: '600W' },
                price: 960,
                stock: 5,
                image: '/canaan_power_station_1788773915636.jpg',
            },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeEnergy._id,
        categoryId: categoriesMap.network._id,
        title: 'راوتر محمول 4G عالي السرعة',
        description: 'راوتر لاسلكي محمول ببطارية مدمجة يدعم كافة الشبكات المحلية مع تغطية مستقرة داخل المنزل.',
        images: ['/canaan_router_4g_1788788459540.jpg'],
        variants: [
            {
                attributes: {},
                price: 180,
                stock: 14,
                image: '/canaan_router_4g_1788788459540.jpg',
            },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeEnergy._id,
        categoryId: categoriesMap.energy._id,
        title: 'بطارية شحن محمولة 20000mAh',
        description: 'باور بانك سعة 20000 مللي أمبير بشحن سريع ومنفذين متزامنين للهواتف والأجهزة اللوحية.',
        images: ['/images/seed/powerbank.webp'],
        variants: [
            {
                attributes: { capacity: '20000mAh' },
                price: 75,
                stock: 20,
                image: '/images/seed/powerbank.webp',
            },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeEnergy._id,
        categoryId: categoriesMap.energy._id,
        title: 'فانوس شحن LED محمول',
        description: 'إضاءة قوية موفرة للطاقة ببطارية تدوم لساعات طويلة مع إمكانية الشحن عبر USB.',
        images: ['/images/seed/lantern.webp'],
        variants: [
            {
                attributes: {},
                price: 65,
                compareAtPrice: 80,
                stock: 4,
                image: '/images/seed/lantern.webp',
            },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeOlive._id,
        categoryId: categoriesMap.food._id,
        title: 'زيت زيتون بلدي بكر ممتاز',
        isFeatured: true,
        soldCount: 27,
        description: 'زيت زيتون عصرة أولى من أشجار الوسطى بنكهة أصيلة وحموضة منخفضة، معبأ بإحكام.',
        images: ['/images/seed/olive-oil.png', '/canaan_olive_amphora_1788773956733.jpg'],
        variants: [
            {
                attributes: { size: '2 لتر' },
                price: 85,
                stock: 15,
                image: '/images/seed/olive-oil.png',
            },
            {
                attributes: { size: '1 لتر' },
                price: 45,
                stock: 22,
                image: '/canaan_olive_amphora_1788773956733.jpg',
            },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeOlive._id,
        categoryId: categoriesMap.food._id,
        title: 'زعتر بلدي بالسمسم الفاخر',
        description: 'خلطة زعتر بلدي محضر بالسمسم المحمص والسماق الجبلي الأصيل.',
        images: ['/canaan_zaatar_heritage_1788788500386.jpg'],
        variants: [
            {
                attributes: { size: '500 غم' },
                price: 25,
                stock: 30,
                image: '/canaan_zaatar_heritage_1788788500386.jpg',
            },
            {
                attributes: { size: '1 كغم' },
                price: 45,
                stock: 16,
                image: '/canaan_zaatar_heritage_1788788500386.jpg',
            },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeFashion._id,
        categoryId: categoriesMap.fashion._id,
        title: 'هودي قطني بغطاء رأس',
        isFeatured: true,
        soldCount: 34,
        description: 'هودي قطني دافئ بقبعة وجيب أمامي مريح، متوفر بألوان هادئة ومقاسات متعددة مع حق القياس عند الاستلام.',
        images: [
            '/images/seed/hoodie-olive.png',
            '/canaan_product_hoodie_olive.jpg',
            '/canaan_product_hoodie_clay.jpg',
            '/canaan_product_hoodie_detail.jpg',
        ],
        variants: [
            { attributes: { color: 'زيتوني', size: 'M' }, price: 95, compareAtPrice: 120, stock: 6, image: '/canaan_product_hoodie_olive.jpg' },
            { attributes: { color: 'زيتوني', size: 'L' }, price: 105, compareAtPrice: 130, stock: 4, image: '/canaan_product_hoodie_olive.jpg' },
            { attributes: { color: 'طيني', size: 'M' }, price: 95, compareAtPrice: 120, stock: 5, image: '/canaan_product_hoodie_clay.jpg' },
            { attributes: { color: 'طيني', size: 'L' }, price: 105, stock: 3, image: '/canaan_product_hoodie_clay.jpg' },
            { attributes: { color: 'أسود', size: 'L' }, price: 105, stock: 0, image: '/canaan_product_hoodie_detail.jpg' },
            { attributes: { color: 'رمادي', size: 'XL' }, price: 115, stock: 2, image: '/images/seed/hoodie-olive.png' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeFashion._id,
        categoryId: categoriesMap.fashion._id,
        title: 'هودي قطني بلون دافئ',
        description: 'هودي عملي بخامة قطنية ناعمة مناسب للاستخدام اليومي.',
        images: ['/canaan_product_hoodie_clay.jpg', '/canaan_product_hoodie_detail.jpg'],
        variants: [
            { attributes: { color: 'طيني', size: 'M' }, price: 95, stock: 7, image: '/canaan_product_hoodie_clay.jpg' },
            { attributes: { color: 'طيني', size: 'L' }, price: 95, stock: 4, image: '/canaan_product_hoodie_clay.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeHome._id,
        categoryId: categoriesMap.home._id,
        title: 'كوب خزف يدوي للضيافة',
        description: 'كوب خزفي مصنوع يدوياً بتشطيب مطفي دافئ يحفظ حرارة المشروبات.',
        images: ['/images/seed/mug.webp'],
        variants: [
            { attributes: { color: 'رملي' }, price: 35, stock: 12, image: '/images/seed/mug.webp' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeHome._id,
        categoryId: categoriesMap.crafts._id,
        title: 'طبق تقديم فخاري تراثي',
        description: 'طبق تقديم فخاري فاخر بمقاس واسع للمائدة والضيافة العائلية.',
        images: ['/images/seed/platter.webp'],
        variants: [
            { attributes: {}, price: 58, compareAtPrice: 70, stock: 3, image: '/images/seed/platter.webp' },
        ],
    }));

    // Restaurant products (categoryId: null, single default variant)
    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRestaurant1._id,
        categoryId: null,
        title: 'وجبة شاورما عربي',
        isFeatured: true,
        soldCount: 48,
        description: 'وجبة شاورما دجاج متبّلة على الفحم مع صوص الثوم والبطاطا المقلية المقرمشة.',
        images: ['/images/meals/shawarma.jpg'],
        variants: [
            { attributes: {}, price: 22, stock: 50, image: '/images/meals/shawarma.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRestaurant1._id,
        categoryId: null,
        title: 'طبق مشاوي مشكل',
        isFeatured: true,
        soldCount: 29,
        description: 'أصياخ كباب وشيش طاووق مشوية على الفحم مع خبز محمّص وطماطم مشوية.',
        images: ['/images/meals/mixed-grill.jpg'],
        variants: [
            { attributes: {}, price: 48, stock: 30, image: '/images/meals/mixed-grill.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRestaurant1._id,
        categoryId: null,
        title: 'كنافة نابلسية ساخنة',
        soldCount: 41,
        description: 'كنافة بالجبنة النابلسية الطازجة والقطر الموزون مزينة بالفستق الحلبي.',
        images: ['/images/meals/kunafa.jpg'],
        variants: [
            { attributes: {}, price: 16, stock: 45, image: '/images/meals/kunafa.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRestaurant2._id,
        categoryId: null,
        title: 'سماش برغر كلاسيك',
        isFeatured: true,
        soldCount: 52,
        description: 'لحم بقري مشوي مع جبنة شيدر ذائبة وخبز بريوش وبطاطا ذهبية.',
        images: ['/images/meals/burger.jpg'],
        variants: [
            { attributes: {}, price: 26, stock: 40, image: '/images/meals/burger.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRestaurant2._id,
        categoryId: null,
        title: 'بيتزا مارغريتا فرن حطب',
        isFeatured: true,
        soldCount: 37,
        description: 'عجينة مخمّرة مقرمشة مع صلصة طماطم إيطالية وموزاريلا طازجة وريحان.',
        images: ['/images/meals/pizza.jpg'],
        variants: [
            { attributes: {}, price: 32, stock: 35, image: '/images/meals/pizza.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRestaurant2._id,
        categoryId: null,
        title: 'بوكس كريسبي مقرمش',
        soldCount: 33,
        description: 'أصابع دجاج مقرمشة مع بطاطا مقلية وسلطة كول سلو وصوص خاص.',
        images: ['/images/meals/crispy-chicken.jpg'],
        variants: [
            { attributes: {}, price: 24, stock: 40, image: '/images/meals/crispy-chicken.jpg' },
        ],
    }));

    // Regional General Store & Restaurant Products (Khan Younis, Gaza, North, Rafah)
    seededProducts.push(await upsertProductWithVariants({
        storeId: storeKyGeneral._id,
        categoryId: categoriesMap.network._id,
        title: 'راوتر 4G ثنائي الهوائي - خان يونس',
        isFeatured: true,
        soldCount: 15,
        description: 'راوتر سريع يدعم بطاريات خارجية وتغطية قوية للمنازل والمكاتب.',
        images: ['/canaan_router_4g_1788788459540.jpg'],
        variants: [
            { attributes: {}, price: 245, compareAtPrice: 280, stock: 12, image: '/canaan_router_4g_1788788459540.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeKyGeneral._id,
        categoryId: categoriesMap.energy._id,
        title: 'باور بانك طاقة عالي السعة 20000mAh',
        soldCount: 22,
        description: 'شاحن متنقل بمدخلين USB-C وشحن سريع.',
        images: ['/images/seed/powerbank.webp'],
        variants: [
            { attributes: { capacity: '20000mAh' }, price: 115, stock: 18, image: '/images/seed/powerbank.webp' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeKyRestaurant._id,
        categoryId: null,
        title: 'سدر مشاوي القلعة العائلي',
        isFeatured: true,
        soldCount: 19,
        description: 'تشكيلة كباب وشيش طاووق وريش مشوية مع مقبلات وخبز طازج.',
        images: ['/images/meals/mixed-grill.jpg'],
        variants: [
            { attributes: {}, price: 95, stock: 25, image: '/images/meals/mixed-grill.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeGazaGeneral._id,
        categoryId: categoriesMap.fashion._id,
        title: 'هودي قطن فلسطيني فاخر',
        isFeatured: true,
        soldCount: 27,
        description: 'هودي قطن ثقيل مناسب للأجواء المعتدلة والباردة بخياطة متقنة.',
        images: ['/images/seed/hoodie-olive.png', '/canaan_product_hoodie_clay.jpg'],
        variants: [
            { attributes: { color: 'زيتوني', size: 'M' }, price: 110, compareAtPrice: 135, stock: 14, image: '/images/seed/hoodie-olive.png' },
            { attributes: { color: 'طيني', size: 'L' }, price: 110, stock: 10, image: '/canaan_product_hoodie_clay.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeGazaGeneral._id,
        categoryId: categoriesMap.crafts._id,
        title: 'طقم فخار خزفي مرسوم يدوياً',
        soldCount: 11,
        description: 'قطع فخار وخزف تراثية مزخرفة يدوياً للضيافة والديكور.',
        images: ['/images/seed/platter.webp', '/images/seed/mug.webp'],
        variants: [
            { attributes: {}, price: 75, stock: 9, image: '/images/seed/platter.webp' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeGazaRestaurant._id,
        categoryId: null,
        title: 'كنافة خشنة بالجبنة - مذاق الرمال',
        isFeatured: true,
        soldCount: 34,
        description: 'كنافة نابلسية ساخنة مقرمشة مع الفستق الحلبي.',
        images: ['/images/meals/kunafa.jpg'],
        variants: [
            { attributes: {}, price: 18, stock: 40, image: '/images/meals/kunafa.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeNorthGeneral._id,
        categoryId: categoriesMap.food._id,
        title: 'زيت زيتون بكر معصرة الشمال',
        isFeatured: true,
        soldCount: 31,
        description: 'زيت زيتون فلسطيني أصلي معصور على البارد.',
        images: ['/images/seed/olive-oil.png'],
        variants: [
            { attributes: { size: '1 لتر' }, price: 45, stock: 25, image: '/images/seed/olive-oil.png' },
            { attributes: { size: '2 لتر' }, price: 85, stock: 15, image: '/images/seed/olive-oil.png' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeNorthGeneral._id,
        categoryId: categoriesMap.home._id,
        title: 'مصباح طوارئ منزلي قابل للشحن',
        soldCount: 16,
        description: 'إضاءة LED طويلة الأمد مع بطارية داخلية مدمجة.',
        images: ['/images/seed/lantern.webp'],
        variants: [
            { attributes: { color: 'أبيض' }, price: 55, stock: 20, image: '/images/seed/lantern.webp' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeNorthRestaurant._id,
        categoryId: null,
        title: 'بيتزا سوبريم فرن حطب',
        soldCount: 28,
        description: 'بيتزا غنية بالجبنة والخضار الطازجة والصلصة الإيطالية.',
        images: ['/images/meals/pizza.jpg'],
        variants: [
            { attributes: {}, price: 38, stock: 30, image: '/images/meals/pizza.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRafahGeneral._id,
        categoryId: categoriesMap.energy._id,
        title: 'محطة طاقة متنقلة 600W - رفح',
        isFeatured: true,
        soldCount: 14,
        description: 'محطة طاقة مدمجة لتشغيل الإضاءة وأجهزة الاتصال واللابتوب.',
        images: ['/canaan_power_station_1788773915636.jpg'],
        variants: [
            { attributes: { capacity: '600W' }, price: 940, compareAtPrice: 1050, stock: 7, image: '/canaan_power_station_1788773915636.jpg' },
        ],
    }));

    seededProducts.push(await upsertProductWithVariants({
        storeId: storeRafahRestaurant._id,
        categoryId: null,
        title: 'وجبة كريسبي دجاج سبيشال',
        soldCount: 26,
        description: 'قطع دجاج مقرمشة مع بطاطا مقلية وصوص كوكتيل.',
        images: ['/images/meals/crispy-chicken.jpg'],
        variants: [
            { attributes: {}, price: 25, stock: 35, image: '/images/meals/crispy-chicken.jpg' },
        ],
    }));

    // 5. Seed Rich OrderGroups, Orders, DeliveryTasks & Order Transactions
    const [
        powerStationEntry,
        routerEntry,
        powerbankEntry,
        lanternEntry,
        oliveEntry,
        zaatarEntry,
        hoodieEntry,
        clayHoodieEntry,
        mugEntry,
        platterEntry,
    ] = seededProducts;

    // 5.1 OG-01: Customer 1 - Pending multi-store order (Fashion + Olive)
    await ensureOrderGroupScenario({
        seedKey: 'SEED-OG-01',
        user: customerUser,
        wallet: customerWallet,
        legacyMatchQuery: { userId: customerUser._id, subtotal: 180, deliveryFee: 10 },
        deliveryAddress: customerUser.addresses[0],
        deliveryFee: 10,
        paymentMethod: PAYMENT_METHODS.WALLET,
        paymentStatus: PAYMENT_STATUS.PAID,
        status: ORDER_STATUS.PENDING,
        createdAt: daysAgo(1, 2),
        adminUser,
        storeOrdersSpec: [
            {
                store: storeFashion,
                status: ORDER_STATUS.PENDING,
                items: [{ entry: hoodieEntry, variant: hoodieEntry.variants[0], variantDetails: 'زيتوني / M', quantity: 1 }],
            },
            {
                store: storeOlive,
                status: ORDER_STATUS.PENDING,
                items: [{ entry: oliveEntry, variant: oliveEntry.variants[0], variantDetails: '2 لتر', quantity: 1 }],
            },
        ],
        purchaseTxSpec: {
            status: TRANSACTION_STATUS.APPROVED,
            amount: 190,
            allocations: { storeCreditBalance: 50, withdrawableBalance: 140 },
        },
    });

    // 5.2 OG-02: Customer 1 - Delivered multi-store order with completed collection & final deliveries
    await ensureOrderGroupScenario({
        seedKey: 'SEED-OG-02',
        user: customerUser,
        wallet: customerWallet,
        deliveryAddress: customerUser.addresses[1],
        deliveryFee: 15,
        paymentMethod: PAYMENT_METHODS.WALLET,
        paymentStatus: PAYMENT_STATUS.PAID,
        status: ORDER_STATUS.DELIVERED,
        createdAt: daysAgo(6),
        adminUser,
        storeOrdersSpec: [
            {
                store: storeEnergy,
                status: ORDER_STATUS.DELIVERED,
                deliveredAt: daysAgo(4),
                items: [{ entry: powerStationEntry, variant: powerStationEntry.variants[0], variantDetails: '1200W', quantity: 1 }],
            },
            {
                store: storeHome,
                status: ORDER_STATUS.DELIVERED,
                deliveredAt: daysAgo(4),
                items: [{ entry: mugEntry, variant: mugEntry.variants[0], variantDetails: 'رملي', quantity: 1 }],
            },
        ],
        purchaseTxSpec: {
            status: TRANSACTION_STATUS.APPROVED,
            amount: 1530,
            allocations: { storeCreditBalance: 150, withdrawableBalance: 1380 },
        },
        deliveriesSpec: [
            {
                type: LEGACY_DELIVERY_TYPE.COLLECTION,
                status: DELIVERY_STATUS.COMPLETED,
                driverUser: driver1User,
                driverPayment: 12,
                assignedAt: daysAgo(5, 6),
                completedAt: daysAgo(5),
            },
            {
                type: LEGACY_DELIVERY_TYPE.FINAL,
                status: DELIVERY_STATUS.COMPLETED,
                driverUser: driver1User,
                driverPayment: 10,
                hubAddress: adminUser.addresses[0],
                assignedAt: daysAgo(4, 6),
                completedAt: daysAgo(4),
            },
        ],
    });

    // 5.3 OG-03: Customer 2 - In-delivery order paid via JawwalPay (collection done, final in progress)
    await ensureOrderGroupScenario({
        seedKey: 'SEED-OG-03',
        user: customer2User,
        wallet: customer2Wallet,
        deliveryAddress: customer2User.addresses[0],
        deliveryFee: 18,
        paymentMethod: PAYMENT_METHODS.JAWWALPAY,
        paymentStatus: PAYMENT_STATUS.PAID,
        status: ORDER_STATUS.IN_DELIVERY,
        createdAt: daysAgo(2),
        adminUser,
        storeOrdersSpec: [
            {
                store: storeEnergy,
                status: ORDER_STATUS.COLLECTED,
                items: [{ entry: powerStationEntry, variant: powerStationEntry.variants[1], variantDetails: '600W', quantity: 1 }],
            },
            {
                store: storeHome,
                status: ORDER_STATUS.COLLECTED,
                items: [{ entry: platterEntry, variant: platterEntry.variants[0], variantDetails: '', quantity: 1 }],
            },
        ],
        deliveriesSpec: [
            {
                type: LEGACY_DELIVERY_TYPE.COLLECTION,
                status: DELIVERY_STATUS.COMPLETED,
                driverUser: driver2User,
                driverPayment: 14,
                assignedAt: daysAgo(1, 18),
                completedAt: daysAgo(1, 12),
            },
            {
                type: LEGACY_DELIVERY_TYPE.FINAL,
                status: DELIVERY_STATUS.INPROGRESS,
                driverUser: driver2User,
                driverPayment: 15,
                hubAddress: adminUser.addresses[0],
                assignedAt: daysAgo(0, 6),
            },
        ],
    });

    // 5.4 OG-04: Customer 2 - Collecting in progress (Fashion + Olive assigned to driver1)
    await ensureOrderGroupScenario({
        seedKey: 'SEED-OG-04',
        user: customer2User,
        wallet: customer2Wallet,
        deliveryAddress: customer2User.addresses[1],
        deliveryFee: 12,
        paymentMethod: PAYMENT_METHODS.WALLET,
        paymentStatus: PAYMENT_STATUS.PAID,
        status: ORDER_STATUS.PENDING,
        createdAt: daysAgo(0, 10),
        adminUser,
        storeOrdersSpec: [
            {
                store: storeFashion,
                status: ORDER_STATUS.COLLECTING,
                items: [{ entry: clayHoodieEntry, variant: clayHoodieEntry.variants[0], variantDetails: 'طيني / M', quantity: 1 }],
            },
            {
                store: storeOlive,
                status: ORDER_STATUS.COLLECTING,
                items: [{ entry: zaatarEntry, variant: zaatarEntry.variants[1], variantDetails: '1 كغم', quantity: 1 }],
            },
        ],
        purchaseTxSpec: {
            status: TRANSACTION_STATUS.APPROVED,
            amount: 152,
            allocations: { storeCreditBalance: 40, withdrawableBalance: 112 },
        },
        deliveriesSpec: [
            {
                type: LEGACY_DELIVERY_TYPE.COLLECTION,
                status: DELIVERY_STATUS.INPROGRESS,
                driverUser: driver1User,
                driverPayment: 12,
                assignedAt: daysAgo(0, 4),
            },
        ],
    });

    // 5.5 OG-05: Customer 3 - Collected & ready for final delivery assignment
    await ensureOrderGroupScenario({
        seedKey: 'SEED-OG-05',
        user: customer3User,
        wallet: customer3Wallet,
        deliveryAddress: customer3User.addresses[0],
        deliveryFee: 10,
        paymentMethod: PAYMENT_METHODS.WALLET,
        paymentStatus: PAYMENT_STATUS.PAID,
        status: ORDER_STATUS.PENDING,
        createdAt: daysAgo(1, 14),
        adminUser,
        storeOrdersSpec: [
            {
                store: storeEnergy,
                status: ORDER_STATUS.COLLECTED,
                items: [
                    { entry: routerEntry, variant: routerEntry.variants[0], variantDetails: '', quantity: 1 },
                    { entry: powerbankEntry, variant: powerbankEntry.variants[0], variantDetails: '20000mAh', quantity: 1 },
                ],
            },
        ],
        purchaseTxSpec: {
            status: TRANSACTION_STATUS.APPROVED,
            amount: 265,
            allocations: { storeCreditBalance: 100, withdrawableBalance: 165 },
        },
        deliveriesSpec: [
            {
                type: LEGACY_DELIVERY_TYPE.COLLECTION,
                status: DELIVERY_STATUS.COMPLETED,
                driverUser: driver2User,
                driverPayment: 10,
                assignedAt: daysAgo(1, 8),
                completedAt: daysAgo(1, 2),
            },
        ],
    });

    // 5.6 OG-06: Customer 3 - Fully cancelled & refunded order
    await ensureOrderGroupScenario({
        seedKey: 'SEED-OG-06',
        user: customer3User,
        wallet: customer3Wallet,
        deliveryAddress: customer3User.addresses[1],
        deliveryFee: 10,
        paymentMethod: PAYMENT_METHODS.WALLET,
        paymentStatus: PAYMENT_STATUS.REFUNDED,
        status: ORDER_STATUS.CANCELLED,
        cancelledAt: daysAgo(3),
        cancellationReason: 'تغيير عنوان الاستلام وطلب تعديل المقاس',
        createdAt: daysAgo(4),
        adminUser,
        storeOrdersSpec: [
            {
                store: storeFashion,
                status: ORDER_STATUS.CANCELLED,
                paymentStatus: PAYMENT_STATUS.REFUNDED,
                items: [{ entry: hoodieEntry, variant: hoodieEntry.variants[1], variantDetails: 'زيتوني / L', quantity: 1 }],
            },
            {
                store: storeEnergy,
                status: ORDER_STATUS.CANCELLED,
                paymentStatus: PAYMENT_STATUS.REFUNDED,
                items: [{ entry: lanternEntry, variant: lanternEntry.variants[0], variantDetails: '', quantity: 1 }],
            },
        ],
        purchaseTxSpec: {
            status: TRANSACTION_STATUS.REFUNDED,
            amount: 180,
            allocations: { storeCreditBalance: 50, withdrawableBalance: 130 },
        },
        refundTxSpec: {
            amount: 180,
            allocations: { storeCreditBalance: 50, withdrawableBalance: 130 },
        },
    });

    // 5.7 OG-07: Customer 1 - Partially refunded order (1 delivered store order + 1 cancelled store order)
    await ensureOrderGroupScenario({
        seedKey: 'SEED-OG-07',
        user: customerUser,
        wallet: customerWallet,
        deliveryAddress: customerUser.addresses[0],
        deliveryFee: 10,
        paymentMethod: PAYMENT_METHODS.WALLET,
        paymentStatus: PAYMENT_STATUS.PAID,
        status: ORDER_STATUS.DELIVERED,
        createdAt: daysAgo(8),
        adminUser,
        storeOrdersSpec: [
            {
                store: storeOlive,
                status: ORDER_STATUS.DELIVERED,
                deliveredAt: daysAgo(6),
                items: [{ entry: oliveEntry, variant: oliveEntry.variants[1], variantDetails: '1 لتر', quantity: 1 }],
            },
            {
                store: storeFashion,
                status: ORDER_STATUS.CANCELLED,
                paymentStatus: PAYMENT_STATUS.REFUNDED,
                cancelledAt: daysAgo(7, 12),
                cancellationReason: 'إلغاء جزئي لعدم توفر اللون المطلوب بالموعد',
                items: [{ entry: hoodieEntry, variant: hoodieEntry.variants[2], variantDetails: 'طيني / M', quantity: 1 }],
            },
        ],
        purchaseTxSpec: {
            status: TRANSACTION_STATUS.PARTIALLY_REFUND,
            amount: 150,
            allocations: { storeCreditBalance: 0, withdrawableBalance: 150 },
        },
        refundTxSpec: {
            amount: 95,
            allocations: { storeCreditBalance: 0, withdrawableBalance: 95 },
        },
        deliveriesSpec: [
            {
                type: LEGACY_DELIVERY_TYPE.COLLECTION,
                status: DELIVERY_STATUS.COMPLETED,
                driverUser: driver1User,
                driverPayment: 8,
                assignedAt: daysAgo(7, 6),
                completedAt: daysAgo(7),
            },
            {
                type: LEGACY_DELIVERY_TYPE.FINAL,
                status: DELIVERY_STATUS.COMPLETED,
                driverUser: driver1User,
                driverPayment: 8,
                hubAddress: adminUser.addresses[0],
                assignedAt: daysAgo(6, 6),
                completedAt: daysAgo(6),
            },
        ],
    });

    // 6. Seed Additional Deposits, Withdrawals, Store Payouts & Driver Payouts
    const extraTransactions = [
        // Deposits
        {
            key: 'SEED-TX-DEP-CUST1-APP',
            payload: {
                walletId: customerWallet._id,
                userId: customerUser._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                amount: 300,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.APPROVED,
                transferProvider: TRANSFER_PROVIDER.PALESTINE,
                proofImage: '/images/seed/deposit-proof.png',
                isProofReviewed: true,
                createdBy: customerUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(7),
                referenceId: 'DEP-BOP-1001',
                createdAt: daysAgo(7, 3),
            },
        },
        {
            key: 'SEED-TX-DEP-CUST1-PEN',
            payload: {
                walletId: customerWallet._id,
                userId: customerUser._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                amount: 150,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.PENDING,
                transferProvider: TRANSFER_PROVIDER.JAWWAL_PAY,
                proofImage: '/images/seed/deposit-proof.png',
                isProofReviewed: false,
                createdBy: customerUser._id,
                referenceId: 'DEP-JWP-1002',
                createdAt: daysAgo(0, 3),
            },
        },
        {
            key: 'SEED-TX-DEP-CUST2-APP',
            payload: {
                walletId: customer2Wallet._id,
                userId: customer2User._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                amount: 500,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.APPROVED,
                transferProvider: TRANSFER_PROVIDER.PAL_PAY,
                proofImage: '/images/seed/deposit-proof.png',
                isProofReviewed: true,
                createdBy: customer2User._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(5),
                referenceId: 'DEP-PP-1003',
                createdAt: daysAgo(5, 4),
            },
        },
        {
            key: 'SEED-TX-DEP-CUST2-REJ',
            payload: {
                walletId: customer2Wallet._id,
                userId: customer2User._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                amount: 200,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.REJECTED,
                transferProvider: TRANSFER_PROVIDER.PALESTINE,
                proofImage: '/images/seed/deposit-proof.png',
                isProofReviewed: true,
                rejectReason: 'صورة إيصال التحويل غير واضحة، يرجى إعادة الإرسال',
                createdBy: customer2User._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(3),
                referenceId: 'DEP-BOP-1004',
                createdAt: daysAgo(3, 5),
            },
        },
        {
            key: 'SEED-TX-DEP-CUST3-PEN',
            payload: {
                walletId: customer3Wallet._id,
                userId: customer3User._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                amount: 250,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.PENDING,
                transferProvider: TRANSFER_PROVIDER.JAWWAL_PAY,
                proofImage: '/images/seed/deposit-proof.png',
                isProofReviewed: false,
                createdBy: customer3User._id,
                referenceId: 'DEP-JWP-1005',
                createdAt: daysAgo(0, 1),
            },
        },
        {
            key: 'SEED-TX-DEP-CUST3-CAN',
            payload: {
                walletId: customer3Wallet._id,
                userId: customer3User._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                amount: 100,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.CANCELLED,
                transferProvider: TRANSFER_PROVIDER.PAL_PAY,
                proofImage: '/images/seed/deposit-proof.png',
                isProofReviewed: false,
                createdBy: customer3User._id,
                referenceId: 'DEP-PP-1006',
                createdAt: daysAgo(2, 6),
            },
        },
        // Withdrawals
        {
            key: 'SEED-TX-WD-CUST1-APP',
            payload: {
                walletId: customerWallet._id,
                userId: customerUser._id,
                type: TRANSACTION_TYPE.WITHDRAWAL,
                amount: 120,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.APPROVED,
                payoutDetails: {
                    transferProvider: TRANSFER_PROVIDER.PALESTINE,
                    accountNumber: '0599123456',
                    accountName: 'سارة أحمد',
                },
                createdBy: customerUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(4),
                referenceId: 'WD-BOP-2001',
                createdAt: daysAgo(4, 8),
            },
        },
        {
            key: 'SEED-TX-WD-CUST2-PEN',
            payload: {
                walletId: customer2Wallet._id,
                userId: customer2User._id,
                type: TRANSACTION_TYPE.WITHDRAWAL,
                amount: 150,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.PENDING,
                payoutDetails: {
                    transferProvider: TRANSFER_PROVIDER.JAWWAL_PAY,
                    accountNumber: '0599112233',
                    accountName: 'محمد أبو عاصي',
                },
                createdBy: customer2User._id,
                createdAt: daysAgo(0, 2),
            },
        },
        {
            key: 'SEED-TX-WD-SELLER-ENERGY-APP',
            payload: {
                walletId: sellerEnergyWallet._id,
                userId: sellerEnergy._id,
                type: TRANSACTION_TYPE.WITHDRAWAL,
                amount: 400,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.APPROVED,
                payoutDetails: {
                    transferProvider: TRANSFER_PROVIDER.PAL_PAY,
                    accountNumber: '0599222111',
                    accountName: 'طارق الخطيب',
                },
                createdBy: sellerEnergy._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(3),
                referenceId: 'WD-PP-2002',
                createdAt: daysAgo(3, 6),
            },
        },
        {
            key: 'SEED-TX-WD-SELLER-FASHION-PEN',
            payload: {
                walletId: sellerFashionWallet._id,
                userId: sellerFashion._id,
                type: TRANSACTION_TYPE.WITHDRAWAL,
                amount: 200,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.PENDING,
                payoutDetails: {
                    transferProvider: TRANSFER_PROVIDER.PALESTINE,
                    accountNumber: '0599444333',
                    accountName: 'ليلى المنصور',
                },
                createdBy: sellerFashion._id,
                createdAt: daysAgo(0, 5),
            },
        },
        {
            key: 'SEED-TX-WD-SELLER-HOME-REJ',
            payload: {
                walletId: sellerHomeWallet._id,
                userId: sellerHome._id,
                type: TRANSACTION_TYPE.WITHDRAWAL,
                amount: 90,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.REJECTED,
                payoutDetails: {
                    transferProvider: TRANSFER_PROVIDER.JAWWAL_PAY,
                    accountNumber: '0599000999',
                    accountName: 'خالد النجار',
                },
                rejectReason: 'رقم المحفظة غير مطابق لاسم صاحب الحساب الموثق',
                createdBy: sellerHome._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(2),
                createdAt: daysAgo(2, 10),
            },
        },
        {
            key: 'SEED-TX-WD-SELLER-OLIVE-CAN',
            payload: {
                walletId: sellerOliveWallet._id,
                userId: sellerOlive._id,
                type: TRANSACTION_TYPE.WITHDRAWAL,
                amount: 100,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.CANCELLED,
                payoutDetails: {
                    transferProvider: TRANSFER_PROVIDER.PAL_PAY,
                    accountNumber: '0599333222',
                    accountName: 'أحمد العطار',
                },
                createdBy: sellerOlive._id,
                createdAt: daysAgo(5, 2),
            },
        },
        {
            key: 'SEED-TX-WD-INACTIVE-REJ',
            payload: {
                walletId: inactiveCustomerWallet._id,
                userId: inactiveCustomerUser._id,
                type: TRANSACTION_TYPE.WITHDRAWAL,
                amount: 45,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.REJECTED,
                payoutDetails: {
                    transferProvider: TRANSFER_PROVIDER.PALESTINE,
                    accountNumber: '0599778899',
                    accountName: 'محمود جودة',
                },
                rejectReason: 'الحساب موقوف مؤقتاً للمراجعة',
                createdBy: inactiveCustomerUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(6),
                createdAt: daysAgo(6, 4),
            },
        },
        // Store Payouts
        {
            key: 'SEED-TX-STORE-PAYOUT-ENERGY',
            payload: {
                userId: sellerEnergy._id,
                storeId: storeEnergy._id,
                type: TRANSACTION_TYPE.STORE_PAYOUT,
                amount: 600,
                status: TRANSACTION_STATUS.APPROVED,
                createdBy: adminUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(2),
                referenceId: storeEnergy._id.toString(),
                createdAt: daysAgo(2),
            },
        },
        {
            key: 'SEED-TX-STORE-PAYOUT-OLIVE',
            payload: {
                userId: sellerOlive._id,
                storeId: storeOlive._id,
                type: TRANSACTION_TYPE.STORE_PAYOUT,
                amount: 350,
                status: TRANSACTION_STATUS.APPROVED,
                createdBy: adminUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(3),
                referenceId: storeOlive._id.toString(),
                createdAt: daysAgo(3),
            },
        },
        {
            key: 'SEED-TX-STORE-PAYOUT-FASHION',
            payload: {
                userId: sellerFashion._id,
                storeId: storeFashion._id,
                type: TRANSACTION_TYPE.STORE_PAYOUT,
                amount: 450,
                status: TRANSACTION_STATUS.APPROVED,
                createdBy: adminUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(4),
                referenceId: storeFashion._id.toString(),
                createdAt: daysAgo(4),
            },
        },
        // Driver Payouts
        {
            key: 'SEED-TX-DRIVER-PAYOUT-1',
            payload: {
                userId: driver1User._id,
                walletId: driver1Wallet._id,
                type: TRANSACTION_TYPE.DRIVER_PAYOUT,
                amount: 20,
                status: TRANSACTION_STATUS.APPROVED,
                createdBy: adminUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(3),
                referenceId: 'DRV-PAY-3001',
                createdAt: daysAgo(3),
            },
        },
        {
            key: 'SEED-TX-DRIVER-PAYOUT-2',
            payload: {
                userId: driver2User._id,
                walletId: driver2Wallet._id,
                type: TRANSACTION_TYPE.DRIVER_PAYOUT,
                amount: 10,
                status: TRANSACTION_STATUS.APPROVED,
                createdBy: adminUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(1),
                referenceId: 'DRV-PAY-3002',
                createdAt: daysAgo(1),
            },
        },
        // Admin wallet deposit for admin audit completeness
        {
            key: 'SEED-TX-DEP-ADMIN-APP',
            payload: {
                walletId: adminWallet._id,
                userId: adminUser._id,
                type: TRANSACTION_TYPE.DEPOSIT,
                amount: 1000,
                balanceType: BALANCE_TYPE.WITHDRAWABLE,
                status: TRANSACTION_STATUS.APPROVED,
                transferProvider: TRANSFER_PROVIDER.PALESTINE,
                proofImage: '/images/seed/deposit-proof.png',
                isProofReviewed: true,
                createdBy: adminUser._id,
                verifiedBy: adminUser._id,
                reviewedAt: daysAgo(9),
                referenceId: 'DEP-ADM-0001',
                createdAt: daysAgo(9),
            },
        },
    ];

    for (const txSpec of extraTransactions) {
        await ensureTransaction(txSpec.key, txSpec.payload);
    }

    const [
        totalUsers,
        totalStores,
        totalOrderGroups,
        totalOrders,
        totalDeliveries,
        totalTransactions,
    ] = await Promise.all([
        User.countDocuments({ isDeleted: false }),
        Store.countDocuments({ isDeleted: false }),
        OrderGroup.countDocuments(),
        Order.countDocuments(),
        Delivery.countDocuments(),
        Transaction.countDocuments(),
    ]);
    const totalVariants = seededProducts.reduce((sum, entry) => sum + entry.variants.length, 0);

    console.log('Seed completed successfully:');
    console.log(`- Users total:        ${totalUsers}`);
    console.log(`- Categories seeded:  ${Object.keys(categoriesMap).length}`);
    console.log(`- Stores total:       ${totalStores} (across all 5 Gaza governorates)`);
    console.log(`- Products seeded:    ${seededProducts.length} (${totalVariants} variants)`);
    console.log(`- OrderGroups total:  ${totalOrderGroups} (${totalOrders} sub-orders)`);
    console.log(`- Deliveries total:   ${totalDeliveries}`);
    console.log(`- Transactions total: ${totalTransactions}`);
    console.log(`- Demo accounts ready (password: ${SEED_PASSWORD}):`);
    console.log(`  Admin:     ${adminUser.phoneNumber}`);
    console.log(`  Customers: ${customerUser.phoneNumber}, ${customer2User.phoneNumber}, ${customer3User.phoneNumber}, ${inactiveCustomerUser.phoneNumber} (inactive)`);
    console.log(`  Drivers:   ${driver1User.phoneNumber}, ${driver2User.phoneNumber}, ${pendingDriverUser.phoneNumber} (pending)`);
    console.log(`  Sellers:   ${sellerEnergy.phoneNumber}, ${sellerOlive.phoneNumber}, ${sellerFashion.phoneNumber}, ${sellerHome.phoneNumber}, ${pendingSeller.phoneNumber} (pending)`);

    await mongoose.disconnect();
}

seed().catch(async (err) => {
    console.error('Seed failed:', err);
    try {
        await mongoose.disconnect();
    } catch {
        // ignore disconnect errors
    }
    process.exit(1);
});
