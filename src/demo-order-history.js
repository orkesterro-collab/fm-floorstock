import { isOpenOrder, matchesOrderFilter, readyStatus, sentStatus, shippedStatus } from './order-status.js';
import { daysApart, shiftDay } from './warehouse-load.js';
import { berry } from './brand-training.js';
import { demoOrderProducts } from './demo-order-products.js';
import { localSource } from './stock-view.js';

const baskets = [
  ['laminate'], ['parquet', 'glue', 'plinth'], ['laminate', 'plinth'],
  ['parquet'], ['glue'], ['parquet', 'glue'], ['laminate', 'plinth'],
  ['plinth'], ['laminate'], ['parquet', 'plinth'],
];
const stages = ['Принят', readyStatus, 'Принят', readyStatus, sentStatus, 'Принят', readyStatus];
const references = ['ЖК «Тихий двор», кв.', 'Заказ салона №', 'Коттедж «Липки», участок', 'ЖК «Сосны», кв.', 'Объект мастерской №'];
const cents = value => Math.round(value * 100);
const sampleNames = new Map(Object.values(demoOrderProducts).flatMap(group => group.rows.map(([sku, name]) => [sku, name])));

// These are allocation examples for the generated catalogue, including older
// saved copies. Never infer a real order's reservation from its product name.
export function addDemoSupplyTerms(state) {
  for (const order of state.orders) {
    if (order.shop !== 'p-101' || !isOpenOrder(order) || order.revision !== 1 || order.draftToken || order.inquiryId) continue;
    if (!/^ФС-25\d\d$/.test(order.id) || !references.some(prefix => order.reference?.startsWith(prefix + ' '))) continue;
    for (const line of order.items || []) {
      if (sampleNames.get(line.sku) !== line.name || ['source', 'supplyType', 'factoryQty', 'stockQty'].some(key => key in line)) continue;
      const special = line.sku === 'ПК-315' || line.sku === 'ПК-322';
      const fromFactory = special || line.sku === 'ЛМ-432';
      Object.assign(line, { source:localSource, supplyType:special ? 'Заказной' : 'Складской',
        stockQty:fromFactory ? 0 : line.qty, factoryQty:fromFactory ? line.qty : 0 });
    }
  }
}

function orderLines(kinds, warehouse, integer) {
  let area = 0;
  return kinds.map(kind => {
    const { unit, rows } = demoOrderProducts[kind];
    const [sku, name, shortName, pack, baseCost, basePrice] = rows[integer(0, rows.length - 1)];
    let packs;
    if (kind === 'glue') packs = area ? Math.ceil(area * 1.15 / pack) : integer(1, 6);
    else if (kind === 'plinth') packs = area ? Math.ceil((4 * Math.sqrt(area) + 5) / pack) : integer(4, 28);
    else packs = integer(5, 36);
    const qty = cents(packs * pack) / 100;
    if (kind === 'parquet' || kind === 'laminate') area = qty;
    const unitCost = Math.round(cents(baseCost) * integer(96, 104) / 100) / 100;
    const unitPrice = Math.round(cents(basePrice) * (packs >= 22 ? 95 : 100) / 100) / 100;
    const amount = Math.round(qty * cents(unitPrice)) / 100;
    return { sku, name, shortName, qty, unit, warehouse, unitCost, unitPrice, amount, ...(kind === 'laminate' && {brandId:berry.id}) };
  });
}

