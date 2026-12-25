const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const DeliveryTask = require("../models/delivery.model");
const JawwalPayment = require("../models/JawwalPayment.model");
const Order = require("../models/order.model");
const OrderGroup = require("../models/OrderGroup.model");
const Transaction = require("../models/Transaction.model");
const Wallet = require("../models/Wallet");
const WalletTransaction = require("../models/Transaction.model");
const Variant = require("../models/Variant");
const Cart = require("../models/Cart");
const jawwalPayProvider = require("../services/jawwalPayProvider.service");
const jawwalPayPayment = require("../services/jawwalPayPayment.service");
const orderService = require("../services/order.service");
const deliveryTaskService = require("../services/deliveryTask.service");
const { protectVerificationCode } = require("../utils/verificationCode");
const { consumeCart } = require("../services/cart.service");
const { getOrderGroupStatus } = require("../services/deliveryTask.orderProgression.service");
const { recalculateTaskDriverEarningsForOrderGroups } = require("../services/deliveryTask.earnings.service");
const {
    DELIVERY_LEG_STATUS,
    DELIVERY_LEG_TYPE,
    DELIVERY_LOCATION_KIND,
    DELIVERY_MODE,
    DELIVERY_TASK_ITEM_OUTCOME,
    DELIVERY_TASK_STATUS,
    ORDER_GROUP_STATUS,
    ORDER_STATUS,
    ROLE,
    TRANSACTION_STATUS,
    TRANSACTION_TYPE,
} = require("../constants/enums");

test("DeliveryTask indexes guard uniqueness by legId without blocking active multi-leg orders", () => {
    const indexes = DeliveryTask.schema.indexes();
    const uniqueOrderIndex = indexes.find(
        ([fields, opts]) => fields["items.orderId"] === 1 && opts?.unique
    );
    const uniqueLegIndex = indexes.find(
        ([fields, opts]) => fields["items.legId"] === 1 && opts?.unique
    );
    assert.equal(uniqueOrderIndex, undefined);
    assert.ok(uniqueLegIndex);
});

test("consumeCart allows missing or reduced cart items on Jawwal paid settlement while rejecting strict mismatches", async (t) => {
    const userId = new mongoose.Types.ObjectId();
    const variantA = new mongoose.Types.ObjectId();
    const variantB = new mongoose.Types.ObjectId();

    const cartDoc = {
        userId,
        revision: 4,
        items: [{ variantId: String(variantA), quantity: 1 }],
    };

    t.mock.method(Cart, "findOne", () => ({
        session: () => ({
            lean: async () => structuredClone(cartDoc),
        }),
    }));

    let savedItems = null;
    t.mock.method(Cart, "updateOne", async (_filter, update) => {
        savedItems = update.$set.items;
        return { modifiedCount: 1 };
    });

    await assert.rejects(
        () => consumeCart(userId, [{ variantId: String(variantA), quantity: 2 }], 4, {}),
        { statusCode: 409 }
    );

    await consumeCart(
        userId,
        [
            { variantId: String(variantA), quantity: 2 },
            { variantId: String(variantB), quantity: 1 },
        ],
        1,
        {},
        { ignoreRevisionMismatch: true }
    );
    assert.deepEqual(savedItems, []);
});

test("initiateCheckoutPayment and queryCheckoutPayment do not re-call provider on failed/cancelled unreferenced payments", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    const failedPayment = {
        _id: paymentId,
        userId,
        status: "failed",
        paymentReference: null,
        failureMessage: "Insufficient Jawwal Pay balance",
    };

    t.mock.method(JawwalPayment, "findById", async () => failedPayment);
    t.mock.method(JawwalPayment, "findOne", () => ({
        lean: async () => failedPayment,
    }));
    const createMock = t.mock.method(jawwalPayProvider, "createPayment", async () => {
        throw new Error("Should not call provider");
    });

    const initResult = await jawwalPayPayment.initiateCheckoutPayment(paymentId);
    const queryResult = await jawwalPayPayment.queryCheckoutPayment({ paymentId, userId });

    assert.equal(initResult.status, "failed");
    assert.equal(queryResult.status, "failed");
    assert.equal(createMock.mock.callCount(), 0);
});

