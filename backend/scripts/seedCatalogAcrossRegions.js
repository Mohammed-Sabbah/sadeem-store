const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { GAZA_REGIONS } = require('../constants/gaza-regions');
const {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    STORE_TYPE,
    ATTRIBUTE_VALUE_TYPE,
    WALLET_STATUS,
} = require('../constants/enums');
const User = require('../models/User');
const Wallet = require('../models/Wallet');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Product = require('../models/Product');
const Variant = require('../models/Variant');

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'Sadeem@123';

const CATEGORY_SPECS = [
    {
        slug: 'electronics-energy',
        title: 'إلكترونيات وطاقة',
        image: '/images/seed/power-station.png',
        variantAttributes: [
            { name: 'السعة', key: 'capacity', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['500W', '1000W', '20000mAh'] },
            { name: 'اللون', key: 'color', type: ATTRIBUTE_VALUE_TYPE.COLOR, values: ['أسود', 'فضي'] },
        ],
    },
    {
        slug: 'fashion-apparel',
        title: 'أزياء وملابس',
        image: '/images/seed/hoodie-olive.png',
        variantAttributes: [
            { name: 'المقاس', key: 'size', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['S', 'M', 'L', 'XL'] },
            { name: 'اللون', key: 'color', type: ATTRIBUTE_VALUE_TYPE.COLOR, values: ['زيتي', 'ترابي', 'أسود'] },
        ],
    },
    {
        slug: 'pantry-heritage',
        title: 'خيرات ومونة',
        image: '/images/seed/olive-oil.png',
        variantAttributes: [
            { name: 'الوزن', key: 'weight', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['500غ', '1 كغ', '2 لتر'] },
        ],
    },
    {
        slug: 'home-crafts',
        title: 'منزل وحرف يدوية',
        image: '/images/seed/platter.webp',
        variantAttributes: [
            { name: 'الحجم', key: 'size', type: ATTRIBUTE_VALUE_TYPE.STRING, values: ['صغير', 'وسط', 'كبير'] },
        ],
    },
];

