const mongoose = require("mongoose")
const {
    STATUS,
    STATUS_VALUES,
    ORDER_STATUS,
    ORDER_STATUS_VALUES,
    PAYMENT_STATUS_VALUES,
    PAYMENT_STATUS,
    DELIVERY_MODE,
    DELIVERY_LEG_TYPE,
    DELIVERY_LEG_STATUS,
    DELIVERY_LOCATION_KIND,
    STORE_TYPE,
    STORE_TYPE_VALUES,
} = require("../constants/enums")
const { addressSchema } = require("./address")

const deliveryLocationSchema = new mongoose.Schema(
    {
        kind: {
            type: String,
            enum: Object.values(DELIVERY_LOCATION_KIND),
            required: true,
        },
        regionId: {
            type: String,
            required: true,
            trim: true,
        },
        storeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Store",
            default: null,
        },
    },
    { _id: false }
)

const deliveryLegSchema = new mongoose.Schema({
    sequence: {
        type: Number,
        required: true,
        min: 1,
        validate: Number.isInteger,
    },
    type: {
        type: String,
        enum: Object.values(DELIVERY_LEG_TYPE),
        required: true,
    },
    origin: {
        type: deliveryLocationSchema,
        required: true,
    },
    destination: {
        type: deliveryLocationSchema,
        required: true,
    },
    status: {
        type: String,
        enum: Object.values(DELIVERY_LEG_STATUS),
        required: true,
    },
})

const deliveryPlanSchema = new mongoose.Schema(
    {
        mode: {
            type: String,
            enum: Object.values(DELIVERY_MODE),
            required: true,
        },
        destinationRegionId: {
            type: String,
            required: true,
            trim: true,
        },
        routeRegionIds: {
            type: [{
                type: String,
                required: true,
                trim: true,
            }],
            required: true,
        },
        legs: {
            type: [deliveryLegSchema],
            required: true,
        },
    },
    { _id: false }
)

const orderItemSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        variantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Variant",
            required: true,
        },
        productTitle: {
            type: String,
            required: true,
            trim: true,
        },
        variantDetails: {
            type: String,
            default: "",
        },
        image: {
            type: String,
            default: null,
        },
        unitPrice: {
            type: Number,
            required: true,
            min: 0,
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "Quantity must be an integer",
            },
        },
        subtotal: {
            type: Number,
            required: true,
            min: 0,
        },
        status: {
            type: String,
            enum: STATUS_VALUES,
            default: STATUS.ACTIVE
        },

        cancellationReason: String,
        cancelledAt: Date,
        cancelledBy: {
            type: String,
            default: null
        }
    },
    { _id: false }
)

const orderSchema = new mongoose.Schema({
    orderNumber: {
        type: String,
        trim: true,
        default: null,
    },
    orderGroupId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "OrderGroup",
        required: true,
        index: true
    },
    storeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Store",
        required: true,
        index: true
    },
    storeType: {
        type: String,
        enum: STORE_TYPE_VALUES,
        default: STORE_TYPE.GENERAL,
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    items: {
        type: [orderItemSchema],
        required: true
    },
    deliveryAddress: {
        type: addressSchema,
        required: true,
    },
    deliveryPhone: {
        type: String,
        required: true,
        trim: true,
    },
    customerNote: {
        type: String,
        trim: true,
        maxlength: 500,
        default: "",
        immutable: true,
        select: false,
    },
    deliveryRecipientName: {
        type: String,
        trim: true,
        default: null,
    },
    deliveryPlan: {
        type: deliveryPlanSchema,
        default: undefined,
    },
    subtotal: {
        type: Number,
        required: true,
        min: 0,
    },
    paymentStatus: {
        type: String,
        enum: PAYMENT_STATUS_VALUES,
        required: true,
        default: PAYMENT_STATUS.PAID,
    },
    status: {
        type: String,
        enum: ORDER_STATUS_VALUES,
        required: true,
        default: ORDER_STATUS.PENDING,
        index: true,
    },
    cancelledBy: {
        type: String,
        default: null
    },
    cancellationReason: {
        type: String,
        trim: true,
        default: null,
    },
    cancelledAt: {
        type: Date,
        default: null,
    },
    deliveredAt: {
        type: Date,
        default: null,
    },
    financialSnapshot: {
        grossEligibleAmount: {
            type: Number,
            default: null,
            min: 0,
        },
        commissionPercentage: {
            type: Number,
            default: null,
            min: 0,
            max: 100,
        },
        commissionAmount: {
            type: Number,
            default: null,
            min: 0,
        },
        storeNetEarnings: {
            type: Number,
            default: null,
            min: 0,
        },
        financiallyProcessedAt: {
            type: Date,
            default: null,
        },
        refundedEligibleAmount: {
            type: Number,
            default: 0,
            min: 0,
        },
        earningReleaseAt: {
            type: Date,
            default: null,
        },
        earningHoldFrozen: {
            type: Boolean,
            default: false,
        },
        earningHoldReason: {
            type: String,
            trim: true,
            default: "",
        },
    },
}, { timestamps: true })

orderSchema.index({ storeId: 1, status: 1, deliveredAt: 1 });
orderSchema.index({
    status: 1,
    storeType: 1,
    "financialSnapshot.financiallyProcessedAt": 1,
    "financialSnapshot.earningHoldFrozen": 1,
    "financialSnapshot.earningReleaseAt": 1,
});
orderSchema.index({ storeId: 1, createdAt: -1 });
orderSchema.index({ status: 1, orderGroupId: 1 });
orderSchema.index({ userId: 1, status: 1, deliveredAt: -1, _id: -1 });
orderSchema.index(
    { orderNumber: 1 },
    {
        unique: true,
        partialFilterExpression: {
            orderNumber: { $type: "string", $gt: "" },
        },
    }
);
const Order = new mongoose.model("Order", orderSchema)
module.exports = Order
