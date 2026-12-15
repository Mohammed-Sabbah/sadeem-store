import type { ServiceResult } from '../types/api.types';

function normalizeServerOrigin(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

// في المتصفح، الطلبات تكون نسبية ('') لتمر عبر Next.js rewrites
const RAW_SERVER_BASE_URL =
  typeof window !== 'undefined'
    ? ''
    : normalizeServerOrigin(process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || '');
const BASE_URL =
  typeof window !== 'undefined'
    ? ''
    : RAW_SERVER_BASE_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5000');
const DEFAULT_TIMEOUT_MS = 30000;

function fallbackMessage(status: number): string {
  if (status === 400) return 'البيانات المُرسلة غير صحيحة';
  if (status === 401) return 'بيانات الدخول غير صحيحة أو انتهت الجلسة';
  if (status === 403) return 'ليس لديك صلاحية لإتمام هذه العملية أو الحساب قيد المراجعة';
  if (status === 404) return 'المسار المطلوب غير موجود';
  if (status === 408) return 'انتهت مدة الانتظار، حاول مجدداً';
  if (status === 409) return 'هذا الحساب أو الهاتف مسجل بالفعل';
  if (status === 429) return 'محاولات كثيرة جداً، يرجى الانتظار بضع دقائق والمحاولة مجدداً';
  if (status >= 500) return 'حدث خطأ داخل الخادم، يرجى المحاولة لاحقاً';
  return 'حدث خطأ غير متوقع';
}

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown> | null;
  errors: Record<string, string[]> | Array<unknown> | null;

  constructor(options: {
    message: string;
    status: number;
    code?: string;
    details?: Record<string, unknown> | null;
    errors?: Record<string, string[]> | Array<unknown> | null;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code || `HTTP_${options.status}`;
    this.details = options.details ?? null;
    this.errors = options.errors ?? null;
  }
}

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  _retry?: boolean;
}

let refreshPromise: Promise<ServiceResult<unknown>> | null = null;

async function executeRefreshToken(): Promise<ServiceResult<unknown>> {
  const result = await sendRequest<unknown>('/api/auth/refresh', { method: 'POST', _retry: true });
  if (!result.success && [400, 401, 403].includes(result.statusCode || 0)) {
    window.dispatchEvent(new CustomEvent('auth:session_expired'));
  }
  return result;
}