test("settlePaidPayment auto-refunds paid_pending_order when order finalization fails with a non-retryable 409 conflict", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const walletId = new mongoose.Types.ObjectId();
    const variantId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();

    const paymentDoc = {
        _id: paymentId,
        userId,
        orderGroupId: null,
        status: "paid_pending_order",
        providerStatus: "paid",
        amount: 75,
        reservationItems: [{ variantId, productId, quantity: 2 }],
        reservationReleasedAt: null,
        reservationConvertedAt: null,
        async save() {
            return this;
        },
    };

    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    t.mock.method(JawwalPayment, "findOneAndUpdate", async () => paymentDoc);
    t.mock.method(JawwalPayment, "findOne", () => ({
        session: async () => paymentDoc,
    }));
    t.mock.method(JawwalPayment, "updateOne", async () => ({ acknowledged: true }));

    t.mock.method(orderService, "finalizeJawwalPaidOrder", async () => {
        const err = new Error("Captured payment amount does not match current order total");
        err.statusCode = 409;
        throw err;
    });

    let refundedStoreCredit = 0;
    let releasedReservation = 0;
    const createdRefundTxs = [];

    t.mock.method(Wallet, "findOneAndUpdate", async () => ({ _id: walletId, userId }));
    t.mock.method(WalletTransaction, "findOne", () => ({
        session: () => ({ lean: async () => null }),
    }));
    t.mock.method(Wallet, "updateOne", async (_filter, update) => {
        refundedStoreCredit += update.$inc.storeCreditBalance;
        return { matchedCount: 1 };
    });
    t.mock.method(WalletTransaction, "create", async (docs) => {
        const doc = Array.isArray(docs) ? docs[0] : docs;
        createdRefundTxs.push(doc);
        return docs;
    });
    t.mock.method(Variant, "findOneAndUpdate", async (_filter, update) => {
        releasedReservation += Math.abs(update.$inc.reservedStock || 0);
        return {};
    });

    const result = await jawwalPayPayment.settlePaidPayment(paymentId);

    assert.equal(result.status, "failed");
    assert.equal(result.failureCode, "settlement_unfulfillable");
    assert.equal(refundedStoreCredit, 75);
    assert.equal(releasedReservation, 2);
    assert.equal(createdRefundTxs.length, 1);
    assert.equal(createdRefundTxs[0].type, TRANSACTION_TYPE.REFUND);
    assert.equal(createdRefundTxs[0].status, TRANSACTION_STATUS.APPROVED);
    assert.equal(createdRefundTxs[0].amount, 75);
});

test("getOrderGroupStatus does not regress to pending during partial collection or partial delivery", () => {
    assert.equal(
        getOrderGroupStatus([
            { status: ORDER_STATUS.COLLECTED },
            { status: ORDER_STATUS.PENDING },
        ]),
        ORDER_GROUP_STATUS.COLLECTING
    );
    assert.equal(
        getOrderGroupStatus([
            { status: ORDER_STATUS.DELIVERED },
            { status: ORDER_STATUS.PENDING },
        ]),
        ORDER_GROUP_STATUS.IN_DELIVERY
    );
    assert.equal(
        getOrderGroupStatus([
            { status: ORDER_STATUS.CANCELLED },
            { status: ORDER_STATUS.PENDING },
        ]),
        ORDER_GROUP_STATUS.PARTIALLY_CANCELLED
    );
});

test("recalculateTaskDriverEarningsForOrderGroups queries ASSIGNED tasks in addition to PENDING and IN_PROGRESS", async (t) => {
    const orderGroupId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();

    t.mock.method(Order, "find", () => ({
        select: () => ({
            session: () => ({
                lean: async () => [{ _id: orderId }],
            }),
        }),
    }));

    let capturedTaskFilter = null;
    t.mock.method(DeliveryTask, "find", (filter) => {
        capturedTaskFilter = filter;
        return {
            session: async () => [],
        };
    });

    await recalculateTaskDriverEarningsForOrderGroups({
        orderGroupIds: [orderGroupId],
        session: {},
    });

    assert.deepEqual(capturedTaskFilter.status.$in, [
        DELIVERY_TASK_STATUS.PENDING,
        DELIVERY_TASK_STATUS.ASSIGNED,
        DELIVERY_TASK_STATUS.IN_PROGRESS,
    ]);
});


test("queryCheckoutPayment does not call provider or reopen expired failed payments with released reservations", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    const expiredPayment = {
        _id: paymentId,
        userId,
        status: "failed",
        providerStatus: "otp_sent",
        paymentReference: "PAY-EXP-1",
        reservationReleasedAt: new Date(),
    };

    t.mock.method(JawwalPayment, "findOne", () => ({
        lean: async () => expiredPayment,
    }));
    const getMock = t.mock.method(jawwalPayProvider, "getPayment", async () => ({
        status: "otp_sent",
        payment_reference: "PAY-EXP-1",
    }));

    const result = await jawwalPayPayment.queryCheckoutPayment({ paymentId, userId });
    assert.equal(result.status, "failed");
    assert.equal(getMock.mock.callCount(), 0);
});

