import { stockForDisplay } from './stock-view.js';
import { fromSaleUnits, fulfillment } from './pack-quantity.js';
import { demoListNames } from './demo-order-products.js';

export const orderItems = order => order.items?.length ? order.items : [order];
export const orderLineName = line => line.shortName?.trim() || demoListNames.get(line.name) || line.name || line.sku;
export const sameProduct = (a, b) => a.sku === b.sku && a.source === b.source;
export const orderPrice = product => product?.promo ?? (product?.wholesale === undefined ? product?.price : product.wholesale) ?? null;
export const referenceLimit = 160;
export function orderReference(value = '') {
  if (typeof value !== 'string' || value.trim().length > referenceLimit) {
    throw new Error('Сократите пометку до ' + referenceLimit + ' символов.');
  }
  return value.trim();
}

export function quoteDraft(rows, stock) {
  const lines = rows.map(row => {
    const raw = stock.find(entry => sameProduct(entry, row));
    const product = raw && stockForDisplay(raw);
    const base = product?.wholesale === undefined ? product?.price : product.wholesale;
    const price = orderPrice(product);
    const cents = price == null ? null : Math.round(row.qty * Math.round(price * 100));
    return { row, product, base, price, cents };
  });
  const total = lines.every(line => line.cents != null) ? lines.reduce((sum, line) => sum + line.cents, 0) / 100 : null;
  return { lines, total };
}

// The example uses current catalogue units and can be added only to an empty draft.
export function exampleDraft(stock) {
  const examples = [['3456', 14], ['PP-208', 8], ['AF-304', 5], ['EV-115', 3]];
  const rows = [];
  for (const [sku, count] of examples) {
    const raw = stock.find(entry => entry.sku === sku && entry.source === '1С УТ · Минск');
    if (!raw) return [];
    const item = stockForDisplay(raw);
    const warehouse = item.warehouses.find(entry => entry.qty > 0) || item.warehouses[0];
    const pack = item.pack;
    const qty = pack ? fromSaleUnits(count, { ...pack, split: false }).qty : count;
    rows.push({
      sku, source: item.source, name: item.name, qty, unit: item.unit || 'м²', warehouse: warehouse.name,
      ...fulfillment(qty, warehouse.qty, pack && { ...pack, split: false }),
      ...(pack && { packs: count, boards: 0, packLabel: pack.label || 'уп.', pieceLabel: pack.piece || 'шт.' }),
    });
  }
  return rows;
}
