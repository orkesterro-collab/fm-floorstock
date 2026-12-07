import { sameProduct } from './order-items.js';
import { validDate } from './order-status.js';
import { localSource } from './stock-view.js';
import { shiftDay } from './warehouse-load.js';

// The form receives only the two public display fields and the unit of measure.
// The register is independent of a store's private requests and staff receipts.
export function activeProductProtections(register, item, day) {
  if (!Array.isArray(register) || !item || !validDate(day)) return null;
  return register.filter(row => row && sameProduct(row, item) && row.active === true &&
    validDate(row.validThrough) && row.validThrough >= day &&
    (!row.validFrom || (validDate(row.validFrom) && row.validFrom <= day)))
    .map(row => ({
      name: item.name || item.sku,
      qty: Number.isFinite(row.qty) && row.qty > 0 ? row.qty : null,
      unit: row.unit || item.unit || 'м²',
    }));
}

export function demoTradeProtections(day) {
  const product = { sku: '3456', source: localSource, unit: 'м²' };
  return [
    { ...product, active: true, validThrough: shiftDay(day, 14), qty: 84 },
    { ...product, active: true, validThrough: shiftDay(day, 28), qty: 126.5 },
    { ...product, active: false, validThrough: shiftDay(day, 7), qty: 180 },
    { ...product, active: true, validThrough: shiftDay(day, -1), qty: 65 },
  ];
}
