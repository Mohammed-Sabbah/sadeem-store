const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');

async function connectDB() {
    try {
        const isProduction = process.env.NODE_ENV === 'production';
        const configuredUri = (process.env.DB_URL || process.env.MONGODB_URI || '').trim();
        if (isProduction && !configuredUri) {
            throw new Error('DB_URL or MONGODB_URI must be configured in production');
        }
        const uri = configuredUri || 'mongodb://127.0.0.1:27017/sadeem_db';
        await mongoose.connect(uri);
        console.log('MongoDB connected successfully');
        return mongoose.connection;
    } catch (error) {
        console.error('MongoDB connection failed:', error.message);
        throw error;
    }
}

async function withMongoTransaction(callback) {
    const session = await mongoose.startSession();

    try {
        return await session.withTransaction(() => callback(session));
    } finally {
        await session.endSession();
    }
}



module.exports = {
    connectDB,
    withMongoTransaction
};
