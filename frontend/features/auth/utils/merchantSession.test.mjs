import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../../..');
// Execute the actual TypeScript modules; stubs below isolate HTTP/React, never the database.
function sourceLoader(stubs = {}, globals = {}) {
  const cache = new Map();
  const context = vm.createContext({ URL, URLSearchParams, AbortController, setTimeout, clearTimeout, ...globals });
  function load(file) {
    file = path.resolve(root, file);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} };
    cache.set(file, mod);
    const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText;
    const localRequire = (name) => {
      if (name in stubs) return stubs[name];
      if (name.startsWith('@/')) return load(name.slice(2) + (name.endsWith('AuthContext') ? '.tsx' : '.ts'));
      if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name + '.ts')));
      return require(name);
    };
    vm.runInContext(`(function(require,module,exports){${compiled}\n})`, context, { filename: file })(localRequire, mod, mod.exports);
    return mod.exports;
  }
  return load;
}

const eligible = {
  user: { role: 'seller', status: 'active', isDeleted: false },
  store: { status: 'active', approveStatus: 'approved', isDeleted: false },
};
const helpers = sourceLoader()('features/auth/utils/merchantSession.ts');

test('merchant return retains deep link/query and rejects external, ambiguous and auth destinations', () => {
  assert.equal(helpers.merchantReturnPath('/merchant/products/123?tab=stock&q=a%20b'), '/merchant/products/123?tab=stock&q=a%20b');
  for (const value of ['//evil.test', '/\\evil.test', '/merchantish', '/merchant/../auth/login', '/merchant/%5c/evil', '/merchant/%252f', '/merchant/join', '/merchant/pending-approval', '/merchant/\nfoo', 'https://evil.test']) {
    assert.equal(helpers.merchantReturnPath(value), null, value);
  }
});

test('session schema requires actual seller store fields and rejects unknown backend roles', () => {
  assert.equal(helpers.merchantSessionSchema.safeParse(eligible).success, true);
  for (const value of [{ user: eligible.user }, { ...eligible, store: { approveStatus: 'approved' } }, { ...eligible, user: { ...eligible.user, role: 'merchant' } }]) {
    assert.equal(helpers.merchantSessionSchema.safeParse(value).success, false);
  }
});

async function guarded(url, result, cookie = '') {
  const calls = [];
  const load = sourceLoader({ '@/shared/lib/coreApi': { getRequest: async (...args) => { calls.push(args); return result; } } });
  const { NextRequest } = require('next/server');
  const response = await load('proxy.ts').proxy(new NextRequest('http://localhost:3000' + url, { headers: { cookie } }));
  return { response, calls };
}

test('proxy protects eligible workspace and leaves public join without backend call', async () => {
  const { response, calls } = await guarded('/merchant/products?q=x', { success: true, data: eligible }, 'accessToken=present');
  assert.equal(response.headers.get('x-middleware-next'), '1');
  assert.equal(calls[0][0], '/api/auth/me');
  assert.equal(calls[0][1].headers.Cookie, 'accessToken=present');
  assert.equal(calls[0][1].cache, 'no-store');
  assert.equal(calls[0][1]._retry, true);
  assert.equal((await guarded('/merchant/join', null)).calls.length, 0);
  const pending = await guarded('/merchant/pending-approval', null);
  assert.equal(pending.response.headers.get('x-middleware-next'), '1');
  assert.equal(pending.calls.length, 0);
});

test('nonmerchant sections require a session cookie and preserve the login return path', async () => {
  for (const prefix of ['/admin', '/driver', '/checkout', '/orders', '/account']) {
    for (const destination of [prefix, prefix + '/details?page=2&q=a%20b']) {
      const { response, calls } = await guarded(destination, null);
      assert.equal(response.status, 307);
      const login = new URL(response.headers.get('location'));
      assert.equal(login.pathname, '/auth/login');
      assert.equal(login.searchParams.get('redirect'), destination);
      assert.equal(login.searchParams.has('recovery'), false);
      assert.deepEqual(calls, []);

      for (const cookie of ['accessToken=present', 'refreshToken=present']) {
        const allowed = await guarded(destination, null, cookie);
        assert.equal(allowed.response.headers.get('x-middleware-next'), '1');
        assert.deepEqual(allowed.calls, []);
      }
    }
  }
});

