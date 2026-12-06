import test from 'node:test';
import assert from 'node:assert/strict';
import { demo, demoDispatchWarehouses, empty, visible } from '../src/model.js';
import { dispatchView } from '../src/picking.js';
import { addDemoOrderHistory, addDemoPickingHistory } from '../src/demo-order-history.js';
import { minskDay } from '../src/inquiries.js';
import { orderItems } from '../src/order-items.js';
import { attentionLabels, orderAlerts, orderFilterView, orderStages, shippedStatus } from '../src/order-status.js';

const rublesToCents = value => Math.round(value * 100);

test('one partner has 50 active orders and 100 shipments with itemized unit economics', () => {
  const state = demo();
  const orders = state.orders.filter(order => order.shop === 'p-101');
  const today = minskDay();
  const current = orderFilterView(orders, '', '', today).rows;
  const archive = orderFilterView(orders, '', shippedStatus, today).rows;
  assert.equal(current.length, 50);
  assert.equal(archive.length, 100);
  assert.equal(new Set(orders.map(order => order.id)).size, 150);
  assert.deepEqual(new Set(orders.map(order => order.status)), new Set(orderStages));
  const dispatch = dispatchView(orders, state.pickingRequests, 'p-101');
  assert.deepEqual(new Set(current.flatMap(order => attentionLabels(order, today, dispatch.byOrder.get(order.id)))), new Set(orderAlerts));
  assert.ok(current.filter(order => order.status === 'Принят').every(order => order.neededOn >= order.date));
  assert.ok(archive.every(order => order.date <= order.saleDate && order.saleDate <= today));
  for (const group of [current, archive]) {
    assert.deepEqual(new Set(group.map(order => order.warehouse)), new Set(demoDispatchWarehouses));
    const items = group.flatMap(orderItems);
    for (const [prefix, unit] of [['ПК-', 'м²'], ['ЛМ-', 'м²'], ['КЛ-', 'кг'], ['ПЛ-', 'пог. м']]) {
      const matches = items.filter(item => item.sku.startsWith(prefix));
      assert.ok(matches.length && matches.every(line => line.unit === unit));
      assert.ok(new Set(matches.map(line => line.unitCost)).size > 1);
      assert.ok(new Set(matches.map(line => line.unitPrice)).size > 1);
    }
    assert.ok(group.some(order => orderItems(order).length >= 3));
  }
  for (const order of orders) {
    let sum = 0;
    for (const line of orderItems(order)) {
      assert.ok(line.qty > 0 && line.unitCost > 0 && line.unitPrice > line.unitCost);
      const amount = Math.round(line.qty * rublesToCents(line.unitPrice));
      assert.equal(rublesToCents(line.amount), amount);
      sum += amount;
    }
    assert.equal(rublesToCents(order.amount), sum);
  }
  for (const user of state.people) {
    const view = visible(state, user);
    assert.ok(view.orders.every(order => order.shop === user.shop));
    assert.ok(view.orders.every(order => !('unitCost' in order) &&
      orderItems(order).every(line => !('unitCost' in line) && line.unitPrice > 0)));
  }
  assert.ok(visible(state, {role:'admin'}).orders.flatMap(orderItems).every(line => line.unitCost > 0));
});

test('upgrading a saved shop preserves ID collisions, prior years, other shops and subsequent edits', () => {
  const state = empty();
  const shop = 'p-101';
  state.shops = [{id: shop}, {id:'p-102'}];
  state.people = [{id:'boss', role:'director', shop}];
  const manual = {id:'ФС-2501', shop, seller:'boss', status:'Принят', reference:'Заказ покупателя', revision:7};
  const priorYear = {id:'ФС-2101', shop, status:shippedStatus, saleDate:'2025-12-31'};
  const other = {...manual, shop:'p-102'};
  state.orders = [manual, priorYear, other];
  const before = structuredClone(state.orders);
  const day = '2026-01-01';
  addDemoOrderHistory(state, day, demoDispatchWarehouses);
  assert.deepEqual(state.orders.slice(0, 3), before);
  const company = state.orders.filter(order => order.shop === shop);
  assert.equal(orderFilterView(company, '', '', day).rows.length, 50);
  assert.equal(orderFilterView(company, '', shippedStatus, day).rows.length, 100);
  assert.equal(new Set(company.map(order => order.id)).size, company.length);
  assert.equal(state.orders.filter(order => order.shop === other.shop).length, 1);
  state.orders.pop();
  state.orders.at(-1).paidAmount = 7.55;
  const saved = structuredClone(state);
  addDemoOrderHistory(state, '2027-01-01', demoDispatchWarehouses);
  assert.deepEqual(state, saved);
});

test('sample pickup requests migrate once and preserve edited orders and prior requests', () => {
  const state = demo();
  const requests = state.pickingRequests.filter(request => request.shop === 'p-101');
  assert.equal(requests.length, 5);
  assert.equal(requests.filter(row => row.status === 'sent').length, 2);
  assert.ok(requests.some(row => row.orderIds.length > 1));
  state.demoOrderHistoryVersion = 1;
  const prior = { ...requests[0], id:'existing', status:'refused' };
  state.pickingRequests = [prior];
  const edited = state.orders.find(order => order.id === 'ФС-2504');
  edited.reference = 'Другая квартира';
  const before = structuredClone(state.orders);
  addDemoPickingHistory(state, minskDay());
  assert.deepEqual(state.orders, before);
  assert.deepEqual(state.pickingRequests[0], prior);
  assert.equal(state.pickingRequests.filter(request => request.orderIds.includes(prior.orderIds[0])).length, 1);
  assert.equal(state.pickingRequests.filter(request => request.orderIds.includes(edited.id)).length, 0);
  const saved = structuredClone(state);
  addDemoPickingHistory(state, '2027-01-01');
  assert.deepEqual(state, saved);
});
