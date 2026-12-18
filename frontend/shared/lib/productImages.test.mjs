import test from 'node:test';
import assert from 'node:assert/strict';
import { productDetailImage, productImageUrl } from './productImages.ts';

const base = 'https://res.cloudinary.com/store/image/upload/';

test('limits product and variant delivery widths without modifying the asset path', () => {
  for (const path of ['products/a.jpg', 'variants/b.png', 'c.webp']) {
    const src = base + 'v123/' + path;
    for (const [preset, width] of Object.entries({ thumbnail: 96, cart: 160, card: 400, detail: 900, zoom: 1600 })) {
      assert.equal(productImageUrl(src, preset), base + 'c_limit,w_' + width + ',f_auto,q_auto/v123/' + path);
    }
    const detail = productDetailImage(src);
    assert.equal(detail.src, productImageUrl(src, 'detail'));
    assert.equal(detail.srcSet, productImageUrl(src, 'card') + ' 400w, ' + detail.src + ' 900w');
  }
});

test('does not rewrite previews, third-party images, signed or transformed URLs', () => {
  for (const src of [
    '/placeholder_product.svg', 'blob:local', 'data:image/png;base64,AAA=',
    'https://res.cloudinary.com.example.org/store/image/upload/v123/products/a.jpg',
    base + 'v123/proofImages/a.jpg', base + 'v123/products/a.jpg?token=secret',
    base + 's--signature--/v123/products/a.jpg', base + 'w_400/v123/products/a.jpg',
  ]) {
    assert.deepEqual(productDetailImage(src), { src });
  }
});
