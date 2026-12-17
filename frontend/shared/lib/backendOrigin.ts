/**
 * Normalizes a configured backend base URL to an origin (preserving any non-`/api`
 * mount path such as `/.netlify/functions/api`) without a trailing `/api` segment so
 * Next.js rewrites and `coreApi` `/api/...` paths never double-prefix `/api/api`.
 */
export function normalizeBackendOrigin(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.pathname.toLowerCase() === '/api') {
      parsed.pathname = '';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return withProtocol.replace(/\/api$/i, '').replace(/\/+$/, '');
  }
}