test("confirmCheckoutPayment settles paid_pending_order without re-submitting OTP to provider", async (t) => {
    const paymentId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const orderGroupId = new mongoose.Types.ObjectId();

    const paidPendingPayment = {
        _id: paymentId,
        userId,
        orderGroupId,
        status: "paid_pending_order",
        providerStatus: "paid",
        paymentReference: "PAY-PAID-1",
        amount: 50,
        settledAt: null,
        async save() {
            return this;
        },
    };

    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    t.mock.method(JawwalPayment, "findOne", () => ({
        session: async () => paidPendingPayment,
    }));
    // First findOne call in confirmCheckoutPayment doesn't chain .session()
    let findOneCount = 0;
    t.mock.method(JawwalPayment, "findOne", () => {
        findOneCount += 1;
        if (findOneCount === 1) {
            return Promise.resolve(paidPendingPayment);
        }
        return {
            session: async () => paidPendingPayment,
        };
    });
    t.mock.method(JawwalPayment, "findOneAndUpdate", async () => paidPendingPayment);
    t.mock.method(OrderGroup, "findOne", () => ({
        session: async () => ({
            _id: orderGroupId,
            userId,
            status: ORDER_GROUP_STATUS.PENDING,
            paymentStatus: "paid",
        }),
    }));
    t.mock.method(Order, "find", () => ({
        session: async () => [],
    }));
    t.mock.method(Transaction, "create", async (docs) => docs);
    const confirmMock = t.mock.method(jawwalPayProvider, "confirmPayment", async () => {
        throw new Error("Should not call provider confirmPayment for paid_pending_order");
    });

    const settled = await jawwalPayPayment.confirmCheckoutPayment({
        paymentId,
        userId,
        otp: "123456",
    });

    assert.equal(confirmMock.mock.callCount(), 0);
    assert.equal(settled.status, "paid");
});

