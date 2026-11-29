// Counts are integer sale units: packs for closed packs, boards for split packs.
export function packQuantity(area, pack) {
  const perPack = pack.split ? pack.boards : 1;
  const ratio = area * perPack / pack.area;
  const units = Math.ceil(ratio - Number.EPSILON * Math.max(1, ratio) * 2);
  return fromSaleUnits(units, pack);
}

export function fromSaleUnits(units, pack) {
  const perPack = pack.split ? pack.boards : 1;
  return {
    units,
    packs: Math.floor(units / perPack),
    boards: units % perPack,
    qty: Number((units * pack.area / perPack).toFixed(10)),
  };
}

export function fulfillment(qty, available, pack) {
  if (qty <= available) return {stockQty: qty, factoryQty: 0};
  let stockQty = Math.max(0, available);
  if (pack && stockQty > 0) {
    const next = packQuantity(stockQty, pack);
    stockQty = next.qty <= stockQty ? next.qty : fromSaleUnits(Math.max(0, next.units - 1), pack).qty;
  }
  return {stockQty, factoryQty: Number((qty - stockQty).toFixed(10))};
}