const REGION_STORE_TEMPLATES = {
    central: [
        {
            ownerName: 'م. عمر أبو شنب',
            phoneNumber: '0597100001',
            storeName: 'واحة الطاقة والإلكترونيات - الوسطى',
            storeType: STORE_TYPE.GENERAL,
            categorySlug: 'electronics-energy',
            logo: '/canaan_store_energy_1788865153153.jpg',
            description: 'محطات طاقة محمولة وبطاريات ليثيوم وراوترات شريحة عالية الاعتمادية.',
            cityIndex: 0,
            detailedAddress: 'دير البلح، شارع صلاح الدين، قرب مفترق البركة',
            products: [
                {
                    title: 'محطة طاقة محمولة 1000 واط',
                    description: 'محطة طاقة احتياطية مناسبة للمنازل والمكاتب مع مخارج متعددة.',
                    images: ['/canaan_power_station_1788773915636.jpg', '/images/seed/power-station.png'],
                    isFeatured: true,
                    variants: [
                        { attributes: { capacity: '500W' }, price: 950, compareAtPrice: 1080, stock: 12, image: '/images/seed/power-station.png' },
                        { attributes: { capacity: '1000W' }, price: 1650, compareAtPrice: 1850, stock: 8, image: '/canaan_power_station_1788773915636.jpg' },
                    ],
                },
                {
                    title: 'راوتر 4G محمول ببطارية مدمجة',
                    description: 'راوتر إنترنت محمول يدعم جميع الشبكات مع بطارية تدوم 12 ساعة.',
                    images: ['/canaan_router_4g_1788788459540.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { color: 'أسود' }, price: 240, stock: 25, image: '/canaan_router_4g_1788788459540.jpg' },
                        { attributes: { color: 'فضي' }, price: 250, stock: 18, image: '/canaan_router_4g_1788788459540.jpg' },
                    ],
                },
                {
                    title: 'بنك طاقة شحن سريع 20000mAh',
                    description: 'شاحن متنقل بقدرة PD لشحن الهواتف والأجهزة اللوحية بسرعة.',
                    images: ['/images/seed/powerbank.webp'],
                    isFeatured: false,
                    variants: [
                        { attributes: { capacity: '20000mAh', color: 'أسود' }, price: 115, compareAtPrice: 140, stock: 40, image: '/images/seed/powerbank.webp' },
                    ],
                },
            ],
        },
        {
            ownerName: 'الشيف بلال النجار',
            phoneNumber: '0597100002',
            storeName: 'مطبخ الزيتون - الوسطى',
            storeType: STORE_TYPE.RESTAURANT,
            openingTime: '09:00',
            closingTime: '23:30',
            logo: '/images/meals/shawarma.jpg',
            description: 'شاورما، مشاوي، ووجبات دجاج طازجة تُحضّر عند الطلب.',
            cityIndex: 1,
            detailedAddress: 'مخيم النصيرات، الشارع العام، بجانب السوق المركزي',
            products: [
                {
                    title: 'وجبة شاورما عربي دبل',
                    description: 'شاورما دجاج متبلة مع بطاطا ومخلل وثومية.',
                    images: ['/images/meals/shawarma.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { الحجم: 'وسط' }, price: 24, stock: 45, image: '/images/meals/shawarma.jpg' },
                        { attributes: { الحجم: 'عائلي' }, price: 42, stock: 30, image: '/images/meals/shawarma.jpg' },
                    ],
                },
                {
                    title: 'صحن مشاوي مشكلة على الفحم',
                    description: 'تشكيلة كباب وشيش طاووق مع خبز ساخن وسلطات.',
                    images: ['/images/meals/mixed-grill.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { الوزن: 'نصف كيلو' }, price: 55, stock: 25, image: '/images/meals/mixed-grill.jpg' },
                        { attributes: { الوزن: 'كيلو' }, price: 105, stock: 20, image: '/images/meals/mixed-grill.jpg' },
                    ],
                },
                {
                    title: 'وجبة دجاج كرسبي مقرمش',
                    description: 'قطع دجاج كرسبي مع بطاطا مقلية وكول سلو.',
                    images: ['/images/meals/crispy-chicken.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { العدد: '4 قطع' }, price: 28, stock: 35, image: '/images/meals/crispy-chicken.jpg' },
                        { attributes: { العدد: '8 قطع' }, price: 52, stock: 20, image: '/images/meals/crispy-chicken.jpg' },
                    ],
                },
            ],
        },
    ],
    khan_younis: [
        {
            ownerName: 'أحمد العقاد',
            phoneNumber: '0597100003',
            storeName: 'خيرات كنعان للمونة - خان يونس',
            storeType: STORE_TYPE.GENERAL,
            categorySlug: 'pantry-heritage',
            logo: '/canaan_store_olive_1788865126935.jpg',
            description: 'زيت زيتون بكر ممتاز، زعتر فلسطيني أصلي، ومنتجات بلدية منتقاة.',
            cityIndex: 0,
            detailedAddress: 'مدينة خان يونس، شارع جلال، قرب دوار الساعة',
            products: [
                {
                    title: 'زيت زيتون بكر عصره أولى',
                    description: 'زيت زيتون فلسطيني نقي معبأ بعناية للحفاظ على النكهة.',
                    images: ['/images/seed/olive-oil.png', '/canaan_olive_amphora_1788773956733.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { weight: '1 كغ' }, price: 48, stock: 35, image: '/images/seed/olive-oil.png' },
                        { attributes: { weight: '2 لتر' }, price: 92, compareAtPrice: 105, stock: 22, image: '/canaan_olive_amphora_1788773956733.jpg' },
                    ],
                },
                {
                    title: 'زعتر بلدي بالسمسم المحمص',
                    description: 'خلطة زعتر فلسطيني فاخر مع سماق بلدي وسمسم محمص.',
                    images: ['/canaan_zaatar_heritage_1788788500386.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { weight: '500غ' }, price: 18, stock: 50, image: '/canaan_zaatar_heritage_1788788500386.jpg' },
                        { attributes: { weight: '1 كغ' }, price: 34, stock: 40, image: '/canaan_zaatar_heritage_1788788500386.jpg' },
                    ],
                },
                {
                    title: 'جرة فخارية لحفظ الزيت والمونة',
                    description: 'فخار تقليدي يحفظ حرارة ومذاق الزيت.',
                    images: ['/canaan_olive_amphora_1788773956733.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { weight: '2 لتر' }, price: 65, stock: 16, image: '/canaan_olive_amphora_1788773956733.jpg' },
                    ],
                },
            ],
        },
        {
            ownerName: 'رامي الأغا',
            phoneNumber: '0597100004',
            storeName: 'بيتزا وبرجر خان يونس',
            storeType: STORE_TYPE.RESTAURANT,
            openingTime: '10:00',
            closingTime: '23:59',
            logo: '/images/meals/pizza.jpg',
            description: 'بيتزا إيطالية مخبوزة على الحجر وبرجر لحم طازج.',
            cityIndex: 2,
            detailedAddress: 'القرارة، الشارع الرئيسي، قرب مسجد القرارة الكبير',
            products: [
                {
                    title: 'بيتزا مارجريتا وببروني',
                    description: 'عجينة مخمرة طازجة مع جبنة موزاريلا وصلصة طماطم إيطالية.',
                    images: ['/images/meals/pizza.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { الحجم: 'وسط' }, price: 28, stock: 40, image: '/images/meals/pizza.jpg' },
                        { attributes: { الحجم: 'كبير' }, price: 40, stock: 30, image: '/images/meals/pizza.jpg' },
                    ],
                },
                {
                    title: 'برجر لحم أنجوس مشوي',
                    description: 'شريحة لحم طازجة مع جبنة شيدر وصوص خاص وبطاطا.',
                    images: ['/images/meals/burger.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { النوع: 'سنجل' }, price: 22, stock: 45, image: '/images/meals/burger.jpg' },
                        { attributes: { النوع: 'دبل' }, price: 32, stock: 30, image: '/images/meals/burger.jpg' },
                    ],
                },
                {
                    title: 'كنافة نابلسية ساخنة',
                    description: 'كنافة بالجبنة البلدية والقطر الطازج.',
                    images: ['/images/meals/kunafa.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { الحجم: 'فردي' }, price: 15, stock: 50, image: '/images/meals/kunafa.jpg' },
                        { attributes: { الحجم: 'صينية صغيرة' }, price: 45, stock: 18, image: '/images/meals/kunafa.jpg' },
                    ],
                },
            ],
        },
    ],
    gaza: [
        {
            ownerName: 'سلمى الشوا',
            phoneNumber: '0597100005',
            storeName: 'أناقة الرمال للأزياء - غزة',
            storeType: STORE_TYPE.GENERAL,
            categorySlug: 'fashion-apparel',
            logo: '/canaan_store_fashion_cover.jpg',
            description: 'ملابس قطنية عملية وهوديز عصرية بخامات مريحة.',
            cityIndex: 0,
            detailedAddress: 'الرمال، شارع عمر المختار، برج الجوهرة',
            products: [
                {
                    title: 'هودي قطني فاخر مطرز',
                    description: 'هودي شتوي دافئ من القطن الممشط بتطريز هادئ.',
                    images: ['/images/seed/hoodie-olive.png', '/canaan_product_hoodie_olive.jpg', '/canaan_product_hoodie_clay.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { size: 'M', color: 'زيتي' }, price: 95, compareAtPrice: 120, stock: 24, image: '/images/seed/hoodie-olive.png' },
                        { attributes: { size: 'L', color: 'ترابي' }, price: 95, compareAtPrice: 120, stock: 20, image: '/canaan_product_hoodie_clay.jpg' },
                        { attributes: { size: 'XL', color: 'زيتي' }, price: 99, stock: 15, image: '/canaan_product_hoodie_olive.jpg' },
                    ],
                },
                {
                    title: 'كنزة يومية ناعمة برقبة دائرية',
                    description: 'تصميم بسيط ومريح للاستخدام اليومي.',
                    images: ['/canaan_product_hoodie_detail.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { size: 'M', color: 'ترابي' }, price: 75, stock: 30, image: '/canaan_product_hoodie_detail.jpg' },
                        { attributes: { size: 'L', color: 'أسود' }, price: 75, stock: 28, image: '/canaan_product_hoodie_detail.jpg' },
                    ],
                },
                {
                    title: 'طقم هودي رياضي قطعتين',
                    description: 'طقم متكامل من القطن الطبيعي مناسب للشتاء.',
                    images: ['/canaan_product_hoodie_olive.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { size: 'L', color: 'زيتي' }, price: 155, compareAtPrice: 185, stock: 14, image: '/canaan_product_hoodie_olive.jpg' },
                    ],
                },
            ],
        },
        {
            ownerName: 'خالد الدحدوح',
            phoneNumber: '0597100006',
            storeName: 'مشويات ومطعم البحر - غزة',
            storeType: STORE_TYPE.RESTAURANT,
            openingTime: '09:30',
            closingTime: '23:30',
            logo: '/images/meals/mixed-grill.jpg',
            description: 'أشهى المشويات والشاورما والحلويات الشرقية في قلب غزة.',
            cityIndex: 1,
            detailedAddress: 'الشجاعية، شارع بغداد، مقابل محطة السلام',
            products: [
                {
                    title: 'صينية مشاوي غزة العائلية',
                    description: 'تشكيلة مشاوي متكاملة مع حمص ومقبلات وخبز طازج.',
                    images: ['/images/meals/mixed-grill.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { الحجم: 'وسط' }, price: 85, stock: 20, image: '/images/meals/mixed-grill.jpg' },
                        { attributes: { الحجم: 'عائلي' }, price: 150, stock: 15, image: '/images/meals/mixed-grill.jpg' },
                    ],
                },
                {
                    title: 'ساندويتش برجر دبل تشيز',
                    description: 'برجر لحم مع جبنة ذائبة وبطاطا ومشروب.',
                    images: ['/images/meals/burger.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { الحجم: 'وجبة' }, price: 29, stock: 40, image: '/images/meals/burger.jpg' },
                    ],
                },
                {
                    title: 'طبق كنافة بالفستق الحلبي',
                    description: 'كنافة طازجة محشوة بالجبن ومزينة بالفستق.',
                    images: ['/images/meals/kunafa.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { الحجم: 'طبق' }, price: 18, stock: 35, image: '/images/meals/kunafa.jpg' },
                    ],
                },
            ],
        },
    ],
    north: [
        {
            ownerName: 'ياسين الكحلوت',
            phoneNumber: '0597100007',
            storeName: 'دار الحرف والفخار - شمال غزة',
            storeType: STORE_TYPE.GENERAL,
            categorySlug: 'home-crafts',
            logo: '/canaan_store_pottery_1788865183231.jpg',
            description: 'أوانٍ خزفية وفوانيس تراثية وأكواب مصنوعة يدويًا.',
            cityIndex: 0,
            detailedAddress: 'جباليا، شارع الترنس، قرب ميدان الفاخورة',
            products: [
                {
                    title: 'طبق تقديم خزفي مزخرف',
                    description: 'طبق تقديم يدوي برسومات تراثية أنيقة.',
                    images: ['/images/seed/platter.webp'],
                    isFeatured: true,
                    variants: [
                        { attributes: { size: 'وسط' }, price: 55, stock: 25, image: '/images/seed/platter.webp' },
                        { attributes: { size: 'كبير' }, price: 80, stock: 18, image: '/images/seed/platter.webp' },
                    ],
                },
                {
                    title: 'فانوس إضاءة تراثي معدني',
                    description: 'فانوس ديكور وإضاءة هادئة للمنزل والمجالس.',
                    images: ['/images/seed/lantern.webp'],
                    isFeatured: true,
                    variants: [
                        { attributes: { size: 'صغير' }, price: 42, stock: 30, image: '/images/seed/lantern.webp' },
                        { attributes: { size: 'كبير' }, price: 68, stock: 16, image: '/images/seed/lantern.webp' },
                    ],
                },
                {
                    title: 'كوب سيراميك يدوي للقهوة',
                    description: 'كوب خزفي يحفظ حرارة القهوة والشاي بملمس طبيعي.',
                    images: ['/images/seed/mug.webp'],
                    isFeatured: false,
                    variants: [
                        { attributes: { size: 'وسط' }, price: 22, stock: 45, image: '/images/seed/mug.webp' },
                    ],
                },
            ],
        },
        {
            ownerName: 'محمود المصري',
            phoneNumber: '0597100008',
            storeName: 'فرن ومطعم البستان - شمال غزة',
            storeType: STORE_TYPE.RESTAURANT,
            openingTime: '08:30',
            closingTime: '23:00',
            logo: '/images/meals/crispy-chicken.jpg',
            description: 'وجبات كرسبي ساخنة وبيتزا وشاورما بتوصيل سريع في الشمال.',
            cityIndex: 1,
            detailedAddress: 'بيت لاهيا، الشارع العام، قرب دوار الشيخ زايد',
            products: [
                {
                    title: 'بوكس كرسبي عائلي مقرمش',
                    description: '8 قطع دجاج مقرمش مع بطاطا وثومية وخبز.',
                    images: ['/images/meals/crispy-chicken.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { الحجم: 'وسط' }, price: 48, stock: 28, image: '/images/meals/crispy-chicken.jpg' },
                        { attributes: { الحجم: 'عائلي' }, price: 78, stock: 20, image: '/images/meals/crispy-chicken.jpg' },
                    ],
                },
                {
                    title: 'بيتزا خضار وجبن رباعي',
                    description: 'بيتزا ساخنة مخبوزة طازجة عند الطلب.',
                    images: ['/images/meals/pizza.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { الحجم: 'كبير' }, price: 36, stock: 32, image: '/images/meals/pizza.jpg' },
                    ],
                },
                {
                    title: 'ساندويتش شاورما صاج',
                    description: 'شاورما صاج مقرمشة مع بطاطا ومخلل.',
                    images: ['/images/meals/shawarma.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { الحجم: 'ساندويتش' }, price: 14, stock: 50, image: '/images/meals/shawarma.jpg' },
                        { attributes: { الحجم: 'وجبة' }, price: 24, stock: 35, image: '/images/meals/shawarma.jpg' },
                    ],
                },
            ],
        },
    ],
    rafah: [
        {
            ownerName: 'حسام قشطة',
            phoneNumber: '0597100009',
            storeName: 'مركز النور للطاقة والإلكترونيات - رفح',
            storeType: STORE_TYPE.GENERAL,
            categorySlug: 'electronics-energy',
            logo: '/canaan_store_energy_1788865153153.jpg',
            description: 'حلول الطاقة البديلة وأجهزة الشحن والاتصال في رفح.',
            cityIndex: 0,
            detailedAddress: 'مدينة رفح، شارع أبو بكر الصديق، قرب ميدان النجمة',
            products: [
                {
                    title: 'محطة طاقة متنقلة 500 واط',
                    description: 'بطارية ليثيوم آمنة لتشغيل الإضاءة والراوتر واللابتوب.',
                    images: ['/images/seed/power-station.png'],
                    isFeatured: true,
                    variants: [
                        { attributes: { capacity: '500W', color: 'أسود' }, price: 920, stock: 15, image: '/images/seed/power-station.png' },
                        { attributes: { capacity: '1000W', color: 'فضي' }, price: 1590, stock: 9, image: '/canaan_power_station_1788773915636.jpg' },
                    ],
                },
                {
                    title: 'باور بانك سعة عالية 20000mAh',
                    description: 'منفذا USB-C وشحن سريع آمن للأجهزة الذكية.',
                    images: ['/images/seed/powerbank.webp'],
                    isFeatured: false,
                    variants: [
                        { attributes: { capacity: '20000mAh' }, price: 110, stock: 36, image: '/images/seed/powerbank.webp' },
                    ],
                },
                {
                    title: 'مودم إنترنت منزلي 4G LTE',
                    description: 'تغطية واي فاي مستقرة للمنزل والعمل.',
                    images: ['/canaan_router_4g_1788788459540.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { color: 'أسود' }, price: 235, stock: 22, image: '/canaan_router_4g_1788788459540.jpg' },
                    ],
                },
            ],
        },
        {
            ownerName: 'فادي البردويل',
            phoneNumber: '0597100010',
            storeName: 'مطعم وحلويات السلطان - رفح',
            storeType: STORE_TYPE.RESTAURANT,
            openingTime: '09:00',
            closingTime: '23:30',
            logo: '/images/meals/kunafa.jpg',
            description: 'مشاوي طازجة وبرجر وكنافة نابلسية في تل السلطان ورفح.',
            cityIndex: 1,
            detailedAddress: 'تل السلطان، الشارع الغربي، قرب دوار العودة',
            products: [
                {
                    title: 'وجبة برجر كرسبي ومشوي',
                    description: 'برجر طازج مع بطاطا مقرمشة وصوص خاص.',
                    images: ['/images/meals/burger.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { الحجم: 'عادي' }, price: 21, stock: 40, image: '/images/meals/burger.jpg' },
                        { attributes: { الحجم: 'دبل' }, price: 30, stock: 25, image: '/images/meals/burger.jpg' },
                    ],
                },
                {
                    title: 'سدر كنافة نابلسية بالجبن',
                    description: 'كنافة طازجة ساخنة تكفي للعائلة.',
                    images: ['/images/meals/kunafa.jpg'],
                    isFeatured: true,
                    variants: [
                        { attributes: { الحجم: 'نصف كيلو' }, price: 32, stock: 25, image: '/images/meals/kunafa.jpg' },
                        { attributes: { الحجم: 'كيلو' }, price: 60, stock: 15, image: '/images/meals/kunafa.jpg' },
                    ],
                },
                {
                    title: 'وجبة شاورما سوبر',
                    description: 'شاورما دجاج متبلة مع بطاطا ومقبلات.',
                    images: ['/images/meals/shawarma.jpg'],
                    isFeatured: false,
                    variants: [
                        { attributes: { الحجم: 'وجبة' }, price: 23, stock: 45, image: '/images/meals/shawarma.jpg' },
                    ],
                },
            ],
        },
    ],
};

