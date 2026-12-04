import test from 'node:test';
import assert from 'node:assert/strict';
import { demoWarehouseReport, shiftDay } from '../src/warehouse-load.js';

test('warehouse workload returns two rolling weeks and stable figures for a given date', () => {
  const today = '2026-12-29', day = '2027-01-04';
  const main = demoWarehouseReport('Матусевича', today);
  const other = demoWarehouseReport('СРП', today);
  assert.equal(Object.keys(main.days).length, 14);
  assert.deepEqual(main.days[day], { incoming: 2, outgoing: 55, high: true });
  assert.notDeepEqual(other.days[day], main.days[day]);
  assert.deepEqual(demoWarehouseReport('Матусевича', shiftDay(today, 2)).days[day], main.days[day]);
  assert.equal(main.days[shiftDay(today, 14)], undefined);
  assert.deepEqual(demoWarehouseReport('Неизвестный склад', today).days, {});
});

test('only accepted demo shipments at this warehouse and date add to its load', () => {
  const today = '2026-12-05', warehouse = 'Матусевича';
  const accepted = { id: 'picking-1', shop: 'shop', status: 'accepted', warehouse, date: today, orderIds: ['001', '002'] };
  const bookings = [accepted, accepted, { ...accepted, id: 'sent', status: 'sent' },
    { ...accepted, id: 'refused', status: 'refused' }, { ...accepted, id: 'other', warehouse: 'СРП' },
    { ...accepted, id: 'other-day', date: shiftDay(today, 1) }];
  const original = demoWarehouseReport(warehouse, today).days[today];
  assert.deepEqual(demoWarehouseReport(warehouse, today, bookings).days[today],
    { ...original, outgoing: original.outgoing + 1 });
});
