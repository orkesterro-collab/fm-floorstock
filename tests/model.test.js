import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, demo, empty, placeDraftOrder, totals, updateDemoCatalogue, visible } from '../src/model.js';
import { exampleDraft, orderItems, orderLineName } from '../src/order-items.js';
import { attentionLabels, isOpenOrder, matchesOrderFilter, missedAlert, orderAlerts, overdueOrderDeadline, paymentAlert, shippingAlert, orderFilterView, orderStages, remainingPrepayment } from '../src/order-status.js';
import { parseCsv } from '../src/csv.js';
import { catalogueProduct, localSource, stockForDisplay } from '../src/stock-view.js';
import { describeOrders, productSpecs, workingName } from '../src/product-description.js';
import { minskDay } from '../src/inquiries.js';
import { decidePicking } from '../src/picking.js';

test('only elapsed deadlines on outstanding orders are overdue', () => {
 const day = '2026-12-05';
 for (const status of ['Выслан', 'Принят', 'Готов к выдаче']) {
  assert.equal(overdueOrderDeadline({status}, '2026-12-04', day), true);
  for (const value of [day, '2026-12-06', '', '2026-11-31', null]) {
   assert.equal(overdueOrderDeadline({status}, value, day), false);
  }
 }
 for (const status of ['Отгружен', 'Отменён', 'Возврат']) {
  assert.equal(overdueOrderDeadline({status}, '2026-12-04', day), false);
 }
});

const admin = { id: 'fs', role: 'admin' };
const director = { id: 'director-a', shop: 'a', role: 'director' };
const seller = { id: 'seller-a', shop: 'a', role: 'seller' };
function fixture() {
 const state = empty();
 state.shops = [{ id: 'a', name: 'Демо А' }, { id: 'b', name: 'Демо Б' }];
 state.people = [director, seller, { id: 'seller-b', shop: 'b', role: 'seller' }].map(person => ({ ...person, email: person.id + '@example.test' }));
 state.plans = { 'a/2026-11': 1000, 'b/2026-11': 2000 };
 return state;
}
const order = (changes = {}) => ({ id: 'ФС-1', shop: 'a', seller: 'seller-a', sku: 'Д-1', name: 'Дуб', qty: 2.5, amount: 199.99, status: 'Отгружен', date: '2026-11-01', saleDate: '2026-11-02', revision: 1, ...changes });

test('older demo sessions receive only their own shop terms and logistics sees no commercial terms', () => {
 const state = demo();
 for (const shop of state.shops) delete shop.conditions;
 state.shops.push({ id:'new-shop', name:'Новый партнёр' });
 updateDemoCatalogue(state);
 for (const person of state.people) {
  const shops = visible(state, person).shops;
  assert.equal(shops.length, 1);
  assert.equal(shops[0].conditions.shopId, person.shop);
  assert.equal(shops[0].conditions.isDemo, true);
 }
 assert.equal(state.shops.find(shop => shop.id === 'new-shop').conditions, null);
 assert.ok(visible(state, {role:'logist'}).shops.every(shop => !('conditions' in shop)));
});

test('checkout keeps a whole cart together with prices, the partner reference and one signed placement comment', () => {
 const state = fixture();
 state.people.find(person => person.id === seller.id).name = 'Иван Петров';
 const source = 'Склад';
 state.stock = [
  {sku:'Д-1', name:'Дуб светлый', unit:'м²', price:100, promo:50.25, prepayment:50},
  {sku:'К-2', name:'Клей', unit:'вед.', price:12.99, prepayment:100},
  {sku:'П-3', name:'Плинтус', unit:'шт.', price:6, prepayment:0},
  {sku:'СТ-4', name:'Стыковочный профиль', unit:'м', price:10, prepayment:0},
 ].map(product => ({ ...product, qty:200, source }));
 const quantities = [31.215, 2, 6, 1.5];
 const rows = state.stock.map(({sku,name,unit}, i) => ({sku,name,unit,source,warehouse:source,qty:quantities[i]}));
 const cart = {token:'draft-1', reference:'  00341 / Иванова-А  ', orderComment:'  Заберём сами.\nПозвоните за час.  ', rows};
 const now = new Date('2026-12-01T09:30:00Z');
 assert.throws(() => placeDraftOrder(state, seller, 'a', {...cart, prices:[45,12.99,6,10]}), /Цена позиции/);
 assert.throws(() => placeDraftOrder(state, seller, 'a', {...cart, orderComment:'а'.repeat(1201)}), /1200/);
 assert.equal(state.orders.length, 0);
 const saved = placeDraftOrder(state, seller, 'a', cart, undefined, now);
 assert.deepEqual(saved.items.map(line => [line.qty,line.unit]), [[31.215,'м²'],[2,'вед.'],[6,'шт.'],[1.5,'м']]);
 assert.equal(saved.reference, '00341 / Иванова-А');
 assert.equal(saved.seller, seller.id);
 assert.equal(saved.status, 'Выслан');
 assert.equal(saved.amount, 1645.53);
 const notes = [{id:'placement', author:seller.id, name:'Иван Петров', text:'Заберём сами.\nПозвоните за час.', at:now.toISOString()}];
 assert.deepEqual(saved.notes, notes);
 assert.equal(placeDraftOrder(state, seller, 'a', {...cart, orderComment:'Повторная отправка'}), saved);
 assert.deepEqual(saved.notes, notes);
 assert.equal(state.orders.length, 1);
 for (const query of ['00341',' иВанова-а ','00341 профиль','СТ-4','Клей']) {
  assert.deepEqual(orderFilterView(visible(state, admin).orders, query, '', saved.date).rows,[saved]);
 }
 assert.deepEqual(visible(state, state.people.at(-1)).orders, []);
 assert.throws(() => placeDraftOrder(state, seller, 'b', cart), /Нет доступа/);
 apply(state, admin, {type:'order',order:{...saved, revision:2, status:'Принят'}});
 const accepted = state.orders[0];
 assert.deepEqual(accepted.items, saved.items);
 assert.equal(accepted.reference, saved.reference);
 assert.deepEqual(accepted.notes, notes);
 assert.equal(remainingPrepayment(accepted), 810.26);
 assert.deepEqual(attentionLabels(accepted, accepted.date), ['Требует оплаты']);
 assert.notEqual(placeDraftOrder(state, seller, 'a', {...cart,token:'draft-2'}).id, saved.id);
});