test("completeDeliveryTask completes remaining pending order in FINAL_DELIVERY after sibling order already delivered", async (t) => {
    const taskId = new mongoose.Types.ObjectId();
    const driverId = new mongoose.Types.ObjectId();
    const hubId = new mongoose.Types.ObjectId();
    const storeA = new mongoose.Types.ObjectId();
    const storeB = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const orderGroupId = new mongoose.Types.ObjectId();
    const orderAId = new mongoose.Types.ObjectId();
    const orderBId = new mongoose.Types.ObjectId();
    const legA1 = new mongoose.Types.ObjectId();
    const legA2 = new mongoose.Types.ObjectId();
    const legB1 = new mongoose.Types.ObjectId();
    const legB2 = new mongoose.Types.ObjectId();

    const deliveryAddress = {
        region: "gaza",
        city: "rimal",
        detailedAddress: "شارع الوحدة بناية 10",
    };
    const originLoc = {
        kind: DELIVERY_LOCATION_KIND.HUB,
        regionId: "gaza",
        storeId: null,
        hubId,
        address: { region: "gaza", city: "rimal", detailedAddress: "مركز غزة" },
    };
    const destLoc = {
        kind: DELIVERY_LOCATION_KIND.CUSTOMER,
        regionId: "gaza",
        storeId: null,
        hubId: null,
        address: deliveryAddress,
    };

    const protectedCode = protectVerificationCode("654321", `${taskId.toString()}:${orderGroupId.toString()}`);

    const taskState = {
        _id: taskId,
        type: DELIVERY_LEG_TYPE.FINAL_DELIVERY,
        status: DELIVERY_TASK_STATUS.IN_PROGRESS,
        driverId,
        assignedAt: new Date(),
        startedAt: new Date(),
        driverEarning: 4,
        origins: [originLoc],
        destinations: [destLoc],
        verificationCodes: [{ orderGroupId, ...protectedCode, usedAt: null }],
        items: [
            {
                orderId: orderAId,
                legId: legA2,
                origin: originLoc,
                destination: destLoc,
                outcome: DELIVERY_TASK_ITEM_OUTCOME.SUCCEEDED,
                driverEarning: 2,
            },
            {
                orderId: orderBId,
                legId: legB2,
                origin: originLoc,
                destination: destLoc,
                outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                driverEarning: 2,
            },
        ],
    };

    const orderBDoc = {
        _id: orderBId,
        orderGroupId,
        storeId: storeB,
        userId,
        status: ORDER_STATUS.IN_DELIVERY,
        deliveryAddress,
        financialSnapshot: {
            grossEligibleAmount: 40,
            commissionPercentage: 0,
            commissionAmount: 0,
            storeNetEarnings: 40,
            financiallyProcessedAt: null,
        },
        deliveryPlan: {
            mode: DELIVERY_MODE.COLLECTING_FINAL,
            destinationRegionId: "gaza",
            routeRegionIds: ["gaza"],
            legs: [
                {
                    _id: legB1,
                    sequence: 1,
                    type: DELIVERY_LEG_TYPE.COLLECTING,
                    origin: { kind: DELIVERY_LOCATION_KIND.STORE, regionId: "gaza", storeId: storeB },
                    destination: { kind: DELIVERY_LOCATION_KIND.HUB, regionId: "gaza" },
                    status: DELIVERY_LEG_STATUS.COMPLETED,
                },
                {
                    _id: legB2,
                    sequence: 2,
                    type: DELIVERY_LEG_TYPE.FINAL_DELIVERY,
                    origin: { kind: DELIVERY_LOCATION_KIND.HUB, regionId: "gaza" },
                    destination: { kind: DELIVERY_LOCATION_KIND.CUSTOMER, regionId: "gaza" },
                    status: DELIVERY_LEG_STATUS.IN_PROGRESS,
                },
            ],
        },
    };

    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    const cloneTask = () => ({
        ...taskState,
        items: taskState.items.map((item) => ({ ...item })),
        verificationCodes: taskState.verificationCodes.map((vc) => ({ ...vc })),
    });
    t.mock.method(DeliveryTask, "findById", () => ({
        select: () => ({
            session: async () => cloneTask(),
        }),
        session: async () => cloneTask(),
    }));
    t.mock.method(Order, "find", (filter) => {
        if (filter?.status?.$nin) {
            return {
                select: () => ({
                    session: () => ({
                        lean: async () => [{ _id: orderBId }],
                    }),
                }),
            };
        }
        if (filter?._id?.$in) {
            return {
                select: () => ({
                    session: () => ({
                        lean: async () => [orderBDoc],
                    }),
                }),
            };
        }
        if (filter?.orderGroupId) {
            return {
                select: () => ({
                    session: () => ({
                        lean: async () => [
                            { _id: orderAId, storeId: storeA, status: ORDER_STATUS.DELIVERED },
                            { _id: orderBId, storeId: storeB, status: orderBDoc.status },
                        ],
                    }),
                }),
            };
        }
        return { select: () => ({ session: () => ({ lean: async () => [] }) }) };
    });
    t.mock.method(Order, "findById", () => ({
        select: () => ({
            session: () => ({
                lean: async () => orderBDoc,
            }),
        }),
    }));
    t.mock.method(DeliveryTask, "findOne", () => ({
        select: () => ({
            session: () => ({
                lean: async () => null,
            }),
        }),
    }));
    t.mock.method(Order, "updateOne", async (_filter, update) => {
        if (update?.$set?.["deliveryPlan.legs.$.status"]) {
            orderBDoc.deliveryPlan.legs[1].status = update.$set["deliveryPlan.legs.$.status"];
        }
        if (update?.$set?.status) {
            orderBDoc.status = update.$set.status;
        }
        return { matchedCount: 1 };
    });
    t.mock.method(Transaction, "findOne", () => ({
        session: async () => null,
    }));
    t.mock.method(Transaction, "create", async (docs) => docs);
    t.mock.method(DeliveryTask, "updateOne", async (_filter, update) => {
        if (update?.$set?.["items.$.outcome"]) {
            taskState.items[1].outcome = update.$set["items.$.outcome"];
        }
        if (update?.$set?.status) {
            taskState.status = update.$set.status;
        }
        if (update?.$set?.["verificationCodes.$[code].usedAt"]) {
            taskState.verificationCodes[0].usedAt = update.$set["verificationCodes.$[code].usedAt"];
        }
        return { matchedCount: 1 };
    });
    t.mock.method(OrderGroup, "findById", () => ({
        select: () => ({
            session: () => ({
                lean: async () => ({
                    _id: orderGroupId,
                    status: ORDER_GROUP_STATUS.IN_DELIVERY,
                    deliveryFee: 10,
                }),
            }),
        }),
    }));
    t.mock.method(OrderGroup, "updateOne", async () => ({ matchedCount: 1 }));
    // Store earning already approved / zero-earning skip via mock on Store & Transaction
    const Store = require("../models/Store");
    t.mock.method(Store.collection, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Store, "updateOne", async () => ({ matchedCount: 1 }));
    // Pretend Order B already had approved earning so completeStoreEarnings continues cleanly
    t.mock.method(Transaction, "findOne", () => ({
        session: async () => ({
            status: TRANSACTION_STATUS.APPROVED,
            amount: 2,
        }),
    }));

    const completed = await deliveryTaskService.completeDeliveryTask({
        taskId,
        orderGroupId: orderGroupId.toString(),
        verificationCode: "654321",
        actor: { _id: driverId, role: ROLE.DRIVER },
    });

    assert.equal(orderBDoc.status, ORDER_STATUS.DELIVERED);
    assert.equal(completed.status, DELIVERY_TASK_STATUS.COMPLETED);
    assert.ok(taskState.verificationCodes[0].usedAt instanceof Date);
});

