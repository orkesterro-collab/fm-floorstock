import test from 'node:test';
import assert from 'node:assert/strict';
import { demo, visible, apply } from '../src/model.js';
import { inquiryFields, inquiryReplies, inquiryTopic, isPendingInquiry, unreadReplyCount, updateInquiry } from '../src/inquiries.js';

const now = new Date('2026-12-01T12:00:00Z');
const staff = { id: 'logist', role: 'logist' };

function fixture() {
  const state = demo();
  delete state.inquiries; // A cabinet saved before the request feature.
  const product = { sku: 'Т-01', name: 'Пробка', source: 'Поставщик · Тест', qty: 0, price: null, unit: 'шт.' };
  state.stock.push(product);
  const partner = state.people.find(person => person.id === 'alex');
  const ask = { type: 'ask', id: 'test-inquiry', sku: product.sku, source: product.source, comment: 'Можно из одной партии?' };
  const change = (user, action, terms) => updateInquiry(state, user, action, terms, now);
  return { state, partner, ask, change };
}

test('the badge counts individual staff replies for each partner and only clears the reply that was opened', () => {
  const {state, partner, ask, change} = fixture();
  const director = state.people.find(person => person.id === 'boss');
  const colleague = state.people.find(person => person.id === 'lena');
  const otherShop = state.people.find(person => person.shop !== partner.shop);
  const operator = {id: 'fs', role: 'admin'};
  const count = user => visible(state, user).inquiries.reduce((n, row) => n + unreadReplyCount(row, user), 0);
  const row = change(partner, ask);
  assert.equal(count(partner), 0);
  change(staff, {type: 'reply', id: row.id, revision: 1, kind: 'checking', answerBy: '2026-12-03'});
  assert.equal(count(partner), 1);
  change(operator, {type: 'reply', id: row.id, revision: 2, kind: 'message', comment: 'Есть на складе.'});
  assert.equal(count(partner), 2);
  assert.deepEqual(inquiryReplies(row).map(reply => reply.authorRole), ['logist', 'admin']);
  const other = change(partner, {...ask, id: 'another-inquiry'});
  change(operator, {type: 'reply', id: other.id, revision: 1, kind: 'unavailable'});
  assert.equal(count(partner), 3);
  for (const user of [colleague, otherShop, staff, operator]) assert.equal(count(user), 0);
  const readFirst = {type: 'read', id: row.id, replyIndex: 0};
  assert.throws(() => change(otherShop, readFirst));
  assert.throws(() => change(colleague, readFirst));
  assert.throws(() => change(staff, readFirst));
  assert.throws(() => change(partner, {...readFirst, replyIndex: 7}));
  change(partner, readFirst);
  change(partner, readFirst);
  assert.equal(row.revision, 3);
  assert.equal(count(partner), 2);
  assert.equal(count(director), 3);
  change(partner, {...readFirst, replyIndex: 1});
  change(partner, {...readFirst, id: other.id});
  assert.equal(count(partner), 0);
  change(staff, {type: 'reply', id: row.id, revision: 3, kind: 'unavailable'});
  assert.equal(count(partner), 1);
  assert.equal(count(director), 4);
});

test('an older saved reply keeps its read state and position when the operator follows up', () => {
  const {state, partner, ask, change} = fixture();
  const row = change(partner, ask);
  row.reply = {kind: 'message', comment: 'Первый ответ', answeredAt: now.toISOString()};
  row.revision = 2;
  assert.equal(unreadReplyCount(row, partner), 1);
  change(partner, {type: 'read', id: row.id, replyIndex: 0});
  change(staff, {type: 'reply', id: row.id, revision: 2, kind: 'unavailable'});
  const saved = JSON.parse(JSON.stringify(state)).inquiries[0];
  assert.equal(unreadReplyCount(saved, partner), 1);
  assert.equal(inquiryReplies(saved)[0].comment, 'Первый ответ');
  assert.deepEqual(inquiryReplies(saved)[0].readBy, [partner.id]);
});

test('a comment on an unstocked item needs neither a date nor a quantity and creates no order', () => {
  const {state, partner, ask, change} = fixture();
  const before = structuredClone(state.orders);
  assert.deepEqual(visible(state, partner).inquiries, []);
  const row = change(partner, ask);
  assert.equal(row.qty, null);
  assert.equal(row.neededOn, '');
  assert.equal(row.unit, 'шт.');
  assert.equal(change(partner, ask).id, row.id);
  assert.equal(state.inquiries.length, 1);
  assert.deepEqual(state.orders, before);
  assert.deepEqual(visible(state, staff).inquiries, [row]);
});

