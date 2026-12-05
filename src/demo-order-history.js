import { isOpenOrder, matchesOrderFilter, readyStatus, sentStatus, shippedStatus } from './order-status.js';
import { daysApart, shiftDay } from './warehouse-load.js';

// Fictional order-line snapshots. Each product has a selling unit, a pack size,
// an acquisition cost and a wholesale price in BYN per selling unit.
const products = {
  parquet: { unit: 'м²', rows: [
    ['ПК-301', 'Паркетная доска «Дуб Речной», 14 мм', 2.16, 94.20, 121.80],
    ['ПК-308', 'Паркет «Ясень Туман», 13 мм', 1.92, 86.40, 114.50],
    ['ПК-315', 'Паркет «Дуб Медовый», английская ёлка', 1.44, 123.60, 158.90],
    ['ПК-322', 'Паркет «Дуб Табачный», браш', 2.20, 107.80, 142.60],
  ] },
  laminate: { unit: 'м²', rows: [
    ['ЛМ-411', 'Ламинат «Дуб Северный», 8 мм', 2.24, 24.80, 34.90],
    ['ЛМ-417', 'Ламинат «Ясень Льняной», 8 мм', 2.18, 29.30, 39.60],
    ['ЛМ-426', 'Ламинат «Дуб Мускат», 10 мм', 1.98, 37.50, 49.80],
    ['ЛМ-432', 'Ламинат «Дуб Графит», 12 мм', 1.80, 46.20, 60.40],
  ] },
  glue: { unit: 'кг', rows: [
    ['КЛ-511', 'Паркетный клей «Основа MS», 15 кг', 15, 11.80, 16.40],
    ['КЛ-518', 'Силановый клей «Паркет Эластик», 12 кг', 12, 15.60, 21.70],
    ['КЛ-524', 'Паркетный клей «Монтаж ПУ», 10 кг', 10, 10.20, 14.30],
  ] },
  plinth: { unit: 'пог. м', rows: [
    ['ПЛ-611', 'Плинтус МДФ «Белый шёлк», 80 мм', 2.4, 6.30, 9.80],
    ['ПЛ-619', 'Плинтус «Дуб Лён», шпон, 70 мм', 2.4, 11.20, 16.50],
    ['ПЛ-623', 'Плинтус под окраску «Линия», 100 мм', 2.5, 8.90, 13.40],
  ] },
};

const baskets = [
  ['laminate'], ['parquet', 'glue', 'plinth'], ['laminate', 'plinth'],
  ['parquet'], ['glue'], ['parquet', 'glue'], ['laminate', 'plinth'],
  ['plinth'], ['laminate'], ['parquet', 'plinth'],
];
const stages = ['Принят', readyStatus, 'Принят', readyStatus, sentStatus, 'Принят', readyStatus];
const references = ['ЖК «Тихий двор», кв.', 'Заказ салона №', 'Коттедж «Липки», участок', 'ЖК «Сосны», кв.', 'Объект мастерской №'];
const cents = value => Math.round(value * 100);

function orderLines(kinds, warehouse, integer) {
  let area = 0;
  return kinds.map(kind => {
    const { unit, rows } = products[kind];
    const [sku, name, pack, baseCost, basePrice] = rows[integer(0, rows.length - 1)];
    let packs;
    if (kind === 'glue') packs = area ? Math.ceil(area * 1.15 / pack) : integer(1, 6);
    else if (kind === 'plinth') packs = area ? Math.ceil((4 * Math.sqrt(area) + 5) / pack) : integer(4, 28);
    else packs = integer(5, 36);
    const qty = cents(packs * pack) / 100;
    if (kind === 'parquet' || kind === 'laminate') area = qty;
    const unitCost = Math.round(cents(baseCost) * integer(96, 104) / 100) / 100;
    const unitPrice = Math.round(cents(basePrice) * (packs >= 22 ? 95 : 100) / 100) / 100;
    const amount = Math.round(qty * cents(unitPrice)) / 100;
    return { sku, name, qty, unit, warehouse, unitCost, unitPrice, amount };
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
      const neededOn = shipped ? saleDate : shipBy || shiftDay(today, integer(2, 20));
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
