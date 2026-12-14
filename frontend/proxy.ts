import { NextResponse, type NextRequest } from 'next/server';
import { getRequest } from '@/shared/lib/coreApi';
import { merchantReturnPath, merchantSessionSchema } from '@/features/auth/utils/merchantSession';

const RECOVERY_PARAM = '__merchant_recovery';
const COOKIE_GUARD_PREFIXES = ['/admin', '/driver', '/checkout', '/orders', '/account'];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname !== '/merchant' && !pathname.startsWith('/merchant/')) {
    const requiresCookie = COOKIE_GUARD_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
    );
    if (!requiresCookie || request.cookies.has('accessToken') || request.cookies.has('refreshToken')) {
      return NextResponse.next();
    }

    const loginUrl = new URL('/auth/login', request.url);
    loginUrl.searchParams.set('redirect', pathname + search);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === '/merchant/join' || pathname === '/merchant/join/') return NextResponse.next();

  const cleanUrl = request.nextUrl.clone();
  const recoveryAttempted = cleanUrl.searchParams.has(RECOVERY_PARAM);
  if (recoveryAttempted) cleanUrl.searchParams.delete(RECOVERY_PARAM);
  const returnPath = merchantReturnPath(`${pathname}${recoveryAttempted ? cleanUrl.search : search}`) || '/merchant/dashboard';
  const loginUrl = new URL('/auth/login', request.url);
  loginUrl.searchParams.set('redirect', returnPath);
  const unavailable = () => NextResponse.json(
    { message: 'تعذر الاتصال بخدمة التاجر أو التحقق من الجلسة. يرجى المحاولة لاحقاً.' },
    { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } },
  );

  const session = await getRequest<unknown>('/api/auth/me', {
    headers: { Cookie: request.headers.get('cookie') || '' },
    cache: 'no-store',
    _retry: true,
  });

  if (!session.success) {
    if (session.statusCode !== 401 && session.statusCode !== 403) return unavailable();
    if (session.statusCode === 401 && request.cookies.has('refreshToken')) {
      if (!recoveryAttempted) {
        loginUrl.searchParams.set('recovery', 'merchant');
        const response = NextResponse.redirect(loginUrl);
        return response;
      }
      loginUrl.searchParams.set('session', 'recovery_failed');
    } else if (session.statusCode === 403) {
      loginUrl.searchParams.set('session', 'access_denied');
    }
    return NextResponse.redirect(loginUrl);
  }

  const parsed = merchantSessionSchema.safeParse(session.data);
  if (!parsed.success) return unavailable();
  const { user, store } = parsed.data;
  if (user.role !== 'seller') return NextResponse.redirect(new URL('/merchant/join', request.url));
  if (user.status !== 'active' || user.isDeleted || store?.status !== 'active' ||
      store.approveStatus !== 'approved' || store.isDeleted) {
    loginUrl.searchParams.set('session', 'access_denied');
    return NextResponse.redirect(loginUrl);
  }

  // The legacy pending page uses local demo state; eligible sellers use the real workspace.
  const response = pathname.replace(/\/$/, '') === '/merchant/pending-approval'
    ? NextResponse.redirect(new URL('/merchant/dashboard', request.url))
    : NextResponse.next();
  if (recoveryAttempted && pathname.replace(/\/$/, '') !== '/merchant/pending-approval') {
    return NextResponse.redirect(cleanUrl);
  }
  return response;
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/merchant/:path*',
    '/driver/:path*',
    '/checkout/:path*',
    '/orders/:path*',
    '/account/:path*',
  ],
};