test('legacy single rows, the four-position example and unpriced cart lines remain usable', () => {
 const state = demo();
 const user = state.people.find(person => person.id === 'boss');
 const example = state.orders.find(entry => entry.reference === '341');
 assert.equal(example.seller, user.id);
 assert.equal(orderItems(example).length, 4);
 const legacy = state.orders.find(entry => !entry.items);
 assert.deepEqual(orderItems(legacy),[legacy]);
 const rows = exampleDraft(state.stock);
 assert.equal(rows.length, 4);
 const terms = new Map([[rows[3].sku, { wholesale:null }]]);
 const cart = { rows, token:'unknown', reference:'' };
 const saved = placeDraftOrder(state, user, user.shop, cart, terms);
 assert.equal(saved.amount, null);
 assert.equal(saved.reference, '');
 assert.equal(saved.notes, undefined);
 assert.throws(() => apply(state, admin, {type:'order',order:{...saved, revision:2, status:'Отгружен', saleDate:saved.date}}), /сумму/);
 const count = state.orders.length;
 state.stock = state.stock.filter(product => product.sku !== rows[3].sku);
 assert.throws(() => placeDraftOrder(state,user,user.shop,{...cart,token:'outdated'}), /Обновите позицию/);
 assert.equal(state.orders.length,count);
});

test('checkout assigns a dispatch warehouse only when every line has the same explicit local warehouse', () => {
 const state = demo(), user = state.people.find(person => person.id === 'boss');
 const [row, generic] = exampleDraft(state.stock);
 const checkout = (token, rows) => placeDraftOrder(state, user, user.shop, {token, rows});
 assert.equal(checkout('same', [row, {...row, qty:1}]).warehouse, 'Матусевича');
 assert.equal(checkout('other', [{...row, warehouse:'СРП'}]).warehouse, 'СРП');
 assert.equal(checkout('mixed', [row, {...row, warehouse:'СРП'}]).warehouse, '');
 assert.equal(checkout('generic', [generic]).warehouse, '');
 const supplier = {...state.stock.find(entry => entry.sku === row.sku), source:'Матусевича'};
 state.stock.push(supplier);
 assert.equal(checkout('supplier', [{...row, source:supplier.source}]).warehouse, '');
});

test('role views scope shops, people, orders and plans; emails stay out of views', () => {
 const state = fixture();
 state.orders = [order(), order({ id: 'ФС-2', seller: 'director-a' }), order({ id: 'ФС-3', shop: 'b', seller: 'seller-b' })];
 // Imported identities cannot expose a same-ID row from a different shop.
 state.people.push({ ...seller, shop: 'b' });
 const adminView = visible(state, admin);
 assert.equal(adminView.orders.length, 3);
 assert.equal(adminView.shops.length, 2);
 assert.deepEqual(adminView.plans, state.plans);
 const directorView = visible(state, director);
 assert.deepEqual(directorView.orders.map(x => x.id), ['ФС-1', 'ФС-2']);
 assert.deepEqual(directorView.people.map(x => x.id), ['director-a', 'seller-a']);
 assert.deepEqual(directorView.plans, { 'a/2026-11': 1000 });
 const sellerView = visible(state, seller);
 assert.deepEqual(sellerView.orders.map(x => x.id), ['ФС-1', 'ФС-2']);
 assert.deepEqual(sellerView.people.map(x => x.shop), ['a']);
 assert.deepEqual(sellerView.plans, {});
 for (const view of [adminView, directorView, sellerView]) assert.ok(view.people.every(person => !Object.hasOwn(person, 'email')));
 assert.throws(() => visible(state, { ...seller, role: 'unknown' }), /Нет доступа/);
});

test('partners see their company picking requests, operators see all, logistics sees only inquiries', () => {
 const state = fixture();
 state.pickingRequests = [{id:'1',shop:'a'}, {id:'2',shop:'b'}];
 for (const person of [seller, director]) assert.deepEqual(visible(state, person).pickingRequests, [state.pickingRequests[0]]);
 assert.deepEqual(visible(state, admin).pickingRequests, state.pickingRequests);
 assert.deepEqual(visible(state, {role:'logist'}).pickingRequests, []);
 delete state.pickingRequests;
 assert.deepEqual(visible(state, seller).pickingRequests, []);
});

test('operators can set the dispatch warehouse, with active picks keeping the warehouse and readiness together', () => {
 const state = fixture(), ready = order({status:'Готов к выдаче', saleDate:''});
 function update(changes) {
  apply(state, admin, {type:'order', order:{...ready, revision:(state.orders[0]?.revision ?? 0) + 1, ...changes}});
 }
 update({});
 assert.equal(state.orders[0].warehouse, undefined);
 update({warehouse:'  Матусевича  '});
 update({});
 assert.equal(state.orders[0].warehouse, 'Матусевича');
 assert.throws(() => update({warehouse:['СРП']}));
 const pick = {shop:'a', status:'sent', warehouse:'Матусевича', orderIds:[ready.id]};
 state.pickingRequests.push(pick);
 for (const status of ['sent','accepted']) {
  pick.status = status;
  const before = structuredClone(state.orders);
  assert.throws(() => update({warehouse:'СРП'}), /Склад/);
  assert.throws(() => update({status:'Принят'}), /заявке/);
  assert.deepEqual(state.orders, before);
 }
 update({status:'Отгружен', saleDate:ready.date});
 assert.equal(state.orders[0].status, 'Отгружен');
});

