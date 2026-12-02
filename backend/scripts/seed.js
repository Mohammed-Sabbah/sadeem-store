const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { ensureRegionsSeeded } = require('../services/region.service');
const User = require('../models/User');
const Region = require('../models/Region');
const Wallet = require('../models/Wallet');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const OrderGroup = require('../models/OrderGroup.model');
const Order = require('../models/order.model');
const {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    ATTRIBUTE_VALUE_TYPE,
    ORDER_STATUS,
    PAYMENT_METHODS,
    PAYMENT_STATUS,
    WALLET_STATUS,
} = require('../constants/enums');

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'Sadeem@123';

async function upsertUserWithWallet({
    name,
    email,
    phoneNumber,
    role,
    status = STATUS.ACTIVE,
    addresses = [],
    withdrawableBalance = 0,
    storeCreditBalance = 0,
    passwordHash,
}) {
    const normalizedEmail = email.toLowerCase();
    let user = await User.findOne({ email: normalizedEmail });

    if (!user) {
        user = await User.create({
            name,
            email: normalizedEmail,
            phoneNumber,
            password: passwordHash,
            role,
            status,
            addresses,
        });
    }

    await Wallet.findOneAndUpdate(
        { userId: user._id },
        {
            $setOnInsert: {
                userId: user._id,
                withdrawableBalance,
                storeCreditBalance,
                currency: 'ILS',
                status: WALLET_STATUS.ACTIVE,
                isFrozen: false,
            },
        },
        { upsert: true, new: true }
    );

    return user;
}

