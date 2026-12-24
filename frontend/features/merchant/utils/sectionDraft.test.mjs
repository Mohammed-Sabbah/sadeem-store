import test from 'node:test';
import assert from 'node:assert/strict';
import { initialSectionQuery, checkName, reorder, toggleSelection, unassignedCount } from './sectionDraft.ts';

const list = [{ _id: 'a', name: 'Drinks' }, { _id: 'b', name: 'وجبات' }];
test('section names are trimmed, unique and bounded, including rename and store capacity', () => {
  assert.equal(checkName([], '  شاي  ').name, 'شاي');
  assert.ok(checkName([], '   ').error);
  assert.equal(checkName(list, ' DRINKS ').duplicate, list[0]);
  assert.equal(checkName(list, 'drinks', 'a').error, '');
  assert.equal(checkName([], 'ب'.repeat(80)).error, '');
  assert.ok(checkName([], 'ب'.repeat(81)).error);
  assert.ok(checkName(Array(50).fill(list[0]), 'جديد').error);
});

test('reorder keeps stable IDs and cancel leaves the source intact', () => {
  assert.deepEqual(reorder(list, 1, 0).map(s => s._id), ['b', 'a']);
  assert.equal(reorder(list, 0, -1), list);
  assert.equal(list[0]._id, 'a');
});

test('search and page selections overlap without duplicates and respect the batch limit', () => {
  let ids = toggleSelection([], ['a', 'b']);
  ids = toggleSelection(ids, ['b', 'c']);
  assert.deepEqual(ids, ['a', 'b', 'c']);
  assert.deepEqual(toggleSelection(ids, ['a', 'b']), ['c']);
  const full = Array.from({ length: 100 }, (_, i) => String(i));
  assert.equal(toggleSelection(full, ['other']), full);
  assert.equal(toggleSelection(full, ['1']).length, 99);
});

test('add products starts on unassigned only when some exist, including deleted references', () => {
  for (const counts of [{ null: 2 }, { retired: 1 }]) {
    const params = initialSectionQuery('a', list, counts);
    assert.equal(params.get('sectionId'), 'unassigned');
    assert.equal(params.get('excludeSectionId'), 'a');
    assert.equal(params.get('limit'), '100');
  }
  for (const counts of [undefined, {}, { a: 12, b: 3 }]) {
    assert.equal(initialSectionQuery('a', list, counts).has('sectionId'), false);
  }
});

test('counts include missing and deleted section references exactly once', () => {
  assert.equal(unassignedCount(list, { a: 1, b: 2, null: 3, deleted: 4 }), 7);
});
