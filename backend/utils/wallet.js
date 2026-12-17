const roundMoney = (value) => Number(Number(value).toFixed(2));

const moneyLabels = {
    Amount: 'المبلغ',
    'Deposit amount': 'مبلغ الإيداع',
    'Payout amount': 'مبلغ الدفعة',
    'Refund amount': 'مبلغ الاسترداد',
    'Payment amount': 'مبلغ الدفع',
    'Withdrawal amount': 'مبلغ السحب',
    'Withdrawable balance': 'الرصيد القابل للسحب',
    'Store credit': 'رصيد المتجر',
};

const isMoneyAmount = (value) => {
    if (!Number.isFinite(value)) {
        return false;
    }

    const roundedAmount = roundMoney(value);
    const precisionTolerance = Number.EPSILON * Math.max(1, Math.abs(value)) * 4;
    return Math.abs(value - roundedAmount) <= precisionTolerance;
};

function parseMoneyWithMin(value, label = 'Amount', min = 0) {
    const localizedLabel = moneyLabels[label] || label;
    const qualifier = min > 0 ? 'موجباً' : 'غير سالب';
    if (
        value === '' ||
        value === null ||
        value === undefined ||
        typeof value === 'boolean' ||
        typeof value === 'object'
    ) {
        const error = new Error(`${localizedLabel} يجب أن يكون ${qualifier} وصالحاً.`);
        error.statusCode = 400;
        throw error;
    }

    const amount = Number(value);

    if (
        (min > 0 ? amount <= 0 : amount < 0) ||
        amount > 100000000 ||
        !isMoneyAmount(amount)
    ) {
        const error = new Error(
            `${localizedLabel} يجب أن يكون ${qualifier} وصالحاً وبحد أقصى منزلتين عشريتين.`
        );
        error.statusCode = 400;
        throw error;
    }

    return roundMoney(amount);
}

function parsePositiveMoney(value, label = 'Amount') {
    return parseMoneyWithMin(value, label, 0.01);
}

function parseNonNegativeMoney(value, label = 'Amount') {
    return parseMoneyWithMin(value, label, 0);
}

module.exports = {
    roundMoney,
    isMoneyAmount,
    parsePositiveMoney,
    parseNonNegativeMoney,
};