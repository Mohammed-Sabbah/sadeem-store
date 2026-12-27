require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const { apiLimiter } = require('./middleware/rateLimiter');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

if (process.env.TRUST_PROXY !== undefined) {
  const rawTrustProxy = process.env.TRUST_PROXY.trim();
  const trustProxy = rawTrustProxy === 'true'
    ? 1
    : rawTrustProxy === 'false'
      ? false
      : /^\d+$/.test(rawTrustProxy)
        ? Number(rawTrustProxy)
        : rawTrustProxy;
  app.set('trust proxy', trustProxy);
} else if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

const allowedOrigins = new Set(
  [
    process.env.FRONTEND_URL,
    process.env.CORS_ALLOWED_ORIGINS,
  ].filter(Boolean)
    .flatMap((value) => value.split(','))
    .map((value) => value.trim().replace(/\/$/, ''))
    .filter(Boolean)
);

if (allowedOrigins.size === 0) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FRONTEND_URL or CORS_ALLOWED_ORIGINS must be configured in production');
  }
  allowedOrigins.add('http://localhost:3000');
  allowedOrigins.add('http://127.0.0.1:3000');
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin.replace(/\/$/, ''))) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

app.use((req, res, next) => {
  const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  if (!mutatingMethods.has(req.method)) {
    return next();
  }

  if (req.headers['sec-fetch-site'] === 'cross-site') {
    return res.status(403).json({
      status: 'fail',
      msg: 'مصدر الطلب غير مسموح به.',
    });
  }

  const origin = req.headers.origin;
  if (origin) {
    if (!allowedOrigins.has(origin.replace(/\/$/, ''))) {
      return res.status(403).json({
        status: 'fail',
        msg: 'مصدر الطلب غير مسموح به.',
      });
    }
    return next();
  }

  const referer = req.headers.referer;
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin.replace(/\/$/, '');
      if (!allowedOrigins.has(refererOrigin)) {
        return res.status(403).json({
          status: 'fail',
          msg: 'مصدر الطلب غير مسموح به.',
        });
      }
    } catch {
      return res.status(403).json({
        status: 'fail',
        msg: 'مصدر الطلب غير مسموح به.',
      });
    }
  }

  return next();
});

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
const sadeemBinaryBody = require("./middleware/sadeemBinary")
const gzipJsonResponse = require("./middleware/gzipResponse")
const hubRoutes = require("./routes/hub.routes")
const adminRoutes = require("./routes/admin.route")
const notificationRoutes = require("./routes/notification.route")

app.get('/health', async (req, res) => {
  const readyState = mongoose.connection.readyState;
  if (readyState !== 1) {
    return res.status(503).json({
      status: 'error',
      db: 'disconnected',
      msg: 'قاعدة البيانات غير متصلة.',
    });
  }
  try {
    await mongoose.connection.db.admin().ping();
    return res.status(200).json({
      status: 'ok',
      db: 'connected',
      msg: 'الخدمة تعمل وقاعدة البيانات متصلة.',
    });
  } catch {
    return res.status(503).json({
      status: 'error',
      db: 'unreachable',
      msg: 'تعذر الاتصال بقاعدة البيانات.',
    });
  }
});

app.use('/api', apiLimiter);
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
app.use('/api/delivery', sadeemBinaryBody, gzipJsonResponse, deliveryRoutes);
app.use('/api/hubs', hubRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/cart', require('./routes/cart.route'));
app.use('/api/wishlist', require('./routes/wishlist.route'));
app.use('/api/reviews', require('./routes/review.route'));
app.use('/api/notifications', notificationRoutes);
app.use('/api/payment-accounts', require('./routes/paymentAccount.route'));
app.use('/api/returns', require('./routes/returnRequest.route'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
