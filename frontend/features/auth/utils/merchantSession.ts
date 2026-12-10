import { z } from 'zod';
import { sanitizeRedirectPath } from './authRedirect';

export const merchantSessionSchema = z.object({
  user: z.object({
    role: z.enum(['user', 'seller', 'driver', 'admin']),
    status: z.enum(['active', 'inActive', 'pendingApproval']),
    isDeleted: z.boolean(),
  }),
  store: z.object({
    status: z.enum(['active', 'inActive', 'pendingApproval']),
    approveStatus: z.enum(['approved', 'pending', 'rejected']),
    isDeleted: z.boolean(),
  }).optional(),
}).refine((session) => session.user.role !== 'seller' || Boolean(session.store));

export function merchantReturnPath(value?: string | null): string | null {
  const path = sanitizeRedirectPath(value);
  if (!path || /[\\\u0000-\u0020]/.test(path)) return null;
  let url: URL;
  try {
    url = new URL(path, 'https://sadeem.invalid');
    const decoded = decodeURIComponent(url.pathname);
    if (url.origin !== 'https://sadeem.invalid' || decoded.startsWith('//') || /[\\%\u0000-\u0020]/.test(decoded)) return null;
  } catch {
    return null;
  }
  const pathname = url.pathname;
  if (pathname !== '/merchant' && !pathname.startsWith('/merchant/')) return null;
  if (['/merchant/join', '/merchant/pending-approval'].includes(pathname.replace(/\/$/, ''))) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

export function merchantSessionMessage(reason?: unknown): string | null {
  switch (reason) {
    case 'access_denied': return 'تعذر السماح بالدخول إلى لوحة التاجر بهذا الحساب. يرجى التواصل مع الإدارة.';
    case 'recovery_failed': return 'تعذر استعادة جلسة التاجر. يرجى تسجيل الدخول مجدداً أو المحاولة لاحقاً.';
    default: return null;
  }
}
