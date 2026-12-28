require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const { connectDB } = require('./config/db');

const port = Number(process.env.PORT || 5000);

function warnUnconfiguredProductionIntegrations() {
    if (process.env.NODE_ENV !== 'production') return;

    const missingCloudinary = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
        .filter((key) => !process.env[key]);
    if (missingCloudinary.length > 0) {
        console.warn(`[startup] Missing Cloudinary env vars: ${missingCloudinary.join(', ')}`);
    }

    const hasSmsKey = Boolean(process.env.HI_FIVE_API_KEY || process.env.SMS_API_KEY);
    const hasSmsSender = Boolean(process.env.HI_FIVE_SENDER || process.env.SMS_SENDER);
    if (!hasSmsKey || !hasSmsSender) {
        console.warn('[startup] SMS provider credentials (HI_FIVE_API_KEY / HI_FIVE_SENDER) are not fully configured');
    }

    const { getConfig } = require('./services/jawwalPayProvider.service');
    const jawwal = getConfig();
    if (!jawwal.authMode || !jawwal.username || !jawwal.password || !jawwal.privateKey) {
        console.warn('[startup] Jawwal Pay credentials are not fully configured');
    }
}

async function startServer() {
    warnUnconfiguredProductionIntegrations();

    try {
        await connectDB();
    } catch (error) {
        console.error('Failed to connect to MongoDB. Exiting.', error);
        process.exit(1);
    }

    const {
        recoverPaidPendingPayments,
        reconcileUnknownPayments,
        releaseTerminalCouponReservations,
        releaseExpiredJawwalReservations,
    } = require('./services/jawwalPayPayment.service');
    const { releaseEligibleStoreEarnings } = require('./services/storeBalance.service');

    let maintenanceRunning = false;
    const runMaintenance = async () => {
        if (maintenanceRunning) return;
        maintenanceRunning = true;
        try {
            await recoverPaidPendingPayments({ limit: 100 });
            await reconcileUnknownPayments({ limit: 100 });
            await releaseExpiredJawwalReservations({ limit: 100 });
            await releaseTerminalCouponReservations({ limit: 100 });
        } catch (error) {
            console.error('Jawwal Pay maintenance failed:', error.message);
        }
        try {
            await require('./services/deliveryTask.service').dispatchDueRestaurantOrders();
        } catch (error) {
            console.error('Scheduled delivery maintenance failed:', error.message);
        } finally {
            maintenanceRunning = false;
        }
    };

    let earningReleaseRunning = false;
    const runStoreEarningRelease = async () => {
        if (earningReleaseRunning) return;
        earningReleaseRunning = true;
        try {
            await releaseEligibleStoreEarnings({ limit: 100 });
        } catch (error) {
            console.error('Store earning release failed:', error.message);
        } finally {
            earningReleaseRunning = false;
        }
    };

    void runMaintenance();
    void runStoreEarningRelease();
    const pushTimer = require('./services/push.service').startDispatcher();
    const smsTimer = require('./services/orderSms.service').startDispatcher();
    let maintenanceTimer = null;
    let earningReleaseTimer = null;
    const jawwalMaintenanceIntervalMs = Number(
        process.env.JAWWAL_PAY_MAINTENANCE_INTERVAL_MS || 2 * 60 * 1000
    );
    if (Number.isFinite(jawwalMaintenanceIntervalMs) && jawwalMaintenanceIntervalMs > 0) {
        maintenanceTimer = setInterval(() => {
            void runMaintenance();
        }, jawwalMaintenanceIntervalMs);
        if (typeof maintenanceTimer.unref === 'function') {
            maintenanceTimer.unref();
        }
    }
    const earningReleaseIntervalMs = Number(
        process.env.EARNING_RELEASE_INTERVAL_MS || 5 * 60 * 1000
    );
    if (Number.isFinite(earningReleaseIntervalMs) && earningReleaseIntervalMs > 0) {
        earningReleaseTimer = setInterval(() => {
            void runStoreEarningRelease();
        }, earningReleaseIntervalMs);
        if (typeof earningReleaseTimer.unref === 'function') {
            earningReleaseTimer.unref();
        }
    }

    const server = app.listen(port, () => {
        console.log(`Server listening on port ${port}`);
    });

    let isShuttingDown = false;
    const shutdown = (signal, exitCode = 0) => {
        if (isShuttingDown) return;
        isShuttingDown = true;
        console.log(`Received ${signal}. Starting graceful shutdown...`);

        if (maintenanceTimer) {
            clearInterval(maintenanceTimer);
            maintenanceTimer = null;
        }
        if (earningReleaseTimer) {
            clearInterval(earningReleaseTimer);
            earningReleaseTimer = null;
        }
        clearInterval(pushTimer);
        clearInterval(smsTimer);

        const forceExitTimer = setTimeout(() => {
            console.error('Graceful shutdown timed out; forcing exit.');
            process.exit(1);
        }, 10000);
        if (typeof forceExitTimer.unref === 'function') {
            forceExitTimer.unref();
        }

        server.close(async (closeErr) => {
            if (closeErr) {
                console.error('Error closing HTTP server:', closeErr);
                exitCode = 1;
            }
            try {
                if (mongoose.connection.readyState !== 0) {
                    await mongoose.connection.close(false);
                }
            } catch (dbErr) {
                console.error('Error closing MongoDB connection:', dbErr);
                exitCode = 1;
            } finally {
                clearTimeout(forceExitTimer);
                process.exit(exitCode);
            }
        });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM', 0));
    process.on('SIGINT', () => shutdown('SIGINT', 0));
    process.on('unhandledRejection', (reason) => {
        console.error('Unhandled Promise Rejection:', reason);
        shutdown('unhandledRejection', 1);
    });
    process.on('uncaughtException', (err) => {
        console.error('Uncaught Exception:', err);
        shutdown('uncaughtException', 1);
    });
}

startServer();

module.exports = app;
