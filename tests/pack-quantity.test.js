import test from 'node:test';
import assert from 'node:assert/strict';
import { packQuantity, fromSaleUnits, fulfillment } from '../src/pack-quantity.js';

test('area rounds up to the permitted sale unit', () => {
  const pack = { area: 2.15, boards: 8, split: true };
  assert.deepEqual(packQuantity(59, pack), { units: 220, packs: 27, boards: 4, qty: 59.125 });
  assert.equal(packQuantity(60, pack).qty, 60.2);
  assert.equal(packQuantity(59.125, pack).units, 220);
  assert.deepEqual(packQuantity(59, { ...pack, split: false }), { units: 28, packs: 28, boards: 0, qty: 60.2 });
  assert.equal(fromSaleUnits(224 - 1, pack).boards, 7);
});

test('FM split-pack example and one extra piece', () => {
  const pack = { area: 2.2, boards: 10, split: true };
  assert.deepEqual(packQuantity(60, pack), { units: 273, packs: 27, boards: 3, qty: 60.06 });
  assert.equal(fromSaleUnits(274, pack).qty, 60.28);
  assert.equal(packQuantity(60, {...pack, split: false}).qty, 61.6);
});

test('allocate shippable stock and source the balance from the factory', () => {
  assert.deepEqual(fulfillment(100, 60), {stockQty: 60, factoryQty: 40});
  assert.deepEqual(fulfillment(100, 0), {stockQty: 0, factoryQty: 100});
  assert.deepEqual(fulfillment(60, 60), {stockQty: 60, factoryQty: 0});
  const pack = {area: 2.2, boards: 10, split: false};
  assert.deepEqual(fulfillment(61.6, 20, pack), {stockQty: 19.8, factoryQty: 41.8});
  assert.deepEqual(fulfillment(60.06, 20, {...pack, split: true}), {stockQty: 19.8, factoryQty: 40.26});
});
