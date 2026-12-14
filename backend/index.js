require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/db');

const port = Number(process.env.PORT || 5000);

async function startServer() {
    try {
        await connectDB();
    } catch (error) {
        console.error('Failed to connect to MongoDB. Exiting.', error);
        process.exit(1);
    }

    const { recoverPaidPendingPayments } = require('./services/jawwalPayPayment.service');
    recoverPaidPendingPayments({ limit: 100 }).catch((error) => {
        console.error('Jawwal Pay startup settlement recovery failed:', error.message);
    });

    app.listen(port, () => {
        console.log(`Server listening on port ${port}`);
    });
}

startServer();

module.exports = app;