test("completeDeliveryTask resets FINAL_DELIVERY order status to COLLECTED when item outcome is failed", async (t) => {
    const taskId = new mongoose.Types.ObjectId();
    const driverId = new mongoose.Types.ObjectId();
    const hubId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const orderGroupId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const leg1Id = new mongoose.Types.ObjectId();
    const leg2Id = new mongoose.Types.ObjectId();

    const deliveryAddress = {
        region: "gaza",
        city: "rimal",
        detailedAddress: "شارع الوحدة بناية 10",
    };
    const originLoc = {
        kind: DELIVERY_LOCATION_KIND.HUB,
        regionId: "gaza",
        storeId: null,
        hubId,
        address: { region: "gaza", city: "rimal", detailedAddress: "مركز غزة" },
    };
    const destLoc = {
        kind: DELIVERY_LOCATION_KIND.CUSTOMER,
        regionId: "gaza",
        storeId: null,
        hubId: null,
        address: deliveryAddress,
    };

    const protectedCode = protectVerificationCode("111222", `${taskId.toString()}:${orderGroupId.toString()}`);

    const taskState = {
        _id: taskId,
        type: DELIVERY_LEG_TYPE.FINAL_DELIVERY,
        status: DELIVERY_TASK_STATUS.IN_PROGRESS,
        driverId,
        assignedAt: new Date(),
        startedAt: new Date(),
        driverEarning: 4,
        origins: [originLoc],
        destinations: [destLoc],
        verificationCodes: [{ orderGroupId, ...protectedCode, usedAt: null }],
        items: [
            {
                orderId,
                legId: leg2Id,
                origin: originLoc,
                destination: destLoc,
                outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                driverEarning: 4,
            },
        ],
    };

    const orderDoc = {
        _id: orderId,
        orderGroupId,
        storeId,
        userId,
        status: ORDER_STATUS.IN_DELIVERY,
        deliveryAddress,
        deliveryPlan: {
            mode: DELIVERY_MODE.COLLECTING_FINAL,
            destinationRegionId: "gaza",
            routeRegionIds: ["gaza"],
            legs: [
                {
                    _id: leg1Id,
                    sequence: 1,
                    type: DELIVERY_LEG_TYPE.COLLECTING,
                    origin: { kind: DELIVERY_LOCATION_KIND.STORE, regionId: "gaza", storeId },
                    destination: { kind: DELIVERY_LOCATION_KIND.HUB, regionId: "gaza" },
                    status: DELIVERY_LEG_STATUS.COMPLETED,
                },
                {
                    _id: leg2Id,
                    sequence: 2,
                    type: DELIVERY_LEG_TYPE.FINAL_DELIVERY,
                    origin: { kind: DELIVERY_LOCATION_KIND.HUB, regionId: "gaza" },
                    destination: { kind: DELIVERY_LOCATION_KIND.CUSTOMER, regionId: "gaza" },
                    status: DELIVERY_LEG_STATUS.IN_PROGRESS,
                },
            ],
        },
    };

    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    const cloneTask = () => ({
        ...taskState,
        items: taskState.items.map((item) => ({ ...item })),
        verificationCodes: taskState.verificationCodes.map((vc) => ({ ...vc })),
    });
    t.mock.method(DeliveryTask, "findById", () => ({
        select: () => ({
            session: async () => cloneTask(),
        }),
        session: async () => cloneTask(),
    }));
    t.mock.method(Order, "find", (filter) => {
        if (filter?.status?.$nin) {
            return {
                select: () => ({
                    session: () => ({
                        lean: async () => [{ _id: orderId }],
                    }),
                }),
            };
        }
        if (filter?._id?.$in) {
            return {
                select: () => ({
                    session: () => ({
                        lean: async () => [orderDoc],
                    }),
                }),
            };
        }
        if (filter?.orderGroupId) {
            return {
                select: () => ({
                    session: () => ({
                        lean: async () => [{ _id: orderId, storeId, status: orderDoc.status }],
                    }),
                }),
            };
        }
        return { select: () => ({ session: () => ({ lean: async () => [] }) }) };
    });
    t.mock.method(DeliveryTask, "findOne", () => ({
        select: () => ({
            session: () => ({
                lean: async () => null,
            }),
        }),
    }));
    t.mock.method(Order, "updateOne", async (_filter, update) => {
        if (update?.$set?.["deliveryPlan.legs.$.status"]) {
            orderDoc.deliveryPlan.legs[1].status = update.$set["deliveryPlan.legs.$.status"];
        }
        if (update?.$set?.status) {
            orderDoc.status = update.$set.status;
        }
        return { matchedCount: 1 };
    });
    t.mock.method(DeliveryTask, "updateOne", async (_filter, update) => {
        if (update?.$set?.["items.$.outcome"]) {
            taskState.items[0].outcome = update.$set["items.$.outcome"];
        }
        if (update?.$set?.status) {
            taskState.status = update.$set.status;
        }
        return { matchedCount: 1 };
    });
    t.mock.method(OrderGroup, "findById", () => ({
        select: () => ({
            session: () => ({
                lean: async () => ({
                    _id: orderGroupId,
                    status: ORDER_GROUP_STATUS.IN_DELIVERY,
                    deliveryFee: 10,
                }),
            }),
        }),
    }));
    t.mock.method(OrderGroup, "updateOne", async () => ({ matchedCount: 1 }));
    const User = require("../models/User");
    t.mock.method(User, "find", () => ({
        select: () => ({
            lean: async () => [],
        }),
    }));

    const result = await deliveryTaskService.completeDeliveryTask({
        taskId,
        orderGroupId: orderGroupId.toString(),
        verificationCode: "111222",
        items: [{ orderId: orderId.toString(), outcome: DELIVERY_TASK_ITEM_OUTCOME.FAILED, failureReason: "customer_no_answer" }],
        actor: { _id: driverId, role: ROLE.DRIVER },
    });

    assert.equal(orderDoc.status, ORDER_STATUS.COLLECTED);
    assert.equal(orderDoc.deliveryPlan.legs[1].status, DELIVERY_LEG_STATUS.READY);
    assert.equal(result.status, DELIVERY_TASK_STATUS.FAILED);
});

