const mongoose = require('mongoose');
const PaymentAccount = require('../models/PaymentAccount.model');
const { TRANSFER_PROVIDER_VALUES } = require('../constants/enums');
const error = require('../utils/error');

const ALLOWED_FIELDS = [
    'provider',
    'code',
    'name',
    'shortName',
    'type',
    'badge',
    'accountNumber',
    'iban',
    'accountHolder',
    'instruction',
    'processingTime',
    'accountLabel',
    'accountPlaceholder',
    'isActive',
    'sortOrder',
];

function sanitizePayload(body, isUpdate = false) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw error('Payment account payload must be an object', 400);
    }
    const invalidKey = Object.keys(body).find((k) => !ALLOWED_FIELDS.includes(k));
    if (invalidKey) {
        throw error(`Unsupported payment account field: ${invalidKey}`, 400);
    }

    const data = {};
    for (const key of ALLOWED_FIELDS) {
        if (body[key] !== undefined) {
            data[key] = typeof body[key] === 'string' ? body[key].trim() : body[key];
        }
    }

    if (!isUpdate) {
        for (const reqField of ['provider', 'code', 'name', 'shortName', 'type', 'accountNumber', 'accountHolder']) {
            if (!data[reqField]) {
                throw error(`${reqField} is required`, 400);
            }
        }
    }

    if (data.provider !== undefined && !TRANSFER_PROVIDER_VALUES.includes(data.provider)) {
        throw error('Invalid transfer provider', 400);
    }
    if (data.type !== undefined && !['wallet', 'bank'].includes(data.type)) {
        throw error('Type must be wallet or bank', 400);
    }
    if (data.code !== undefined) {
        data.code = String(data.code).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    }

    return data;
}

const DEFAULT_ACCOUNTS = [
    {
        provider: 'jawwalpay',
        code: 'JAWWAL_PAY',
        name: 'محفظة جوال باي (Jawwal Pay)',
        shortName: 'جوال باي',
        type: 'wallet',
        badge: 'حوالة محفظة فورية',
        accountNumber: '0599123456',
        iban: '',
        accountHolder: 'سَدِيم للخدمات اللوجستية والتجارة',
        instruction: 'افتح تطبيق جوال باي، اختر تحويل أموال لرقم المحفظة أعلاه، وأرفق لقطة شاشة لإشعار العملية.',
        processingTime: 'اعتماد فوري خلال ساعات الدوام',
        accountLabel: 'رقم محفظة جوال باي (059)',
        accountPlaceholder: 'مثال: 0599123456',
        isActive: true,
        sortOrder: 1,
    },
    {
        provider: 'palpay',
        code: 'PAL_PAY',
        name: 'محفظة بال باي (PalPay - محفظتي)',
        shortName: 'بال باي',
        type: 'wallet',
        badge: 'محفظة إلكترونية ونقاط بيع',
        accountNumber: '0598889900',
        iban: '',
        accountHolder: 'متجر سَدِيم التجاري',
        instruction: 'قم بالتحويل عبر تطبيق محفظتي أو أحد وكلاء بال باي في الوسطى مع إرفاق الإشعار.',
        processingTime: 'اعتماد فوري خلال ساعات الدوام',
        accountLabel: 'رقم محفظة أو هاتف بال باي',
        accountPlaceholder: 'مثال: 0598889900',
        isActive: true,
        sortOrder: 2,
    },
    {
        provider: 'palestine',
        code: 'BANK_OF_PALESTINE',
        name: 'بنك فلسطين (Bank of Palestine)',
        shortName: 'بنك فلسطين',
        type: 'bank',
        badge: 'حوالة داخلية / تطبيق بانت',
        accountNumber: '1234567/001',
        iban: 'PS92PALS00000000001234567001',
        accountHolder: 'شركة سَدِيم للتجارة الإلكترونية',
        instruction: 'قم بالتحويل الداخلي عبر تطبيق بانت أو الفرع لرقم الحساب، واحتفظ بإشعار الحوالة لتأكيد الإيداع.',
        processingTime: 'خلال 24 ساعة عمل',
        accountLabel: 'رقم الحساب البنكي أو الآيبان (IBAN)',
        accountPlaceholder: 'مثال: 1234567/001',
        isActive: true,
        sortOrder: 3,
    },
    {
        provider: 'palestine',
        code: 'PALESTINE_ISLAMIC_BANK',
        name: 'البنك الإسلامي الفلسطيني (PIB)',
        shortName: 'الإسلامي الفلسطيني',
        type: 'bank',
        badge: 'حوالة إسلامي موبايل',
        accountNumber: '7654321',
        iban: 'PS18ISBK00000000007654321001',
        accountHolder: 'سَدِيم للتجارة والتوزيع',
        instruction: 'قم بالتحويل عبر تطبيق إسلامي موبايل إلى رقم الحساب أعلاه، وأرفق صورة إشعار الحوالة.',
        processingTime: 'خلال 24 ساعة عمل',
        accountLabel: 'رقم الحساب البنكي',
        accountPlaceholder: 'مثال: 7654321',
        isActive: true,
        sortOrder: 4,
    },
];

async function ensureDefaultPaymentAccounts() {
    const count = await PaymentAccount.countDocuments({});
    if (count === 0) {
        await PaymentAccount.insertMany(DEFAULT_ACCOUNTS, { ordered: false }).catch(() => {});
    }
}

async function getPublicPaymentAccounts() {
    await ensureDefaultPaymentAccounts();
    return PaymentAccount.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
}

async function getAdminPaymentAccounts() {
    await ensureDefaultPaymentAccounts();
    return PaymentAccount.find({}).sort({ sortOrder: 1, createdAt: 1 }).lean();
}

async function createPaymentAccount(body) {
    const data = sanitizePayload(body, false);
    try {
        return await PaymentAccount.create(data);
    } catch (err) {
        if (err && err.code === 11000) {
            throw error('Payment account code already exists', 409);
        }
        throw err;
    }
}

async function updatePaymentAccount(id, body) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw error('Invalid payment account ID', 400);
    }
    const data = sanitizePayload(body, true);
    if (Object.keys(data).length === 0) {
        throw error('Provide at least one field to update', 400);
    }
    try {
        const updated = await PaymentAccount.findByIdAndUpdate(
            id,
            { $set: data },
            { new: true, runValidators: true }
        ).lean();
        if (!updated) throw error('Payment account not found', 404);
        return updated;
    } catch (err) {
        if (err && err.code === 11000) {
            throw error('Payment account code already exists', 409);
        }
        throw err;
    }
}

async function togglePaymentAccountStatus(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw error('Invalid payment account ID', 400);
    }
    const account = await PaymentAccount.findById(id);
    if (!account) throw error('Payment account not found', 404);
    account.isActive = !account.isActive;
    await account.save();
    return account.toObject();
}

module.exports = {
    getPublicPaymentAccounts,
    getAdminPaymentAccounts,
    createPaymentAccount,
    updatePaymentAccount,
    togglePaymentAccountStatus,
};
