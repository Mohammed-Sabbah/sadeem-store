import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupStoreProducts } from './storeSections.ts';

const sections = [
  { _id: 'beverages', name: 'Beverages' },
  { _id: 'mains', name: 'Mains' },
  { _id: 'empty', name: 'Empty' },
];
const products = [
  { id: 'a', sectionId: 'mains' },
  { id: 'b', sectionId: 'beverages' },
  { id: 'c', sectionId: 'removed' },
  { id: 'd', sectionId: 'mains' },
  { id: 'e' },
];

test('groups preserve merchant order, in-group order, and unresolved products at the end', () => {
  const groups = groupStoreProducts(sections, products);
  assert.deepEqual(groups.map(group => group._id), ['beverages', 'mains', 'unassigned']);
  assert.deepEqual(groups.map(group => group.products.map(product => product.id)), [['b'], ['a', 'd'], ['c', 'e']]);
});

test('a filtered subset only shows groups with matching products and retains the default grid without useful sections', () => {
  assert.deepEqual(groupStoreProducts([], products), []);
  assert.deepEqual(groupStoreProducts(sections, [{ id: 'e' }]), []);
  assert.deepEqual(groupStoreProducts(sections, products.filter(product => product.id === 'd')).map(group => group._id), ['mains']);
});