test("retryFailedDeliveryTask throws 409 only when all failed orders are cancelled", async (t) => {
    const taskId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    t.mock.method(DeliveryTask, "findById", () => ({
        session: async () => ({
            _id: taskId,
            status: DELIVERY_TASK_STATUS.FAILED,
            items: [{ orderId, outcome: DELIVERY_TASK_ITEM_OUTCOME.FAILED }],
        }),
    }));
    t.mock.method(Order, "find", () => ({
        select: () => ({
            session: () => ({
                lean: async () => [],
            }),
        }),
    }));

    await assert.rejects(
        () => deliveryTaskService.retryFailedDeliveryTask({
            taskId,
            actor: { _id: new mongoose.Types.ObjectId(), role: ROLE.ADMIN },
        }),
        { statusCode: 409 }
    );
});

test("cancelOrder rejects local OrderGroup cancellation after driver pickup even if delivery task failed", async (t) => {
    const userId = new mongoose.Types.ObjectId();
    const orderGroupId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    const WalletIdempotency = require("../models/WalletIdempotency");

    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    t.mock.method(WalletIdempotency, "findOne", () => ({
        session: () => ({ lean: async () => null }),
    }));
    t.mock.method(OrderGroup, "findOne", (filter) => {
        if (!filter?.status) {
            return {
                lean: async () => null,
                session: async () => ({
                    _id: orderGroupId,
                    userId,
                    status: ORDER_GROUP_STATUS.PENDING,
                    paymentMethod: "wallet",
                    paymentStatus: "paid",
                }),
            };
        }
        return { session: async () => null };
    });
    t.mock.method(Order, "find", () => ({
        session: async () => [{
            _id: orderId,
            orderGroupId,
            storeId,
            status: ORDER_STATUS.PENDING,
            deliveryPlan: { mode: DELIVERY_MODE.LOCAL_ONLY, legs: [] },
        }],
    }));
    t.mock.method(DeliveryTask, "findOne", (filter) => ({
        select: () => ({
            session: () => ({
                lean: async () => {
                    assert.equal(filter.type, DELIVERY_LEG_TYPE.LOCAL_DELIVERY);
                    return { _id: new mongoose.Types.ObjectId() };
                },
            }),
        }),
    }));

    await assert.rejects(
        () => orderService.cancelOrder({
            user: { _id: userId, role: ROLE.USER },
            orderGroupId: orderGroupId.toString(),
            idempotencyKey: "cancel-after-pickup-1",
        }),
        {
            statusCode: 409,
            message: "Order items cannot be cancelled after the driver confirms pickup",
        }
    );
});