test('project protection records one staff receipt, visible after reload, without creating an order or reserving stock', () => {
  const { state, partner, ask, change } = fixture();
  const request = { ...ask, type: 'protection', project: '  Дом на Лесной  ', qty: '42,5', clientName: '  Ирина  ', clientPhoneLast4: '0042', comment: '' };
  const operator = { id: 'fs', role: 'admin' };
  const orders = structuredClone(state.orders), stock = structuredClone(state.stock);
  assert.throws(() => change(partner, { ...request, project: '   ' }), /проект/);
  for (const qty of [undefined, '', 0, '−2', 'много']) assert.throws(() => change(partner, { ...request, qty }), /количество/i);
  for (const clientPhoneLast4 of [undefined, '123', '12345', '+375291234567', '3e02', 42]) {
    assert.throws(() => change(partner, { ...request, clientPhoneLast4 }), /4 цифры/);
  }
  for (const clientName of ['', '   ', 'а'.repeat(161)]) assert.throws(() => change(partner, { ...request, clientName }), /имя клиента/i);
  const register = structuredClone(state.tradeProtections);
  const row = change(partner, request);
  assert.equal(change(partner, request), row);
  assert.equal(row.qty, 42.5);
  assert.deepEqual([row.topic, row.project, row.sku, row.source], ['protection', 'Дом на Лесной', ask.sku, ask.source]);
  assert.equal(isPendingInquiry(row), true);
  assert.equal(visible(state, staff).inquiries[0].id, row.id);
  assert.throws(() => change(partner, ask));
  assert.throws(() => change(operator, { type: 'reply', id: row.id, revision: 1, kind: 'available' }));
  const receipt = { type: 'acknowledge', id: row.id, revision: 1 };
  assert.throws(() => change(partner, receipt));
  assert.throws(() => change(operator, { ...receipt, revision: 0 }));
  change(operator, receipt);
  change(staff, receipt);
  assert.throws(() => change(staff, { type: 'reply', id: row.id, revision: 2, kind: 'message', comment: 'Ещё ответ' }));
  const [saved] = visible(JSON.parse(JSON.stringify(state)), partner).inquiries;
  assert.equal(saved.project, row.project);
  assert.deepEqual([saved.qty, saved.clientName, saved.clientPhoneLast4], [42.5, 'Ирина', '0042']);
  const foreign = state.people.find(person => person.shop !== partner.shop);
  assert.equal(visible(state, foreign).inquiries.length, 0);
  assert.deepEqual(state.tradeProtections, register);
  assert.deepEqual(inquiryReplies(saved), [{ kind: 'acknowledged', answeredAt: now.toISOString(), authorRole: 'admin' }]);
  assert.equal(isPendingInquiry(saved), false);
  assert.equal(saved.revision, 2);
  assert.equal(unreadReplyCount(saved, partner), 1);
  change(partner, { type: 'read', id: row.id, replyIndex: 0 });
  assert.equal(unreadReplyCount(row, partner), 0);
  assert.throws(() => change(partner, { type: 'convert', id: row.id, revision: 2 }));
  assert.deepEqual(state.orders, orders);
  assert.deepEqual(state.stock, stock);
});

test('older supply requests stay under logistics and protection messages remain distinct from a receipt', () => {
  const {state, partner, ask, change} = fixture();
  const supply = change(partner, ask);
  assert.equal(inquiryTopic(supply), 'logistics');
  delete supply.topic;
  assert.equal(inquiryTopic(supply), 'logistics');
  assert.throws(() => change(staff, {type: 'acknowledge', id: supply.id, revision: 1}));
  assert.throws(() => change(staff, {type: 'reply', kind: 'acknowledged', id: supply.id, revision: 1}));
  const row = change(partner, {...ask, type: 'protection', id: 'legacy-project', project: 'Дом на Лесной', qty: 14, clientName: 'Ирина', clientPhoneLast4: '0042'});
  delete row.qty;
  delete row.clientName;
  delete row.clientPhoneLast4;
  assert.equal(change(partner, {...ask, type: 'protection', id: row.id}), row);
  row.reply = {kind: 'message', comment: 'Уточним номер корпуса.', readBy: [partner.id]};
  row.revision = 2;
  assert.equal(isPendingInquiry(row), true);
  change(staff, {type: 'acknowledge', id: row.id, revision: 2});
  const saved = visible(JSON.parse(JSON.stringify(state)), partner).inquiries.find(item => item.id === row.id);
  assert.deepEqual(inquiryReplies(saved).map(reply => reply.kind), ['message', 'acknowledged']);
  assert.equal(saved.previousReplies[0].comment, 'Уточним номер корпуса.');
  assert.equal(unreadReplyCount(saved, partner), 1);
});

