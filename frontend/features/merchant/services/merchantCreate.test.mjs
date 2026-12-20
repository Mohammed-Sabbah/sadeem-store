import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(new URL('./merchant.service.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
class FakeFormData {
  entries = [];
  append(key, value) { this.entries.push([key, value]); }
  get(key) { return this.entries.find(([k]) => k === key)?.[1]; }
  getAll(key) { return this.entries.filter(([k]) => k === key).map(([, v]) => v); }
}
function serviceWith(api) {
  const exports = {};
  vm.runInNewContext(compiled, { exports, FormData: FakeFormData, URLSearchParams, console, require: (id) => id.includes('coreApi') ? api : {} });
  exports.merchantService.mapProductItem = (p) => p;
  exports.merchantService.getProductById = async () => ({ success: false });
  return exports.merchantService;
}

test('editor resolves only unfiltered seller pages and never falls back to public product', async () => {
  const paths = [];
  const service = serviceWith({ getRequest: async (path) => {
    paths.push(path);
    const page = Number(new URL(path, 'https://example.test').searchParams.get('page'));
    return { success: true, data: { products: page === 2 ? [{ _id: 'wanted' }] : [], pagination: { totalPages: 2 } } };
  } });
  const result = await service.getEditorProductById('wanted', 'page=1&search=hidden&status=active');
  assert.equal(result.data._id, 'wanted');
  assert.equal(paths.length, 2);
  assert.ok(paths.every((path) => path.startsWith('/api/products/seller?') && !path.includes('search=') && !path.includes('status=')));
});
function form(count = 9) {
  return { name: 'Product', categoryId: 'category', isSimple: false, imageFiles: ['cover-file', 'selected-file'], images: ['cover-preview', 'selected-preview'], variants: Array.from({ length: count }, (_, i) => ({ attributes: { Size: i + 1, Color: 'Red' }, price: 10, stock: 1, image: 'selected-preview', status: i === 0 ? 'inActive' : 'active' })) };
}

test('maps reordered response by typed attributes and retries only the rejected multipart batch', async () => {
  const input = form();
  input.variants.forEach((row, i) => { row.image = 'blob:' + i; row.imageFile = 'file-' + i; });
  const calls = [];
  const api = {
    postRequest: async (_path, body) => { calls.push(['post', body]); return { success: true, data: { product: { _id: 'product', variants: input.variants.map((v, i) => ({ _id: `id${i}`, attributes: { color: 'Red', size: i + 1 } })).reverse() } } }; },
    patchRequest: async (path, body) => { calls.push(['patch', path, body]); return calls.filter(([kind]) => kind === 'patch').length !== 2 ? { success: true } : { success: false, statusCode: 400, message: 'failed' }; },
  };
  const service = serviceWith(api);
  const session = { completed: 0 };
  const first = await service.createProduct(input, session);
  assert.equal(first.success, false);
  assert.equal(session.productId, 'product');
  assert.equal(session.completed, 1);
  const firstBatch = calls[1][2];
  assert.deepEqual(JSON.parse(firstBatch.get('variants')).map((v) => v.variantId), Array.from({ length: 8 }, (_, i) => `id${i}`));
  assert.equal(firstBatch.getAll('image').length, 8);
  assert.ok(firstBatch.getAll('image').every((file, i) => file === 'file-' + i));
  assert.equal(JSON.parse(firstBatch.get('variants'))[0].status, 'inActive');
  const second = await service.createProduct(input, session);
  assert.equal(second.success, true);
  assert.equal(calls.filter(([kind]) => kind === 'post').length, 1);
  assert.equal(calls.filter(([kind]) => kind === 'patch').length, 3);
  assert.deepEqual(JSON.parse(calls[3][2].get('variants')).map((v) => v.variantId), ['id8']);
});

test('unknown POST outcome is blocked from retrying the create request', async () => {
  let posts = 0;
  const service = serviceWith({ postRequest: async () => { posts++; return { success: false, statusCode: 408 }; } });
  const session = { completed: 0 };
  assert.equal((await service.createProduct(form(1), session)).success, false);
  assert.equal((await service.createProduct(form(1), session)).success, false);
  assert.equal(posts, 1);
});

test('a thrown POST or unconfirmed image update cannot be replayed', async () => {
  const input = form(1);
  let posts = 0;
  const thrown = serviceWith({ postRequest: async () => { posts++; throw new Error('network'); } });
  const unknownPost = { completed: 0 };
  assert.equal((await thrown.createProduct(input, unknownPost)).success, false);
  assert.equal((await thrown.createProduct(input, unknownPost)).success, false);
  assert.equal(posts, 1);

  let patches = 0;
  const service = serviceWith({
    postRequest: async () => {
      posts++;
      return { success: true, data: { product: { _id: 'product', variants: [{ _id: 'variant', attributes: input.variants[0].attributes }] } } };
    },
    patchRequest: async () => { patches++; return { success: false, statusCode: 408 }; },
  });
  const unknownPatch = { completed: 0 };
  assert.equal((await service.createProduct(input, unknownPatch)).success, false);
  assert.equal((await service.createProduct(input, unknownPatch)).success, false);
  assert.equal(unknownPatch.productId, 'product');
  assert.equal(patches, 1);
  assert.equal(posts, 2);
});

test('new variants with images use ordered multipart files and default-image additions use JSON', async () => {
  const bodies = [];
  const service = serviceWith({ postRequest: async (_path, body) => { bodies.push(body); return { success: true }; } });
  const rows = [{ attributes: { size: 1 }, price: 10, stock: 0 }, { attributes: { size: 2 }, price: 20, stock: 1 }];
  await service.batchCreateVariants('product', rows, ['one', 'two']);
  await service.batchCreateVariants('product', rows);
  assert.deepEqual(JSON.parse(bodies[0].get('variants')), rows);
  assert.deepEqual(bodies[0].getAll('image'), ['one', 'two']);
  assert.equal(bodies[1], rows);
});

test('removed gallery image is rejected before creating a product', async () => {
  const input = form(1);
  input.variants[0].image = 'removed-preview';
  let posts = 0;
  const service = serviceWith({ postRequest: async () => { posts++; return { success: true }; } });
  assert.equal((await service.createProduct(input, { completed: 0 })).success, false);
  assert.equal(posts, 0);
});

test('restaurant POST leaves category selection to the server and omits inventory for meals with options', async () => {
  const input = form(1);
  input.isRestaurantStore = true;
  input.variants[0].status = 'active';
  input.variants[0].attributes = { size: 'small', flavor: 'hot' };
  let sent;
  const service = serviceWith({ postRequest: async (_path, body) => {
    sent = body;
    return { success: true, data: { product: { _id: 'meal', variants: [{ _id: 'v', attributes: input.variants[0].attributes }] } } };
  } });
  assert.equal((await service.createProduct(input)).success, true);
  assert.equal(sent.get('categoryId'), undefined);
  assert.equal(sent.get('stock'), undefined);
  assert.deepEqual(JSON.parse(sent.get('variants')), [{ attributes: input.variants[0].attributes, price: 10, imageIndex: 1 }]);
});

test('cover image needs no upload and inactive status is sent as JSON', async () => {
  const input = form(1);
  input.variants[0].image = 'cover-preview';
  let update;
  const service = serviceWith({ postRequest: async () => ({ success: true, data: { product: { _id: 'product', variants: [{ _id: 'variant', attributes: input.variants[0].attributes }] } } }), patchRequest: async (_path, body) => { update = body; return { success: true }; } });
  assert.equal((await service.createProduct(input, { completed: 0 })).success, true);
  assert.equal(update instanceof FakeFormData, false);
  assert.equal(JSON.stringify(update), JSON.stringify([{ variantId: 'variant', status: 'inActive' }]));
});

test('status replay accepts only the specific no-change response', async () => {
  const input = form(1);
  input.variants[0].image = 'cover-preview';
  let message = 'unexpected failure';
  const service = serviceWith({ postRequest: async () => ({ success: true, data: { product: { _id: 'product', variants: [{ _id: 'variant', attributes: input.variants[0].attributes }] } } }), patchRequest: async () => ({ success: false, statusCode: 400, message }) });
  const session = { completed: 0 };
  assert.equal((await service.createProduct(input, session)).success, false);
  message = 'No variant fields changed';
  assert.equal((await service.createProduct(input, session)).success, true);
});

test('five gallery files serve twenty variants on POST without any image PATCH', async () => {
  const input = form(20);
  const colors = ['black', 'green', 'red', 'white', 'blue'];
  input.images = colors.map(color => 'blob:' + color);
  input.imageFiles = colors.map(color => new File([color], color + '.webp', { type: 'image/webp' }));
  input.variants.forEach((row, i) => {
    row.status = 'active';
    row.attributes = { Size: 1 + i % 4, Color: colors[Math.floor(i / 4)] };
    row.image = input.images[Math.floor(i / 4)];
  });
  let body;
  const service = serviceWith({ postRequest: async (_, data) => {
    body = data;
    return { success: true, data: { product: { _id: 'p', variants: input.variants.map((v,i) => ({ _id: String(i), attributes: v.attributes })) } } };
  } });
  assert.equal((await service.createProduct(input, { completed: 0 })).success, true);
  assert.deepEqual(body.getAll('images'), input.imageFiles);
  const variants = JSON.parse(body.get('variants'));
  assert.equal(variants.length, 20);
  assert.ok(variants.every((row, i) => row.imageIndex === Math.floor(i / 4)));
});

test('a standalone file shared across nine variants uploads once', async () => {
  const input = form();
  input.variants.forEach((row) => { row.image = 'blob:one'; row.imageFile = 'one'; });
  const patches = [];
  const service = serviceWith({
    postRequest: async () => ({ success: true, data: { product: { _id: 'p', variants: input.variants.map((v,i) => ({ _id: String(i), attributes: v.attributes })) } } }),
    patchRequest: async (_, data) => { patches.push(data); return { success: true }; },
  });
  assert.equal((await service.createProduct(input, { completed: 0 })).success, true);
  assert.equal(patches.length, 1);
  assert.deepEqual(patches[0].getAll('image'), ['one']);
  assert.deepEqual(JSON.parse(patches[0].get('variants')).map(row => row.uploadIndex), Array(9).fill(0));
});
