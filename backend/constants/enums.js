const ROLE = {
    ADMIN: 'admin',
    USER: 'user',
    SELLER: 'seller',
    DRIVER: 'driver',
};

const STATUS = {
    ACTIVE: 'active',
    IN_ACTIVE: 'inActive',
    PENDING_APPROVAL: 'pendingApproval',
};

const APPROVE_STATUS = {
    PENDING: "pending",
    APPROVED: "approved",
    REJECTED: "rejected",
}

const ATTRIBUTE_VALUE_TYPE = {
    STRING: 'string',
    NUMBER: 'number',
    BOOLEAN: 'boolean',
};

// Wallet 
const TRANSACTION_TYPE = {
    DEPOSIT: 'deposit',
    WITHDRAWAL: 'withdrawal',
    PURCHASE: 'purchase',
    REFUND: 'refund',
    DRIVER_EARNING: "driver_earning",
    DRIVER_PAYOUT: "driver_payout",
    STORE_ORDER_AMOUNT: "store_order_amount",
    STORE_EARNING: "store_earning",
    PLATFORM_COMMISSION: "platform_commission",
    PLATFORM_COMMISSION_REFUND: "platform_commission_refund",
    STORE_EARNING_REFUND: "store_earning_refund",
    STORE_ORDER_REFUND: "store_order_refund",
    STORE_PAYOUT: "store_payout"
};

const TRANSFER_PROVIDER = {
    PALESTINE: 'palestine',
    JAWWAL_PAY: 'jawwalpay',
    PAL_PAY: 'palpay',
};

const BALANCE_TYPE = {
    WITHDRAWABLE: "withdrawable",
    STORE_CREDIT: "storeCredit",
};

const TRANSACTION_STATUS = {
    PENDING: "pending",
    APPROVED: "approved",
    COMPLETED: "completed",
    REJECTED: "rejected",
    CANCELLED: "cancelled",
    REFUNDED: "refunded",
    PARTIALLY_REFUND: "partially_refund"
};

const WALLET_STATUS = {
    ACTIVE: STATUS.ACTIVE,
    IN_ACTIVE: STATUS.IN_ACTIVE,
};

// Order 
const ORDER_STATUS = {
    PENDING: "pending",
    COLLECTING: "collecting",
    COLLECTED: "collected",
    IN_DELIVERY: "in_delivery",
    DELIVERED: "delivered",
    CANCELLED: "cancelled"
}

const ORDER_GROUP_STATUS = {
    ...ORDER_STATUS,
    PARTIALLY_CANCELLED: "partially_cancelled",
}

const PAYMENT_METHODS = {
    WALLET: "wallet",
    JAWWALPAY: "jawwalpay"
}

const PAYMENT_STATUS = {
    PAID: "paid",
    REFUNDED: "refunded"
}

const DELIVERY_MODE = {
    LOCAL_ONLY: "LOCAL_ONLY",
    MIXED_EXTERNAL: "MIXED_EXTERNAL",
    COLLECTING_FINAL: "COLLECTING_FINAL",
}

const DELIVERY_LEG_TYPE = {
    LOCAL_DELIVERY: "LOCAL_DELIVERY",
    COLLECTING: "COLLECTING",
    HUB_TRANSFER: "HUB_TRANSFER",
    FINAL_DELIVERY: "FINAL_DELIVERY",
}

const DELIVERY_LEG_STATUS = {
    PENDING: "PENDING",
    READY: "READY",
    IN_PROGRESS: "IN_PROGRESS",
    COMPLETED: "COMPLETED",
    CANCELLED: "CANCELLED",
}

const DELIVERY_LOCATION_KIND = {
    STORE: "STORE",
    HUB: "HUB",
    CUSTOMER: "CUSTOMER",
}

// Delivery
const DELIVERY_STATUS = {
    COMPLETED: "completed",
    INPROGRESS: "inprogress",
    CANCELLED: "cancelled"
}

const DELIVERY_TASK_STATUS = {
    PENDING: "pending",
    ASSIGNED: "assigned",
    IN_PROGRESS: DELIVERY_STATUS.INPROGRESS,
    COMPLETED: DELIVERY_STATUS.COMPLETED,
    FAILED: "failed",
    CANCELLED: DELIVERY_STATUS.CANCELLED,
}

const DELIVERY_TASK_ITEM_OUTCOME = {
    PENDING: "pending",
    SUCCEEDED: "succeeded",
    FAILED: "failed",
    CANCELLED: "cancelled",
}

// General Enums
const ROLE_VALUES = Object.values(ROLE);
const STATUS_VALUES = Object.values(STATUS);
const APPROVE_STATUS_VALUES = Object.values(APPROVE_STATUS);
const ATTRIBUTE_VALUE_TYPE_VALUES = Object.values(ATTRIBUTE_VALUE_TYPE);

// Wallet Enums
const TRANSACTION_TYPE_VALUES = Object.values(TRANSACTION_TYPE);
const TRANSFER_PROVIDER_VALUES = Object.values(TRANSFER_PROVIDER);
const BALANCE_TYPE_VALUES = Object.values(BALANCE_TYPE);
const TRANSACTION_STATUS_VALUES = Object.values(TRANSACTION_STATUS);
const WALLET_STATUS_VALUES = Object.values(WALLET_STATUS);

// Order Enums
const ORDER_STATUS_VALUES = Object.values(ORDER_STATUS)
const ORDER_GROUP_STATUS_VALUES = Object.values(ORDER_GROUP_STATUS)
const PAYMENT_METHODS_VALUES = Object.values(PAYMENT_METHODS)
const PAYMENT_STATUS_VALUES = Object.values(PAYMENT_STATUS)

// Delivery
const DELIVERY_TASK_STATUS_VALUES = Object.values(DELIVERY_TASK_STATUS)
const DELIVERY_TASK_ITEM_OUTCOME_VALUES = Object.values(DELIVERY_TASK_ITEM_OUTCOME)
module.exports = {
    ROLE,
    STATUS,
    APPROVE_STATUS,
    ATTRIBUTE_VALUE_TYPE,
    WALLET_STATUS,
    TRANSACTION_TYPE,
    TRANSFER_PROVIDER,
    BALANCE_TYPE,
    TRANSACTION_STATUS,
    ORDER_STATUS,
    PAYMENT_METHODS,
    PAYMENT_STATUS,
    ORDER_GROUP_STATUS,
    DELIVERY_MODE,
    DELIVERY_LEG_TYPE,
    DELIVERY_LEG_STATUS,
    DELIVERY_LOCATION_KIND,
    DELIVERY_STATUS,
    DELIVERY_TASK_STATUS,
    DELIVERY_TASK_ITEM_OUTCOME,
    ROLE_VALUES,
    STATUS_VALUES,
    APPROVE_STATUS_VALUES,
    ATTRIBUTE_VALUE_TYPE_VALUES,
    WALLET_STATUS_VALUES,
    TRANSACTION_TYPE_VALUES,
    TRANSFER_PROVIDER_VALUES,
    BALANCE_TYPE_VALUES,
    TRANSACTION_STATUS_VALUES,
    ORDER_STATUS_VALUES,
    ORDER_GROUP_STATUS_VALUES,
    PAYMENT_METHODS_VALUES,
    PAYMENT_STATUS_VALUES,
    DELIVERY_TASK_STATUS_VALUES,
    DELIVERY_TASK_ITEM_OUTCOME_VALUES,
};