async function handleSilentRefresh(): Promise<ServiceResult<unknown>> {
  if (!refreshPromise) {
    refreshPromise = executeRefreshToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/**
 * دالة مركزية لإرسال الطلبات للباك إند ومعالجة الاستجابة والتجديد الصامت للتوكن
 */
export async function sendRequest<T>(path: string, options: RequestOptions = {}): Promise<ServiceResult<T>> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, _retry = false, headers: customHeaders, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
    const defaultHeaders: Record<string, string> = isFormData
      ? { Accept: 'application/json' }
      : { 'Content-Type': 'application/json', Accept: 'application/json' };

    const mergedHeaders: Record<string, string> = {
      ...defaultHeaders,
      ...((customHeaders as Record<string, string>) || {}),
    };

    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    if (typeof window === 'undefined' && !BASE_URL) {
      return { success: false, statusCode: 503, message: 'تعذر تحديد عنوان الخادم في بيئة الإنتاج' };
    }
    const url = BASE_URL ? `${BASE_URL}${cleanPath}` : cleanPath;

    const res = await fetch(url, {
      credentials: 'include',
      ...fetchOptions,
      headers: mergedHeaders,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const text = await res.text();
    let parsedBody: unknown = null;
    if (text) {
      try {
        parsedBody = JSON.parse(text);
      } catch {
        // text is not JSON
      }
    }
    const body =
      parsedBody && typeof parsedBody === 'object' && !Array.isArray(parsedBody)
        ? (parsedBody as Record<string, unknown>)
        : null;

    // Only the browser rotates cookies; the existing API has no stable denial codes.
    if (typeof window !== 'undefined' && res.status === 401 && !_retry &&
        !cleanPath.includes('/api/auth/login') && !cleanPath.includes('/api/auth/refresh')) {
      const refreshed = await handleSilentRefresh();
      if (refreshed.success) return sendRequest<T>(path, { ...options, _retry: true });
      if (cleanPath === '/api/auth/me') return { ...refreshed, data: undefined };
    }

    if (!res.ok) {
      let errorMsg =
        typeof body?.message === 'string'
          ? body.message
          : typeof body?.msg === 'string'
          ? body.msg
          : undefined;
      if (!errorMsg && Array.isArray(body?.errors) && body.errors.length > 0) {
        errorMsg = body.errors
          .map((e: unknown) => {
            if (e && typeof e === 'object') {
              const item = e as Record<string, unknown>;
              if (typeof item.message === 'string') return item.message;
              if (typeof item.msg === 'string') return item.msg;
            }
            return String(e);
          })
          .filter(Boolean)
          .join(' · ');
      }
      return {
        success: false,
        statusCode: res.status,
        message: errorMsg || fallbackMessage(res.status),
        details: body,
        errors:
          Array.isArray(body?.errors) || (body?.errors && typeof body.errors === 'object')
            ? (body.errors as Record<string, string[]> | Array<unknown>)
            : null,
      };
    }

    return {
      success: true,
      statusCode: res.status,
      message: typeof body?.message === 'string' ? body.message : undefined,
      data: (body?.data !== undefined ? body.data : parsedBody) as T,
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === 'AbortError') {
      return { success: false, statusCode: 408, message: 'انتهت مدة الانتظار، يرجى المحاولة ثانية' };
    }
    return { success: false, statusCode: 500, message: 'تعذر الاتصال بالخادم، يرجى التأكد من تشغيل السيرفر' };
  }
}

export function getRequest<T>(path: string, options?: RequestOptions) {
  return sendRequest<T>(path, { method: 'GET', ...options });
}

export function postRequest<T>(path: string, body?: unknown, options?: RequestOptions) {
  return sendRequest<T>(path, {
    method: 'POST',
    body: body instanceof FormData ? body : JSON.stringify(body),
    ...options,
  });
}

export function putRequest<T>(path: string, body?: unknown, options?: RequestOptions) {
  return sendRequest<T>(path, {
    method: 'PUT',
    body: body instanceof FormData ? body : JSON.stringify(body),
    ...options,
  });
}

export function patchRequest<T>(path: string, body?: unknown, options?: RequestOptions) {
  return sendRequest<T>(path, {
    method: 'PATCH',
    body: body instanceof FormData ? body : JSON.stringify(body),
    ...options,
  });
}

export function deleteRequest<T>(path: string, body?: unknown, options?: RequestOptions) {
  const isOptionsObject = body && typeof body === 'object' && !Array.isArray(body) && ('timeoutMs' in body || 'headers' in body || 'signal' in body);
  const resolvedBody = isOptionsObject ? undefined : body;
  const resolvedOptions = isOptionsObject ? (body as RequestOptions) : options;

  return sendRequest<T>(path, {
    method: 'DELETE',
    ...(resolvedBody !== undefined ? { body: resolvedBody instanceof FormData ? resolvedBody : JSON.stringify(resolvedBody) } : {}),
    ...resolvedOptions,
  });
}

export async function requestOrThrow<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await sendRequest<T>(path, options);
  if (!res.success) {
    const code =
      res.details && typeof res.details.code === 'string'
        ? res.details.code
        : undefined;
    throw new ApiError({
      message: res.message || fallbackMessage(res.statusCode || 500),
      status: res.statusCode || 500,
      code,
      details: res.details ?? null,
      errors: res.errors ?? null,
    });
  }
  return res.data as T;
}

export function getOrThrow<T>(path: string, options?: RequestOptions): Promise<T> {
  return requestOrThrow<T>(path, { method: 'GET', ...options });
}

export function postOrThrow<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return requestOrThrow<T>(path, {
    method: 'POST',
    body: body instanceof FormData ? body : JSON.stringify(body),
    ...options,
  });
}

export function patchOrThrow<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return requestOrThrow<T>(path, {
    method: 'PATCH',
    body: body instanceof FormData ? body : JSON.stringify(body),
    ...options,
  });
}

export function deleteOrThrow<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  const isOptionsObject = body && typeof body === 'object' && !Array.isArray(body) && ('timeoutMs' in body || 'headers' in body || 'signal' in body);
  const resolvedBody = isOptionsObject ? undefined : body;
  const resolvedOptions = isOptionsObject ? (body as RequestOptions) : options;

  return requestOrThrow<T>(path, {
    method: 'DELETE',
    ...(resolvedBody !== undefined ? { body: resolvedBody instanceof FormData ? resolvedBody : JSON.stringify(resolvedBody) } : {}),
    ...resolvedOptions,
  });
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idemp_${Math.random().toString(36).slice(2, 14)}_${Date.now()}`;
}