export function addDemoOrderHistory(state, today, warehouses) {
  const shop = 'p-101';
  if (state.demoOrderHistoryVersion || !state.shops.some(row => row.id === shop)) return;
  const sellers = state.people.filter(person => person.shop === shop && !person.pending &&
    ['director', 'seller'].includes(person.role)).map(person => person.id);
  if (!sellers.length) return;

  const existing = state.orders.filter(order => order.shop === shop);
  const openCount = Math.max(0, 50 - existing.filter(isOpenOrder).length);
  const archiveCount = Math.max(0, 100 - existing.filter(order => matchesOrderFilter(order, shippedStatus, today)).length);
  const taken = new Set(existing.map(order => order.id));
  const firstDay = today.slice(0, 4) + '-01-01';
  const elapsed = daysApart(firstDay, today);
  // Repeatable even when an older saved cabinet is read independently by two tabs.
  let seed = 1729;
  function integer(min, max) {
    seed = (seed * 48271) % 2147483647;
    return min + Math.floor((seed / 2147483647) * (max - min + 1));
  }

  function addOrders(count, shipped) {
    let number = shipped ? 2100 : 2500;
    for (let i = 0; i < count; i++) {
      do { number++; } while (taken.has('ФС-' + number));
      const id = 'ФС-' + number;
      taken.add(id);
      const warehouse = warehouses[integer(0, warehouses.length - 1)];
      const status = shipped ? shippedStatus : stages[i % stages.length];
      const saleDate = shipped ? shiftDay(firstDay, Math.floor((i + 1) * elapsed / count)) : '';
      const age = status === sentStatus ? integer(0, 2) : integer(2, 17);
      const date = shiftDay(saleDate || today, -age);
      const items = orderLines(baskets[i % baskets.length], warehouse, integer);
      const totalCents = items.reduce((sum, item) => sum + cents(item.amount), 0);
      const prepayment = [0, 25, 50, 75, 100][integer(0, 4)];
      const depositCents = Math.round(totalCents * prepayment / 100);
      let paidCents = depositCents;
      if (shipped) paidCents = totalCents;
      else if (status === sentStatus) paidCents = 0;
      else if (status === 'Принят' && i % 3 !== 0) paidCents = i % 2 ? 0 : Math.floor(depositCents / 2);
      const shipBy = status === readyStatus ? shiftDay(today, integer(-2, 7)) : '';
      const neededOn = shipped ? saleDate : shipBy ? shiftDay(shipBy, i % 4) : shiftDay(today, integer(2, 20));
      state.orders.push({
        id, shop, seller: sellers[integer(0, sellers.length - 1)], warehouse, status, date, neededOn,
        reference: references[integer(0, references.length - 1)] + ' ' + integer(12, 268),
        items, amount: totalCents / 100, prepayment, paidAmount: paidCents / 100,
        shipBy, saleDate, revision: 1,
      });
    }
  }
  addOrders(archiveCount, true);
  addOrders(openCount, false);
  state.demoOrderHistoryVersion = 1;
}

// Match the original generated orders as well as their numbers before adding
// example bookings to an existing demo cabinet.
export function addDemoPickingHistory(state, today) {
  if (state.demoOrderHistoryVersion !== 1) return;
  const shop = 'p-101';
  const examples = [
    { status: 'sent', offset: 2, lines: [[2523, 'ЛМ-411', 'Коттедж «Липки», участок 207']] },
    { status: 'sent', offset: 1, lines: [[2504, 'ПК-315', 'Объект мастерской № 258']] },
    { status: 'accepted', offset: -1, lines: [[2521, 'ЛМ-417', 'Заказ салона № 244']] },
    { status: 'accepted', offset: 0, lines: [[2507, 'ЛМ-426', 'ЖК «Сосны», кв. 68']] },
    { status: 'accepted', offset: 3, lines: [[2502, 'ПК-301', 'Заказ салона № 223'], [2511, 'ЛМ-417', 'Объект мастерской № 126']] },
  ];
  const orders = new Map(state.orders.filter(order => order.shop === shop).map(order => [order.id, order]));
  const booked = new Set(state.pickingRequests.filter(request => request.shop === shop).flatMap(request => request.orderIds));
  for (const { status, offset, lines } of examples) {
    const submitted = shiftDay(today, status === 'accepted' ? Math.min(-2, offset - 2) : -1);
    const group = lines.map(([number, sku, reference]) => {
      const order = orders.get('ФС-' + number);
      if (order?.status === readyStatus && order.revision === 1 && order.items?.[0].sku === sku && order.reference === reference &&
        !order.notes?.length && !order.draftToken && !order.inquiryId && !booked.has(order.id) && order.date <= submitted) return order;
    });
    if (group.some(order => !order || !order.warehouse || order.warehouse !== group[0]?.warehouse)) continue;
    const first = group[0], id = 'demo-picking-' + first.id;
    if (state.pickingRequests.some(request => request.id === id)) continue;
    const accepted = status === 'accepted';
    state.pickingRequests.push({
      id, shop, warehouse: first.warehouse, orderIds: group.map(order => order.id),
      date: shiftDay(today, offset), mode: 'planned', comment: '', status, author: first.seller,
      createdAt: submitted + 'T07:30:00.000Z', decidedAt: accepted ? submitted + 'T08:05:00.000Z' : null,
      decidedBy: accepted ? 'fs' : null, reason: '',
    });
  }
  state.demoOrderHistoryVersion = 2;
}