test('grouped orders become independently shippable only after the operator accepts their request', () => {
 const state = fixture();
 state.orders = ['ФС-1','ФС-2'].map(id => order({id, status:'Готов к выдаче', warehouse:'СРП', saleDate:''}));
 const pick = {id:'СБ-1', shop:'a', status:'sent', mode:'urgent', warehouse:'СРП', orderIds:state.orders.map(row => row.id)};
 state.pickingRequests.push(pick);
 const ship = index => apply(state, admin, {type:'order', order:{...state.orders[index], status:'Отгружен', saleDate:'2026-11-02', revision:2}});
 assert.throws(() => ship(0), /принять заявку/);
 assert.ok(state.orders.every(row => row.status === 'Готов к выдаче' && row.revision === 1));
 decidePicking(state, admin, {id:pick.id, shop:pick.shop, decision:'accepted'});
 ship(0);
 assert.equal(state.orders[1].status, 'Готов к выдаче');
 ship(1);
 assert.ok(state.orders.every(row => row.status === 'Отгружен'));
});

test('only allowed roles can change data; directors invite sellers in their own shop', () => {
 const state = fixture();
 const changes = [
  { type: 'plan', shop: 'a', month: '2026-11', amount: 4000 },
  { type: 'shop', id: 'c', name: 'Демо В' },
  { type: 'publish', kind: 'Новости', title: 'Новость', body: 'Демо' },
  { type: 'stock', source: 'Демо склад', rows: [{ sku: 'A', name: 'Дуб', qty: 1 }] },
  { type: 'order', order: order() }
 ];
 const before = structuredClone(state);
 for (const action of changes) {
  assert.throws(() => apply(state, seller, action));
  assert.throws(() => apply(state, director, action));
 }
 const invite = { type: 'invite', shop: 'a', name: 'Демо сотрудник', email: 'new@example.test', role: 'seller' };
 assert.throws(() => apply(state, seller, invite), /Нет доступа/);
 assert.throws(() => apply(state, director, { ...invite, shop: 'b' }), /Нет доступа/);
 assert.throws(() => apply(state, director, { ...invite, role: 'director' }), /Недоступная роль/);
 assert.deepEqual(state, before);
 apply(state, director, invite);
 assert.equal(state.people.at(-1).shop, 'a');
 assert.equal(state.people.at(-1).pending, true);
 assert.throws(() => apply(state, director, { ...invite, email: 'NEW@EXAMPLE.TEST' }), /уже зарегистрирован/);
 apply(state, admin, changes[0]);
 assert.equal(state.plans['a/2026-11'], 4000);
});

test('points round down per shipped order and use the sale month', () => {
 const orders = [
  order({ amount: 199.99 }), order({ amount: 99.99 }), order({ amount: 200.01 }),
  ...['Выслан', 'Принят', 'Комплектуется', 'Готов к выдаче', 'Отменён', 'Возврат'].map(status => order({ amount: 1000, status })),
  order({ amount: 1000, saleDate: '2026-12-01' })
 ];
 const result = totals(orders, '2026-11');
 assert.equal(result.sales, 499.99);
 assert.equal(result.points, 3);
 assert.equal(result.sold.length, 3);
 assert.equal(totals([order({ amount: 0.1 }), order({ amount: 0.2 })], '2026-11').sales, 0.3);
 assert.equal(totals([order({ saleDate: undefined }), order({ saleDate: '2026-11-31' })], '2026-11').sales, 0);
});

test('order revisions are idempotent; a full return removes sales and points', () => {
 const state = fixture();
 apply(state, admin, { type: 'order', order: order({ status: 'Принят', saleDate: '' }) });
 assert.equal(totals(state.orders, '2026-11').points, 0);
 apply(state, admin, { type: 'order', order: order({ revision: 2 }) });
 assert.equal(totals(state.orders, '2026-11').points, 1);
 const shipped = structuredClone(state);
 for (const revision of [1, 2]) apply(state, admin, { type: 'order', order: order({ status: 'Возврат', revision }) });
 assert.deepEqual(state, shipped);
 apply(state, admin, { type: 'order', order: order({ status: 'Возврат', revision: 3 }) });
 assert.equal(state.orders.length, 1);
 assert.equal(totals(state.orders, '2026-11').points, 0);
 assert.equal(totals(state.orders, '2026-11').sales, 0);
 apply(state, admin, { type: 'order', order: order({ shop: 'b', seller: 'seller-b' }) });
 assert.equal(state.orders.length, 2, 'order numbers are scoped to a shop');
});

test('invalid calendar dates and versions fail before changing orders', () => {
 const state = fixture();
 for (const date of ['2026-13-01', '2026-00-01', '2026-11-32', '2026-02-29', '2026-04-31', 'invalid', '']) {
  assert.throws(() => apply(state, admin, { type: 'order', order: order({ date }) }), /Проверьте статус, дату и версию/);
  assert.throws(() => apply(state, admin, { type: 'order', order: order({ saleDate: date }) }), /дату реализации/);
 }
 for (const revision of [0, -1, 1.5, '2', Infinity]) assert.throws(() => apply(state, admin, { type: 'order', order: order({ revision }) }));
 assert.throws(() => apply(state, admin, { type: 'order', order: order({ status: 'Принят', saleDate: 'tomorrow' }) }), /дату реализации/);
 assert.equal(state.orders.length, 0);
 apply(state, admin, { type: 'order', order: order({ date: '2024-02-29', saleDate: '2024-02-29' }) });
 assert.equal(totals(state.orders, '2024-02').points, 1);
});

test('approved orders can match their stage and both attention filters independently', () => {
 const day = '2026-11-30';
 const ready = order({ status:'Готов к выдаче', amount:199.99, prepayment:50, paidAmount:99.99, shipBy:day });
 assert.deepEqual(orderStages, ['Выслан','Принят','Готов к выдаче','Отгружен']);
 assert.deepEqual(orderAlerts, ['Требует оплаты','Требует отгрузки','Срыв отгрузки']);
 assert.equal(remainingPrepayment(ready), 0.01);
 for (const status of ['Принят','Готов к выдаче']) {
  const row = {...ready, status};
  assert.deepEqual(attentionLabels(row, day), [paymentAlert, shippingAlert]);
  for (const filter of ['', status, paymentAlert, shippingAlert]) assert.ok(matchesOrderFilter(row, filter, day));
  assert.ok(!matchesOrderFilter(row, 'Выслан', day));
 }
 assert.deepEqual(attentionLabels(ready, '2026-11-29'), ['Требует оплаты']);
 assert.deepEqual(attentionLabels({...ready, paidAmount:100}, '2026-12-01'), ['Требует отгрузки']);
 assert.deepEqual(attentionLabels({...ready, prepayment:0, shipBy:''}, day), []);
 assert.deepEqual(attentionLabels({...ready, amount:null, shipBy:''}, day), []);
 assert.deepEqual(attentionLabels(order({status:'Принят'}), day), []);
 for (const status of ['Выслан','Отгружен','Отменён','Возврат']) {
  const row = {...ready, status};
  assert.deepEqual(attentionLabels(row, day), []);
  assert.equal(isOpenOrder(row), status === 'Выслан');
 }
});

