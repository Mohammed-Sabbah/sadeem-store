export function sanitizeRedirectPath(redirectUrl?: string | null): string | null {
  if (!redirectUrl) return null;
  const trimmed = redirectUrl.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.startsWith('/auth') ||
    /[\u0000-\u001f\u007f\\]/.test(trimmed) ||
    /%2f|%5c|%25/i.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

export function resolvePostAuthDestination(
  role?: string | null,
  redirectUrl?: string | null
): string {
  const safeRedirect = sanitizeRedirectPath(redirectUrl);

  if (role === 'seller' || role === 'merchant') {
    if (safeRedirect && safeRedirect.startsWith('/merchant')) {
      return safeRedirect;
    }
    return '/merchant/dashboard';
  }

  if (role === 'admin') {
    if (safeRedirect && safeRedirect.startsWith('/admin')) {
      return safeRedirect;
    }
    return '/admin';
  }

  if (role === 'driver' || role === 'courier') {
    if (safeRedirect && safeRedirect.startsWith('/driver')) {
      return safeRedirect;
    }
    return '/driver';
  }

  if (
    safeRedirect &&
    (safeRedirect.startsWith('/merchant') ||
      safeRedirect.startsWith('/admin') ||
      safeRedirect.startsWith('/driver'))
  ) {
    return '/';
  }

  return safeRedirect || '/';
}
