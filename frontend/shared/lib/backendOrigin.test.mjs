import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const frontendRoot = path.resolve(import.meta.dirname, '../..');

function loadTs(relPath, globals = {}) {
  const cache = new Map();
  const context = vm.createContext({ URL, URLSearchParams, AbortController, setTimeout, clearTimeout, ...globals });
  function load(file) {
    const abs = path.resolve(frontendRoot, file);
    if (cache.has(abs)) return cache.get(abs).exports;
    const mod = { exports: {} };
    cache.set(abs, mod);
    const compiled = ts.transpileModule(fs.readFileSync(abs, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText;
    const localRequire = (name) => {
      if (name.startsWith('.')) {
        return load(path.relative(frontendRoot, path.resolve(path.dirname(abs), `${name}.ts`)));
      }
      return require(name);
    };
    vm.runInContext(`(function(require,module,exports){${compiled}\n})`, context, { filename: abs })(
      localRequire,
      mod,
      mod.exports,
    );
    return mod.exports;
  }
  return load(relPath);
}

const { normalizeBackendOrigin } = loadTs('shared/lib/backendOrigin.ts');

test('normalizeBackendOrigin strips trailing /api and trailing slashes without altering non-/api paths', () => {
  assert.equal(normalizeBackendOrigin(''), '');
  assert.equal(normalizeBackendOrigin('   '), '');
  assert.equal(normalizeBackendOrigin('https://api.sadeem.shop'), 'https://api.sadeem.shop');
  assert.equal(normalizeBackendOrigin('https://api.sadeem.shop/'), 'https://api.sadeem.shop');
  assert.equal(normalizeBackendOrigin('https://api.sadeem.shop/api'), 'https://api.sadeem.shop');
  assert.equal(normalizeBackendOrigin('https://api.sadeem.shop/api/'), 'https://api.sadeem.shop');
  assert.equal(normalizeBackendOrigin('https://api.sadeem.shop/API/'), 'https://api.sadeem.shop');
  assert.equal(normalizeBackendOrigin('api.sadeem.shop/api'), 'https://api.sadeem.shop');
  assert.equal(normalizeBackendOrigin('localhost:5000'), 'http://localhost:5000');
  assert.equal(normalizeBackendOrigin('localhost:5000/api'), 'http://localhost:5000');
  assert.equal(normalizeBackendOrigin('127.0.0.1:5000/api/'), 'http://127.0.0.1:5000');
  assert.equal(
    normalizeBackendOrigin('https://api.sadeem.shop/.netlify/functions/api/'),
    'https://api.sadeem.shop/.netlify/functions/api',
  );
});

test('coreApi server-side requests do not double-prefix /api when BACKEND_URL ends with /api', async () => {
  const seenUrls = [];
  const coreApi = loadTs('shared/lib/coreApi.ts', {
    process: { env: { NODE_ENV: 'production', BACKEND_URL: 'https://api.sadeem.shop/api/' } },
    fetch: async (url) => {
      seenUrls.push(url);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  const res = await coreApi.getRequest('/api/products?page=1&limit=100');
  assert.equal(res.success, true);
  assert.deepEqual(seenUrls, ['https://api.sadeem.shop/api/products?page=1&limit=100']);
});
