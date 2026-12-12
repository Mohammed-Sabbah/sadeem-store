import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planEditOptions, snapshotOptions } from './editOptionPlan.ts';
const snap = (values) => snapshotOptions(Object.keys(values), values);
const row = (id, attributes, extra = {}) => ({ id, dbId: id, attributes, price: 30, compareAtPrice: 40, stock: 4, ...extra });

test('explicit deselection previews removals while preserving simple, manual and mixed legacy rows', () => {
  const rows = [row('white', {color:'white'}), row('black', {color:'black'}), row('simple', {}), row('manual', {color:'white'}, {source:'manual'}), row('legacy', {size:'L'})];
  const plan = planEditOptions(snap({color:['white','black']}), snap({color:['black','red']}), rows);
  assert.deepEqual(plan.removals.map((item) => item.id), ['white']);
  assert.deepEqual(plan.additions, [{color:'red'}]);
  assert.equal(plan.valid, true);
});

test('reselecting a removed row restores its identity and edited fields instead of adding a duplicate', () => {
  const saved = row('white', {color:'white'}, {price:55, stock:7, image:'cover'});
  const plan = planEditOptions(snap({color:['black']}), snap({color:['black','white']}), [row('black',{color:'black'})], [saved]);
  assert.deepEqual(plan.additions, []);
  assert.deepEqual(plan.restored, [saved]);
});

test('empty selection cannot apply and removal-only remains valid', () => {
  const applied = snap({color:['white','black']});
  const rows = [row('white',{color:'white'}), row('black',{color:'black'})];
  assert.equal(planEditOptions(applied, snap({}), rows).valid, false);
  const plan = planEditOptions(applied, snap({color:['black']}), rows);
  assert.equal(plan.valid, true);
  assert.deepEqual(plan.additions, []);
  assert.deepEqual(plan.removals.map((item) => item.id), ['white']);
});
