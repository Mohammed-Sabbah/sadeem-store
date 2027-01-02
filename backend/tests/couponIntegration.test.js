const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');

test('isolated coupon checkout, settlements, authorizations and races', {
    skip: process.env.TEST_COUPONS !== '1', timeout: 120000,
}, async t => {
    Object.assign(process.env, { JWT_SECRET: randomUUID(), ORDER_ADMIN_PHONE: ' 0561234567 ', MIN_FEE: '5', STORE_FEE: '0',
        PLATFORM_COMMISSION_RATE: '7', RESTAURANT_COMMISSION_RATE: '10', MONGOMS_RUNTIME_DOWNLOAD: 'false', NODE_ENV: 'test' });
    const mongoose = require('mongoose');
    const provider = require('../services/jawwalPayProvider.service');
    const payments = new Map();
    t.mock.method(provider, 'createPayment', async ({ amount, externalReference }) => {
        const payment = { amount, external_reference: externalReference, payment_reference: randomUUID(),
            status: 'otp_sent', currency: 'ILS', provider_transaction_id: randomUUID(), payment_provider_reference: randomUUID() };
        payments.set(payment.payment_reference, payment);
        return payment;
    });
    t.mock.method(provider, 'confirmPayment', async (ref, otp) => Object.assign(payments.get(ref), { status: otp === '123456' ? 'paid' : 'otp_rejected' }));
    t.mock.method(provider, 'getPayment', async ref => payments.get(ref));
    t.mock.method(provider, 'cancelPayment', async ref => Object.assign(payments.get(ref), { status: 'cancelled' }));
    const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
    const rs = await MongoMemoryReplSet.create({ replSet: { count: 1, ip: '127.0.0.1' } });
    t.after(async () => { await mongoose.disconnect(); await rs.stop(); });
    const { withMongoTransaction } = require('../config/db');
    const { issueAccessToken } = require('../utils/token');
    const Refresh = require('../models/refreshToken.model');
    const order = require('../services/order.service');
    const jawwal = require('../services/jawwalPayPayment.service');
    const coupons = require('../services/coupon.service');
    const creators = require('../services/influencer.service');
    const { syncOrderGroupStatus } = require('../services/deliveryTask.orderProgression.service');
    const Usage = require('../models/CouponUsage.model');
    const Group = require('../models/OrderGroup.model');
    const Order = require('../models/order.model');
    const OrderSms = require('../models/OrderSms.model');
    const Tx = require('../models/Transaction.model');
    const Wallet = require('../models/Wallet');
    const Cart = require('../models/Cart');
    const User = require('../models/User');
    const Store = require('../models/Store');
    const Jawwal = require('../models/JawwalPayment.model');
    const app = require('express')();
    app.use(require('express').json(), require('cookie-parser')());
    app.use('/api/admin', require('../routes/admin.route'));
    app.use('/api/users', require('../routes/user.route'));
    app.use('/api/orders', require('../routes/order.route'));
    app.use('/api/delivery', require('../routes/delivery.route'));
    app.use('/api/transactions', require('../routes/transactions.route'));
    app.post('/api/deposits', require('../schemas/depositSchema').validateDepositRequest, (req, res) => res.sendStatus(201));
    app.use('/api/wallet', require('../routes/walletRoutes'));
    app.use((e, req, res, next) => res.status(e.code === 11000 ? 409 : e.statusCode || 500).json({ error: e.message }));
    await mongoose.connect(rs.getUri('coupon_test'));
    await Promise.all(Object.values(mongoose.models).map(m => m.init()));
    await t.test('occupied slots enforce single use and keep influencer protection', async () => {
        const indexes = await Usage.collection.indexes();
        assert.ok(indexes.some(i => i.unique && i.partialFilterExpression?.singleUse === true));
        assert.ok(indexes.some(i => i.unique && i.partialFilterExpression?.type === 'influencer'));
    });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    const api = async (user, path, method = 'GET', data, status = 200, key = randomUUID()) => {
        const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
            method, headers: { cookie: 'accessToken=' + user.token, 'Content-Type': 'application/json', 'Idempotency-Key': key },
            body: JSON.stringify(data),
        });
        const result = await res.json();
        assert.equal(res.status, status, JSON.stringify(result));
        return result;
    };
    let phone = 590000000;
    const newUser = async (role = 'user') => {
        const u = await User.create({ name: 'Test user', phoneNumber: '0' + phone++, password: 'test-password', role, isPhoneVerified: true });
        const familyId = randomUUID();
        await Refresh.create({ userId: u._id, familyId, tokenHash: randomUUID(), jti: randomUUID(), expiresAt: new Date(Date.now() + 300000) });
        u.token = issueAccessToken(u, familyId);
        await Wallet.create({ userId: u._id, withdrawableBalance: 500 });
        return u;
    };
    const admin = await newUser('admin');
    const creator = await newUser();
    const other = await newUser();
    const buyer = await newUser();
    for (const u of [creator, other]) await api(admin, 'admin/influencers', 'POST', { userId: u._id }, 201);
    const general = { code: ' SAVE ', discountPercentage: 10, type: 'general', isActive: true };
    const promo = { ...general, type: 'influencer', code: 'AHMAD', fixedRewardAmount: 1, influencerId: creator._id };
    const make = async fields => (await api(admin, 'admin/coupons', 'POST', fields, 201)).coupon;
    await make(general);
    await make({ ...general, code: 'OTHER' });
    await make({ ...general, code: 'EXPIRED', expiresAt: '2020-01-01' });
    const coupon = await make(promo);
    await make({ ...promo, code: 'SECOND', influencerId: other._id });
    const address = { region: 'central', city: 'nuseirat', detailedAddress: 'test street', coordinates: { lat: 31.45, lng: 34.39 } };
    await require('../models/Region').create({ id: 'central', cities: [{ id: 'nuseirat' }] });
    const categoryId = new mongoose.Types.ObjectId();
    await require('../models/Category').collection.insertOne({ _id: categoryId, isActive: true });
    const items = [];
    const shops = [];
    const active = { status: 'active', isDeleted: false, approveStatus: 'approved' };
    for (const price of [60, 40]) {
        const seller = await newUser('seller');
        const { insertedId: storeId } = await Store.collection.insertOne({ ...active, ownerId: seller._id, storeType: 'general',
            name: 'Shop ' + price, address, balance: { pending: 0, available: 0 } });
        const { insertedId: productId } = await require('../models/Product').collection.insertOne({ ...active, storeId, categoryId, title: price === 60 ? 'حقيبة' : 'قلم' });
        const { insertedId: variantId } = await require('../models/Variant').collection.insertOne({
            ...active, productId, price, compareAtPrice: 90, stock: 100, reservedStock: 0 });
        items.push({ variantId, quantity: 1 });
        shops.push({ seller, storeId });
    }
    const checkout = async (user, couponCode, paymentMethod = 'wallet', basket = items) => {
        const cart = await Cart.findOneAndUpdate({ userId: user._id }, { $set: { items: basket }, $inc: { revision: 1 } },
            { upsert: true, new: true });
        const quote = { items: basket, deliveryAddress: address, couponCode };
        const totals = await order.calculateOrderTotal({ ...quote, userId: user._id });
        return { ...quote, userId: user._id, ownerId: user._id, cartRevision: cart.revision, paymentMethod,
            expectedSubtotal: totals.subtotal, expectedTotalAmount: couponCode ? totals.totalAmount : undefined,
            deliveryPhone: '0591234567', idempotencyKey: randomUUID() };
    };
    const deliver = (groupId, orders) => withMongoTransaction(async session => {
        await Order.updateMany({ _id: { $in: orders.map(o => o._id) } }, { $set: { status: 'delivered' } }, { session });
        await syncOrderGroupStatus(groupId, session);
    });
    const cancel = (user, group) => order.cancelOrder({ user, orderGroupId: group._id, idempotencyKey: randomUUID() });
    const oneWinner = async promises => {
        const results = await Promise.allSettled(promises);
        assert.equal(results.filter(r => r.status === 'fulfilled').length, 1, results.map(r => r.reason?.stack).join('\n'));
        return results.find(r => r.status === 'fulfilled').value;
    };

    await t.test('order SMS targets each seller and only the designated admin across concurrent workers', async t => {
        const { dispatchOne } = require('../services/orderSms.service');
        const sent = t.mock.method(require('../utils/sms'), 'sendSms', async () => ({ status: 'success' }));
        const customer = await newUser();
        const request = await checkout(customer);
        request.deliveryRecipientName = 'Different recipient';
        const { createdOrderGroup: group } = await order.createOrder(request);
        await order.createOrder(request);
        const jobs = await OrderSms.find({ orderGroupId: group._id });
        assert.equal(jobs.length, 3);
        assert.deepEqual(jobs.filter(job => job.role === 'admin').map(job => job.recipientId), [undefined]);
        // Simulate a pending job queued before the single-recipient rule.
        await OrderSms.create({ orderGroupId: group._id, recipientId: admin._id, role: 'admin', message: 'legacy' });
        assert.equal(sent.mock.callCount(), 0);
        for (const job of jobs.filter(job => job.role === 'seller')) {
            const store = await Store.findOne({ _id: job.storeId, ownerId: job.recipientId });
            const title = store.name === 'Shop 60' ? 'حقيبة' : 'قلم';
            assert.equal(job.message, 'طلب جديد من سديم:\n1 × ' + title + '\n⚡ نوع الطلب: فوري');
        }
        while (await dispatchOne()) {
            await Promise.all([dispatchOne(), dispatchOne()]);
        }
        assert.equal(sent.mock.callCount(), 3);
        const calls = sent.mock.calls.filter(call => call.arguments[1] === '0561234567');
        assert.equal(calls.length, 1);
        assert.equal(calls[0].arguments[0], 'طلب فوري من Shop 60 1 × حقيبة، Shop 40 1 × قلم للزبون Test user');
        for (const job of jobs.filter(job => job.role === 'seller')) {
            const seller = await User.findById(job.recipientId);
            assert.equal(sent.mock.calls.find(call => call.arguments[1] === seller.phoneNumber).arguments[0], job.message);
        }
        assert.ok(await OrderSms.exists({ recipientId: admin._id, status: 'skipped' }));
        assert.equal(await OrderSms.countDocuments({ status: 'accepted', message: { $exists: false } }), 3);
        await cancel(customer, group);
        assert.equal(await dispatchOne(), false);
    });

    await t.test('restaurant SMS keeps every line, rolls back with checkout and isolates uncertain sends', async t => {
        const { queueOrderSms, dispatchOne } = require('../services/orderSms.service');
        const seller = await newUser('seller');
        const restaurant = {
            storeId: new mongoose.Types.ObjectId(), ownerId: seller._id, storeName: 'مطعم سديم',
            items: ['فرشوحة شاورما', 'بطاطا', 'عصير\nبرتقال', 'سلطة', 'مياه']
                .map((productTitle, i) => ({ quantity: i + 1, productTitle })),
        };
        await Store.collection.insertOne({ ...active, _id: restaurant.storeId, ownerId: seller._id,
            name: restaurant.storeName, storeType: 'restaurant', address });
        const group = { _id: new mongoose.Types.ObjectId(), userId: buyer._id };
        const enqueue = session => queueOrderSms(group, [restaurant], session);
        await assert.rejects(withMongoTransaction(async session => {
            await enqueue(session);
            throw new Error('rollback');
        }), /rollback/);
        assert.equal(await OrderSms.countDocuments({ orderGroupId: group._id }), 0);
        await withMongoTransaction(enqueue);
        const sent = t.mock.method(require('../utils/sms'), 'sendSms', async (text, phone) => {
            if (phone === seller.phoneNumber) throw new Error('timeout');
            return { status: 'success', messageId: 'receipt' };
        });
        await dispatchOne();
        await dispatchOne();
        assert.equal(await dispatchOne(), false);
        assert.equal(sent.mock.callCount(), 2);
        const adminCall = sent.mock.calls.find(call => call.arguments[1] === '0561234567');
        const sellerCall = sent.mock.calls.find(call => call.arguments[1] === seller.phoneNumber);
        const lines = '1 × فرشوحة شاورما\n2 × بطاطا\n3 × عصير برتقال\n4 × سلطة\n5 × مياه\n⚡ نوع الطلب: فوري';
        assert.equal(sellerCall.arguments[0], 'طلب جديد من سديم:\n' + lines);
        assert.equal(adminCall.arguments[0], 'طلب فوري من مطعم سديم للزبون Test user 1 × فرشوحة شاورما 2 × بطاطا…');
        assert.ok(await OrderSms.exists({ orderGroupId: group._id, role: 'seller', status: 'unknown' }));
        assert.ok(await OrderSms.exists({ orderGroupId: group._id, role: 'admin', providerMessageId: 'receipt' }));
    });

    await t.test('admin guards, identity, no stacking, quote is read only', async () => {
        await api(buyer, 'admin/coupons', 'GET', undefined, 403);
        await api(buyer, 'users/me/influencer', 'GET', undefined, 403);
        await api(buyer, 'users/profile', 'PATCH', { influencerProfile: { isActive: true } }, 400);
        await api(admin, 'admin/coupons', 'POST', { ...general, code: 'save' }, 409);
        await api(admin, 'admin/coupons', 'POST', { ...promo, code: 'DUP' }, 409);
        const quote = { items, deliveryAddress: address, couponCode: ' ahmad ' };
        const { totals } = await api(buyer, 'orders/calculate-total', 'POST', quote);
        assert.equal(totals.totalAmount, 95);
        assert.equal(totals.fixedRewardAmount, undefined);
        await api(creator, 'orders/calculate-total', 'POST', quote, 403);
        await api(buyer, 'orders/calculate-total', 'POST', { ...quote, couponCode: ['A','B'] }, 400);
        await api(buyer, 'orders/calculate-total', 'POST', { ...quote, couponCode: 'EXPIRED' }, 409);
        await api(buyer, 'orders/calculate-total', 'POST', { ...quote, discountPercentage: 100 }, 400);
        await api(buyer, 'deposits', 'POST', { amount: 10, transferProvider: require('../constants/enums').TRANSFER_PROVIDER_VALUES[0],
            proofImage: 'https://example.com/proof.png', couponCode: 'SAVE' }, 400);
        const cap = await make({ ...general, code: 'CAP', minimumOrderAmount: 90, maximumDiscountAmount: 3.55 });
        assert.equal((await api(buyer, 'orders/calculate-total', 'POST', { ...quote, couponCode: 'cap' })).totals.totalAmount, 101.45);
        await api(buyer, 'orders/calculate-total', 'POST', { ...quote, couponCode: 'CAP', items: [items[0]] }, 409);
        await api(admin, 'admin/coupons/' + cap._id, 'PATCH', { code: 'NEW' }, 400);
        await api(admin, 'admin/coupons/' + cap._id, 'PATCH', { isActive: false, minimumOrderAmount: null });
        await api(buyer, 'orders/calculate-total', 'POST', { ...quote, couponCode: 'CAP' }, 409);
        assert.equal((await api(admin, 'admin/coupons?type=general&active=false')).total, 1);
        assert.equal((await api(admin, 'admin/influencers')).total, 2);
        assert.equal(await Usage.countDocuments(), 0);
    });

    await t.test('wallet rollback, general reuse, partial refund and full cancellation', async () => {
        const Variant = require('../models/Variant');
        const stock = () => Promise.all(items.map(async item => (await Variant.findById(item.variantId)).stock));
        const initialStock = await stock();
        const data = await checkout(buyer, 'save');
        await assert.rejects(order.createOrder({ ...data, expectedTotalAmount: 99 }));
        await Wallet.updateOne({ userId: buyer._id }, { withdrawableBalance: 0 });
        await assert.rejects(order.createOrder(data));
        assert.equal(await Usage.countDocuments({ userId: buyer._id }), 0);
        await Wallet.updateOne({ userId: buyer._id }, { withdrawableBalance: 455, storeCreditBalance: 45 });
        const { createdOrderGroup: group, createdOrders: children } = await order.createOrder(data);
        assert.equal(group.totalAmount, 95);
        assert.equal(children.length, 2);
        assert.equal((await Tx.findOne({ userId: buyer._id, type: 'purchase' })).amount, 95);
        assert.deepEqual(await stock(), initialStock.map(n => n - 1));
        const child = children.find(o => o.subtotal === 40);
        assert.equal((await Store.findById(child.storeId)).balance.pending, 37.2);
        await order.cancelOrderItem({ orderId: child._id, variantId: String(items[1].variantId), storeId: child.storeId, actorId: admin._id });
        assert.equal((await Group.findById(group._id)).totalAmount, 59);
        assert.deepEqual(await stock(), [initialStock[0] - 1, initialStock[1]]);
        assert.equal((await Tx.findOne({ userId: buyer._id, type: 'refund' })).amount, 36);
        await cancel(buyer, group);
        assert.equal((await Wallet.findOne({ userId: buyer._id })).totalBalance, 500);
        assert.deepEqual(await stock(), initialStock);
        assert.equal((await Usage.findOne({ orderGroupId: group._id })).status, 'released');
        const retry = await order.createOrder(await checkout(buyer, 'SAVE'));
        await deliver(retry.createdOrderGroup._id, retry.createdOrders);
        await assert.rejects(checkout(buyer, 'save'));
        await checkout(buyer, 'OTHER');
        assert.equal(await Tx.countDocuments({ type: 'influencer_reward' }), 0);
    });

    await t.test('order API replay, ordinary checkout and equal driver and store bases', async () => {
        const { calculateTaskDriverEarnings } = require('../services/deliveryTask.earnings.service');
        const u = await newUser();
        for (const code of [undefined, 'SAVE']) {
            const { userId, idempotencyKey, ...data } = await checkout(u, code);
            assert.equal(String(userId), String(u._id));
            const request = () => api(u, 'orders', 'POST', data, 201, idempotencyKey);
            const { order: { createdOrderGroup: group, createdOrders: children } } = await request();
            assert.equal((await request()).order.createdOrderGroup._id, group._id);
            assert.equal(group.totalAmount, code ? 95 : 105);
            assert.equal(group.orderTiming, 'immediate');
            assert.equal(group.scheduledAt, null);
            assert.equal(group.originalPaidAmount, code ? 95 : undefined);
            assert.equal(children.reduce((sum, o) => sum + o.financialSnapshot.storeNetEarnings, 0), 93);
            const earnings = await calculateTaskDriverEarnings({ successfulItems: children.map(order => ({
                order, orderId: order._id, legId: order.deliveryPlan.legs[0]._id,
            })) });
            assert.equal([...earnings.values()].reduce((sum, n) => sum + n, 0), 3.5);
            await cancel(u, group);
        }
    });

    await t.test('partial indexes enforce independent slots under concurrent inserts', async () => {
        const userId = new mongoose.Types.ObjectId();
        const all = await require('../models/Coupon.model').find().lean();
        const attempt = c => withMongoTransaction(session => coupons.reserve({ userId, couponId: c._id, type: c.type,
            influencerId: c.influencerId, snapshot: { code: c.code, discountPercentage: 10, originalSubtotal: 100,
                originalDeliveryFee: 5, originalDiscountAmount: 10, originalTotalAmount: 95 } },
            { orderGroupId: new mongoose.Types.ObjectId() }, session));
        const codes = all.filter(c => c.type === 'influencer');
        await oneWinner(codes.map(attempt));
        const c = all.find(row => row.type === 'general');
        await oneWinner([attempt(c), attempt(c)]);
    });

    await t.test('concurrent checkouts reserve one payment per customer slot and cancellation frees it', async () => {
        for (const codes of [['AHMAD', 'SECOND'], ['SAVE', 'SAVE']]) {
            const u = await newUser();
            const data = await checkout(u, codes[0], 'jawwalpay');
            const winner = await oneWinner(codes.map(couponCode => order.createOrder({
                ...data, couponCode, idempotencyKey: randomUUID(),
            })));
            assert.equal(await Usage.countDocuments({ userId: u._id }), 1);
            assert.equal(await Jawwal.countDocuments({ userId: u._id }), 1);
            await jawwal.cancelCheckoutPayment({ paymentId: winner.jawwalPayment._id, userId: u._id });
            assert.equal(await Usage.countDocuments({ userId: u._id, status: 'released' }), 1);
            await checkout(u, codes[1]);
        }
    });

    await t.test('Jawwal OTP retry, snapshot, repeated settlement, actual store credit refund', async () => {
        const before = await OrderSms.countDocuments();
        const u = await newUser();
        const { jawwalPayment: pay } = await order.createOrder(await checkout(u, 'AHMAD', 'jawwalpay'));
        assert.equal(pay.amount, 95);
        const confirm = otp => jawwal.confirmCheckoutPayment({ paymentId: pay._id, userId: u._id, otp });
        await confirm('000000');
        assert.equal(await OrderSms.countDocuments(), before);
        await assert.rejects(checkout(u, 'SECOND'));
        await coupons.saveCoupon(coupon._id, { isActive: false, fixedRewardAmount: 3, discountPercentage: 25 }, admin._id);
        const paid = await confirm('123456');
        assert.equal(paid.status, 'paid');
        const group = await Group.findById(paid.orderGroupId);
        assert.equal(group.totalAmount, 95);
        await confirm('123456');
        await jawwal.queryCheckoutPayment({ paymentId: pay._id, userId: u._id });
        assert.equal(await OrderSms.countDocuments({ orderGroupId: group._id }), 3);
        assert.equal(await Usage.countDocuments({ jawwalPaymentId: pay._id }), 1);
        assert.equal((await Usage.findOne({ orderGroupId: group._id })).snapshot.fixedRewardAmount, 1);
        await cancel(u, group);
        assert.equal((await Wallet.findOne({ userId: u._id })).storeCreditBalance, 95);
        await checkout(u, 'SECOND');
        await assert.rejects(checkout(u, 'AHMAD'));
        await coupons.saveCoupon(coupon._id, { isActive: true, fixedRewardAmount: 1, discountPercentage: 10 }, admin._id);
    });

    await t.test('unknown keeps reservation, terminal release, late capture refunded once', async () => {
        const u = await newUser();
        const { jawwalPayment: pay } = await order.createOrder(await checkout(u, 'SECOND', 'jawwalpay'));
        const filter = { jawwalPaymentId: pay._id };
        const providerState = payments.get(pay.paymentReference);
        providerState.status = 'unknown';
        await Jawwal.updateOne({ _id: pay._id }, { reservationExpiresAt: new Date(0) });
        await jawwal.releaseExpiredJawwalReservations();
        assert.equal((await Usage.findOne(filter)).status, 'reserved');
        providerState.status = 'failed';
        await jawwal.reconcileUnknownPayments();
        assert.equal((await Usage.findOne(filter)).status, 'released');
        await order.createOrder(await checkout(u, 'AHMAD'));
        providerState.status = 'paid';
        const late = await jawwal.queryCheckoutPayment({ paymentId: pay._id, userId: u._id });
        assert.equal(late.failureCode, 'settlement_unfulfillable');
        await jawwal.queryCheckoutPayment({ paymentId: pay._id, userId: u._id });
        await jawwal.recoverPaidPendingPayments();
        await jawwal.recoverPaidPendingPayments();
        assert.equal(await Group.countDocuments({ userId: u._id }), 1);
        assert.equal((await Wallet.findOne({ userId: u._id })).storeCreditBalance, 95);
    });

    await t.test('multi-store delivery, immutable reward, suspended owner, isolation and concurrent partial payouts', async () => {
        const { createdOrderGroup: group, createdOrders } = await order.createOrder(await checkout(buyer, 'AHMAD'));
        const filter = { type: 'influencer_reward', referenceId: String(group._id) };
        await deliver(group._id, [createdOrders[0]]);
        assert.equal(await Tx.countDocuments(filter), 0);
        await coupons.saveCoupon(coupon._id, { fixedRewardAmount: 9 }, admin._id);
        await creators.setProfile(creator._id, false, admin._id);
        await assert.rejects(checkout(other, 'AHMAD'));
        await Promise.all([deliver(group._id, [createdOrders[1]]), deliver(group._id, [createdOrders[1]])]);
        await deliver(group._id, []);
        assert.equal(await Tx.countDocuments(filter), 1);
        const reward = await Tx.findOne(filter);
        assert.equal(reward.amount, 1);
        await assert.rejects(checkout(buyer, 'SECOND'));
        await checkout(buyer, 'OTHER');
        const view = await api(creator, 'users/me/influencer?influencerId=' + other._id);
        assert.equal(view.influencer.availableBalance, 1);
        assert.equal(view.usages.some(u => u.userId || u.orderGroupId || u.deliveryPhone), false);
        const payout = { id: creator._id, actorId: admin._id, paidAt: new Date(), amount: 0.75 };
        await oneWinner(['payout-1','payout-2'].map(payoutReference => creators.recordPayout({
            ...payout, payoutReference, idempotencyKey: randomUUID(),
        })));
        const ref = (await Tx.findOne({ type: 'influencer_payout' })).payoutReference;
        await assert.rejects(creators.recordPayout({ ...payout, amount: 0.1, payoutReference: ref, idempotencyKey: randomUUID() }));
        const summary = await api(creator, 'users/me/influencer');
        assert.equal(summary.influencer.availableBalance, 0.25);
        assert.equal(summary.payoutCount, 1);
        assert.equal((await api(creator, 'wallet/user/transactions')).total, 0);
        assert.equal((await api(creator, 'transactions/user?type=influencer_reward')).total, 0);
        await api(creator, 'transactions/' + reward._id, 'GET', undefined, 404);
        assert.equal((await Wallet.findOne({ userId: creator._id })).totalBalance, 500);
        assert.equal((await coupons.campaignCosts([group])).campaignCost, 11);
        const path = 'admin/influencers/' + creator._id + '/payouts';
        const body = { paidAt: new Date().toISOString(), amount: 0.2, payoutReference: 'RECEIPT-123', notes: 'Test' };
        const key = randomUUID();
        await api(creator, path, 'POST', body, 403);
        const tx = await api(admin, path, 'POST', body, 201, key);
        assert.equal((await api(admin, path, 'POST', body, 201, key)).payoutId, tx.payoutId);
        await api(admin, path, 'POST', { ...body, payoutReference: 'another' }, 409);
        assert.equal((await api(admin, 'admin/influencers/' + creator._id)).influencer.availableBalance, 0.05);
        assert.equal((await api(admin, 'admin/coupons/' + coupon._id + '/usages')).usages.some(row => row.rewardApproved), true);
    });

    await t.test('different paid totals, partial cancellation with delivered sibling, correct net reporting', async () => {
        const expected = [59, 41];
        for (const [i, method] of ['wallet', 'jawwalpay'].entries()) {
            const u = await newUser();
            const result = await order.createOrder(await checkout(u, 'SECOND', method, i ? [items[1]] : items));
            const groupId = i ? (await jawwal.confirmCheckoutPayment({ paymentId: result.jawwalPayment._id,
                userId: u._id, otp: '123456' })).orderGroupId : result.createdOrderGroup._id;
            const children = await Order.find({ orderGroupId: groupId });
            const child = children.find(o => o.subtotal === 40);
            await deliver(groupId, i ? children : children.filter(o => o.subtotal === 60));
            if (!i) await order.cancelOrderItem({ orderId: child._id, variantId: String(items[1].variantId),
                storeId: child.storeId, actorId: admin._id });
            const group = await Group.findById(groupId);
            assert.equal(group.totalAmount, expected[i]);
            assert.equal(group.status, 'delivered');
            assert.equal((await Tx.findOne({ type: 'influencer_reward', referenceId: String(groupId) })).amount, 1);
            assert.equal((await coupons.campaignCosts([group])).campaignCost, i ? 5 : 7);
        }
        const adminOrders = await order.listOrders({ actor: admin });
        const overview = await require('../services/adminOverview.service').buildAdminOverview();
        for (const report of [adminOrders.summary, overview.metrics]) {
            assert.equal(report.couponDiscounts, 30);
            assert.equal(report.influencerRewards, 3);
            assert.equal(report.campaignCost, 33);
            assert.equal(report.netPlatformProfit, Number((report.realizedPlatformCommission + report.deliveredDeliveryCommission
                - (report.deliveredJawwalCommission ?? report.deliveredJawwalPayCommission) - 33).toFixed(2)));
        }
    });

    await t.test('restaurant scheduling through checkout, payment, alerts and dispatch', async t => {
        const tasks = require('../services/deliveryTask.service');
        const Task = require('../models/delivery.model');
        const Notification = require('../models/Notification.model');
        const Variant = require('../models/Variant');
        const seller = await newUser('seller');
        const u = await newUser();
        const now = Date.now();
        t.mock.timers.enable({ apis: ['Date'], now });
        const minutes = require('../utils/storeHours').getCurrentLocalMinutes();
        const hhmm = n => new Date(((minutes + n) % 1440) * 60000).toISOString().slice(11, 16);
        await make({ ...general, code: 'DINNER', storeScope: 'restaurants' });
        const { insertedId: storeId } = await Store.collection.insertOne({
            ...active, ownerId: seller._id, storeType: 'restaurant', name: 'Kitchen', address,
            openingTime: hhmm(1380), closingTime: hhmm(120), balance: { pending: 0, available: 0 },
        });
        const { insertedId: productId } = await require('../models/Product').collection.insertOne({
            ...active, storeId, title: 'Meal',
        });
        const { insertedId: variantId } = await Variant.collection.insertOne({
            ...active, productId, price: 20, stock: 0, reservedStock: 0,
        });
        const basket = [{ variantId, quantity: 1 }];
        assert.equal((await order.calculateOrderTotal({ items: basket, userId: u._id, deliveryAddress: address,
            couponCode: 'DINNER' })).productsDiscount, 2);
        await make({ ...general, code: 'RETAIL', storeScope: 'stores' });
        await assert.rejects(order.calculateOrderTotal({ items: basket, userId: u._id, deliveryAddress: address,
            couponCode: 'RETAIL' }), /لا يشمل المطاعم/);
        assert.equal((await order.calculateOrderTotal({ items, userId: u._id, deliveryAddress: address,
            couponCode: 'RETAIL' })).productsDiscount, 10);

        const scheduled = (delay = 60000) => ({
            orderTiming: 'scheduled', scheduledAt: new Date(Date.now() + delay).toISOString(),
        });
        const place = async (timing, paymentMethod = 'wallet', code) => {
            const { userId, idempotencyKey, ...payload } = await checkout(u, code, paymentMethod, basket);
            const send = () => api(u, 'orders', 'POST', { ...payload, ...timing }, 201, idempotencyKey);
            const { order: result } = await send();
            if (result.createdOrderGroup) {
                assert.equal((await send()).order.createdOrderGroup._id, result.createdOrderGroup._id);
            }
            return result;
        };
        const balance = () => Wallet.findOne({ userId: u._id }).lean();
        const taskCount = id => Task.countDocuments({ 'items.orderId': id });
        const ready = async id => {
            const change = step => api(seller, 'orders/' + id + '/' + step, 'PATCH', {});
            assert.equal((await change('accept')).order.status, 'preparing');
            assert.equal((await change('ready')).order.status, 'ready');
        };
        const boardRow = async id => (await api(admin, 'delivery/board')).readyOrders.find(o => o.orderId === id);
        const dispatch = (id, status) => api(admin, 'delivery', 'POST', { orderIds: [id] }, status);
        const preview = { items: basket, deliveryAddress: address, ...scheduled() };
        const quote = data => order.calculateOrderTotal({ ...preview, ...data });
        const { userId, idempotencyKey, ...invalid } = await checkout(u, undefined, 'jawwalpay', basket);
        const counts = async () => Promise.all([Group, Tx, Jawwal, OrderSms, Notification].map(m => m.countDocuments()));
        const before = await counts();
        const initialCalls = provider.createPayment.mock.callCount();
        await api(u, 'orders', 'POST', { ...invalid, ...scheduled(0) }, 400);
        await api(u, 'orders', 'POST', { ...invalid, ...scheduled(), storeType: 'restaurant' }, 400);
        await api(u, 'orders/calculate-total', 'POST', { ...preview, orderTiming: 'immediate' }, 400);
        await assert.rejects(quote({ items }), /المطاعم/);
        await assert.rejects(quote({ items: basket.concat(items) }), /mix/);
        await assert.rejects(quote(scheduled(3 * 3600000)), /خارج/);
        await Store.updateOne({ _id: storeId }, { isTemporarilyPaused: true });
        await assert.rejects(quote({}), /مؤقتاً/);
        await Store.updateOne({ _id: storeId }, { isTemporarilyPaused: false });
        assert.deepEqual(await counts(), before);
        assert.equal(provider.createPayment.mock.callCount(), initialCalls);
        assert.equal((await balance()).withdrawableBalance, 500);
        assert.equal((await api(u, 'orders/calculate-total', 'POST', preview)).totals.scheduledAt, preview.scheduledAt);

        const direct = await place({ orderTiming: 'immediate', scheduledAt: null, customerNote: '  بدون بصل  ' });
        await Group.collection.updateOne({ _id: new mongoose.Types.ObjectId(direct.createdOrderGroup._id) },
            { $unset: { orderTiming: 1, scheduledAt: 1 } });
        const history = await api(u, 'orders/' + direct.createdOrders[0]._id);
        assert.equal(history.order.orderGroup.orderTiming, 'immediate');
        assert.equal(history.order.customerNote, 'بدون بصل');
        await ready(direct.createdOrders[0]._id);
        assert.equal(await taskCount(direct.createdOrders[0]._id), 1);
        await cancel(admin, direct.createdOrderGroup);

        const first = await place({ ...scheduled(), customerNote: 'No onions' }, 'wallet', 'SAVE');
        const group = first.createdOrderGroup;
        const id = first.createdOrders[0]._id;
        assert.equal(group.scheduledAt, preview.scheduledAt);
        assert.equal(group.totalAmount, 23);
        assert.equal((await balance()).withdrawableBalance, 477);
        assert.equal((await Store.findById(storeId)).balance.pending, 18);
        assert.equal((await Order.findById(id)).financialSnapshot.commissionAmount, 2);
        const alerts = await Notification.find({ eventKey: 'STORE_NEW_ORDER:' + id });
        assert.ok(!JSON.stringify(alerts).includes('No onions'));
        assert.equal(alerts.length, 1);
        assert.match(alerts[0].message, /مجدول/);
        const sms = await OrderSms.find({ orderGroupId: group._id });
        assert.equal(sms.length, 2);
        function checkScheduledSms(jobs) {
            assert.match(jobs.find(job => job.role === 'seller').message, /\n1 × Meal\n📅 نوع الطلب: مجدول.*الموعد المحدد/s);
            const message = jobs.find(job => job.role === 'admin').message;
            assert.match(message, /^طلب مجدول \d\d\/\d\d \d\d:\d\d من .+ 1 × Meal$/);
            assert.ok(message.length <= 70);
        }
        checkScheduledSms(sms);
        for (const [actor, path] of [[u, 'orders'], [seller, 'orders/store'], [admin, 'orders/admin?sortBy=totalAmount&limit=100']]) {
            const data = await api(actor, path);
            const entry = data.orders.orders.find(o => o._id === id);
            assert.equal(entry.customerNote, 'No onions');
            assert.equal(entry.orderGroup.scheduledAt, preview.scheduledAt);
        }
        await api(seller, 'orders/store/' + id + '/cancel', 'PATCH', {});
        assert.equal((await balance()).withdrawableBalance, 500);
        assert.equal((await Store.findById(storeId)).balance.pending, 0);
        assert.equal((await Variant.findById(variantId)).stock, 0);

        const note = 'بدون بصل 🍔\nSeparate bags';
        const pay = (await place({ ...scheduled(), customerNote: note }, 'jawwalpay')).jawwalPayment;
        assert.equal(pay.checkoutPayload.customerNotesByStore[storeId], note);
        assert.equal(pay.checkoutPayload.scheduledAt, preview.scheduledAt);
        const confirm = otp => jawwal.confirmCheckoutPayment({ paymentId: pay._id, userId: u._id, otp });
        await confirm('000000');
        t.mock.timers.tick(61000);
        const paid = await confirm('123456');
        assert.equal(paid.status, 'paid');
        assert.equal(String((await confirm('123456')).orderGroupId), String(paid.orderGroupId));
        const settled = await Group.findById(paid.orderGroupId);
        assert.equal((await api(seller, 'orders/' + settled.orders[0])).order.customerNote, note);
        assert.equal(settled.scheduledAt.toISOString(), preview.scheduledAt);
        assert.equal(settled.orderTiming, 'scheduled');
        const paidSms = await OrderSms.find({ orderGroupId: settled._id });
        assert.equal(paidSms.length, 2);
        assert.ok(!JSON.stringify(paidSms).includes('Separate bags'));
        checkScheduledSms(paidSms);
        const undo = () => order.cancelOrder({ user: u, orderGroupId: settled._id });
        await undo();
        await undo();
        assert.equal((await balance()).storeCreditBalance, 25);
        assert.equal((await balance()).withdrawableBalance, 500);

        const early = (await place(scheduled())).createdOrders[0]._id;
        const cancelled = await place(scheduled());
        await ready(cancelled.createdOrders[0]._id);
        await cancel(admin, cancelled.createdOrderGroup);
        const auto = (await place(scheduled())).createdOrders[0]._id;
        const race = (await place(scheduled())).createdOrders[0]._id;
        await ready(race);
        const late = (await place(scheduled())).createdOrders[0]._id;
        const unready = (await place(scheduled())).createdOrders[0]._id;
        for (const oid of [early, auto, late]) await ready(oid);
        assert.equal((await boardRow(early)).canSelect, false);
        await api(admin, 'delivery', 'POST', { orderIds: [early], orderTiming: 'immediate' }, 400);
        await api(admin, 'delivery', 'POST', { orderIds: [early, late], driverId: String(u._id) }, 409);
        await api(seller, 'delivery', 'POST', { orderIds: [early] }, 403);
        await dispatch(early, 409);
        t.mock.timers.tick(59000);
        await dispatch(early, 409);
        await tasks.dispatchDueRestaurantOrders();
        assert.equal(await taskCount(early), 0);
        assert.equal(await taskCount(auto), 0);
        t.mock.timers.tick(1000);
        assert.equal((await boardRow(early)).canSelect, true);
        const dispatched = await dispatch(early, 201);
        await dispatch(early, 409);
        await dispatch(id, 409);
        await dispatch(unready, 409);
        t.mock.timers.tick(1000);
        await Order.updateOne({ _id: late }, { paymentStatus: 'pending' });
        await dispatch(late, 409);
        await Order.updateOne({ _id: late }, { paymentStatus: 'paid' });
        await dispatch(late, 201);
        const manual = tasks.createDeliveryTask({ orderIds: [race], authenticatedUser: admin });
        const [result] = await Promise.allSettled([manual, tasks.dispatchDueRestaurantOrders()]);
        if (result.status === 'rejected') assert.equal(result.reason.statusCode, 409);
        assert.equal(await taskCount(race), 1);
        assert.equal(await taskCount(cancelled.createdOrders[0]._id), 0);
        await Promise.all([tasks.dispatchDueRestaurantOrders(), tasks.dispatchDueRestaurantOrders()]);
        for (const oid of [early, auto, late]) assert.equal(await taskCount(oid), 1);
        const bad = (await place(scheduled())).createdOrders[0];
        await ready(bad._id);
        await Group.collection.updateOne({ _id: new mongoose.Types.ObjectId(bad.orderGroupId) }, { $unset: { scheduledAt: 1 } });
        await dispatch(bad._id, 409);
        assert.equal(await taskCount(bad._id), 0);
        const driver = await newUser('driver');
        const taskId = dispatched.deliveryTask._id;
        const orderGroupId = (await Order.findById(early)).orderGroupId;
        const task = await tasks.getDeliveryTask({ taskId, actor: admin });
        assert.equal(task.items[0].orderTiming, 'scheduled');
        assert.equal(task.driverEarning, 3.5);
        await tasks.assignDeliveryTask({ taskId, driverId: driver._id, actor: admin });
        await tasks.startDeliveryTask({ taskId, actor: driver });
        await tasks.completeDeliveryTask({ taskId, orderGroupId, actor: driver,
            verificationCode: dispatched.verificationCode });
        const delivered = await Group.findById(orderGroupId);
        assert.equal(delivered.status, 'delivered');
        assert.equal(delivered.orderTiming, 'scheduled');
        assert.equal((await Store.findById(storeId)).balance.available, 18);
        assert.equal((await Tx.findOne({ userId: driver._id, type: 'driver_earning' })).amount, 3.5);
        assert.equal((await Tx.findOne({ referenceId: String(orderGroupId), type: 'delivery_platform_commission' })).amount, 1.5);
    });

    await t.test('wallet checkout validates notes and isolates each store', async () => {
        const customer = await newUser();
        const payload = async basket => {
            const { userId, idempotencyKey, ...body } = await checkout(customer, undefined, 'wallet', basket);
            return body;
        };
        const body = await payload(items);
        for (const customerNotesByStore of [[], { [shops[0].storeId]: [] }, { [customer._id]: 'foreign' }]) {
            await api(customer, 'orders', 'POST', { ...body, customerNotesByStore }, 400);
        }
        for (const customerNote of [null, [], { $ne: '' }, 42, 'x'.repeat(501), 'ambiguous']) {
            await api(customer, 'orders', 'POST', { ...body, customerNote }, 400);
        }
        const customerNotesByStore = { [shops[0].storeId]: '  First  ', [shops[1].storeId]: 'الثاني' };
        const result = await api(customer, 'orders', 'POST', { ...body, customerNotesByStore }, 201);
        const children = result.order.createdOrders;
        await api(await newUser('driver'), 'orders/' + children[0]._id, 'GET', undefined, 403);
        for (const { seller, storeId } of shops) {
            const own = children.find(child => child.storeId === String(storeId));
            const other = children.find(child => child !== own);
            const path = 'orders/' + own._id;
            await Order.updateOne({ _id: own._id }, { $set: { customerNote: 'changed' } });
            assert.equal((await Order.findById(own._id).lean()).customerNote, undefined);
            for (const actor of [seller, customer, admin]) {
                assert.equal((await api(actor, path)).order.customerNote, customerNotesByStore[storeId].trim());
            }
            await api(seller, 'orders/' + other._id, 'GET', undefined, 400);
        }
        const legacy = children[0]._id;
        await Order.collection.updateOne({ _id: new mongoose.Types.ObjectId(legacy) }, { $unset: { customerNote: 1 } });
        assert.equal((await api(customer, 'orders/' + legacy)).order.customerNote, undefined);
        for (const customerNote of [undefined, '   ', 'x'.repeat(500), '<script>alert(1)</script>']) {
            const data = await payload([items[0]]);
            const { order } = await api(customer, 'orders', 'POST', { ...data, customerNote }, 201);
            assert.equal(order.createdOrders[0].customerNote, customerNote?.trim() || '');
        }
    });

    const fixed = { type: 'general', discountMethod: 'fixed', discountAmount: 8 };
    const quoteFor = (user, couponCode, basket = items) => order.calculateOrderTotal({
        items: basket, deliveryAddress: address, userId: user._id, couponCode,
    });
    await t.test('selected stores, mixed cart, editing conditions and invalid admin requests', async () => {
        const u = await newUser();
        const ids = shops.map(s => s.storeId);
        const scoped = { ...fixed, storeScope: 'selected', storeIds: [ids[0]], code: 'SHOP' };
        for (const bad of [{ storeIds: [] }, { storeIds: [new mongoose.Types.ObjectId()] }, { storeIds: ['bad'] },
            { storeIds: [ids[0], ids[0]] }, { usageLimit: 0 }, { usageLimitPerUser: 1.5 }, { discountAmount: 0 },
            { startsAt: '2028-01-01', expiresAt: '2026-01-01' }, { customerEligibility: 'recent' }]) {
            await api(admin, 'admin/coupons', 'POST', { ...scoped, ...bad }, 400);
        }
        const c = await make({ ...scoped, usageLimit: null, usageLimitPerUser: null, startsAt: null,
            registrationDays: null, minimumOrderAmount: 60, maximumDiscountAmount: 5 });
        const patch = fields => api(admin, 'admin/coupons/' + c._id, 'PATCH', fields);
        assert.equal((await quoteFor(u, c.code)).eligibleSubtotal, 60);
        assert.equal((await quoteFor(u, c.code)).productsDiscount, 5);
        await assert.rejects(quoteFor(u, c.code, [items[1]]));
        await assert.rejects(quoteFor(u, 'DINNER'));
        await patch({ minimumOrderAmount: 61 });
        await assert.rejects(quoteFor(u, c.code));
        await patch({ minimumOrderAmount: null, maximumDiscountAmount: null, startsAt: '2099-01-01' });
        await assert.rejects(quoteFor(u, c.code));
        await patch({ startsAt: null, storeIds: ids });
        assert.equal((await quoteFor(u, c.code)).productsDiscount, 8);
        await patch({ storeIds: [ids[0]], discountMethod: 'free_delivery' });
        await assert.rejects(quoteFor(u, c.code));
        await patch({ storeScope: 'all', maximumDiscountAmount: 3 });
        const result = await order.createOrder(await checkout(u, c.code, 'jawwalpay'));
        assert.equal(result.jawwalPayment.amount, 102);
        const { orderGroupId } = await jawwal.confirmCheckoutPayment({ paymentId: result.jawwalPayment._id,
            userId: u._id, otp: '123456' });
        const group = await Group.findById(orderGroupId);
        assert.equal(group.deliveryFee, 5);
        assert.equal((await Usage.findById(group.couponUsageId)).snapshot.deliveryDiscount, 3);
        await cancel(u, group);
        assert.equal((await Wallet.findOne({ userId: u._id })).storeCreditBalance, 102);
    });

    await t.test('last use, first-order concurrency, releases, returning and rolling registration window', async () => {
        const u = await newUser();
        const v = await newUser();
        await make({ ...fixed, code: 'LAST', usageLimit: 1 });
        const winner = await oneWinner([u, v].map(async user => {
            const result = await order.createOrder(await checkout(user, 'LAST'));
            return { user, group: result.createdOrderGroup };
        }));
        await assert.rejects(quoteFor(u, 'LAST'));
        await cancel(winner.user, winner.group);
        await quoteFor(u, 'LAST');
        const codes = ['FIRST1', 'FIRST2'];
        for (const code of codes) await make({ ...fixed, code, customerEligibility: 'first_order' });
        await make({ ...fixed, code: 'RETURNING', customerEligibility: 'returning' });
        await make({ ...fixed, code: 'RECENT', customerEligibility: 'recent', registrationDays: 30 });
        await assert.rejects(quoteFor(winner.user, 'RETURNING'));
        const data = await checkout(winner.user, codes[0], 'jawwalpay');
        const first = await oneWinner(codes.map(couponCode => order.createOrder({ ...data, couponCode, idempotencyKey: randomUUID() })));
        await jawwal.cancelCheckoutPayment({ userId: winner.user._id, paymentId: first.jawwalPayment._id });
        const buy = async code => {
            const result = await order.createOrder(await checkout(winner.user, code));
            await deliver(result.createdOrderGroup._id, result.createdOrders);
        };
        await buy('FIRST2');
        await assert.rejects(quoteFor(winner.user, 'FIRST1'));
        await quoteFor(winner.user, 'RECENT');
        await User.collection.updateOne({ _id: winner.user._id }, { $set: { createdAt: new Date(0) } });
        await assert.rejects(quoteFor(winner.user, 'RECENT'));
        await buy('RETURNING');
        await assert.rejects(quoteFor(winner.user, 'RETURNING'));
    });

    await t.test('targeted wallet purchase, post-delivery refund cap and single reward reversal', async () => {
        const u = await newUser();
        const owner = await newUser();
        await api(admin, 'admin/influencers', 'POST', { userId: owner._id }, 201);
        await make({ ...fixed, code: 'TARGET', type: 'influencer', influencerId: owner._id, fixedRewardAmount: 2,
            storeScope: 'selected', storeIds: [shops[0].storeId] });
        const { createdOrderGroup: group, createdOrders } = await order.createOrder(await checkout(u, 'TARGET'));
        await deliver(group._id, createdOrders);
        const child = createdOrders.find(o => o.subtotal === 60);
        const settle = require('../services/returnRequest.service').executeAdminSettlement;
        const payload = { type: 'return', adminId: admin._id, orderId: child._id, items: [{ variantId: items[0].variantId, quantity: 1 }],
            idempotencyKey: randomUUID() };
        await assert.rejects(settle({ ...payload, customRefundAmount: 60 }), /المدفوع/);
        const settled = await settle(payload);
        assert.equal(settled.financialBreakdown.customerRefundAmount, 52);
        assert.equal(String((await settle(payload))._id), String(settled._id));
        const costs = await coupons.campaignCosts([await Group.findById(group._id)]);
        assert.equal(costs.reversedRewards, 2);
        assert.equal(costs.campaignCost, 0);
        assert.equal((await Usage.findById(group.couponUsageId)).status, 'used');
    });

    await t.test('single use survives edits, partial delivery discount and legacy history', async () => {
        const u = await newUser();
        const c = await make({ ...fixed, code: 'SHIP', discountMethod: 'delivery_discount', discountAmount: 3, usageLimitPerUser: 1 });
        const first = await order.createOrder(await checkout(u, 'SHIP'));
        const group = first.createdOrderGroup;
        assert.equal(group.totalAmount, 102);
        const child = first.createdOrders.find(o => o.subtotal === 40);
        await order.cancelOrderItem({ orderId: child._id, variantId: String(items[1].variantId), storeId: child.storeId, actorId: admin._id });
        const remaining = await Group.findById(group._id);
        assert.equal(remaining.totalAmount, 62);
        assert.equal(remaining.couponDiscountAmount, 3);
        await deliver(group._id, first.createdOrders.filter(o => o.subtotal === 60));
        await assert.rejects(quoteFor(u, 'SHIP'));
        await api(admin, 'admin/coupons/' + c._id, 'PATCH', { usageLimitPerUser: null });
        await assert.rejects(quoteFor(u, 'SHIP'));
        await api(admin, 'admin/coupons/' + c._id, 'PATCH', { usageLimitPerUser: 2 }, 400);
        await quoteFor(await newUser(), 'SHIP');
        const Coupon = require('../models/Coupon.model');
        const legacy = await make({ ...general, code: 'LEGACY' });
        await Coupon.collection.updateOne({ _id: new mongoose.Types.ObjectId(legacy._id) },
            { $unset: { discountMethod: 1, usageLimitPerUser: 1 } });
        const last = await order.createOrder(await checkout(u, 'LEGACY'));
        await Usage.collection.updateOne({ orderGroupId: last.createdOrderGroup._id }, { $unset: { singleUse: 1 } });
        await assert.rejects(quoteFor(u, 'LEGACY'));
        await api(admin, 'admin/coupons/' + legacy._id, 'PATCH', { discountPercentage: 15 });
        await assert.rejects(quoteFor(u, 'LEGACY'));
    });

    await t.test('delivery area checks city within region on save, quote and checkout, and clears on edit', async () => {
        const u = await newUser();
        const Region = require('../models/Region');
        await Region.updateOne({ id: 'central' }, { $push: { cities: { id: 'other' } } });
        const deliveryArea = { region: 'central', city: 'nuseirat' };
        for (const invalid of [{ city: 'nuseirat' }, { region: 'invalid' }, { region: 'central', city: 'unknown' }]) {
            await api(admin, 'admin/coupons', 'POST', { ...fixed, code: 'LOCAL', deliveryArea: invalid }, 400);
        }
        const c = await make({ ...fixed, code: 'LOCAL', deliveryArea });
        const other = { ...address, city: 'other' };
        const data = await checkout(u, 'LOCAL');
        assert.equal(data.expectedTotalAmount, 97);
        await assert.rejects(order.calculateOrderTotal({ ...data, deliveryAddress: other }), /عنوان التوصيل/);
        await assert.rejects(order.createOrder({ ...data, deliveryAddress: other }), /عنوان التوصيل/);
        assert.equal(await Usage.countDocuments({ couponId: c._id }), 0);
        const patch = area => api(admin, 'admin/coupons/' + c._id, 'PATCH', { deliveryArea: area });
        await patch({ region: 'central' });
        assert.equal((await order.calculateOrderTotal({ ...data, deliveryAddress: other })).totalAmount, 97);
        const { coupon } = await patch(null);
        assert.equal(coupon.deliveryArea, undefined);
        const placed = await order.createOrder({ ...data, deliveryAddress: other, idempotencyKey: randomUUID() });
        await assert.rejects(quoteFor(u, 'LOCAL'));
        await cancel(u, placed.createdOrderGroup);
        await quoteFor(u, 'LOCAL');
    });
});