test("pending partial refund keeps ledger pending and cancels refund entries if remaining order is cancelled", async (t) => {
    const storeBalanceService = require("../services/storeBalance.service");
    const Store = require("../models/Store");
    const storeId = new mongoose.Types.ObjectId();
    const ownerId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();

    let pendingBalance = 93;
    const earningDoc = {
        _id: new mongoose.Types.ObjectId(),
        userId: ownerId,
        storeId,
        type: TRANSACTION_TYPE.STORE_EARNING,
        status: TRANSACTION_STATUS.PENDING,
        amount: 93,
        async save() { return this; },
    };
    const commissionDoc = {
        _id: new mongoose.Types.ObjectId(),
        userId: null,
        storeId,
        type: TRANSACTION_TYPE.PLATFORM_COMMISSION,
        status: TRANSACTION_STATUS.PENDING,
        amount: 7,
        async save() { return this; },
    };
    const createdRefunds = [];
    const updatedManyCalls = [];

    const orderDoc = {
        _id: orderId,
        storeId,
        subtotal: 50,
        financialSnapshot: {
            grossEligibleAmount: 100,
            commissionPercentage: 7,
            commissionAmount: 7,
            storeNetEarnings: 93,
            financiallyProcessedAt: null,
        },
        async save() { return this; },
    };

    t.mock.method(Store.collection, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Store, "updateOne", async (_filter, update) => {
        pendingBalance += update.$inc["balance.pending"];
        return { matchedCount: 1 };
    });
    t.mock.method(Transaction, "findOne", (filter) => ({
        session: async () => {
            if (filter?.idempotencyKey) return null;
            if (filter?.type === TRANSACTION_TYPE.STORE_EARNING) return earningDoc;
            if (filter?.type === TRANSACTION_TYPE.PLATFORM_COMMISSION) return commissionDoc;
            return null;
        },
    }));
    t.mock.method(Transaction, "create", async (docs) => {
        const doc = Array.isArray(docs) ? docs[0] : docs;
        createdRefunds.push(doc);
        return docs;
    });
    t.mock.method(Transaction, "updateMany", async (filter, update) => {
        updatedManyCalls.push({ filter, update });
        for (const r of createdRefunds) {
            if (filter.type.$in.includes(r.type)) {
                r.status = update.$set.status;
            }
        }
        return { modifiedCount: createdRefunds.length };
    });

    await storeBalanceService.updatePendingStoreEarning({ order: orderDoc, session: {} });

    assert.equal(pendingBalance, 46.5);
    assert.equal(earningDoc.status, TRANSACTION_STATUS.PENDING);
    assert.equal(commissionDoc.status, TRANSACTION_STATUS.PENDING);
    assert.equal(createdRefunds.length, 2);
    assert.ok(createdRefunds.every((r) => r.status === TRANSACTION_STATUS.PENDING));

    await storeBalanceService.cancelPendingStoreEarning({ order: orderDoc, session: {} });

    assert.equal(pendingBalance, 0);
    assert.equal(earningDoc.status, TRANSACTION_STATUS.CANCELLED);
    assert.equal(commissionDoc.status, TRANSACTION_STATUS.CANCELLED);
    assert.ok(createdRefunds.every((r) => r.status === TRANSACTION_STATUS.CANCELLED));
    assert.equal(updatedManyCalls.length, 1);
});

test("cancelDeliveryTask rejects admin cancellation of LOCAL_DELIVERY task after driver pickup", async (t) => {
    const taskId = new mongoose.Types.ObjectId();
    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    t.mock.method(DeliveryTask, "findById", () => ({
        session: async () => ({
            _id: taskId,
            type: DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
            status: DELIVERY_TASK_STATUS.IN_PROGRESS,
            startedAt: new Date(),
            items: [{
                orderId: new mongoose.Types.ObjectId(),
                legId: new mongoose.Types.ObjectId(),
                outcome: DELIVERY_TASK_ITEM_OUTCOME.PENDING,
                pickedUpAt: new Date(),
                driverEarning: 7,
            }],
        }),
    }));

    await assert.rejects(
        () => deliveryTaskService.cancelDeliveryTask({
            taskId,
            actor: { _id: new mongoose.Types.ObjectId(), role: ROLE.ADMIN },
        }),
        {
            statusCode: 409,
            message: "Order items cannot be cancelled after the driver confirms pickup",
        }
    );
});

