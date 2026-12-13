const crypto = require('crypto');

function normalizeBody(body) {
  if (!body) return '';
  return Buffer.isBuffer(body)
    ? body.toString('utf8')
    : typeof body === 'string'
      ? body
      : JSON.stringify(body);
}

function getSignature({ method, path, timestamp, body, privateKey }) {
  if (!/^\/v1\//.test(path) || /^\/api\/v1\//.test(path)) {
    throw new Error('Jawwal Pay signing path must begin with /v1/');
  }
  if (!privateKey) throw new Error('Jawwal Pay private key is not configured');

  const hasBody = body !== null && body !== undefined && body !== '';
  const normalizedBody = hasBody
    ? normalizeBody(body).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    : '';
  const bodyHash = hasBody
    ? crypto.createHash('sha256').update(normalizedBody, 'utf8').digest('hex')
    : '';
  const canonical = `${String(method).toUpperCase()}\n${path}\n${String(timestamp)}\n${bodyHash}`;
  return crypto.createHmac('sha256', privateKey).update(canonical, 'utf8').digest('hex');
}

module.exports = { normalizeBody, getSignature };
