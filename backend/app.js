require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const authRoutes = require('./routes/authRoutes');
const userRoutes = require("./routes/user.route")
const categoryRoutes = require('./routes/categoryRoutes');
const productRoutes = require('./routes/productRoutes');
const variantRoutes = require('./routes/variantRoutes');
const storeRoutes = require('./routes/storeRoutes');
const regionRoutes = require('./routes/regionRoutes');
const walletRoutes = require('./routes/walletRoutes');
const transactionRoutes = require('./routes/transactions.route');
const withDrawalRoutes = require('./routes/withdrawal.route');
const depositRoutes = require('./routes/deposit.route');
const orderRoutes = require("./routes/order.route")
const deliveryRoutes = require("./routes/delivery.route")
const hubRoutes = require("./routes/hub.routes")
const commissionRoutes = require("./routes/commission.route")

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/products/:id/variants', variantRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/regions', regionRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/withdrawals', withDrawalRoutes);
app.use('/api/deposits', depositRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/hubs', hubRoutes);
app.use('/api/admin', commissionRoutes);
app.use('/api/cart', require('./routes/cart.route'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