test('order updates save individual terms, validate them atomically and preserve them on older-client revisions', () => {
 const s = fixture();
 const initial = order({status:'Выслан', saleDate:'', prepayment:25, paidAmount:10, shipBy:'2026-12-01'});
 apply(s, admin, {type:'order', order:initial});
 for (const invalid of [{prepayment:101}, {paidAmount:-1}, {shipBy:'2026-11-31'}, {status:'Требует оплаты'}]) {
  assert.throws(() => apply(s, admin, {type:'order', order:{...initial, ...invalid, revision:2}}));
 }
 assert.deepEqual(s.orders, [initial]);
 apply(s, admin, {type:'order', order:order({status:'Принят', saleDate:'', revision:2})});
 assert.deepEqual(attentionLabels(s.orders[0], '2026-12-01'), [paymentAlert, shippingAlert]);
 apply(s, admin, {type:'order', order:{...s.orders[0], paidAmount:50, shipBy:'', revision:3}});
 assert.deepEqual(attentionLabels(s.orders[0], '2026-12-01'), []);
 assert.deepEqual(visible(s, seller).orders, s.orders);
});

test('priority keys reflect the named employee, company and search before the stage filter', () => {
 const state = fixture(), day = '2026-11-30';
 state.orders = [
  order({status:'Принят', prepayment:50, seller:'seller-a', name:'Дуб тёмный'}),
  order({id:'ФС-2', status:'Готов к выдаче', shipBy:day, seller:'director-a', name:'Ясень натуральный'}),
  order({id:'ФС-3', status:'Выслан', seller:'', name:'Бук'}),
  order({shop:'b', seller:'seller-a', status:'Принят', prepayment:100, shipBy:day}),
 ];
 const company = visible(state, seller).orders, mine = company.filter(row => row.seller === seller.id);
 assert.equal(company.length, 3);
 assert.equal(mine.length, 1);
 const [payment, shipping] = orderAlerts;
 const all = orderFilterView(company, '', 'Выслан', day);
 assert.equal(all.readyCount, 1);
 assert.deepEqual(all.stageCounts, {'':3,'Выслан':1,'Принят':1});
 assert.deepEqual(all.alertCounts, {[payment]:1,[shipping]:1,[missedAlert]:0});
 assert.deepEqual(all.rows.map(row => row.id), ['ФС-3']);
 const scoped = orderFilterView(mine, '', shipping, day);
 assert.equal(scoped.readyCount, 0);
 assert.equal(scoped.active, shipping);
 assert.deepEqual(scoped.stageCounts, {'':1,'Выслан':0,'Принят':1});
 assert.deepEqual(scoped.alertCounts, {[payment]:1,[shipping]:0,[missedAlert]:0});
 assert.deepEqual(scoped.rows, []);
 const found = orderFilterView(company, '  ЯСЕНЬ  ', payment, day);
 assert.equal(found.readyCount, 1);
 assert.equal(orderFilterView(company, 'Бук', '', day).readyCount, 0);
 assert.deepEqual(found.alertCounts, {[payment]:0,[shipping]:1,[missedAlert]:0});
 assert.equal(found.active, payment);
 assert.deepEqual(found.stageCounts, {'':1,'Выслан':0,'Принят':0});
 assert.deepEqual(found.rows, []);
 assert.deepEqual(orderFilterView([], '', '', day).alertCounts, {[payment]:0,[shipping]:0,[missedAlert]:0});
});

test('searching for a paid order preserves each urgent filter until explicitly cleared', () => {
 const day = '2026-12-13';
 const paid = order({id:'ФС-2412', status:'Готов к выдаче', amount:4260, prepayment:50, paidAmount:2130});
 const overdue = order({id:'ФС-2411', status:'Готов к выдаче', amount:2400, prepayment:75, paidAmount:1200, shipBy:day});
 const bookings = new Map([[overdue.id, {status:'accepted', date:'2026-12-12'}]]);
 const view = (query, selected) => orderFilterView([paid, overdue], query, selected, day, '', bookings);
 for (const alert of orderAlerts) {
  const empty = view('2412', alert);
  assert.equal(empty.active, alert);
  assert.equal(empty.alertCounts[alert], 0);
  assert.deepEqual(empty.rows, []);
  assert.deepEqual(view('', empty.active).rows, [overdue]);
 }
 assert.deepEqual(view('2412', '').rows, [paid]);
});

test('stage totals match the current list, including booked orders but excluding cancelled and shipped orders', () => {
 const day = '2026-12-13';
 const rows = ['Выслан','Принят','Готов к выдаче','Готов к выдаче','Отменён','Отгружен'].map((status, index) =>
  order({id:'ФС-' + index, status, name:'Дуб', saleDate:status === 'Отгружен' ? day : ''}));
 const bookings = new Map([['ФС-2', {status:'sent', date:day}]]);
 const view = selected => orderFilterView(rows, 'Дуб', selected, day, '', bookings);
 const ready = view('Готов к выдаче');
 assert.deepEqual(ready.stageCounts, {'':4,'Выслан':1,'Принят':1});
 assert.equal(ready.readyCount, 1);
 for (const [stage, count] of Object.entries(ready.stageCounts)) {
  assert.equal(view(stage).rows.length, count);
 }
 assert.deepEqual(view('Отгружен').stageCounts, ready.stageCounts);
});