test("cancelOrder allows Admin to cancel a READY restaurant order but rejects customer cancellation", async (t) => {
    const adminId = new mongoose.Types.ObjectId();
    const customerId = new mongoose.Types.ObjectId();
    const orderGroupId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const storeId = new mongoose.Types.ObjectId();
    const WalletIdempotency = require("../models/WalletIdempotency");
    const Store = require("../models/Store");

    const fakeSession = {
        withTransaction: async (fn) => fn(),
        endSession: async () => {},
    };
    t.mock.method(mongoose, "startSession", async () => fakeSession);
    t.mock.method(WalletIdempotency, "findOne", () => ({
        session: () => ({ lean: async () => null }),
    }));
    t.mock.method(WalletIdempotency, "create", async (docs) => docs);

    const makeOrderGroupDoc = () => ({
        _id: orderGroupId,
        userId: customerId,
        storeType: "restaurant",
        status: ORDER_GROUP_STATUS.READY,
        paymentMethod: "wallet",
        paymentStatus: "paid",
        totalAmount: 50,
    });
    const makeOrderDoc = () => ({
        _id: orderId,
        orderGroupId,
        storeId,
        storeType: "restaurant",
        userId: customerId,
        status: ORDER_STATUS.READY,
        paymentStatus: "paid",
        subtotal: 42,
        items: [{ variantId: new mongoose.Types.ObjectId(), status: "active", quantity: 1, subtotal: 42 }],
        deliveryPlan: { mode: DELIVERY_MODE.RESTAURANT_DIRECT, legs: [{ _id: new mongoose.Types.ObjectId(), status: DELIVERY_LEG_STATUS.READY }] },
        financialSnapshot: { grossEligibleAmount: 42, commissionPercentage: 7, commissionAmount: 2.94, storeNetEarnings: 39.06 },
        async save() { return this; },
    });

    t.mock.method(OrderGroup, "findOne", () => ({
        lean: async () => null,
        session: async () => makeOrderGroupDoc(),
    }));
    t.mock.method(OrderGroup, "findOneAndUpdate", async (_filter, update) => ({
        ...makeOrderGroupDoc(),
        ...update.$set,
    }));
    t.mock.method(Order, "find", () => ({
        select: () => ({
            session: () => ({
                lean: async () => [],
            }),
        }),
        session: async () => [makeOrderDoc()],
    }));
    t.mock.method(Order, "findOneAndUpdate", async (_filter, update) => ({
        ...makeOrderDoc(),
        ...update.$set,
    }));
    t.mock.method(DeliveryTask, "findOne", () => ({
        select: () => ({ session: () => ({ lean: async () => null }) }),
    }));
    t.mock.method(DeliveryTask, "find", () => ({
        session: async () => [],
    }));
    t.mock.method(Transaction, "findOne", (filter) => ({
        session: async () => {
            if (filter?.type === TRANSACTION_TYPE.PURCHASE) {
                return {
                    _id: new mongoose.Types.ObjectId(),
                    userId: customerId,
                    walletId: new mongoose.Types.ObjectId(),
                    amount: 50,
                    referenceId: orderGroupId,
                    allocations: { storeCreditBalance: 0, withdrawableBalance: 50 },
                };
            }
            if (filter?.type === TRANSACTION_TYPE.STORE_EARNING) {
                return {
                    _id: new mongoose.Types.ObjectId(),
                    amount: 39.06,
                    status: TRANSACTION_STATUS.PENDING,
                    async save() { return this; },
                };
            }
            return null;
        },
    }));
    t.mock.method(Transaction, "find", () => ({
        select: () => ({ session: () => ({ lean: async () => [] }) }),
    }));
    t.mock.method(Transaction, "findOneAndUpdate", async () => ({ _id: new mongoose.Types.ObjectId() }));
    t.mock.method(Transaction, "create", async (docs) => docs);
    t.mock.method(Transaction, "updateMany", async () => ({ modifiedCount: 0 }));
    t.mock.method(Wallet, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Store.collection, "updateOne", async () => ({ matchedCount: 1 }));
    t.mock.method(Store, "updateOne", async () => ({ matchedCount: 1 }));

    await assert.rejects(
        () => orderService.cancelOrder({
            user: { _id: customerId, role: ROLE.USER },
            orderGroupId: orderGroupId.toString(),
            idempotencyKey: "cust-cancel-ready",
        }),
        { statusCode: 409 }
    );

    const cancelled = await orderService.cancelOrder({
        user: { _id: adminId, role: ROLE.ADMIN },
        orderGroupId: orderGroupId.toString(),
        idempotencyKey: "admin-cancel-ready",
    });
    assert.equal(cancelled.status, ORDER_GROUP_STATUS.CANCELLED);
    assert.equal(cancelled.paymentStatus, "refunded");
});

test("recordDeliveryPlatformCommissionIfDelivered records 30% commission idempotently when OrderGroup is DELIVERED", async (t) => {
    const { recordDeliveryPlatformCommissionIfDelivered } = require("../services/deliveryTask.orderProgression.service");
    const orderGroupId = new mongoose.Types.ObjectId();
    const created = [];

    t.mock.method(OrderGroup, "findById", () => ({
        select: () => ({
            session: () => ({
                lean: async () => ({ _id: orderGroupId, status: ORDER_GROUP_STATUS.DELIVERED, deliveryFee: 20 }),
            }),
        }),
    }));
    t.mock.method(Transaction, "findOne", () => ({
        session: async () => null,
    }));
    t.mock.method(Transaction, "create", async (docs) => {
        created.push(...docs);
        return docs;
    });

    await recordDeliveryPlatformCommissionIfDelivered(orderGroupId, {});
    assert.equal(created.length, 1);
    assert.equal(created[0].type, TRANSACTION_TYPE.DELIVERY_PLATFORM_COMMISSION);
    assert.equal(created[0].amount, 6);
});