test('proxy guards whole path segments and leaves similar public prefixes alone', async () => {
  for (const pathname of ['/administration', '/drivers', '/checkout-info', '/orders-archive', '/accounting', '/merchantish']) {
    const { response, calls } = await guarded(pathname, null);
    assert.equal(response.headers.get('x-middleware-next'), '1');
    assert.deepEqual(calls, []);
  }
});

test('proxy recovery preserves destination; return marker prevents a second attempt', async () => {
  const failure = { success: false, statusCode: 401, details: { status: 'fail', msg: 'Invalid or expired access token' } };
  const first = await guarded('/merchant/products/abc?tab=stock', failure, 'refreshToken=present');
  const login = new URL(first.response.headers.get('location'));
  assert.equal(login.searchParams.get('redirect'), '/merchant/products/abc?tab=stock');
  assert.equal(login.searchParams.get('recovery'), 'merchant');
  const second = await guarded('/merchant/products/abc?tab=stock&__merchant_recovery=1', failure, 'refreshToken=present');
  const retryLogin = new URL(second.response.headers.get('location'));
  assert.equal(retryLogin.searchParams.has('recovery'), false);
  assert.equal(retryLogin.searchParams.get('session'), 'recovery_failed');
  assert.equal(retryLogin.searchParams.get('redirect'), '/merchant/products/abc?tab=stock');
  const valid = await guarded('/merchant/products/abc?tab=stock&__merchant_recovery=1', { success: true, data: eligible });
  assert.equal(new URL(valid.response.headers.get('location')).pathname, '/merchant/products/abc');
  assert.equal(new URL(valid.response.headers.get('location')).search, '?tab=stock');
});

test('proxy uses generic status denials and never classifies message text', async () => {
  for (const msg of ['pending', 'revoked', 'Store not found', 'anything']) {
    const unauthorized = await guarded('/merchant/dashboard', { success: false, statusCode: 401, details: { status: 'fail', msg } });
    assert.equal(new URL(unauthorized.response.headers.get('location')).searchParams.has('recovery'), false);
    const recoverable = await guarded('/merchant/dashboard', { success: false, statusCode: 401, details: { status: 'fail', msg } }, 'refreshToken=present');
    assert.equal(new URL(recoverable.response.headers.get('location')).searchParams.get('recovery'), 'merchant');
    const denied = await guarded('/merchant/dashboard', { success: false, statusCode: 403, details: { status: 'fail', msg } }, 'refreshToken=present');
    const url = new URL(denied.response.headers.get('location'));
    assert.equal(url.searchParams.get('session'), 'access_denied');
    assert.equal(url.searchParams.has('recovery'), false);
  }
  for (const store of [{...eligible.store, approveStatus: 'pending'}, {...eligible.store, approveStatus: 'rejected'}, {...eligible.store, status: 'inActive'}, {...eligible.store, isDeleted: true}]) {
    const denied = await guarded('/merchant/dashboard', { success: true, data: {...eligible, store} });
    assert.equal(new URL(denied.response.headers.get('location')).searchParams.get('session'), 'access_denied');
  }
  const customer = await guarded('/merchant/dashboard', { success: true, data: { user: { ...eligible.user, role: 'user' } } });
  assert.equal(new URL(customer.response.headers.get('location')).pathname, '/merchant/join');
});

test('proxy returns retryable 503 for network, timeout, upstream and schema failures', async () => {
  for (const result of [{ success: false, statusCode: 500 }, { success: false, statusCode: 408 }, { success: false, statusCode: 502 }, { success: true, data: { user: { role: 'seller' } } }]) {
    assert.equal((await guarded('/merchant/dashboard', result)).response.status, 503);
  }
});

function core(fetch, browser = true) {
  return sourceLoader({}, {
    process: { env: { BACKEND_URL: 'http://backend.example' } }, fetch,
    ...(browser ? { window: { dispatchEvent() {} }, CustomEvent: class {} } : {}),
  })('shared/lib/coreApi.ts');
}
const json = (status, body) => new Response(JSON.stringify(body), { status });

test('concurrent browser session checks share exactly one refresh and retry me after rotation', async () => {
  let refreshes = 0, gets = 0, rotated = false;
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  const api = core(async (url) => {
    if (url === '/api/auth/refresh') { refreshes++; await waiting; rotated = true; return json(200, { message: 'Access token refreshed' }); }
    gets++;
    return rotated ? json(200, eligible) : json(401, { status: 'fail', msg: 'Invalid or expired access token' });
  });
  const one = api.getRequest('/api/auth/me'), two = api.getRequest('/api/auth/me');
  await new Promise((resolve) => setTimeout(resolve, 5));
  release();
  assert.deepEqual((await Promise.all([one, two])).map((r) => r.success), [true, true]);
  assert.equal(refreshes, 1);
  assert.equal(gets, 4);
});