test('validates only supplied fields and accepts local decimal input', () => {
  assert.deepEqual(inquiryFields({qty: '32,5'}, '2026-12-01'), {qty: 32.5, neededOn: '', comment: ''});
  assert.equal(inquiryFields({neededOn: '2026-12-01'}, '2026-12-01').neededOn, '2026-12-01');
  for (const fields of [{comment: '  '}, {qty: 0}, {qty: '-1'}, {qty: 'NaN'}, {qty: '1e2'},
    {neededOn: '2026-12-32'}, {neededOn: '2026-11-30'}]) assert.throws(() => inquiryFields(fields, '2026-12-01'));
});

test('earliest delivery is a request in its own right and the offer still needs a concrete date', () => {
  const {state, partner, ask, change} = fixture();
  const row = change(partner, {...ask, comment: '', earliestDelivery: 'true'});
  assert.deepEqual([row.earliestDelivery, row.neededOn, row.qty], [true, '', null]);
  assert.equal(visible(JSON.parse(JSON.stringify(state)), staff).inquiries[0].earliestDelivery, true);
  assert.equal(inquiryFields({earliestDelivery: true, neededOn: '2026-11-30'}, '2026-12-01').neededOn, '');
  assert.throws(() => inquiryFields({earliestDelivery: 'false'}, '2026-12-01'));
  const offer = {type: 'reply', id: row.id, revision: row.revision, kind: 'available', qty: 5, decisionBy: '2026-12-03T15:00'};
  assert.throws(() => change(staff, offer), /дату поставки/);
  change(staff, {...offer, deliveryOn: '2026-12-05'});
  change(partner, {type: 'convert', id: row.id, revision: row.revision});
  const order = state.orders.find(entry => entry.id === row.orderId);
  assert.deepEqual([order.earliestDelivery, order.neededOn, order.deliveryOn], [true, '', '2026-12-05']);
});

test('a partner sees scoped replies, and an interim date, message or refusal cannot create an order', () => {
  const {state, partner, ask, change} = fixture();
  const row = change(partner, ask);
  const foreign = state.people.find(person => person.shop !== partner.shop);
  const colleague = state.people.find(person => person.id === 'lena');
  assert.equal(visible(state, foreign).inquiries.length, 0);
  assert.equal(visible(state, colleague).inquiries.length, 0);
  assert.equal(visible(state, state.people.find(person => person.id === 'boss')).inquiries.length, 1);
  const reply = {type: 'reply', id: row.id, kind: 'checking', answerBy: '2026-12-03', revision: row.revision};
  assert.throws(() => change(partner, reply));
  assert.throws(() => change(staff, {...reply, answerBy: ''}));
  change(staff, reply);
  assert.equal(visible(state, partner).inquiries[0].reply.answerBy, '2026-12-03');
  assert.throws(() => change(staff, reply));
  for (const kind of ['checking', 'message', 'unavailable']) {
    change(staff, {...reply, kind, revision: row.revision, comment: 'Комментарий логиста'});
    assert.throws(() => change(partner, {type: 'convert', id: row.id, revision: row.revision}));
  }
});

test('confirmed quantity, date, source and promo price carry through one idempotent order', () => {
  const {state, partner, ask, change} = fixture();
  const row = change(partner, {...ask, qty: '50', neededOn: '2026-12-10'});
  const orderCount = state.orders.length;
  const reply = {type: 'reply', id: row.id, revision: row.revision, kind: 'available', qty: 42, deliveryOn: '2026-12-12', decisionBy: '2026-12-07T15:00', comment:'Одна партия'};
  assert.throws(() => change(staff, {...reply, qty: ''}));
  assert.throws(() => change(staff, {...reply, deliveryOn: ''}));
  change(staff, reply);
  const convert = {type: 'convert', id: row.id, revision: row.revision, orderComment:'  Заберём в субботу.  '};
  assert.throws(() => change(state.people.find(person => person.id === 'lena'), convert));
  assert.throws(() => change(staff, convert));
  assert.throws(() => updateInquiry(state, partner, convert, {}, new Date('2026-12-13T12:00:00Z')));
  assert.throws(() => change(partner, {...convert,orderComment:'а'.repeat(1201)}), /1200/);
  assert.equal(row.orderId, '');
  assert.equal(state.orders.length, orderCount);
  change(partner, convert, {wholesale: 10, promo: 8.5, prepayment: 50});
  change(partner, {...convert,orderComment:'Другая дата'}, {wholesale: 10, promo: 8.5});
  assert.equal(state.orders.length, orderCount + 1);
  const order = state.orders.find(order => order.id === row.orderId);
  assert.equal(order.seller, partner.id);
  assert.equal(order.amount, 357);
  assert.equal(order.status, 'Выслан');
  assert.equal(order.prepayment, 50);
  assert.equal(order.paidAmount, 0);
  assert.ok(!order.shipBy);
  assert.equal(order.qty, 42);
  assert.equal(order.neededOn, '2026-12-10');
  assert.equal(order.deliveryOn, '2026-12-12');
  assert.equal(order.source, ask.source);
  assert.equal(order.unit, 'шт.');
  assert.equal(order.inquiryId, row.id);
  assert.deepEqual(order.notes, [{id:'placement', author:partner.id, name:partner.name, text:'Заберём в субботу.', at:now.toISOString()}]);
  assert.equal(row.comment, ask.comment);
  assert.equal(row.reply.comment, reply.comment);
  assert.throws(() => change(staff, {...reply, revision: row.revision}));
  const admin = {id: 'fs', role: 'admin'};
  apply(state, admin, {type: 'order', order: {...order, status: 'Принят', revision: 2}});
  assert.equal(state.orders.find(order => order.id === row.orderId).inquiryId, row.id);
});

