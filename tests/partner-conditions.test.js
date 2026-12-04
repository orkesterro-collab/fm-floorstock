import test from 'node:test';
import assert from 'node:assert/strict';
import { getDemoPartnerConditions, getPartnerConditions } from '../src/partner-conditions.js';

test('terms belong to the selected shop and samples require explicit demo selection', () => {
  assert.equal(getDemoPartnerConditions('new-shop'), null);
  assert.equal(getPartnerConditions('p-101'), null);
  assert.equal(getPartnerConditions('p-102', { shopId: 'p-101', reserveDays: 3 }), null);
  const first = getDemoPartnerConditions('p-101');
  const second = getDemoPartnerConditions('p-102');
  assert.equal(first.isDemo, true);
  assert.equal(first.prepaymentMode, 'product');
  assert.equal(first.prepaymentPercent, null);
  assert.equal(second.prepaymentMode, 'fixed');
  assert.equal(second.prepaymentPercent, 50);
  assert.deepEqual(first.stockLimit, { total: 15000, available: 10000 });
  assert.deepEqual(first.factoryLimit, { total: 5000, available: 3000 });
  assert.deepEqual(second.factoryLimit, { total: 0, available: 0 });
  assert.deepEqual(first.paymentDeferral, { total: 7000, debt: 1000, available: 6000, days: 7 });
  assert.equal(second.paymentDeferral, null);
  assert.equal(first.promotion.paymentDays, 2);
});

test('a partial record retains real zero values and never supplies example defaults', () => {
  const terms = getPartnerConditions('p-101', {
    shopId: 'p-101', reserveDays: 0, prepaymentMode: 'fixed', prepaymentPercent: 0,
    stockLimit: { total: 100, available: 0 }, storageWeekRate: 0,
    promotion: { prepaymentPercent: 0, paymentDays: 0 },
  });
  assert.equal(terms.isDemo, false);
  assert.equal(terms.reserveDays, 0);
  assert.equal(terms.prepaymentPercent, 0);
  assert.equal(terms.storageWeekRate, 0);
  assert.equal(terms.storageDays, null);
  assert.equal(terms.storageArea, null);
  assert.equal(terms.storageFrom, null);
  assert.deepEqual(terms.stockLimit, { total: 100, available: 0 });
  assert.deepEqual(terms.factoryLimit, { total: null, available: null });
  assert.deepEqual(terms.promotion, { prepaymentMode: 'fixed', prepaymentPercent: 0, paymentDays: 0, scope: null });
});

test('balances use source figures, preserve missing balances and support a reduced limit', () => {
  const from = stockLimit => getPartnerConditions('s', { shopId: 's', stockLimit }).stockLimit;
  assert.deepEqual(from({ total: 100 }), { total: 100, available: null });
  assert.deepEqual(from({ available: 80 }), { total: null, available: 80 });
  assert.deepEqual(from({ total: 4.1, used: 1.16 }), { total: 4.1, available: 2.94 });
  assert.deepEqual(from({ total: 400, used: 600 }), { total: 400, available: 0 });
  assert.deepEqual(from({ total: 400, used: 200, available: 180 }), { total: 400, available: 180 });
  assert.deepEqual(from({ total: 400, available: 1000 }), { total: 400, available: null });
});

test('payment deferral uses account debt and keeps the shipment term independent of prepayment', () => {
  const from = paymentDeferral => getPartnerConditions('s', {
    shopId: 's', prepaymentMode: 'fixed', prepaymentPercent: 100, paymentDeferral,
  }).paymentDeferral;
  assert.equal(from(), null);
  assert.equal(from({ total: -10, debt: '25', days: 2.5 }), null);
  assert.deepEqual(from({ total: 500, days: 7 }), { total: 500, debt: null, available: null, days: 7 });
  assert.deepEqual(from({ debt: 50 }), { total: null, debt: 50, available: null, days: null });
  assert.deepEqual(from({ total: 100, debt: 120 }), { total: 100, debt: 120, available: 0, days: null });
  assert.deepEqual(from({ total: 0, debt: 0, days: 0 }), { total: 0, debt: 0, available: 0, days: 0 });
  assert.equal(from({ total: 12.3, debt: 5.1 }).available, 7.2);
});

test('invalid terms stay unknown instead of appearing as zero or an unlimited allowance', () => {
  const terms = getPartnerConditions('s', {
    shopId: 's', reserveDays: -1, prepaymentMode: 'fixed', prepaymentPercent: 125,
    storageDays: 1.5, storageWeekRate: -10, storageArea: 0, storageBilling: ' ',
    factoryLimit: { total: NaN }, promotion: false,
  });
  for (const key of ['reserveDays', 'prepaymentPercent', 'storageDays', 'storageWeekRate', 'storageArea', 'storageBilling', 'promotion']) {
    assert.equal(terms[key], null, key);
  }
  assert.deepEqual(terms.factoryLimit, { total: null, available: null });
});

test('promotional rules can override each part independently of standard terms', () => {
  const terms = getPartnerConditions('s', {
    shopId: 's', reserveDays: 3, stockLimit: { total: 500 }, storageDays: 7,
    promotion: {
      reserveDays: 0, prepaymentMode: 'product', paymentDays: 2, factoryLimit: { total: 0 },
      storageDays: 1, storageWeekRate: 20, storageArea: 50, cancellation: 'До подтверждения.',
    },
  });
  assert.equal(terms.reserveDays, 3);
  assert.equal(terms.promotion.reserveDays, 0);
  assert.equal(terms.promotion.prepaymentMode, 'product');
  assert.equal(terms.promotion.prepaymentPercent, null);
  assert.deepEqual(terms.promotion.factoryLimit, { total: 0, available: null });
  assert.equal(terms.promotion.stockLimit, undefined);
  assert.equal(terms.promotion.storageDays, 1);
  assert.equal(terms.promotion.storageWeekRate, 20);
  assert.equal(terms.promotion.storageArea, 50);
  assert.equal(terms.promotion.cancellation, 'До подтверждения.');
  assert.equal(terms.promotion.extension, undefined);
});
