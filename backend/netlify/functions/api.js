require('dotenv').config();
const mongoose = require('mongoose');
const serverless = require('serverless-http');
const app = require('../../app');
const { connectDB } = require('../../config/db');

let connectPromise = null;

async function ensureDbConnection() {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (!connectPromise) {
    connectPromise = connectDB().catch((err) => {
      connectPromise = null;
      throw err;
    });
  }
  await connectPromise;
}

const expressHandler = serverless(app, {
  binary: [
    'image/*',
    'multipart/form-data',
    'application/x-sadeem-bin',
    'application/octet-stream',
  ],
});

exports.handler = async (event, context) => {
  if (context && typeof context === 'object') {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  await ensureDbConnection();

  if (typeof event?.path === 'string' && event.path.startsWith('/.netlify/functions/api')) {
    const stripped = event.path.slice('/.netlify/functions/api'.length) || '/';
    event = { ...event, path: stripped };
  }

  return expressHandler(event, context);
};