test('the requested supply date survives checkout, confirmation and subsequent updates independently of shipping deadlines', () => {
 const state = fixture(), now = new Date('2026-12-01T21:00:00Z');
 const product = {sku:'A', name:'Дуб', source:'Склад', qty:10, price:7};
 state.stock = [product];
 const cart = {token:'with-date', rows:[{...product, warehouse:'Склад', qty:2}], neededOn:'2026-12-20'};
 const submit = changes => placeDraftOrder(state, seller, 'a', {...cart, ...changes}, undefined, now);
 assert.throws(() => submit({neededOn:'2026-12-01'}), /желаемой поставки/);
 assert.throws(() => submit({neededOn:'2026-12-32'}), /желаемой поставки/);
 assert.equal(state.orders.length, 0);
 const placed = submit({});
 assert.equal(placed.date, '2026-12-02');
 assert.equal(placed.neededOn, cart.neededOn);
 apply(state, admin, {type:'order', order:{...placed, neededOn:undefined, status:'Принят', shipBy:'2026-12-15', revision:2}});
 assert.equal(state.orders[0].neededOn, cart.neededOn);
 assert.equal(state.orders[0].shipBy, '2026-12-15');
 assert.equal(submit({neededOn:'2026-12-21'}).neededOn, cart.neededOn);
 assert.equal(submit({token:'no-date', neededOn:undefined}).neededOn, '');
 const imported = order({id:'import', neededOn:'2026-11-16'});
 apply(state, admin, {type:'order', order:imported});
 assert.equal(state.orders.at(-1).neededOn, '2026-11-16');
});

test('legacy orders recover only the partner date from their own linked inquiry', () => {
 const state = fixture();
 const linked = order({id:'old', status:'Принят', inquiryId:'request', deliveryOn:'2026-12-24', shipBy:'2026-12-26'});
 state.inquiries = [{id:'request', orderId:'old', shop:'a', neededOn:'2026-12-31'}];
 state.orders = [linked, {...linked, shop:'b'}, {...linked, id:'other'}, {...linked, inquiryId:'missing'}, {...linked, neededOn:''}];
 updateDemoCatalogue(state);
 assert.deepEqual(state.orders.map(row => row.neededOn), ['2026-12-31',undefined,undefined,undefined,'']);
 assert.equal(linked.deliveryOn, '2026-12-24');
});

test('active lists keep their incoming order and the archive shows latest actual shipments first', () => {
 const day = '2026-12-05', status = 'Готов к выдаче';
 const rows = [
  order({id:'A', status, warehouse:'СРП', neededOn:'2027-01-02', shipBy:'2026-12-03'}),
  order({id:'B', status, warehouse:'Матусевича', neededOn:day, shipBy:'2026-12-10'}),
  order({id:'C', status, warehouse:'СРП', neededOn:'', shipBy:day}),
  order({id:'D', status, warehouse:'Матусевича', neededOn:day, shipBy:''}),
  order({id:'E', status:'Выслан', neededOn:day, saleDate:'', shipBy:''}),
 ];
 const ids = (group, stage) => orderFilterView(group, '', stage, day).rows.map(row => row.id);
 assert.deepEqual(ids(rows, status), ['A','B','C','D']);
 assert.deepEqual(ids(rows, shippingAlert), ['A','C']);
 const archive = rows.map((row,i) => ({...row, status:'Отгружен', saleDate:i === 4 ? '2025-12-31' : '2026-12-0' + (i + 1)}));
 assert.deepEqual(ids(archive, 'Отгружен'), ['D','C','B','A']);
 assert.deepEqual(rows.map(row => row.id), ['A','B','C','D','E']);
});

test('full names, assigned list names and the displayed quantity find the same order', () => {
 const state = fixture();
 const raw = 'sku;name;shortname;qty;price\nМ-1;Инженерная доска Дуб Песок фаска;Песчаный дуб;200;45';
 apply(state, admin, {type:'stock', source:'Склад', rows:parseCsv(raw)});
 const draft = {token:'short-label', rows:[{sku:'М-1',name:state.stock[0].name,qty:58.32,source:'Склад',warehouse:'Склад'}]};
 const saved = placeDraftOrder(state, seller, 'a', draft);
 assert.equal(orderLineName(saved.items[0]), 'Песчаный дуб');
 assert.equal(saved.items[0].name, 'Инженерная доска Дуб Песок фаска');
 assert.equal(orderLineName({name:'Паркетная доска «Дуб Речной», 14 мм'}), 'Паркет · Дуб Речной');
 assert.equal(orderLineName({name:'Заказная планка'}), 'Заказная планка');
 for (const query of ['песчаный дуб', 'фаска', '58,32 м²', '58.32', 'М-1']) {
  assert.deepEqual(orderFilterView(state.orders, query, '', saved.date).rows, [saved]);
 }
});

test('an order keeps independent mobile, working and document names and its original pack', () => {
 const state = fixture(), source = 'Поставщик · Тест';
 const csv = 'sku;name;shortname;workname;printname;dimensions;qty;price;packarea;packboards;packsale;unit\n'
  + 'М-1;Дуб светлый;Дуб;Ламинат Сосна белёная;Название для накладной;1200 × 200 × 8 мм;100;15;2.4;10;packs;м²';
 apply(state, admin, {type:'stock', source, rows:parseCsv(csv)});
 const row = {sku:'М-1', name:'Дуб светлый', source, warehouse:source, qty:4.8, unit:'м²'};
 const saved = placeDraftOrder(state, seller, 'a', {token:'desktop-names', rows:[row]});
 state.stock[0].workName = 'Новое наименование';
 state.stock[0].pack.area = 9;
 const [view] = describeOrders([saved], state.stock);
 const [line] = view.items;
 assert.equal(orderLineName(line), 'Дуб');
 assert.equal(workingName(line), 'Ламинат Сосна белёная');
 assert.equal(line.printName, 'Название для накладной');
 assert.equal(productSpecs(line), '1200 × 200 × 8 мм · 2,4 м²/уп. · 10 досок в уп.');
 for (const query of ['белёная', '1200х200', '2.4', '10 досок']) {
  assert.deepEqual(orderFilterView([view], query, '', saved.date).rows, [view]);
 }
 assert.equal(workingName({name:line.printName, printName:line.printName, shortName:'Дуб'}), 'Дуб');
});

