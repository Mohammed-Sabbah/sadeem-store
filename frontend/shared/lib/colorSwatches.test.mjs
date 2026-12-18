import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveColorSwatch as resolve } from './colorSwatches.ts';

test('all suggested catalog colors have previews', () => {
  const colors = new Set([
    'أبيض', 'أسود', 'رمادي', 'رصاصي', 'أوف وايت', 'بيج', 'سكري', 'بني', 'جملي', 'كافيه', 'عسلي',
    'أزرق', 'كحلي', 'سماوي', 'تركواز', 'أخضر', 'زيتي', 'نعناعي', 'فستقي', 'أحمر', 'خمري', 'عنابي',
    'وردي', 'فوشي', 'موف', 'بنفسجي', 'أصفر', 'برتقالي', 'ذهبي', 'فضي', 'شفاف', 'متعدد الألوان',
  ]);
  assert.equal(colors.size, 32);
  for (const name of colors) {
    const swatch = resolve(name);
    if (name === 'شفاف') assert.equal(swatch.kind, 'transparent');
    else if (name === 'متعدد الألوان') assert.equal(swatch.kind, 'multicolor');
    else {
      assert.equal(swatch.kind, 'solid', name);
      assert.match(swatch.color, /^#[a-f0-9]{6}$/i);
    }
  }
});

test('Arabic spelling, diacritics and legacy English values match whole names', () => {
  for (const [name, alias] of [
    ['أسود', 'black'], ['أحمر', 'Red'], ['أبيض', 'WHITE'], ['بني', 'brown'],
    ['أزرق', 'blue'], ['أوف وايت', 'off-white'], ['كحلي', ' Navy_Blue '],
    ['أصفر', 'اَصْفَـر'], ['أخضر زيتي ملكي', 'زيتي'], ['جملي', 'camel'],
    ['كحلي داكن', 'dark navy'], ['هافان', 'havana brown'], ['برتقالي شمسي', 'solar orange'],
  ]) {
    assert.equal(resolve(name).kind, 'solid');
    assert.deepEqual(resolve(name), resolve(alias));
  }
  assert.equal(resolve('multi-color').kind, 'multicolor');
  assert.equal(resolve('transparent').kind, 'transparent');
  assert.notDeepEqual(resolve('كحلي داكن'), resolve('كحلي'));
});

test('unknown names, shade numbers and partial matches never get a guessed color', () => {
  for (const name of ['', 'أزرق ضبابي خاص', 'زيتي ترابي', 'Navy 02', '03', 'constructor', '#xyz', 'rgb(1)', 'url(test)']) {
    assert.deepEqual(resolve(name), { kind: 'unknown' });
  }
});

test('existing literal hex and RGB colors remain usable', () => {
  for (const color of ['#abc', '#FAF7F2', '#ffaabb80', 'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)', 'rgb(0 10 20 / 50%)']) {
    assert.deepEqual(resolve(color), { kind: 'solid', color });
  }
});
