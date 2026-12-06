import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, demo, empty, placeDraftOrder, updateDemoCatalogue, visible } from '../src/model.js';
import { cancellationReviewReason, changeCancellation } from '../src/order-cancellation.js';
import { awaitsCancellation, cancellationFilter, cancelledStatus, orderFilterView, readyStatus } from '../src/order-status.js';
import { localSource, stockForDisplay } from '../src/stock-view.js';
import { createPicking, decidePicking, dispatchView } from '../src/picking.js';
import { demoWarehouseReport } from '../src/warehouse-load.js';

const shop = 'shop', day = '2026-12-06', now = new Date(day + 'T07:00:00Z');
const director = {role:'director', shop, id:'boss'}, seller = {role:'seller', shop, id:'author'};
const operator = {role:'admin', id:'fs'};
const line = {sku:'oak', name:'Дуб', source:localSource, supplyType:'Складской', qty:5, stockQty:5, factoryQty:0, warehouse:'СРП'};
const order = (extra = {}) => ({id:'A', shop, seller:seller.id, items:[{...line}], status:'Выслан', revision:1, date:day, paidAmount:0, ...extra});
const fixture = (...orders) => ({...empty(), shops:[{id:shop},{id:'other'}], people:[seller, director], orders});
const change = (s, o, action, user = seller, revision = o.revision) =>
  changeCancellation(s, user, {shop:o.shop, id:o.id, revision, action}, now);
const list = (s, filter = '') => orderFilterView(s.orders, '', filter, day);

test('an unpaid stock reservation can be released both before and after acceptance, including after viewing it', () => {
  for (const status of ['Выслан','Принят']) {
    const o = order({status, seenAt:now.toISOString(), prepayment:100}), s = fixture(o);
    assert.equal(cancellationReviewReason(o), '');
    change(s, o, 'cancel');
    assert.equal(o.status, cancelledStatus);
    assert.equal(o.revision, 2);
    assert.equal(o.cancellation.requestedBy, seller.id);
    assert.deepEqual(list(s).rows, []);
    assert.deepEqual(list(s, cancelledStatus).rows, [o]);
    assert.deepEqual(list(s, 'Отгружен').rows, []);
    assert.throws(() => change(s, o, 'cancel', seller, 1));
    assert.equal(o.revision, 2);
  }
});

test('one special, missing, external or unverified line routes the whole order for review', () => {
  for (const status of ['Выслан','Принят']) {
    for (const risk of [
      {items:[line,{...line, supplyType:'Заказной'}]}, {items:[line,{...line, stockQty:4, factoryQty:1}]},
      {items:[{...line, source:'Поставщик'}]}, {items:[{name:'Старая позиция', qty:1}]},
      {paidAmount:0.01}, {paidAmount:undefined}, {inquiryId:'logist-1'},
    ]) {
      const o = order({status, ...risk}), s = fixture(o);
      assert.ok(cancellationReviewReason(o));
      assert.throws(() => change(s, o, 'cancel'));
      change(s, o, 'request');
      assert.equal(o.status, status);
      assert.deepEqual(list(s, cancellationFilter).rows, [o]);
      assert.equal(list(s).cancellationCount, 1);
      assert.throws(() => change(s, o, 'request'));
      assert.throws(() => change(s, o, 'approve', director));
      change(s, o, 'approve', operator);
      assert.equal(o.status, cancelledStatus);
      assert.equal(o.cancellation.decidedBy, operator.id);
      assert.equal(list(s).cancellationCount, 0);
    }
  }
});