async function upsertCategory(spec) {
    return Category.findOneAndUpdate(
        { slug: spec.slug },
        {
            $set: {
                title: spec.title,
                slug: spec.slug,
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

async function seed() {
    await connectDB();
    await Region.syncIndexes();
    await ensureRegionsSeeded();

    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);

    // 1. Seed Users & Wallets
    const adminUser = await upsertUserWithWallet({
        name: 'مدير منصة سَدِيم',
        email: 'admin@sadeem.ps',
        phoneNumber: '0599000001',
        role: ROLE.ADMIN,
        withdrawableBalance: 1000,
        passwordHash,
    });

    const customerUser = await upsertUserWithWallet({
        name: 'سارة أحمد',
        email: 'customer@sadeem.ps',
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

    const sellerEnergy = await upsertUserWithWallet({
        name: 'م. طارق الخطيب',
        email: 'seller.energy@sadeem.ps',
        phoneNumber: '0599222111',
        role: ROLE.SELLER,
        withdrawableBalance: 250,
        passwordHash,
    });

    const sellerOlive = await upsertUserWithWallet({
        name: 'أحمد العطار',
        email: 'seller.olive@sadeem.ps',
        phoneNumber: '0599333222',
        role: ROLE.SELLER,
        withdrawableBalance: 180,
        passwordHash,
    });

    const sellerFashion = await upsertUserWithWallet({
        name: 'ليلى المنصور',
        email: 'seller.fashion@sadeem.ps',
        phoneNumber: '0599444333',
        role: ROLE.SELLER,
        withdrawableBalance: 320,
        passwordHash,
    });

    const sellerHome = await upsertUserWithWallet({
        name: 'خالد النجار',
        email: 'seller.home@sadeem.ps',
        phoneNumber: '0599555444',
        role: ROLE.SELLER,
        withdrawableBalance: 140,
        passwordHash,
    });

    const pendingSeller = await upsertUserWithWallet({
        name: 'نديم أبو سليم',
        email: 'seller.pending@sadeem.ps',
        phoneNumber: '0599666555',
        role: ROLE.SELLER,
        status: STATUS.PENDING_APPROVAL,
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
    ];

    for (const spec of categorySpecs) {
        categoriesMap[spec.slug] = await upsertCategory(spec);
    }

    // 3. Seed Stores
    const storeEnergy = await upsertStore({
        ownerId: sellerEnergy._id,
        name: 'واحة الطاقة والبدائل',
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

    await upsertStore({
        ownerId: pendingSeller._id,
        name: 'حِرف المغازي للتراث',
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

    // 5. Seed Sample Customer OrderGroup + Orders (if none exist yet for demo customer)
    const existingOrdersCount = await OrderGroup.countDocuments({ userId: customerUser._id });
    if (existingOrdersCount === 0) {
        const hoodieEntry = seededProducts[6];
        const oliveEntry = seededProducts[4];
        const hoodieVariant = hoodieEntry.variants[0];
        const oliveVariant = oliveEntry.variants[0];

        const deliveryAddress = customerUser.addresses[0];
        const subtotal1 = hoodieVariant.price;
        const subtotal2 = oliveVariant.price;
        const totalSubtotal = subtotal1 + subtotal2;
        const deliveryFee = 10;

        const orderGroup = await OrderGroup.create({
            userId: customerUser._id,
            orders: [],
            deliveryAddress,
            deliveryPhone: customerUser.phoneNumber,
            subtotal: totalSubtotal,
            deliveryFee,
            totalAmount: totalSubtotal + deliveryFee,
            paymentMethod: PAYMENT_METHODS.WALLET,
            paymentStatus: PAYMENT_STATUS.PAID,
            status: ORDER_STATUS.PENDING,
        });

        const [orderFashion, orderOlive] = await Order.create([
            {
                orderGroupId: orderGroup._id,
                storeId: storeFashion._id,
                userId: customerUser._id,
                items: [
                    {
                        productId: hoodieEntry.product._id,
                        variantId: hoodieVariant._id,
                        productTitle: hoodieEntry.product.title,
                        variantDetails: 'زيتوني / M',
                        image: hoodieVariant.image,
                        unitPrice: hoodieVariant.price,
                        quantity: 1,
                        subtotal: subtotal1,
                        status: STATUS.ACTIVE,
                    },
                ],
                deliveryAddress,
                deliveryPhone: customerUser.phoneNumber,
                subtotal: subtotal1,
                paymentStatus: PAYMENT_STATUS.PAID,
                status: ORDER_STATUS.PENDING,
            },
            {
                orderGroupId: orderGroup._id,
                storeId: storeOlive._id,
                userId: customerUser._id,
                items: [
                    {
                        productId: oliveEntry.product._id,
                        variantId: oliveVariant._id,
                        productTitle: oliveEntry.product.title,
                        variantDetails: '2 لتر',
                        image: oliveVariant.image,
                        unitPrice: oliveVariant.price,
                        quantity: 1,
                        subtotal: subtotal2,
                        status: STATUS.ACTIVE,
                    },
                ],
                deliveryAddress,
                deliveryPhone: customerUser.phoneNumber,
                subtotal: subtotal2,
                paymentStatus: PAYMENT_STATUS.PAID,
                status: ORDER_STATUS.PENDING,
            },
        ]);

        orderGroup.orders = [orderFashion._id, orderOlive._id];
        await orderGroup.save();
    }

    const totalVariants = seededProducts.reduce((sum, entry) => sum + entry.variants.length, 0);
    console.log('Seed completed successfully:');
    console.log(`- Categories seeded: ${Object.keys(categoriesMap).length}`);
    console.log(`- Stores seeded: 5 (4 approved active, 1 pending approval)`);
    console.log(`- Products seeded: ${seededProducts.length} (${totalVariants} variants)`);
    console.log(`- Demo accounts ready (password: ${SEED_PASSWORD}):`);
    console.log(`  Admin:    ${adminUser.email}`);
    console.log(`  Customer: ${customerUser.email} (Wallet: 650 ILS)`);
    console.log(`  Sellers:  ${sellerEnergy.email}, ${sellerOlive.email}, ${sellerFashion.email}, ${sellerHome.email}`);
    console.log(`  Pending:  ${pendingSeller.email}`);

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
