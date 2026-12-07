import assert from 'node:assert/strict';
import test from 'node:test';
import { minskDay } from '../src/inquiries.js';
import { demo, updateDemoCatalogue, visible } from '../src/model.js';
import { activeProductProtections } from '../src/project-protections.js';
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
