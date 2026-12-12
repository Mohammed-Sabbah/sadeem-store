const { getSignature } = require('./jawwalPaySignature.service');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function configValue(...names) {
  for (const name of names) {
    if (process.env[name]) return process.env[name];
  }
  return '';
}

function getConfig() {
  return {
    baseUrl: (configValue('JAWAL_PAY_BASE_URL', 'JAWALPAY_BASE_URL') || 'https://api.leadersms.ps').replace(/\/$/, ''),
    authMode: (configValue('JAWAL_PAY_AUTH_MODE', 'JAWWAL_PAY_AUTH_MODE') || '').toUpperCase(),
    username: configValue('JAWAL_PAY_API_USERNAME', 'JAWALPAY_API_USERNAME'),
    password: configValue('JAWAL_PAY_API_PASSWORD', 'JAWALPAY_API_PASSWORD'),
    clientId: configValue('JAWAL_PAY_CLIENT_ID', 'JAWALPAY_CLIENT_ID'),
    clientSecret: configValue('JAWAL_PAY_CLIENT_SECRET', 'JAWALPAY_CLIENT_SECRET'),
    privateKey: configValue('JAWAL_PAY_PRIVATE_KEY', 'JAWWAL_PAY_PRIVATE_KEY'),
    timeout: Number(configValue('JAWAL_PAY_REQUEST_TIMEOUT', 'JAWWAL_PAY_REQUEST_TIMEOUT') || 15000),
  };
}

let oauthToken = null;
let oauthExpiresAt = 0;
let lastTimestamp = 0;

async function fetchWithTimeout(url, options, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getOAuthToken(config) {
  if (oauthToken && oauthExpiresAt > Date.now() + 30000) return oauthToken;
  if (!config.clientId || !config.clientSecret) throw new Error('Jawwal Pay OAuth credentials are not configured');

  const body = new URLSearchParams({ grant_type: 'client_credentials' });
  const response = await fetchWithTimeout(
    `${config.baseUrl}/oauth/token`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    },
    config.timeout
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error('Jawwal Pay authentication failed');
  oauthToken = data.access_token;
  oauthExpiresAt = Date.now() + (Number(data.expires_in || 3600) * 1000);
  return oauthToken;
}

async function request(method, path, body = null, idempotencyKey = null) {
  const config = getConfig();
  if (!config.authMode) throw new Error('Jawwal Pay authentication mode is not configured');

  let authorization;
  if (config.authMode === 'BASIC') {
    if (!config.username || !config.password) throw new Error('Jawwal Pay Basic credentials are not configured');
    authorization = `Basic ${Buffer.from(`${config.username}:${config.password}`).toString('base64')}`;
  } else if (config.authMode === 'OAUTH2') {
    authorization = `Bearer ${await getOAuthToken(config)}`;
  } else {
    throw new Error('Unsupported Jawwal Pay authentication mode');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const timestamp = String(Math.max(nowSeconds, lastTimestamp + 1));
  lastTimestamp = Number(timestamp);
  const rawBody = body == null ? '' : (typeof body === 'string' ? body : JSON.stringify(body));
  const signature = getSignature({ method, path, timestamp, body: rawBody, privateKey: config.privateKey });
  const headers = {
    Authorization: authorization,
    'X-Timestamp': timestamp,
    'X-Signature': signature,
  };
  if (rawBody) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const response = await fetchWithTimeout(
    `${config.baseUrl}${path}`,
    { method, headers, body: rawBody || undefined },
    config.timeout
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const safeMessage = typeof data.message === 'string' ? data.message : 'Jawwal Pay request failed';
    const providerError = new Error(safeMessage);
    providerError.statusCode = response.status;
    providerError.providerStatus = data.status;
    throw providerError;
  }
  return data;
}

async function getClient() { return request('GET', '/v1/client'); }
async function createPayment({ amount, mobile, idempotencyKey }) {
  const config = getConfig();
  const gatewayUsername = configValue('JAWAL_PAY_PAYMENT_GATEWAY_USERNAME', 'JAWWAL_PAY_PAYMENT_GATEWAY_USERNAME');
  const body = { amount, mobile };
  if (gatewayUsername) body.payment_gateway_username = gatewayUsername;
  return request('POST', '/v1/payments', body, idempotencyKey);
}
async function confirmPayment(paymentReference, otp) {
  return request('POST', `/v1/payments/${encodeURIComponent(paymentReference)}/confirm`, { otp });
}
async function cancelPayment(paymentReference) {
  return request('POST', `/v1/payments/${encodeURIComponent(paymentReference)}/cancel`, null);
}
async function getPayment(paymentReference) {
  return request('GET', `/v1/payments/${encodeURIComponent(paymentReference)}`);
}
async function getGatewayAccounts() { return request('GET', '/v1/payment-gateway-accounts'); }

module.exports = {
  getConfig,
  getClient,
  createPayment,
  confirmPayment,
  cancelPayment,
  getPayment,
  getGatewayAccounts,
};
