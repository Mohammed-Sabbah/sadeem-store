import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as jsx from 'react/jsx-runtime';
import ts from 'typescript';

function sliderHarness({ reducedMotion = false } = {}) {
  const moves = [];
  const track = {
    firstElementChild: { getBoundingClientRect: () => ({ width: 200 }) },
    scrollBy: options => moves.push(options),
  };
  const modules = {
    'react/jsx-runtime': jsx,
    react: { useRef: () => ({ current: track }) },
    './BudgetDealsSection.module.css': { default: {} },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL('./BudgetDealsSlider.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports, require: key => modules[key],
    getComputedStyle: () => ({ columnGap: '12px' }),
    window: { matchMedia: () => ({ matches: reducedMotion }) },
  });
  const render = () => exports.BudgetDealsSlider({ children: 'cards' });
  return { render, moves };
}

test('RTL keyboard arrows scroll by a card and respect reduced motion', () => {
  const h = sliderHarness({ reducedMotion: true });
  const viewport = h.render().props.children;
  const target = {};
  viewport.props.onKeyDown({ target, currentTarget: target, key: 'ArrowLeft', preventDefault() {} });
  assert.equal(h.moves[0].left, -212);
  assert.equal(h.moves[0].behavior, 'instant');
  viewport.props.onKeyDown({ target, currentTarget: target, key: 'ArrowRight', preventDefault() {} });
  assert.equal(h.moves[1].left, 212);
});

test('slider renders only the track and leaves keyboard events inside cards untouched', () => {
  const h = sliderHarness();
  const viewport = h.render().props.children;
  assert.equal(viewport.type, 'div');
  assert.equal(viewport.props.children, 'cards');
  const target = {};
  viewport.props.onKeyDown({ target: {}, currentTarget: target, key: 'ArrowLeft', preventDefault: () => assert.fail('nested control intercepted') });
  assert.equal(h.moves.length, 0);
  viewport.props.onKeyDown({ target, currentTarget: target, key: 'ArrowLeft', preventDefault() {} });
  assert.equal(h.moves[0].left, -212);
  assert.equal(h.moves[0].behavior, 'smooth');
});
