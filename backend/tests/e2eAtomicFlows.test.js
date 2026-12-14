const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/sadeem_test_e2e?replicaSet=rs0';

// Models
const User = require('../models/User');
const Store = require('../models/Store');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Variant = require('../models/Variant');
const Region = require('../models/Region');
const Hub = require('../models/Hub.model');
const Wallet = require('../models/Wallet');
const Cart = require('../models/Cart');
const Order = require('../models/order.model');
const OrderGroup = require('../models/OrderGroup.model');
const DeliveryTask = require('../models/delivery.model');
const Notification = require('../models/Notification.model');
const Transaction = require('../models/Transaction.model');

// Services
const orderService = require('../services/order.service');
const deliveryTaskService = require('../services/deliveryTask.service');
const deliveryBoardService = require('../services/deliveryBoard.service');
const deliveryService = require('../services/delivery.service');
const { ROLE, STATUS, APPROVE_STATUS, STORE_TYPE, PAYMENT_METHODS, ORDER_STATUS, DELIVERY_TASK_STATUS } = require('../constants/enums');

describe('E2E Atomic Flows (Orders, Board, Delivery, Transfers, Cancel, Retry, Payouts)', () => {
    let adminUser;
    let customerUser;
    let driver1;
    let driver2;
    let seller1;
    let seller2;
    let seller3;
    let storeLocal;
    let storeExt1;
    let storeExt2;
    let variantLocal;
    let variantExt1;
    let variantExt2;

    before(async () => {
        process.env.MONGODB_URI = TEST_DB_URI;
        process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-at-least-32-characters-long';
        await mongoose.connect(TEST_DB_URI);
        await mongoose.connection.dropDatabase();

        // Sync indexes for unique partial constraints
        await Promise.all([
            DeliveryTask.syncIndexes(),
            Order.syncIndexes(),
            Transaction.syncIndexes(),
        ]);

        // Seed Regions & Hubs
        await Region.create([
            {
                id: 'central',
                name: 'المحافظة الوسطى',
                isActive: true,
                center: { lat: 31.428, lng: 34.375 },
                cities: [{ id: 'deir_albalah', name: 'دير البلح', center: { lat: 31.418, lng: 34.351 } }],
            },
            {
                id: 'gaza',
                name: 'مدينة غزة',
                isActive: true,
                center: { lat: 31.505, lng: 34.463 },
                cities: [{ id: 'rimal', name: 'الرمال', center: { lat: 31.512, lng: 34.445 } }],
            },
        ]);

        await Hub.create([
            {
                name: 'هب الوسطى',
                isActive: true,
                address: { region: 'central', city: 'deir_albalah', detailedAddress: 'شارع صلاح الدين', coordinates: { lat: 31.428, lng: 34.375 } },
            },
            {
                name: 'هب غزة',
                isActive: true,
                address: { region: 'gaza', city: 'rimal', detailedAddress: 'شارع عمر المختار', coordinates: { lat: 31.505, lng: 34.463 } },
            },
        ]);

        // Seed Users
        [adminUser, customerUser, driver1, driver2, seller1, seller2, seller3] = await User.create([
            { name: 'Admin', phoneNumber: '0591000001', password: 'Password@123', role: ROLE.ADMIN, status: STATUS.ACTIVE, isPhoneVerified: true },
            { name: 'Customer', phoneNumber: '0591000002', password: 'Password@123', role: ROLE.USER, status: STATUS.ACTIVE, isPhoneVerified: true },
            { name: 'Driver One', phoneNumber: '0591000003', password: 'Password@123', role: ROLE.DRIVER, status: STATUS.ACTIVE, isPhoneVerified: true },
            { name: 'Driver Two', phoneNumber: '0591000004', password: 'Password@123', role: ROLE.DRIVER, status: STATUS.ACTIVE, isPhoneVerified: true },
            { name: 'Seller One', phoneNumber: '0591000005', password: 'Password@123', role: ROLE.SELLER, status: STATUS.ACTIVE, isPhoneVerified: true },
            { name: 'Seller Two', phoneNumber: '0591000006', password: 'Password@123', role: ROLE.SELLER, status: STATUS.ACTIVE, isPhoneVerified: true },
            { name: 'Seller Three', phoneNumber: '0591000007', password: 'Password@123', role: ROLE.SELLER, status: STATUS.ACTIVE, isPhoneVerified: true },
        ]);

        await Wallet.create({
            userId: customerUser._id, ownerId: customerUser._id,
            withdrawableBalance: 500,
            storeCreditBalance: 100,
            status: 'active',
            isFrozen: false,
        });

        [storeLocal, storeExt1, storeExt2] = await Store.create([
            {
                name: 'متجر محلي الوسطى',
                ownerId: seller1._id,
                storeType: STORE_TYPE.GENERAL,
                status: STATUS.ACTIVE,
                approveStatus: APPROVE_STATUS.APPROVED,
                address: { region: 'central', city: 'deir_albalah', detailedAddress: 'دير البلح', coordinates: { lat: 31.42, lng: 34.35 } },
            },
            {
                name: 'متجر غزة أ',
                ownerId: seller2._id,
                storeType: STORE_TYPE.GENERAL,
                status: STATUS.ACTIVE,
                approveStatus: APPROVE_STATUS.APPROVED,
                address: { region: 'gaza', city: 'rimal', detailedAddress: 'الرمال', coordinates: { lat: 31.51, lng: 34.44 } },
            },
            {
                name: 'متجر الوسطى ب',
                ownerId: seller3._id,
                storeType: STORE_TYPE.GENERAL,
                status: STATUS.ACTIVE,
                approveStatus: APPROVE_STATUS.APPROVED,
                address: { region: 'central', city: 'deir_albalah', detailedAddress: 'النصيرات', coordinates: { lat: 31.44, lng: 34.39 } },
            },
        ]);

        const category = await Category.create({ title: 'إلكترونيات', slug: 'electronics', isActive: true });
        const [p1, p2, p3] = await Product.create([
            { storeId: storeLocal._id, categoryId: category._id, title: 'سماعة', images: ['https://example.com/1.jpg'], status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED },
            { storeId: storeExt1._id, categoryId: category._id, title: 'شاحن', images: ['https://example.com/2.jpg'], status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED },
            { storeId: storeExt2._id, categoryId: category._id, title: 'كابل', images: ['https://example.com/3.jpg'], status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED },
        ]);

        [variantLocal, variantExt1, variantExt2] = await Variant.create([
            { productId: p1._id, price: 50, stock: 10, image: 'https://example.com/v1.jpg', status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED, attributes: { color: 'black' } },
            { productId: p2._id, price: 40, stock: 10, image: 'https://example.com/v2.jpg', status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED, attributes: { color: 'white' } },
            { productId: p3._id, price: 30, stock: 10, image: 'https://example.com/v3.jpg', status: STATUS.ACTIVE, approveStatus: APPROVE_STATUS.APPROVED, attributes: { color: 'blue' } },
        ]);
    });

    after(async () => {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });

    const checkoutWithCart = async ({ items, deliveryAddress, idempotencyKey }) => {
        const cart = await Cart.findOneAndUpdate(
            { userId: customerUser._id },
            {
                $set: {
                    items: items.map((it) => ({ variantId: it.variantId, quantity: it.quantity })),
                },
                $inc: { revision: 1 },
            },
            { upsert: true, new: true }
        ).lean();
        return orderService.createOrder({
            userId: customerUser._id,
            ownerId: customerUser._id,
            cartRevision: cart.revision,
            items,
            deliveryAddress,
            deliveryPhone: '0591000002',
            paymentMethod: PAYMENT_METHODS.WALLET,
            idempotencyKey,
        });
    };

    it('1. Checkout atomicity, Idempotency-Key & full OrderGroup cancellation', async () => {
        const deliveryAddress = { region: 'central', city: 'deir_albalah', detailedAddress: 'شارع 1', coordinates: { lat: 31.418, lng: 34.351 } };

        // Atomic rollback on insufficient stock
        await assert.rejects(
            () => checkoutWithCart({
                items: [{ variantId: variantLocal._id, quantity: 999 }],
                deliveryAddress,
                idempotencyKey: 'checkout-fail-stock-1',
            })
        );
        const walletAfterFail = await Wallet.findOne({ userId: customerUser._id }).lean();
        assert.equal(walletAfterFail.storeCreditBalance, 100);
        assert.equal(walletAfterFail.withdrawableBalance, 500);

        // Successful checkout
        const created = await checkoutWithCart({
            items: [{ variantId: variantLocal._id, quantity: 2 }],
            deliveryAddress,
            idempotencyKey: 'checkout-ok-1',
        });
        assert.equal(created.createdOrders.length, 1);
        const groupId = created.createdOrderGroup._id;

        // Idempotency replay returns same group
        const replay = await orderService.createOrder({
            userId: customerUser._id,
            ownerId: customerUser._id,
            cartRevision: created.createdOrderGroup ? (await Cart.findOne({ userId: customerUser._id }).lean()).revision - 1 : 1,
            items: [{ variantId: variantLocal._id, quantity: 2 }],
            deliveryAddress,
            deliveryPhone: '0591000002',
            paymentMethod: PAYMENT_METHODS.WALLET,
            idempotencyKey: 'checkout-ok-1',
        });
        assert.equal(String(replay.createdOrderGroup._id), String(groupId));

        // Notification created in same transaction
        const notif = await Notification.findOne({ recipientId: seller1._id }).lean();
        assert.ok(notif);

        // Full OrderGroup cancellation while pending
        await orderService.cancelOrder({ orderGroupId: groupId, user: customerUser });
        const walletAfterCancel = await Wallet.findOne({ userId: customerUser._id }).lean();
        assert.equal(walletAfterCancel.storeCreditBalance, 100);
        assert.equal(walletAfterCancel.withdrawableBalance, 500);
        const variantAfterCancel = await Variant.findById(variantLocal._id).lean();
        assert.equal(variantAfterCancel.stock, 10);
    });

    it('2. Local order: Atomic create+assign, duplicate prevention, IN_DELIVERY cancel before/after pickup, fail+retry, complete+payout', async () => {
        const deliveryAddress = { region: 'central', city: 'deir_albalah', detailedAddress: 'شارع 2', coordinates: { lat: 31.418, lng: 34.351 } };
        const created = await checkoutWithCart({
            items: [{ variantId: variantLocal._id, quantity: 1 }],
            deliveryAddress,
            idempotencyKey: 'checkout-local-2',
        });
        const order = created.createdOrders[0];

        // Board shows order in readyOrders
        const board1 = await deliveryBoardService.getDeliveryBoard({ actor: adminUser });
        assert.ok(board1.readyOrders.some((o) => o.orderId === order._id.toString()));

        // Atomic create WITH driverId
        const taskRes = await deliveryTaskService.createDeliveryTask({
            orderIds: [order._id],
            driverId: driver1._id,
            authenticatedUser: adminUser,
        });
        const task = taskRes.deliveryTask;
        assert.equal(task.status, DELIVERY_TASK_STATUS.ASSIGNED);
        assert.equal(String(task.driverId), String(driver1._id));

        // Duplicate active task prevented by DB unique index / service check
        await assert.rejects(
            () => deliveryTaskService.createDeliveryTask({ orderIds: [order._id], authenticatedUser: adminUser }),
            (err) => err.statusCode === 409
        );

        // Reassign driver before start
        const reassigned = await deliveryTaskService.assignDeliveryTask({
            taskId: task._id,
            driverId: driver2._id,
            actor: adminUser,
        });
        assert.equal(String(reassigned.driverId), String(driver2._id));

        // Cancel task before start -> order returns to READY
        await deliveryTaskService.cancelDeliveryTask({ taskId: task._id, actor: adminUser });
        const boardAfterCancel = await deliveryBoardService.getDeliveryBoard({ actor: adminUser });
        assert.ok(boardAfterCancel.readyOrders.some((o) => o.orderId === order._id.toString()));

        // Create WITHOUT driverId -> pending, then assign, then start
        const pendingRes = await deliveryTaskService.createDeliveryTask({ orderIds: [order._id], authenticatedUser: adminUser });
        assert.equal(pendingRes.deliveryTask.status, DELIVERY_TASK_STATUS.PENDING);
        await deliveryTaskService.assignDeliveryTask({ taskId: pendingRes.deliveryTask._id, driverId: driver1._id, actor: adminUser });
        await deliveryTaskService.startDeliveryTask({ taskId: pendingRes.deliveryTask._id, actor: driver1 });

        // Reassign after start fails with 409
        await assert.rejects(
            () => deliveryTaskService.assignDeliveryTask({ taskId: pendingRes.deliveryTask._id, driverId: driver2._id, actor: adminUser }),
            (err) => err.statusCode === 409
        );

        // Confirm pickup -> then item cancel is blocked with 409
        await deliveryTaskService.confirmOrderPickup({ taskId: pendingRes.deliveryTask._id, orderId: order._id, actor: driver1 });
        await assert.rejects(
            () => orderService.cancelOrderItem({ orderId: order._id, variantId: variantLocal._id, storeId: storeLocal._id, actorId: seller1._id, cancellationReason: 'late' }),
            (err) => err.statusCode === 409
        );

        // Complete as FAILED with failureReason -> appears in failedTasks
        const failedTask = await deliveryTaskService.completeDeliveryTask({
            taskId: pendingRes.deliveryTask._id,
            orderGroupId: order.orderGroupId,
            items: [{ orderId: order._id, outcome: 'failed', failureReason: 'customer_no_answer', failureNote: 'No reply' }],
            actor: driver1,
        });
        assert.equal(failedTask.status, DELIVERY_TASK_STATUS.FAILED);
        assert.equal(failedTask.items[0].failureReason, 'customer_no_answer');

        const boardFailed = await deliveryBoardService.getDeliveryBoard({ actor: adminUser });
        assert.equal(boardFailed.attentionCounts.failed, 1);

        // Retry failed task -> creates new pending task
        const retryRes = await deliveryTaskService.retryFailedDeliveryTask({ taskId: failedTask._id, actor: adminUser });
        assert.equal(retryRes.deliveryTask.status, DELIVERY_TASK_STATUS.PENDING);

        // Assign, start, pickup, and SUCCEED
        await deliveryTaskService.assignDeliveryTask({ taskId: retryRes.deliveryTask._id, driverId: driver1._id, actor: adminUser });
        await deliveryTaskService.startDeliveryTask({ taskId: retryRes.deliveryTask._id, actor: driver1 });
        await deliveryTaskService.confirmOrderPickup({ taskId: retryRes.deliveryTask._id, orderId: order._id, actor: driver1 });
        const completed = await deliveryTaskService.completeDeliveryTask({
            taskId: retryRes.deliveryTask._id,
            orderGroupId: order.orderGroupId,
            items: [{ orderId: order._id, outcome: 'succeeded' }],
            actor: driver1,
        });
        assert.equal(completed.status, DELIVERY_TASK_STATUS.COMPLETED);

        // Driver balance & payout
        const balBefore = await deliveryService.getDriverBalance(driver1._id);
        assert.ok(balBefore.balance > 0);
        await deliveryService.createDeliveryDriverPayout({
            driverId: driver1._id,
            amount: balBefore.balance,
            adminId: adminUser._id,
            idempotencyKey: 'payout-driver1-full',
        });
        const balAfter = await deliveryService.getDriverBalance(driver1._id);
        assert.equal(balAfter.balance, 0);
    });

    it('3. External multi-store WAIT_ALL rule, HUB_TRANSFER, and Board blocking', async () => {
        const deliveryAddress = { region: 'central', city: 'deir_albalah', detailedAddress: 'شارع 3', coordinates: { lat: 31.418, lng: 34.351 } };
        const created = await checkoutWithCart({
            items: [
                { variantId: variantExt1._id, quantity: 1 }, // Gaza store -> needs COLLECTING -> HUB_TRANSFER -> FINAL_DELIVERY
                { variantId: variantExt2._id, quantity: 1 }, // Central store -> starts READY at FINAL_DELIVERY (or COLLECTING_FINAL)
            ],
            deliveryAddress,
            idempotencyKey: 'checkout-waitall-3',
        });
        const gazaOrder = created.createdOrders.find((o) => String(o.storeId) === String(storeExt1._id));
        const centralOrder = created.createdOrders.find((o) => String(o.storeId) === String(storeExt2._id));
        assert.ok(gazaOrder && centralOrder);

        // Central order's FINAL_DELIVERY cannot be selected yet while Gaza order hasn't arrived at Central Hub
        const board1 = await deliveryBoardService.getDeliveryBoard({ actor: adminUser });
        const centralBoardEntry = board1.readyOrders.find((o) => o.orderId === centralOrder._id.toString());
        if (centralBoardEntry && centralBoardEntry.legType === 'FINAL_DELIVERY') {
            assert.equal(centralBoardEntry.canSelect, false);
            assert.ok(centralBoardEntry.blockedReason);
            await assert.rejects(
                () => deliveryTaskService.createDeliveryTask({ orderIds: [centralOrder._id], authenticatedUser: adminUser }),
                (err) => err.statusCode === 409
            );
        }

        // Complete Gaza COLLECTING
        const colRes = await deliveryTaskService.createDeliveryTask({ orderIds: [gazaOrder._id], driverId: driver1._id, authenticatedUser: adminUser });
        await deliveryTaskService.startDeliveryTask({ taskId: colRes.deliveryTask._id, actor: driver1 });
        const adminColTask = await deliveryTaskService.getDeliveryTask({ taskId: colRes.deliveryTask._id, actor: adminUser });
        assert.ok(adminColTask.verificationCode);
        await deliveryTaskService.completeDeliveryTask({
            taskId: colRes.deliveryTask._id,
            verificationCode: adminColTask.verificationCode,
            actor: driver1,
        });

        // Start Gaza HUB_TRANSFER -> verify wayToHub.inTransit on Board
        const hubRes = await deliveryTaskService.createDeliveryTask({ orderIds: [gazaOrder._id], driverId: driver2._id, authenticatedUser: adminUser });
        await deliveryTaskService.startDeliveryTask({ taskId: hubRes.deliveryTask._id, actor: driver2 });
        const boardInTransit = await deliveryBoardService.getDeliveryBoard({ actor: adminUser });
        assert.ok(boardInTransit.wayToHub.inTransit.some((t) => t.taskId === hubRes.deliveryTask._id.toString()));

        // Complete Gaza HUB_TRANSFER -> now WAIT_ALL is satisfied!
        const adminHubTask = await deliveryTaskService.getDeliveryTask({ taskId: hubRes.deliveryTask._id, actor: adminUser });
        await deliveryTaskService.completeDeliveryTask({
            taskId: hubRes.deliveryTask._id,
            verificationCode: adminHubTask.verificationCode,
            actor: driver2,
        });

        // If centralOrder was COLLECTING, complete its collecting too if needed
        const refreshedCentral = await Order.findById(centralOrder._id).lean();
        const centralReadyLeg = refreshedCentral.deliveryPlan.legs.find((l) => l.status === 'READY');
        if (centralReadyLeg && centralReadyLeg.type === 'COLLECTING') {
            const c2 = await deliveryTaskService.createDeliveryTask({ orderIds: [centralOrder._id], driverId: driver1._id, authenticatedUser: adminUser });
            await deliveryTaskService.startDeliveryTask({ taskId: c2.deliveryTask._id, actor: driver1 });
            const adminC2 = await deliveryTaskService.getDeliveryTask({ taskId: c2.deliveryTask._id, actor: adminUser });
            await deliveryTaskService.completeDeliveryTask({ taskId: c2.deliveryTask._id, verificationCode: adminC2.verificationCode, actor: driver1 });
        }

        // Now BOTH orders are FINAL_DELIVERY READY and WAIT_ALL is satisfied on the Board!
        const boardReadyFinal = await deliveryBoardService.getDeliveryBoard({ actor: adminUser });
        const gazaFinalEntry = boardReadyFinal.readyOrders.find((o) => o.orderId === gazaOrder._id.toString());
        const centralFinalEntry = boardReadyFinal.readyOrders.find((o) => o.orderId === centralOrder._id.toString());
        assert.equal(gazaFinalEntry.legType, 'FINAL_DELIVERY');
        assert.equal(gazaFinalEntry.canSelect, true);
        assert.equal(centralFinalEntry.legType, 'FINAL_DELIVERY');
        assert.equal(centralFinalEntry.canSelect, true);
    });
});
