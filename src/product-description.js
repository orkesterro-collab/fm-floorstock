import { demoOrderProducts } from './demo-order-products.js';
import { localSource, metres } from './stock-view.js';

// Saved orders keep the description that applied when the order was placed.
// The print name belongs to documents and is never used as a working title.
export function productDescription(item = {}) {
  const result = {};
  for (const key of ['workName', 'printName', 'dimensions', 'type']) {
    if (typeof item[key] === 'string' && item[key].trim()) result[key] = item[key].trim();
  }
  if (item.pack) result.pack = { ...item.pack };
  return result;
}

export function workingName(item) {
  if (item.workName?.trim()) return item.workName.trim();
  const name = (item.name !== item.printName && item.name) || item.shortName || item.sku || '';
  return item.type && !name.toLocaleLowerCase('ru').includes(item.type.toLocaleLowerCase('ru'))
    ? item.type + ' · ' + name : name;
}

const boardForms = { one: 'доска', few: 'доски', many: 'досок', other: 'доски' };
const plural = new Intl.PluralRules('ru');

export function productSpecs(item) {
  const parts = [];
  if (item.dimensions && !workingName(item).includes(item.dimensions)) parts.push(item.dimensions);
  const pack = item.pack, unit = item.unit || 'м²';
  if (pack?.area > 0) {
    if (pack.label === 'ведро') parts.push('Ведро ' + metres(pack.area) + ' ' + unit);
    else if (pack.label === 'планка') parts.push('Планка ' + metres(pack.area) + ' ' + unit);
    else parts.push(metres(pack.area) + ' ' + unit + '/' + (pack.label || 'уп.'));
    if (unit === 'м²' && pack.boardsKnown !== false && Number.isInteger(pack.boards) && pack.boards > 0) {
      const boards = /ламинат|паркет|винил|spc|доск/i.test([item.type, item.name, item.workName].join(' '));
      parts.push(pack.boards + ' ' + (boards ? boardForms[plural.select(pack.boards)] : 'шт.') + ' в уп.');
    }
  }
  return parts.join(' · ');
}

const sampleProducts = new Map(Object.entries(demoOrderProducts).flatMap(([kind, group]) =>
  group.rows.map(([sku, name, , area, , , dimensions, boards]) => [
    sku, { name, dimensions, pack: { area, boards, label: kind === 'glue' ? 'ведро' : kind === 'plinth' ? 'планка' : 'уп.' } },
  ])));

export function describeOrders(orders, stock) {
  const products = new Map(stock.map(item => [JSON.stringify([item.source, item.sku]), item]));
  function describe(line) {
    const product = products.get(JSON.stringify([line.source || localSource, line.sku]));
    const sample = sampleProducts.get(line.sku);
    if (product && (line.source || product.name === line.name)) return { ...productDescription(product), ...line };
    if (sample && (!line.source || line.source === localSource) && sample.name === line.name) {
      return { ...productDescription(sample), ...line };
    }
    return line;
  }
  return orders.map(order => order.items?.length ? { ...order, items: order.items.map(describe) } : describe(order));
}
