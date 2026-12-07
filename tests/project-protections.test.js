import assert from 'node:assert/strict';
import test from 'node:test';
import { minskDay, updateInquiry } from '../src/inquiries.js';
import { demo, placeDraftOrder, updateDemoCatalogue, visible } from '../src/model.js';
import { activeProductProtections, checkProtectionQuantities, ProjectProtectionWarning } from '../src/project-protections.js';
import { localSource } from '../src/stock-view.js';

const item = { sku: '3456', name: 'Дуб мироока', source: localSource, unit: 'м²' };
const day = '2026-12-07';
const current = { sku: item.sku, source: item.source, active: true, validThrough: day, qty: 84 };

test('active protections of all shops expose only the selected product and its quantity', () => {
  const rows = [
    { ...current, shop: 'a', address: 'Чужой адрес', project: 'Чужой проект', employee: 'Автор', requestId: 'private' },
    { ...current, shop: 'b', qty: 126.5, validFrom: day, validThrough: '2026-12-17' },
    { ...current, active: false }, { ...current, validThrough: '2026-12-06' },
    { ...current, sku: '3457' }, { ...current, source: 'Поставщик' }, { ...current, validFrom: '2026-12-08' },
    { ...current, validThrough: undefined }, { ...current, validThrough: '2026-12-33' },
  ];
  const project = qty => ({ name: item.name, qty, unit: 'м²' });
  const protectedAt = utc => activeProductProtections(rows, item, minskDay(new Date(utc)));
  assert.deepEqual(protectedAt('2026-12-07T20:59:59Z'), [project(84), project(126.5)]);
  assert.deepEqual(protectedAt('2026-12-07T21:00:00Z'), [project(126.5)]);
  rows[1].active = false;
  assert.deepEqual(protectedAt('2026-12-07T21:05:00Z'), []);
  assert.deepEqual(activeProductProtections([{ ...current, qty: undefined }], item, day), [project(null)]);
  assert.equal(activeProductProtections(rows, null, day), null);
});

test('migration seeds the demo register once and respects subsequent empty or unavailable snapshots', () => {
  const state = demo();
  const partner = state.people.find(person => person.role === 'director');
  delete state.tradeProtections;
  updateDemoCatalogue(state);
  assert.deepEqual(activeProductProtections(state.tradeProtections, item, minskDay()).map(row => row.qty), [84, 126.5]);
  assert.equal(Object.hasOwn(visible(state, partner), 'tradeProtections'), false);
  const old = [{ ...current, validThrough: '2020-01-01' }];
  for (const snapshot of [old, [], null]) {
    state.tradeProtections = snapshot;
    updateDemoCatalogue(state);
    assert.equal(state.tradeProtections, snapshot);
    assert.deepEqual(activeProductProtections(state.tradeProtections, item, day), snapshot ? [] : null);
  }
});

function captureWarning(action) {
  let matches;
  assert.throws(action, error => {
    assert.ok(error instanceof ProjectProtectionWarning);
    matches = error.matches;
    return true;
  });
  return matches;
}

test('match each active protection against the requested area, including both 8% boundaries', () => {
  const qtys = [91.9999, 92, 100, 108, 108.0001];
  const records = qtys.map(qty => ({ ...current, qty, clientName: 'Закрыто', clientPhoneLast4: '0123' }));
  records.push({ ...current, qty: 101, active: false }, { ...current, qty: 99, validThrough: '2026-12-06' },
    { ...current, qty: 95, source: 'Другой поставщик' }, { ...current, qty: 96, unit: 'пог. м' },
    { ...current, qty: 97, sku: 'Другая позиция' });
  const rows = [{...item, qty: 60, warehouse: 'А'}, {...item, qty: 40, warehouse: 'Б'}, {...item, sku:'Другая', qty: 5}];
  const [match] = captureWarning(() => checkProtectionQuantities(records, rows, day));
  assert.deepEqual(match.protectedQuantities, [92, 100, 108]);
  assert.equal(match.qty, 100);
  assert.equal(match.clientName, undefined);
  assert.equal(match.clientPhoneLast4, undefined);
  assert.deepEqual(checkProtectionQuantities(records.toReversed(), rows, day, [match.key]), [match.key]);
  assert.throws(() => checkProtectionQuantities(records, [{...item, qty: 101}], day, [match.key]), ProjectProtectionWarning);
  assert.throws(() => checkProtectionQuantities([...records, {...current, qty: 105}], rows, day, [match.key]), ProjectProtectionWarning);
  assert.deepEqual(checkProtectionQuantities([{...current, qty: 40}, {...current, qty: 60}], rows, day), []);
  assert.deepEqual(checkProtectionQuantities(records, [{...item, qty: null}], day), []);
  const [decimal] = captureWarning(() => checkProtectionQuantities([{...current, qty: .276}, {...current, qty: .324}],
    [{...item, qty: .1}, {...item, qty: .2}], day));
  assert.deepEqual(decimal.protectedQuantities, [.276, .324]);
  assert.deepEqual(checkProtectionQuantities([{...current, qty: 100.0001}], [{...item, qty: 92}], day), []);
});

test('drafts, both requests and orders from offers pause before saving and retry with the latest snapshot', () => {
  const state = demo(), now = new Date(day + 'T08:00:00Z');
  const user = state.people.find(person => person.role === 'director');
  state.tradeProtections = [{...current, qty: 100}];
  const count = state.orders.length;
  const cart = { token: 'test-protection', rows: [{...item, warehouse: 'Матусевича', qty: 60}, {...item, warehouse: 'СРП', qty: 40}] };
  const checkout = protectionReviews => placeDraftOrder(state, user, user.shop, {...cart, protectionReviews}, undefined, now);
  const [first] = captureWarning(() => checkout());
  assert.equal(state.orders.length, count);
  state.tradeProtections.push({...current, qty: 102});
  const [changed] = captureWarning(() => checkout([first.key]));
  const saved = checkout([changed.key]);
  assert.equal(checkout(), saved);
  assert.equal(state.orders.length, count + 1);
  const change = (actor, data) => updateInquiry(state, actor, data, undefined, now);
  for (const type of ['protection', 'ask']) {
    const action = { type, id: 'warning-' + type, sku: item.sku, source: item.source, qty: '100,0',
      project: 'Демо', clientName: 'Ирина', clientPhoneLast4: '0042' };
    const before = state.inquiries.length;
    const [match] = captureWarning(() => change(user, action));
    assert.equal(state.inquiries.length, before);
    const added = change(user, {...action, protectionReviews:[match.key]});
    assert.equal(change(user, action), added);
    assert.equal(added.clientName, type === 'protection' ? 'Ирина' : undefined);
    assert.equal(added.clientPhoneLast4, type === 'protection' ? '0042' : undefined);
  }
  const supply = change(user, {type:'ask', id:'supply', sku:item.sku, source:item.source, qty: 40});
  change({role:'logist', id:'logist'}, {type:'reply', id:supply.id, revision:1, kind:'available', qty:100,
    deliveryOn:'2026-12-12', decisionBy:'2026-12-09T12:00'});
  const convert = {type:'convert', id:supply.id, revision:2};
  const [offerMatch] = captureWarning(() => change(user, convert));
  assert.equal(supply.orderId, '');
  assert.equal(state.orders.length, count + 1);
  change(user, {...convert, protectionReviews:[offerMatch.key]});
  change(user, convert);
  assert.equal(state.orders.find(order => order.id === supply.orderId).qty, 100);
  assert.equal(state.orders.length, count + 2);
});
