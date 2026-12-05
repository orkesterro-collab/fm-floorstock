import test from 'node:test';
import assert from 'node:assert/strict';
import { createPicking, decidePicking, dispatchView, pickingMode, pickingStatusLabel, readyStatus } from '../src/picking.js';

import { dispatchFilter, missedAlert, orderFilterView, shippingAlert } from '../src/order-status.js';
import { minskDay } from '../src/inquiries.js';

const morning = new Date('2026-12-05T08:59:59.999Z');
const noon = new Date('2026-12-05T09:00:00.000Z');
const partner = { id: 'seller', role: 'seller', shop: 'A' };
const director = { id: 'director', role: 'director', shop: 'A' };
const operator = { id: 'fs', role: 'admin' };
const request = { id: 'rq1', shop: 'A', orderIds: ['1', '2'], warehouse: 'Матусевича', date: '2026-12-06', comment: ' К открытию ', mode: 'planned' };
const accept = { id: 'rq1', shop: 'A', decision: 'accepted' };
const refuse = { ...accept, decision: 'refused', reason: 'Склад загружен.' };

function fixture() {
  const order = { shop: 'A', seller: partner.id, status: readyStatus, warehouse: 'Матусевича' };
  return {
    people: [partner, director], shops: [{ id: 'A' }, { id: 'B' }],
    orders: [
      { ...order, id: '1' }, { ...order, id: '2', seller: director.id },
      { ...order, id: '3', warehouse: 'СРП' }, { ...order, id: '4', status: 'Принят' },
      { ...order, id: '5', warehouse: '' }, { ...order, id: '1', shop: 'B' },
    ],
  };
}

test('Minsk time determines urgent dates, including exactly noon and local midnight', () => {
  assert.equal(pickingMode('2026-12-05', morning), 'urgent');
  assert.equal(pickingMode('2026-12-06', morning), 'planned');
  assert.equal(pickingMode('2026-12-06', noon), 'urgent');
  assert.equal(pickingMode('2026-12-07', noon), 'planned');
  assert.equal(pickingMode('2026-12-06', new Date('2026-12-05T21:00:00Z')), 'urgent');
  assert.equal(pickingMode('2026-12-07', new Date('2026-12-05T21:00:00Z')), 'planned');
  const yearEnd = new Date('2026-12-31T12:00:00Z');
  assert.equal(pickingMode('2027-01-01', yearEnd), 'urgent');
  assert.equal(pickingMode('2027-01-02', yearEnd), 'planned');
  for (const date of ['2026-12-04', '2026-13-01', '2026-02-30', null, '']) assert.equal(pickingMode(date, noon), null);
});

test('multiple ready orders from one warehouse become a single request, even across company salespeople', () => {
  const state = fixture();
  const ordersBefore = structuredClone(state.orders);
  const row = createPicking(state, partner, request, morning);
  assert.equal(row.status, 'sent');
  assert.equal(row.comment, 'К открытию');
  assert.equal(row.warehouse, request.warehouse);
  assert.equal(row.createdAt, morning.toISOString());
  assert.equal(row.author, partner.id);
  assert.equal(pickingStatusLabel(row), 'Отправлена операторам');
  assert.deepEqual(row.orderIds, request.orderIds);
  assert.equal(createPicking(state, partner, { ...request, orderIds: ['2', '1'] }, noon), row);
  assert.equal(state.pickingRequests.length, 1);
  assert.throws(() => createPicking(state, partner, { ...request, date: '2026-12-08' }, morning));
  assert.throws(() => createPicking(state, director, request, morning));
  assert.throws(() => createPicking(state, director, { ...request, id: 'rq2', orderIds: ['2'] }, morning), /уже включён/);
  assert.throws(() => decidePicking(state, partner, accept, noon));
  assert.throws(() => decidePicking(state, operator, refuse, noon));
  assert.equal(decidePicking(state, operator, accept, noon).status, 'accepted');
  assert.equal(row.decidedBy, operator.id);
  assert.equal(row.decidedAt, noon.toISOString());
  assert.equal(pickingStatusLabel(row), 'Принята и передана на склад');
  assert.equal(decidePicking(state, operator, accept, new Date()), row);
  assert.equal(row.decidedAt, noon.toISOString());
  assert.throws(() => createPicking(state, director, { ...request, id: 'rq2', orderIds: ['1'] }, morning));
  assert.deepEqual(state.orders, ordersBefore);
});

test('ineligible, mixed or stale selections fail atomically and cannot bypass the cutoff', () => {
  const state = fixture();
  for (const orderIds of [[], ['1', '1'], ['3', '1'], ['1', '4'], ['4'], ['1', '5'], ['missing']]) {
    assert.throws(() => createPicking(state, director, { ...request, orderIds }, morning));
    assert.equal(state.pickingRequests, undefined);
  }
  assert.throws(() => createPicking(state, partner, { ...request, warehouse: 'СРП' }, morning));
  assert.throws(() => createPicking(state, partner, { ...request, shop: 'B', orderIds: ['1'] }, morning));
  assert.throws(() => createPicking(state, { role: 'logist', id: 'logist' }, request, morning));
  assert.throws(() => createPicking(state, { ...partner, id: 'expired' }, request, morning));
  assert.throws(() => createPicking(state, partner, { ...request, date: '2026-12-04' }, morning));
  assert.throws(() => createPicking(state, partner, request, noon), /изменились/);
  assert.throws(() => createPicking(state, partner, { ...request, comment: 'я'.repeat(1201) }, morning));
  assert.equal(state.pickingRequests, undefined);
  const row = createPicking(state, director, { ...request, orderIds: ['1'] }, morning);
  assert.throws(() => decidePicking(state, operator, { ...accept, shop: 'B' }, noon));
  state.orders[0].warehouse = 'СРП';
  assert.throws(() => decidePicking(state, operator, accept, noon), /изменился/);
  state.orders[0].status = 'Отгружен';
  assert.throws(() => decidePicking(state, operator, accept, noon), /не доступен/);
  assert.equal(row.status, 'sent');
});

