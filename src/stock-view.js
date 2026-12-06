export const localSource = '1С УТ · Минск';
const areaFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });

export const metres = quantity => areaFormat.format(quantity);
export const area = (quantity, unit = 'м²') => metres(quantity) + ' ' + unit;
export const dayMonth = iso => iso.slice(8, 10) + '.' + iso.slice(5, 7);

export function catalogueProduct(item, terms) {
  if (!terms) return item;
  if (item.source !== localSource && terms.name && item.name !== terms.name) {
    // Commercial terms are keyed by SKU. Keep a supplier's own product description and units.
    const { name, shortName, workName, printName, dimensions, type, unit, pack, ...commercial } = terms;
    return { ...item, ...commercial };
  }
  return { ...item, ...terms };
}

// The two display examples belong to the seeded local catalogue only.
// Imported supplier rows keep their own descriptions, quantities and identities.
export function stockForDisplay(raw) {
  const supplier = raw.source !== localSource;
  const item = {
    ...raw,
    displaySku: raw.sku,
    supplier,
    warehouses: [{ name: supplier ? raw.source : 'Склад Флорсток', qty: raw.qty }],
  };
  if (supplier) return item;
  if (raw.sku === '3456' && raw.name === 'Spc Floor Granit Дуб мироока') {
    if (item.exampleTerms && item.retail == null && (item.unit || 'м²') === 'м²') {
      item.retail = 1655;
      item.exampleRetail = true;
    }
    if (raw.qty === 248.6) {
      item.warehouses = [{ name: 'Матусевича', qty: 200 }, { name: 'СРП', qty: 48.6 }];
    }
    item.reserved = { warehouse: 'СРП', qty: 27.7 };
    item.incoming = { warehouse: 'СРП', qty: 43, date: '2026-12-15' };
    item.factory = {
      availableLabel: 'Более 100 м²', incomingQty: 700, incomingDate: '2026-12-24',
    };
  } else if (raw.sku === 'PP-208' && raw.name === 'Дуб натуральный') {
    item.factory = { supplyFrom: '2026-12-24' };
  }
  if (raw.localAllocations) {
    for (const row of item.warehouses) {
      const allocation = raw.localAllocations.get(row.name);
      if (!allocation) continue;
      row.qty = Math.max(0, Number((row.qty - allocation.reserved - allocation.shipped).toFixed(10)));
      row.reservedQty = allocation.reserved + (item.reserved?.warehouse === row.name ? item.reserved.qty : 0);
    }
    item.qty = Number(item.warehouses.reduce((sum, row) => sum + row.qty, 0).toFixed(10));
  }
  return item;
}

export function stockSummary(item, today) {
  if (item.incoming?.date >= today) {
    return dayMonth(item.incoming.date) + ' · ещё ' + area(item.incoming.qty) + ' на ' + item.incoming.warehouse;
  }
  if (item.factory?.supplyFrom >= today) {
    return 'Возможна поставка с завода с ' + dayMonth(item.factory.supplyFrom);
  }
  return '';
}