test('legacy single and multi-line orders use the matching source and demo pack units', () => {
 const demoLine = {sku:'ЛМ-417', name:'Ламинат «Ясень Льняной», 8 мм', unit:'м²'};
 const supplier = {...demoLine, source:'Поставщик', workName:'Ламинат поставщика', pack:{area:2, boards:5}};
 const [legacy, mixed] = describeOrders([demoLine, {items:[supplier, {sku:'КЛ-511', name:'Паркетный клей «Основа MS», 15 кг', unit:'кг'}]}], [supplier]);
 assert.equal(productSpecs(legacy), '1090 × 200 × 8 мм · 2,18 м²/уп. · 10 досок в уп.');
 assert.equal(productSpecs(mixed.items[0]), '2 м²/уп. · 5 досок в уп.');
 assert.equal(productSpecs(mixed.items[1]), 'Ведро 15 кг');
 assert.equal(demoLine.dimensions, undefined);
 const local = {...demoLine, source:localSource, name:'Другое покрытие', dimensions:'900 × 100 мм', wholesale:27};
 const collision = catalogueProduct(supplier, local);
 assert.equal(collision.name, supplier.name);
 assert.equal(collision.dimensions, undefined);
 assert.equal(collision.wholesale, 27);
 assert.equal(productSpecs({name:'Товар без параметров'}), '');
});

test('the shipment archive uses the shipment date and rolls over at Minsk New Year', () => {
 const stillOpen = order({id:'Текущий', status:'Принят', date:'2025-10-01', saleDate:''});
 const january = order({id:'Январь', date:'2025-12-20', saleDate:'2026-01-01'});
 const december = order({id:'Декабрь', date:'2025-10-10', saleDate:'2026-12-31'});
 const lastYear = order({id:'2025', saleDate:'2025-12-31'});
 const nextYear = order({id:'2027', saleDate:'2027-01-01'});
 const rows = [stillOpen, january, lastYear, nextYear, december, order({saleDate:''}), order({saleDate:'2026-02-30'})];
 const before = minskDay(new Date('2026-12-31T20:59:59Z'));
 const after = minskDay(new Date('2026-12-31T21:00:00Z'));
 const archive = orderFilterView(rows, '', 'Отгружен', before);
 assert.equal(archive.archiveYear, '2026');
 assert.deepEqual(archive.rows, [december, january]);
 assert.deepEqual(orderFilterView(rows, '', '', before).rows, [stillOpen]);
 assert.deepEqual(orderFilterView(rows, 'Январь', '', before).rows, []);
 assert.deepEqual(orderFilterView(rows, '', 'Отгружен', after).rows, [nextYear]);
 assert.deepEqual(orderFilterView(rows, '', '', after).rows, [stillOpen]);
});

test('archive and current search keep their own terms, order lines, employee scope and counts', () => {
 const state = fixture(), day = '2026-11-30';
 const open = order({status:'Принят', shipBy:day, name:'Ясень', saleDate:''});
 const shipped = order({id:'ФС-77', seller:'director-a', reference:'00341 / Иванова', items:[
  {sku:'Я-5', name:'Ясень', qty:4, unit:'м²'}, {sku:'КЛ-14', name:'Клей', qty:2, unit:'шт.'},
 ]});
 state.orders = [open, shipped, {...shipped, id:'ФС-76', saleDate:'2025-12-31'},
  {...shipped, shop:'b', id:'Другой магазин'}];
 const company = visible(state, seller).orders, mine = company.filter(row => row.seller === seller.id);
 const archive = term => orderFilterView(company, 'Ясень', 'Отгружен', day, term);
 assert.deepEqual(archive('').rows,[shipped]);
 for (const term of ['КЛ-14', '00341 Иванова','фс-77', 'клей']) assert.deepEqual(archive(term).rows,[shipped]);
 assert.deepEqual(archive('нет совпадений').rows,[]);
 assert.deepEqual(archive('нет совпадений').alertCounts,{'Требует оплаты':0,'Требует отгрузки':1,[missedAlert]:0});
 assert.deepEqual(orderFilterView(company, 'Другой поиск', 'Отгружен', day, 'КЛ-14').rows,[shipped]);
 assert.deepEqual(orderFilterView(company, 'Ясень', '', day, 'КЛ-14').rows,[open]);
 assert.deepEqual(orderFilterView(mine, 'Ясень', 'Отгружен', day, 'КЛ-14').rows,[]);
});

test('a confirmed shipment moves from current search to the archive immediately', () => {
 const state = fixture(), day = '2026-01-03';
 const ready = order({id:'ФС-91', date:'2025-12-22', status:'Готов к выдаче', saleDate:''});
 apply(state, admin, {type:'order',order:ready});
 assert.deepEqual(orderFilterView(state.orders,'ФС-91','',day).rows.map(row => row.id),[ready.id]);
 assert.deepEqual(orderFilterView(state.orders,'ФС-91','Отгружен',day).rows,[]);
 apply(state, admin, {type:'order',order:{...ready,status:'Отгружен',saleDate:day,revision:2}});
 assert.deepEqual(orderFilterView(state.orders,'ФС-91','',day).rows,[]);
 assert.deepEqual(orderFilterView(state.orders,'ФС-91','Отгружен',day).rows.map(row => row.id),[ready.id]);
});

test('placed orders keep legacy notes read-only for every role and stage, even during an administrative update', () => {
 const state = fixture();
 const notes = [
  {id:'old-1', author:seller.id, name:'Иван Петров', text:'Самовывоз', at:'2026-11-01T09:00:00Z'},
  {id:'old-2', author:director.id, name:'Анна Миронова', text:'Подтвердили', at:'2026-11-02T10:00:00Z'},
 ];
 for (const status of orderStages) {
  const original = order({status, notes:structuredClone(notes)});
  state.orders = [original];
  const before = structuredClone(state);
  for (const person of [seller, director, admin, {id:'logist',role:'logist'}]) {
   assert.throws(() => apply(state, person, {type:'order-note', shop:'a', orderId:original.id,
    noteId:'n3', text:'Ещё один комментарий'}), /только при оформлении/);
  }
  assert.deepEqual(state, before);
  apply(state, admin, {type:'order', order:{...original, paidAmount:12, revision:2, notes:[], orderComment:'Замена'}});
  assert.equal(state.orders[0].paidAmount, 12);
  assert.deepEqual(state.orders[0].notes, notes);
 }
});

