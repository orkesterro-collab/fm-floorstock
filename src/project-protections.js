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

export class ProjectProtectionWarning extends Error {
  constructor(matches) {
    super('По этой позиции есть действующая защита с близким количеством.');
    this.matches = matches;
  }
}

// Compare each protection separately with the total ordered for its product, across warehouses.
export function checkProtectionQuantities(register, lines, day, accepted = []) {
  if (!Array.isArray(register) || !register.length) return [];
  const reviewed = new Set(Array.isArray(accepted) ? accepted : []);
  const totals = new Map();
  for (const line of lines) {
    if (!Number.isFinite(line.qty) || line.qty <= 0) continue;
    const unit = line.unit || 'м²';
    const identity = JSON.stringify([line.source, line.sku, unit]);
    const total = totals.get(identity);
    if (total) total.qty += line.qty;
    else totals.set(identity, { source: line.source, sku: line.sku, name: line.name || line.sku, unit, qty: line.qty });
  }
  const keys = [], unreviewed = [];
  for (const item of totals.values()) {
    // Draft quantities support up to ten decimal places. Drop addition noise before comparing.
    const qty = Number(item.qty.toFixed(10));
    const maxDifference = qty * .08 + 2 * Number.EPSILON * qty;
    const rows = activeProductProtections(register, item, day) || [];
    const protectedQuantities = rows.filter(row => row.unit === item.unit && row.qty != null && Math.abs(row.qty - qty) <= maxDifference)
      .map(row => row.qty).sort((a, b) => a - b);
    if (!protectedQuantities.length) continue;
    const key = JSON.stringify([item.source, item.sku, item.unit, qty, protectedQuantities]);
    keys.push(key);
    if (!reviewed.has(key)) unreviewed.push({ key, sku: item.sku, name: item.name, unit: item.unit, qty, protectedQuantities });
  }
  if (unreviewed.length) throw new ProjectProtectionWarning(unreviewed);
  return keys;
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
