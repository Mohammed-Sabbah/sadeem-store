const { getSignature } = require('./jawwalPaySignature.service');

function configValue(...names) {
  for (const name of names) {
    if (process.env[name]) return process.env[name];
  }
  return '';
}

function getConfig() {
  return {
    baseUrl: (configValue('JAWAL_PAY_BASE_URL', 'JAWWAL_PAY_BASE_URL', 'JAWALPAY_BASE_URL', 'JAWWALPAY_BASE_URL') || 'https://api.leadersms.ps').replace(/\/$/, ''),
    authMode: (configValue('JAWAL_PAY_AUTH_MODE', 'JAWWAL_PAY_AUTH_MODE') || '').toUpperCase(),
    username: configValue('JAWAL_PAY_USERNAME', 'JAWAL_PAY_API_USERNAME', 'JAWALPAY_USERNAME', 'JAWALPAY_API_USERNAME'),
    password: configValue('JAWAL_PAY_PASSWORD', 'JAWAL_PAY_API_PASSWORD', 'JAWALPAY_PASSWORD', 'JAWALPAY_API_PASSWORD'),
    privateKey: configValue('JAWAL_PAY_PRIVATE_KEY', 'JAWWAL_PAY_PRIVATE_KEY'),
    timeout: Number(configValue('JAWAL_PAY_REQUEST_TIMEOUT', 'JAWWAL_PAY_REQUEST_TIMEOUT', 'JAWAL_PAY_TIMEOUT_MS', 'JAWWAL_PAY_TIMEOUT_MS') || 15000),
  };
}

let oauthToken = null;
let oauthExpiresAt = 0;
let oauthInFlight = null;
let lastTimestamp = 0;

async function fetchWithTimeout(url, options, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (providerError) {
    if (providerError?.name === 'AbortError') {
      const timeoutError = new Error('Jawwal Pay request timed out');
      timeoutError.code = 'JAWAL_PAY_TIMEOUT';
      timeoutError.statusCode = 504;
      throw timeoutError;
    }
    throw providerError;
  } finally {
    clearTimeout(timer);
  }
}

async function getOAuthToken(config) {
  if (oauthToken && oauthExpiresAt > Date.now() + 30000) return oauthToken;
  if (oauthInFlight) return oauthInFlight;
  if (!config.username || !config.password) throw new Error('Jawwal Pay OAuth credentials are not configured');

  oauthInFlight = (async () => {
    const body = new URLSearchParams({ grant_type: 'client_credentials' });
    const response = await fetchWithTimeout(
      `${config.baseUrl}/oauth/token`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.username}:${config.password}`).toString('base64')}`,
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
  })();

  try {
    return await oauthInFlight;
  } finally {
    oauthInFlight = null;
  }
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

  const timestamp = String(Math.max(
    Math.floor(Date.now() / 1000),
    lastTimestamp + 1,
  ));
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
    const providerCode = data.error || data.code || data.error_code || null;
    const providerMessage = typeof data.provider_message === 'string' && data.provider_message.trim()
      ? data.provider_message.trim()
      : null;
    console.warn('[jawwal-pay] provider error', {
      method,
      path,
      status: response.status,
      error: providerCode,
      message: typeof data.message === 'string' ? data.message : null,
      providerMessage,
      requestId: data.request_id || null,
      rawResponse: data,
    });
    const providerError = new Error(safeMessage);
    providerError.statusCode = response.status;
    providerError.providerStatus = data.status;
    providerError.providerCode = providerCode;
    providerError.providerMessage = providerMessage;
    throw providerError;
  }
  return data;
}

async function getClient() { return request('GET', '/v1/client'); }
async function createPayment({ amount, mobile, idempotencyKey, externalReference, description }) {
  const body = {
    amount,
    mobile,
    currency: 'ILS',
    description: description || 'Sadeem marketplace order',
    external_reference: externalReference,
  };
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