test('warehouse refusal of an urgent request unlocks all orders and a new date needs a new request', () => {
  const state = fixture();
  const row = createPicking(state, director, { ...request, mode: 'urgent' }, noon);
  assert.throws(() => decidePicking(state, operator, { ...refuse, reason: ' ' }, noon));
  assert.equal(row.status, 'sent');
  decidePicking(state, operator, refuse, noon);
  assert.equal(row.reason, refuse.reason);
  assert.equal(row.status, 'refused');
  assert.equal(pickingStatusLabel(row), 'Отказано в срочной отгрузке');
  assert.equal(decidePicking(state, operator, refuse, noon), row);
  assert.throws(() => decidePicking(state, operator, accept, noon), /уже принято/);
  assert.throws(() => decidePicking(state, operator, { ...refuse, reason: 'Другая причина' }, noon));
  const later = createPicking(state, partner, { ...request, id: 'rq2', date: '2026-12-07', mode: 'planned' }, noon);
  assert.equal(later.status, 'sent');
  assert.deepEqual(state.pickingRequests.map(r => r.id), ['rq2', 'rq1']);
  assert.deepEqual(later.orderIds, row.orderIds);
});

test('a confirmed pickup becomes missed the next Minsk day, only for outstanding orders in its shop', () => {
  const state = fixture();
  const orders = state.orders.filter(order => order.shop === 'A');
  for (const order of orders) Object.assign(order, { neededOn:'2026-12-01', shipBy:'2026-12-09' });
  const pick = createPicking(state, partner, {...request, date:'2026-12-10'}, morning);
  const day = time => minskDay(new Date(time));
  function view(filter, date, query = '') {
    const dispatch = dispatchView(state.orders, state.pickingRequests, 'A', query);
    return orderFilterView(orders, query, filter, date, '', dispatch.byOrder);
  }
  assert.equal(view(missedAlert, '2026-12-11').alertCounts[missedAlert], 0);
  assert.deepEqual(view(dispatchFilter, '2026-12-10').rows.map(order => order.id), ['1','2']);
  assert.equal(view(readyStatus, '2026-12-10').readyCount, 2);
  decidePicking(state, operator, accept, noon);
  assert.equal(view(missedAlert, day('2026-12-10T20:59:59Z')).alertCounts[missedAlert], 0);
  const late = view(missedAlert, day('2026-12-10T21:00:00Z'));
  assert.deepEqual(late.rows.map(order => order.id), ['1','2']);
  assert.equal(late.alertCounts[shippingAlert], orders.length);
  assert.equal(dispatchView(state.orders, [pick], 'B').count, 0);
  orders[0].status = 'Отгружен';
  let queue = dispatchView(state.orders, [pick], 'A');
  assert.equal(queue.count, 1);
  assert.deepEqual(queue.planned[0].orders.map(order => order.id), ['2']);
  assert.equal(view(missedAlert, '2026-12-11').alertCounts[missedAlert], 1);
  orders[1].status = 'Отгружен';
  queue = dispatchView(state.orders, [pick], 'A');
  assert.equal(queue.count, 0);
  assert.equal(view(missedAlert, '2026-12-11').alertCounts[missedAlert], 0);
});

test('the queue counts requests, respects scope and search, and orders scheduled pickups by date', () => {
  const state = fixture();
  const base = { shop: 'A', status: readyStatus, name: 'Дуб Светлый', qty: 21.6, seller: 'other' };
  state.orders = ['a','b','c','d','e'].map(id => ({ ...base, id, reference: 'Квартира '+id }));
  const requests = [
    { id:'later', status:'accepted', orderIds:['a','b'], date:'2026-12-15' },
    { id:'early', status:'accepted', orderIds:['c'], date:'2026-12-11' },
    { id:'new', status:'sent', orderIds:['d'], date:'2026-12-20', author:'partner' },
    { id:'first', status:'sent', orderIds:['e'], date:'2026-12-18', createdAt:'2026-12-01' },
  ].map(row => ({author:'other', shop:'A', createdAt:'2026-12-03', ...row}));
  state.orders[0].seller = 'partner';
  const queue = (query = '', owner = '') => dispatchView(state.orders, requests, 'A', query, owner);
  assert.deepEqual(queue().pending.map(entry => entry.request.id), ['first','new']);
  assert.deepEqual(queue().planned.map(entry => entry.request.id), ['early','later']);
  assert.equal(queue().count, 4);
  assert.equal(queue('21,6').count, 4);
  assert.equal(queue('Квартира b').count, 1);
  assert.equal(queue('Другой товар').count, 0);
  assert.equal(queue('', 'partner').count, 2);
  requests[2].status = 'refused';
  assert.equal(queue('', 'partner').count, 1);
  assert.deepEqual(orderFilterView(state.orders, '', readyStatus, '2026-12-21', '', queue().byOrder).rows.map(order => order.id), ['d']);
});
