const { body, query, param } = require('express-validator');
const validateRequest = require('./validateRequest');
const { normalizeCode } = require('../utils/coupon');
const { isMoneyAmount } = require('../utils/wallet');

const allowed = fields => body().custom(data => data && typeof data === 'object' && !Array.isArray(data)
    && Object.keys(data).length > 0 && Object.keys(data).every(key => fields.includes(key)))
    .withMessage('راجع الحقول المرسلة.');
const money = value => typeof value === 'number' && value >= 0 && value <= 100000000 && isMoneyAmount(value);
const active = body('isActive').custom(value => typeof value === 'boolean');
const id = param('id').isMongoId();
const pagination = [
    query('page').optional().isInt({ min: 1, max: 100000 }).toInt(),
    query('payoutPage').optional().isInt({ min: 1, max: 100000 }).toInt(),
    query('search').optional().isString().isLength({ max: 80 }),
    query('active').optional().isString().isIn(['true', 'false']),
    query('type').optional().isString().isIn(['influencer', 'general']),
    validateRequest,
];
function couponRules(create) {
    const fields = ['discountPercentage', 'fixedRewardAmount', 'isActive', 'minimumOrderAmount', 'maximumDiscountAmount', 'expiresAt',
        'discountMethod', 'discountAmount', 'deliveryArea', 'startsAt', 'usageLimit', 'usageLimitPerUser',
        'customerEligibility', 'registrationDays', 'storeScope', 'storeIds'];
    return [
        allowed(create ? [...fields, 'type', 'code', 'influencerId'] : fields),
        ...(create ? [
            body('code').custom(normalizeCode),
            body('type').isString().isIn(['general', 'influencer']),
            body().custom(data => data.type === 'general'
                ? !('influencerId' in data || 'fixedRewardAmount' in data)
                : typeof data.influencerId === 'string' && money(data.fixedRewardAmount))
                .withMessage('تحقق من صاحب الكود ومبلغ المكافأة.'),
            body('influencerId').optional().isMongoId(),
        ] : [id]),
        body('discountMethod').optional().isString().isIn(['percentage', 'fixed', 'free_delivery', 'delivery_discount']),
        body('discountAmount').optional().custom(v => money(v) && v > 0),
        body('startsAt').optional({ nullable: true }).isString().isISO8601({ strict: true }),
        body('usageLimitPerUser').optional({ nullable: true }).custom(v => v === 1)
            .withMessage('يمكن لكل زبون استخدام الكود مرة واحدة فقط.'),
        body('deliveryArea').optional({ nullable: true }).custom(area => {
            const validId = id => typeof id === 'string' && id.length > 0 && id.trim() === id;
            return area && typeof area === 'object' && validId(area.region) &&
                Object.keys(area).every(k => ['region', 'city'].includes(k)) &&
                (area.city === undefined || validId(area.city));
        }).withMessage('اختر منطقة توصيل صالحة.'),
        ...['usageLimit', 'registrationDays'].map(key =>
            body(key).optional({ nullable: true }).custom(v => Number.isSafeInteger(v) && v > 0)),
        body('customerEligibility').optional().isString().isIn(['all', 'first_order', 'returning', 'recent']),
        body('storeScope').optional().isString().isIn(['all', 'restaurants', 'stores', 'selected']),
        body('storeIds').optional().custom(ids => Array.isArray(ids) &&
            ids.every(id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id)) &&
            new Set(ids.map(id => id.toLowerCase())).size === ids.length),
        body('discountPercentage').optional().custom(v => (money(v) && v > 0 && v <= 100))
            .withMessage('أدخل نسبة خصم موجبة حتى 100%.'),
        body('isActive').optional().isBoolean({ strict: true }),
        body('fixedRewardAmount').optional().custom(money),
        body('minimumOrderAmount').optional({ nullable: true }).custom(money),
        body('maximumDiscountAmount').optional({ nullable: true }).custom(v => money(v) && v > 0),
        body('expiresAt').optional({ nullable: true }).isString().isISO8601({ strict: true }),
        validateRequest,
    ];
}
const payout = [
    id, allowed(['amount', 'payoutReference', 'paidAt', 'notes']),
    body('amount').custom(v => money(v) && v > 0),
    body('payoutReference').isString().bail().trim().isLength({ min: 1, max: 100 }),
    body('paidAt').isString().isISO8601({ strict: true }).custom(v => Date.parse(v) <= Date.now()),
    body('notes').optional().isString().trim().isLength({ max: 500 }),
    validateRequest,
];
const link = [allowed(['userId']), body('userId').isString().isMongoId(), validateRequest];
const toggle = [id, allowed(['isActive']), active, validateRequest];
module.exports = { id, pagination, couponRules, payout, link, toggle };