test('only the owner or shop director may initiate a cancellation, with stale and terminal orders protected', () => {
  const another = {...seller, id:'colleague'};
  const o = order(), s = fixture(o);
  s.people.push(another, {...director,id:'away',shop:'other'}, {...seller,id:'invited',pending:true});
  for (const user of [another, {shop:'other',role:'director',id:'away'}, operator, {shop,role:'logist',id:'logist'}, {...seller,id:'invited'}])
    assert.throws(() => change(s, o, 'cancel', user));
  o.paidAmount = 20; o.revision++;
  assert.throws(() => change(s, o, 'cancel', director, 1));
  assert.throws(() => change(s, o, 'cancel', director));
  change(s, o, 'request', director);
  assert.throws(() => apply(s,operator,{type:'order',order:{...o,status:'Отгружен',saleDate:day,revision:o.revision+1}}), /решение/);
  change(s, o, 'decline', operator);
  assert.equal(o.status, 'Выслан');
  assert.equal(o.cancellation.state, 'declined');
  assert.equal(list(s).cancellationCount, 0);
  assert.deepEqual(list(s).rows, [o]);
  assert.throws(() => change(s, o, 'approve', operator));
  for (const status of ['Отгружен','Возврат',cancelledStatus]) {
    o.status = status;
    assert.throws(() => change(s, o, 'request', director));
  }
});

test('actual cart stock is released once, stays held during review and is released after approval', () => {
  const s = fixture();
  s.stock.push({sku:'oak', name:'Дуб', qty:8, price:12, source:localSource, supplyType:'Складской'});
  const submit = (token, qty) => placeDraftOrder(s, seller, shop, {token, rows:[{...line, warehouse:'Склад Флорсток', qty}]}, undefined, now);
  const balance = () => stockForDisplay(visible(s, director).stock[0]).qty;
  const first = submit('first', 5);
  const second = submit('second', 6);
  assert.equal(balance(), 0);
  assert.equal(second.items[0].stockQty, 3);
  assert.equal(second.items[0].factoryQty, 3);
  change(s, second, 'request');
  assert.equal(balance(), 0);
  change(s, first, 'cancel');
  assert.equal(balance(), 5);
  change(s, second, 'approve', operator);
  assert.equal(balance(), 8);
  assert.throws(() => change(s, second, 'approve', operator, 2));
  assert.equal(balance(), 8);
  assert.equal(s.stock[0].qty, 8);
});

test('cancelling a grouped pickup preserves its other orders and its original history', () => {
  const a = order({status:readyStatus, warehouse:'СРП'}), b = order({...a, id:'B'});
  const s = fixture(a,b);
  const args = {shop, id:'pick', orderIds:['A','B'], warehouse:'СРП', mode:'planned', date:'2026-12-08'};
  const booking = createPicking(s, seller, args, now);
  change(s, a, 'request');
  assert.throws(() => decidePicking(s,operator,{shop,id:'pick',decision:'accepted'},now), /отмена/);
  change(s, a, 'approve', operator);
  assert.deepEqual(booking.orderIds, ['A','B']);
  decidePicking(s,operator,{shop,id:'pick',decision:'accepted'},now);
  assert.deepEqual(dispatchView(s.orders,s.pickingRequests,shop).planned[0].orders, [b]);
  change(s, b, 'request');
  const before = demoWarehouseReport('СРП', day, s.pickingRequests).days[args.date].outgoing;
  change(s, b, 'approve', operator);
  assert.equal(booking.status, 'cancelled');
  assert.equal(dispatchView(s.orders,s.pickingRequests,shop).count, 0);
  assert.equal(demoWarehouseReport('СРП', day, s.pickingRequests).days[args.date].outgoing, before - 1);
  assert.equal(awaitsCancellation(b), false);
});

test('new and saved demo cabinets expose both cancellation paths to the default partner', () => {
  const s = demo();
  const own = s.orders.filter(o => o.shop === 'p-101' && o.seller === 'boss');
  assert.ok(own.some(o => o.status === 'Выслан' && !cancellationReviewReason(o)));
  assert.ok(own.some(o => o.status === 'Принят' && !cancellationReviewReason(o)));
  assert.ok(own.some(o => o.status === 'Принят' && o.items?.some(line => line.supplyType === 'Заказной') && cancellationReviewReason(o)));
  const original = own.find(o => o.items && o.status === 'Выслан' && !cancellationReviewReason(o));
  const legacy = structuredClone(original);
  for (const item of legacy.items) for (const key of ['source','supplyType','stockQty','factoryQty']) delete item[key];
  const custom = {...structuredClone(legacy), id:'Заказ клиента'};
  s.orders = [legacy, custom];
  updateDemoCatalogue(s);
  assert.deepEqual(legacy, original);
  assert.match(cancellationReviewReason(custom), /уточнить резерв/);
});