async function upsertSellerAndWallet({ name, phoneNumber, address, passwordHash }) {
    let user = await User.findOne({ phoneNumber });
    if (!user) {
        user = await User.create({
            name,
            phoneNumber,
            password: passwordHash,
            role: ROLE.SELLER,
            status: STATUS.ACTIVE,
            isPhoneVerified: true,
            isDeleted: false,
            addresses: [address],
        });
    } else {
        user.name = name;
        user.role = ROLE.SELLER;
        user.status = STATUS.ACTIVE;
        user.isPhoneVerified = true;
        user.isDeleted = false;
        if (!user.addresses || user.addresses.length === 0) {
            user.addresses = [address];
        }
        await user.save();
    }

    await Wallet.findOneAndUpdate(
        { userId: user._id },
        {
            $setOnInsert: {
                userId: user._id,
                withdrawableBalance: 0,
                storeCreditBalance: 0,
                currency: 'ILS',
                status: WALLET_STATUS.ACTIVE,
                isFrozen: false,
            },
        },
        { upsert: true, new: true }
    );

    return user;
}

async function seedCatalogAcrossRegions() {
    await connectDB();

    const categoryMap = new Map();
    for (const catSpec of CATEGORY_SPECS) {
        const category = await Category.findOneAndUpdate(
            { slug: catSpec.slug },
            {
                $set: {
                    title: catSpec.title,
                    slug: catSpec.slug,
                    image: catSpec.image,
                    variantAttributes: catSpec.variantAttributes,
                    isActive: true,
                    isDeleting: false,
                },
            },
            { upsert: true, new: true, runValidators: true }
        );
        categoryMap.set(catSpec.slug, category);
    }

    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);
    let storesCount = 0;
    let productsCount = 0;
    let variantsCount = 0;

    for (const region of GAZA_REGIONS) {
        const templates = REGION_STORE_TEMPLATES[region.id] || [];
        for (const tpl of templates) {
            const city = region.cities[tpl.cityIndex] || region.cities[0];
            const storeAddress = {
                region: region.id,
                city: city.id,
                detailedAddress: tpl.detailedAddress,
                coordinates: city.center || region.center,
                isDefault: true,
            };

            const seller = await upsertSellerAndWallet({
                name: tpl.ownerName,
                phoneNumber: tpl.phoneNumber,
                address: storeAddress,
                passwordHash,
            });

            const isRestaurant = tpl.storeType === STORE_TYPE.RESTAURANT;
            const categoryId = isRestaurant
                ? null
                : (categoryMap.get(tpl.categorySlug)?._id || null);

            const store = await Store.findOneAndUpdate(
                { ownerId: seller._id },
                {
                    $set: {
                        ownerId: seller._id,
                        name: tpl.storeName,
                        logo: tpl.logo,
                        description: tpl.description,
                        storeType: tpl.storeType,
                        categoryId,
                        openingTime: isRestaurant ? tpl.openingTime : null,
                        closingTime: isRestaurant ? tpl.closingTime : null,
                        address: storeAddress,
                        status: STATUS.ACTIVE,
                        approveStatus: APPROVE_STATUS.APPROVED,
                        isTemporarilyPaused: false,
                        isDeleted: false,
                    },
                    $setOnInsert: {
                        balance: { pending: 0, available: 0 },
                    },
                },
                { upsert: true, new: true, runValidators: true }
            );
            storesCount += 1;

            for (const pSpec of tpl.products) {
                let product = await Product.findOne({
                    storeId: store._id,
                    title: pSpec.title,
                    isDeleted: false,
                });

                if (!product) {
                    product = await Product.create({
                        storeId: store._id,
                        categoryId,
                        title: pSpec.title,
                        description: pSpec.description,
                        images: pSpec.images,
                        status: STATUS.ACTIVE,
                        approveStatus: APPROVE_STATUS.APPROVED,
                        isFeatured: Boolean(pSpec.isFeatured),
                        isDeleted: false,
                    });
                } else {
                    product.categoryId = categoryId;
                    product.description = pSpec.description;
                    product.images = pSpec.images;
                    product.status = STATUS.ACTIVE;
                    product.approveStatus = APPROVE_STATUS.APPROVED;
                    product.isFeatured = Boolean(pSpec.isFeatured);
                    await product.save();
                }
                productsCount += 1;

                const existingVariants = await Variant.find({
                    productId: product._id,
                    isDeleted: false,
                });

                for (const vSpec of pSpec.variants) {
                    const targetKey = JSON.stringify(
                        Object.entries(vSpec.attributes || {}).sort(([a], [b]) => a.localeCompare(b))
                    );
                    let variant = existingVariants.find((ev) => {
                        const entries = ev.attributes instanceof Map
                            ? Array.from(ev.attributes.entries())
                            : Object.entries(ev.attributes || {});
                        return (
                            JSON.stringify(entries.sort(([a], [b]) => a.localeCompare(b))) === targetKey
                        );
                    });

                    if (!variant) {
                        await Variant.create({
                            productId: product._id,
                            attributes: vSpec.attributes || {},
                            price: vSpec.price,
                            compareAtPrice: vSpec.compareAtPrice ?? null,
                            stock: vSpec.stock,
                            reservedStock: 0,
                            image: vSpec.image || pSpec.images[0] || '/placeholder_product.svg',
                            status: STATUS.ACTIVE,
                            approveStatus: APPROVE_STATUS.APPROVED,
                            isDeleted: false,
                        });
                    } else {
                        variant.price = vSpec.price;
                        variant.compareAtPrice = vSpec.compareAtPrice ?? null;
                        variant.stock = vSpec.stock;
                        variant.image = vSpec.image || pSpec.images[0] || '/placeholder_product.svg';
                        variant.status = STATUS.ACTIVE;
                        variant.approveStatus = APPROVE_STATUS.APPROVED;
                        await variant.save();
                    }
                    variantsCount += 1;
                }
            }
        }
    }

    console.log(
        `Seeded ${categoryMap.size} categories, ${storesCount} stores, ${productsCount} products, and ${variantsCount} variants across all ${GAZA_REGIONS.length} regions (0 orders, 0 tasks).`
    );
}

seedCatalogAcrossRegions()
    .catch((err) => {
        console.error('Failed to seed catalog across regions:', err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect().catch(() => {});
    });