test('manual placement accepts an optional comment once, including when a later update supplies a comment', () => {
 const state = fixture();
 const submitted = order({status:'Выслан', saleDate:''});
 apply(state, admin, {type:'order', order:{...submitted, orderComment:'Приедем к открытию'}});
 const [note] = state.orders[0].notes;
 assert.equal(note.author, admin.id);
 assert.equal(note.name, 'Флорсток');
 assert.equal(note.text, 'Приедем к открытию');
 const empty = {...submitted, id:'ФС-2', orderComment:'  '};
 apply(state, admin, {type:'order', order:empty});
 apply(state, admin, {type:'order', order:{...empty, status:'Принят', revision:2, orderComment:'Поздний комментарий', notes:[note]}});
 assert.equal(state.orders[1].status, 'Принят');
 assert.equal(state.orders[1].notes, undefined);
});

test('a saved or imported packing stage stays accepted until pickup readiness is confirmed', () => {
 const state = fixture();
 const legacy = order({status:'Комплектуется', saleDate:'', prepayment:50, paidAmount:12, shipBy:'2026-11-30', revision:3});
 state.orders = [structuredClone(legacy)];
 updateDemoCatalogue(state);
 assert.deepEqual(state.orders[0], {...legacy, status:'Принят'});
 assert.deepEqual(attentionLabels(state.orders[0], '2026-11-30'), [paymentAlert, shippingAlert]);
 assert.deepEqual(orderFilterView(state.orders, '', 'Готов к выдаче', '2026-11-30').rows, []);
 apply(state, admin, {type:'order', order:{...legacy, revision:4}});
 assert.equal(state.orders[0].status, 'Принят');
 apply(state, admin, {type:'order', order:{...legacy, status:'Готов к выдаче', revision:5}});
 assert.equal(state.orders[0].status, 'Готов к выдаче');
});

test('demo examples illustrate the new filters without changing stored approvals or partner edits', () => {
 const s = demo();
 assert.deepEqual(new Set(s.orders.map(o => o.status)), new Set(orderStages));
 const ready = s.orders.find(o => o.id === 'ФС-2412');
 const open = s.orders.find(o => o.id === 'ФС-2411');
 assert.deepEqual(attentionLabels(ready, ready.date), ['Требует отгрузки']);
 assert.deepEqual(attentionLabels(open, open.date), ['Требует оплаты']);
 const sent = s.orders.find(o => o.id === 'ФС-2413');
 sent.status = 'Принят';
 open.paidAmount = 1800;
 const saved = structuredClone(s.orders);
 updateDemoCatalogue(s);
 assert.deepEqual(s.orders, saved);
});

test('existing demo cabinets gain dispatch examples once without assigning warehouses to unrelated orders', () => {
 const state = demo();
 const newIds = ['ФС-2398','ФС-2399'];
 delete state.pickingRequests;
 state.orders = state.orders.filter(row => !newIds.includes(row.id));
 for (const row of state.orders) delete row.warehouse;
 const changed = state.orders.find(row => row.id === 'ФС-2411');
 changed.revision = 3;
 const unknown = {...state.orders.find(row => row.id === 'ФС-2412'), shop:'p-102'};
 state.orders.push(unknown);
 updateDemoCatalogue(state);
 assert.equal(changed.warehouse, undefined);
 assert.equal(unknown.warehouse, undefined);
 const mine = state.orders.filter(row => row.shop === 'p-101' && row.seller === 'boss' && row.status === 'Готов к выдаче');
 assert.equal(mine.filter(row => row.warehouse === 'Матусевича').length, 2);
 assert.equal(mine.filter(row => row.warehouse === 'СРП').length, 1);
 state.orders = state.orders.filter(row => row.id !== newIds[0]);
 mine[0].warehouse = '';
 const previous = structuredClone(state.orders);
 updateDemoCatalogue(state);
 assert.deepEqual(state.orders, previous);
});

test('stock displays the retail price independently of wholesale and preserves imported retail on quantity updates', () => {
 const seeded = { sku:'3456', name:'Spc Floor Granit Дуб мироока', source:'1С УТ · Минск', exampleTerms:true, qty:1, price:67 };
 assert.equal(stockForDisplay(seeded).retail, 1655);
 assert.equal(stockForDisplay({...seeded, retail:120.5}).retail, 120.5);
 assert.equal(stockForDisplay({...seeded, exampleTerms:false}).retail, undefined);
 const state = fixture(), source = 'Поставщик · Импорт';
 const load = csv => apply(state, admin, {type:'stock', source, rows:parseCsv(csv)});
 load('sku;name;qty;price;retail\n3456;Покрытие;1000;67;125,50');
 load('sku;name;qty;price\n3456;Покрытие;5;68');
 assert.deepEqual([state.stock[0].retail, state.stock[0].price], [125.5, 68]);
 load('sku;name;qty;price;retail\n3456;Покрытие;1;68;');
 assert.equal(stockForDisplay(state.stock[0]).retail, undefined);
});

test('CSV supports BOM, Unicode, both delimiters, CRLF and escaped multiline fields', () => {
 const rows = parseCsv('\uFEFFSKU;NAME;QTY;PRICE;TYPE\r\nД-01;"Дуб; «Светлый» 🪵";12,5;67,90;Ламинат\r\nД-02;"Дуб ""Луна""\r\nматовый";0;;Паркет\r\n');
 assert.deepEqual(rows, [
  { sku: 'Д-01', name: 'Дуб; «Светлый» 🪵', qty: 12.5, price: 67.9, type: 'Ламинат' },
  { sku: 'Д-02', name: 'Дуб "Луна"\r\nматовый', qty: 0, price: null, type: 'Паркет' }
 ]);
 const comma = parseCsv('sku,name,qty,"note;extra"\rA,"Дуб, белый",1,демо');
 assert.equal(comma[0].name, 'Дуб, белый');
 assert.equal(comma[0]['note;extra'], 'демо');
});