test('browser preserves generic refresh denial versus network failure', async () => {
  for (const status of [400, 401, 403, 503]) {
    let refreshes = 0;
    const api = core(async (url) => {
      if (url === '/api/auth/refresh') { refreshes++; return json(status, { status: 'fail', msg: 'generic denial' }); }
      return json(401, { status: 'fail', msg: 'Unauthorized' });
    });
    const result = await api.getRequest('/api/auth/me');
    assert.equal(result.statusCode, status);
    assert.equal(result.message, 'generic denial');
    assert.equal(refreshes, 1);
  }
  const api = core(async (url) => {
    if (url === '/api/auth/refresh') throw new TypeError('network unavailable');
    return json(401, { status: 'fail', msg: 'Unauthorized' });
  });
  assert.ok((await api.getRequest('/api/auth/me')).statusCode >= 500);
});

test('server coreApi never refreshes and targets configured backend only', async () => {
  const calls = [];
  const api = core(async (url) => { calls.push(url); return json(401, { status: 'fail', msg: 'Unauthorized' }); }, false);
  await api.getRequest('/api/auth/me');
  assert.deepEqual(calls, ['http://backend.example/api/auth/me']);
});


function reactHarness() {
  const effects = [], updates = [];
  let cacheClears = 0;
  const queryClient = { clear: () => { cacheClears++; } };
  const react = {
    createContext: () => ({ Provider: 'Provider' }),
    createElement: (_type, props) => ({ props }),
    useState: (initial) => [initial, (value) => updates.push(value)],
    useRef: (value) => ({ current: value }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useEffect: (fn) => effects.push(fn),
  };
  const query = { useQueryClient: () => queryClient };
  return { react, effects, updates, query, cacheClears: () => cacheClears };
}

test('provider startup/StrictMode and explicit recovery join one in-flight check, then allow a fresh check', async () => {
  const h = reactHarness();
  let requests = 0, release;
  const result = new Promise((resolve) => { release = resolve; });
  const load = sourceLoader({ react: h.react, '@tanstack/react-query': h.query, '@/features/auth/services/auth.service': { authService: { getMe: () => { requests++; return result; } } } }, { location: { pathname: '/merchant/dashboard' } });
  const provider = load('context/AuthContext.tsx').AuthProvider({ children: null });
  const first = provider.props.value.checkSession();
  h.effects[0]();
  h.effects[0]();
  assert.equal(provider.props.value.checkSession(), first);
  assert.equal(requests, 1);
  release({ success: true, data: eligible });
  assert.equal((await first).success, true);
  await provider.props.value.checkSession();
  assert.equal(requests, 2);
});

test('offline view startup does not check the live session', () => {
  const h = reactHarness();
  let requests = 0;
  const load = sourceLoader({
    react: h.react,
    '@tanstack/react-query': h.query,
    '@/features/auth/services/auth.service': { authService: { getMe: () => { requests++; } } },
  }, { location: { pathname: '/offline-view' } });
  load('context/AuthContext.tsx').AuthProvider({ children: null });
  h.effects[0]();
  assert.equal(requests, 0);
});

test('a late session check cannot restore an older user after logout or account switch', async () => {
  for (const transition of ['logout', 'switch']) {
    const h = reactHarness();
    let release;
    const result = new Promise((resolve) => { release = resolve; });
    const load = sourceLoader({ react: h.react, '@tanstack/react-query': h.query, '@/features/auth/services/auth.service': { authService: { getMe: () => result, logout: async () => {} } } });
    const provider = load('context/AuthContext.tsx').AuthProvider({ children: null });
    const pending = provider.props.value.checkSession();
    if (transition === 'logout') await provider.props.value.logout();
    else provider.props.value.setSessionUser({ id: 'new', role: 'seller', status: 'active' });
    const count = h.updates.length;
    assert.equal(h.cacheClears(), 1);
    release({ success: true, data: { user: { id: 'old', role: 'seller', status: 'active' } } });
    await pending;
    assert.equal(h.updates.length, count);
  }
});

test('session checks do not read the old cookie while logout is pending', async () => {
  const h = reactHarness();
  let release, requests = 0;
  const logout = new Promise((resolve) => { release = resolve; });
  const load = sourceLoader({ react: h.react, '@tanstack/react-query': h.query, '@/features/auth/services/auth.service': { authService: { getMe: async () => { requests++; return { success: true, data: eligible }; }, logout: () => logout } } });
  const provider = load('context/AuthContext.tsx').AuthProvider({ children: null });
  const pending = provider.props.value.logout();
  assert.equal(h.cacheClears(), 1);
  assert.equal((await provider.props.value.checkSession()).success, false);
  assert.equal(requests, 0);
  release();
  await pending;
  assert.equal(h.cacheClears(), 1);
  await provider.props.value.checkSession();
  assert.equal(requests, 1);
});

function loginHarness(result, initialHref = 'http://localhost:3000/auth/login?recovery=merchant&redirect=%2Fmerchant%2Fproducts%2F123%3Fq%3Da%2520b') {
  const h = reactHarness();
  const navigations = [], errors = [];
  let checks = 0;
  const window = { location: { href: initialHref, origin: 'http://localhost:3000', replace: (url) => navigations.push(url) }, history: { replaceState(_state, _title, url) { window.location.href = new URL(url, window.location.origin).href; } } };
  const load = sourceLoader({
    react: h.react,
    'next/navigation': { useRouter: () => ({ replace: (url) => navigations.push(url), push: (url) => navigations.push(url) }), useSearchParams: () => new URL(initialHref).searchParams },
    'react-hook-form': { useForm: () => ({ register() {}, handleSubmit: (fn) => fn, setError: (_field, value) => errors.push(value.message), formState: { errors: {}, isSubmitting: false } }) },
    '@hookform/resolvers/zod': { zodResolver() {} },
    '../schemas/auth.schema': { normalizePalestinianPhoneClient: (phone) => phone },
    '../services/auth.service': { authService: { login: async () => result } },
    '@/context/AuthContext': { useAuth: () => ({ setSessionUser() {}, checkSession: () => { checks++; return result; } }) },
    './useVerifyPhone': { persistPendingVerification() {} },
  }, { window });
  const hook = load('features/auth/hooks/useLogin.ts').useLogin();
  return { ...h, hook, window, navigations, errors, checks: () => checks };
}

test('login recovery consumes its mode once under effect replay and revalidates the original deep link', async () => {
  let release;
  const h = loginHarness(new Promise((resolve) => { release = resolve; }));
  h.effects[0]();
  h.effects[0]();
  assert.equal(h.checks(), 1);
  assert.equal(new URL(h.window.location.href).searchParams.has('recovery'), false);
  release({ success: true, data: eligible });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const destination = new URL(h.navigations[0]);
  assert.equal(destination.pathname, '/merchant/products/123');
  assert.equal(destination.searchParams.get('q'), 'a b');
  assert.equal(destination.searchParams.get('__merchant_recovery'), '1');
});

test('completed recovery cannot redirect a user who navigated away', async () => {
  let release;
  const h = loginHarness(new Promise((resolve) => { release = resolve; }));
  h.effects[0]();
  h.window.location.href = 'http://localhost:3000/';
  release({ success: true, data: eligible });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(h.navigations, []);
});

test('ordinary login retains existing error mapping and customer destination', async () => {
  const h = loginHarness({ success: false, statusCode: 401, message: 'Invalid credentials' }, 'http://localhost:3000/auth/login');
  await h.hook.handleSubmit({ phoneNumber: 'unit', password: 'unit' });
  assert.equal(h.errors[0], 'رقم الجوال أو كلمة المرور غير صحيحة');
  assert.deepEqual(h.navigations, []);
  const customer = loginHarness({ success: true, data: { user: { role: 'user' } } }, 'http://localhost:3000/auth/login?redirect=%2Fcheckout%3Fstep%3D2');
  await customer.hook.handleSubmit({ phoneNumber: 'unit', password: 'unit' });
  assert.deepEqual(customer.navigations, ['/checkout?step=2']);
});

test('recovery uses generic Arabic access denial for current 403 contract', async () => {
  const h = loginHarness(Promise.resolve({ success: false, statusCode: 403, message: 'arbitrary message' }));
  h.effects[0]();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(h.updates.includes(helpers.merchantSessionMessage('access_denied')));
  assert.deepEqual(h.navigations, []);
});