test('a missing price stays unknown through acceptance and cannot be booked as a free shipment', () => {
  const {state, partner, ask, change} = fixture();
  const row = change(partner, ask);
  change(staff, {type: 'reply', id: row.id, revision: 1, kind: 'available', qty: 2, deliveryOn: '2026-12-05', decisionBy: '2026-12-03T15:00'});
  change(partner, {type: 'convert', id: row.id, revision: 2});
  const order = state.orders.find(order => order.id === row.orderId);
  assert.equal(order.amount, null);
  assert.equal(order.notes, undefined);
  assert.throws(() => apply(state, {role: 'admin'}, {type: 'order', order: {...order, status: 'Отгружен', saleDate: '2026-12-05', revision: 2}}));
});

test('a supply offer requires a future decision date and time in Minsk and accepts an optional comment', () => {
  const {partner, ask, change} = fixture();
  const row = change(partner, ask);
  const offer = {type: 'reply', id: row.id, revision: 1, kind: 'available', qty: 50, deliveryOn: '2026-12-24'};
  for (const decisionBy of [undefined, '', '2026-12-02', '2026-12-32T15:00', '2026-12-02T24:00',
    '2026-12-02T15:60', '2026-12-01T14:59', '2026-12-01T15:00']) {
    assert.throws(() => change(staff, {...offer, decisionBy}), /дату и время|будущем/);
  }
  assert.equal(row.revision, 1);
  assert.equal(row.reply, null);
  change(staff, {...offer, decisionBy: '2026-12-01T15:01'});
  assert.equal(row.reply.decisionBy, '2026-12-01T15:01');
  assert.equal(row.reply.deliveryOn, '2026-12-24');
  assert.equal(row.reply.comment, '');
});

test('acceptance closes exactly at the Minsk deadline and replaying an accepted order is safe', () => {
  const {state, partner, ask, change} = fixture();
  const row = change(partner, ask);
  const offer = {type: 'reply', id: row.id, revision: 1, kind: 'available', qty: 50, deliveryOn: '2026-12-24', decisionBy: '2026-12-02T00:00'};
  change(staff, offer);
  const action = {type: 'convert', id: row.id, revision: row.revision};
  const acceptAt = instant => updateInquiry(state, partner, action, null, new Date(instant));
  const count = state.orders.length;
  assert.throws(() => acceptAt('2026-12-01T21:00:00Z'), /Срок для решения истёк/);
  assert.equal(state.orders.length, count);
  assert.equal(row.orderId, '');
  acceptAt('2026-12-01T20:59:59Z');
  acceptAt('2026-12-02T12:00:00Z');
  assert.equal(state.orders.length, count + 1);
});

test('saved offers without a decision deadline can still be accepted through their delivery day', () => {
  const {state, partner, ask, change} = fixture();
  const row = change(partner, ask);
  row.reply = {kind: 'available', qty: 50, deliveryOn: '2026-12-24', comment: 'Есть в наличии'};
  row.revision = 2;
  const acceptAt = instant => updateInquiry(state, partner, {type: 'convert', id: row.id, revision: 2}, null, new Date(instant));
  assert.throws(() => acceptAt('2026-12-24T21:00:00Z'), /Дата поставки прошла/i);
  acceptAt('2026-12-24T20:59:59Z');
  assert.ok(row.orderId);
});