test('CSV rejects empty files, duplicate columns, incomplete rows and broken quotes', () => {
 for (const csv of ['', '\uFEFF\r\n ', 'sku,name,qty', 'sku,name,qty\n\n']) assert.throws(() => parseCsv(csv), /пуст|нет строк/);
 for (const csv of ['sku,name\nA,Дуб', 'sku,name,qty,QTY\nA,Дуб,1,2', 'sku,name,qty,\nA,Дуб,1,x']) assert.throws(() => parseCsv(csv), /колонки|Колонки/);
 for (const csv of ['sku,name,qty\nA,Дуб', 'sku,name,qty\n,Дуб,1', 'sku,name,qty\nA,,1', 'sku,name,qty\nA,Дуб,']) assert.throws(() => parseCsv(csv));
 for (const name of ['"Дуб', 'Ду"б', '"Дуб"лишнее']) assert.throws(() => parseCsv('sku;name;qty\nA;' + name + ';1'), /кавычки/);
 assert.throws(() => parseCsv('sku,name,qty\n\nA,Дуб,нет'), /строке 3/);
});

test('CSV quantities and prices must be finite nonnegative decimal numbers', () => {
 for (const value of ['нет', '-1', 'NaN', 'Infinity', '0x10', '1e6', '1000000001']) {
  assert.throws(() => parseCsv('sku;name;qty\nA;Дуб;' + value), /количества/);
  assert.throws(() => parseCsv('sku;name;qty;price\nA;Дуб;1;' + value), /цены/);
 }
 assert.equal(parseCsv('sku,name,qty,price\nA,Дуб,.5,0')[0].price, 0);
});

test('stock import replaces one source atomically, rejecting duplicate SKUs and bad values', () => {
 const state = fixture();
 state.stock = [{ sku: 'OLD', name: 'Старый', qty: 1, source: 'A' }, { sku: 'OTHER', name: 'Другой', qty: 2, source: 'B' }];
 const rows = parseCsv('sku;name;qty;price\nД-1;Дуб;12,3456;67,999');
 apply(state, admin, { type: 'stock', source: 'A', rows });
 assert.deepEqual(state.stock.map(x => x.sku), ['OTHER', 'Д-1']);
 assert.equal(state.stock[1].qty, 12.346);
 assert.equal(state.stock[1].price, 68);
 assert.ok(state.feeds.A);
 const before = structuredClone(state);
 for (const invalid of [[], [rows[0], rows[0]], [rows[0], { ...rows[0], sku: 'BAD', qty: NaN }]]) {
  assert.throws(() => apply(state, admin, { type: 'stock', source: 'A', rows: invalid }));
  assert.deepEqual(state, before);
 }
});

test('photo and collection links can be supplied, refreshed and cleared independently for one stock item', () => {
 const state = fixture();
 const send = csv => apply(state, admin, {type:'stock', source:'Поставщик', rows:parseCsv(csv)});
 const photo = 'https://drive.google.com/drive/folders/example?resourcekey=test';
 const collection = '/materials/granit/';
 send('sku;name;qty;photo_url;collection_url\n3456;Дуб;10;' + photo + ';' + collection + '\n3457;Ясень;8;;' + collection);
 assert.equal(state.stock[0].photoUrl, photo);
 assert.equal(state.stock[0].collectionUrl, collection);
 assert.equal(state.stock[1].photoUrl, undefined);
 assert.equal(state.stock[1].collectionUrl, collection);
 send('sku;name;qty\n3456;Дуб;15');
 assert.equal(state.stock[0].photoUrl, photo);
 assert.equal(state.stock[0].collectionUrl, collection);
 const before = structuredClone(state);
 assert.throws(() => send('sku;name;qty;collection_url\n3456;Дуб;5;пока нет ссылки'), /материалы коллекции/);
 assert.deepEqual(state, before);
 send('sku;name;qty;photo_url\n3456;Дуб;15;');
 assert.equal(state.stock[0].photoUrl, undefined);
 assert.equal(state.stock[0].collectionUrl, collection);
});

test('stock feeds distinguish an explicit prepayment dash from a missing or invalid rate', () => {
 const state = fixture();
 const importCsv = csv => apply(state, admin, { type:'stock', source:'А', rows:parseCsv(csv) });
 const values = ['-', ' – ', '—', '−', '0', '  ', '25,5', '100'];
 importCsv('sku;name;qty;prepayment\n' + values.map((v, i) => `P-${i};Дуб;2;${v}`).join('\n'));
 assert.deepEqual(state.stock.map(x => x.prepayment), [0, 0, 0, 0, 0, null, 25.5, 100]);
 importCsv('sku;name;qty\nP-6;Дуб;1');
 assert.equal(state.stock[0].prepayment, 25.5);
 for (const invalid of ['—5', '-1', '101', '— —']) {
  assert.throws(() => importCsv('sku;name;qty;prepayment\nP-6;Дуб;1;' + invalid), /предоплаты/);
  assert.equal(state.stock[0].prepayment, 25.5);
 }
 importCsv('sku;name;qty;prepayment\nP-6;Дуб;1;');
 assert.equal(state.stock[0].prepayment, null);
});

test('the original demo remains usable for every supported role', () => {
 const state = demo();
 for (const user of [admin, ...state.people]) {
  const view = visible(state, user);
  assert.ok(Array.isArray(view.stock));
  assert.ok(Array.isArray(view.posts));
  const month = state.orders[0].date.slice(0, 7);
  assert.ok(Number.isFinite(totals(view.orders, month).points));
 }
});

test('invites and posts work without randomUUID using getRandomValues', () => {
 const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
 const randomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
 let calls = 0;
 try {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues: values => { calls++; return randomValues(values); } } });
  const state = fixture();
  apply(state, director, { type: 'invite', shop: 'a', name: 'Демо сотрудник', email: 'http-demo@example.test', role: 'seller' });
  apply(state, admin, { type: 'publish', kind: 'Новости', title: 'Демо новость', body: 'Проверка локального кабинета' });
  const ids = [state.people.at(-1).id, state.posts[0].id];
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(ids[0], ids[1]);
  assert.equal(calls, 2);
 } finally {
  Object.defineProperty(globalThis, 'crypto', descriptor);
 }
});
