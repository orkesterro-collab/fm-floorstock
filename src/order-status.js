import { orderItems } from './order-items.js';

export const sentStatus = 'Выслан';
const openStages = [sentStatus, 'Принят', 'Готов к выдаче'];
export const orderStages = [...openStages, 'Отгружен'];
export const paymentAlert = 'Требует оплаты';
export const shippingAlert = 'Требует отгрузки';
export const orderAlerts = [paymentAlert, shippingAlert];

export const normalizeOrderStage = stage => stage === 'Комплектуется' ? 'Принят' : stage;
export const isOpenOrder = order => openStages.includes(order.status);

// The agreed percentage and recorded payment belong to this particular order.
export function remainingPrepayment(order) {
  const hasAgreedRate = Number.isFinite(order.prepayment);
  if (hasAgreedRate && !Number.isFinite(order.amount)) return null;
  const parts = hasAgreedRate ? [order] : order.items;
  if (!parts?.length || parts.some(line => !Number.isFinite(line.prepayment) ||
    (line.prepayment > 0 && !Number.isFinite(line.amount)))) return null;
  const requiredCents = parts.reduce((sum, part) => {
    const lineCents = Math.round((part.amount ?? 0) * 100);
    return sum + Math.round(lineCents * Math.round(part.prepayment * 100) / 10000);
  }, 0);
  const paidCents = Math.round((order.paidAmount ?? 0) * 100);
  return Math.max(0, requiredCents - paidCents) / 100;
}

export function attentionLabels(order, day) {
  if (!isOpenOrder(order) || order.status === sentStatus) return [];
  const labels = [];
  if (remainingPrepayment(order) > 0) labels.push(paymentAlert);
  if (order.shipBy && order.shipBy <= day) labels.push(shippingAlert);
  return labels;
}

export function matchesOrderFilter(order, filter, day) {
  return !filter || order.status === filter || attentionLabels(order, day).includes(filter);
}

export function orderFilterView(orders, query, selected, day) {
  const words = query.toLocaleLowerCase('ru').trim().split(/\s+/).filter(Boolean);
  const found = words.length ? orders.filter(order => {
    const text = [order.id, order.reference, ...orderItems(order).flatMap(line => [line.sku, line.name])].join(' ').toLocaleLowerCase('ru');
    return words.every(word => text.includes(word));
  }) : orders;
  const alertCounts = Object.fromEntries(orderAlerts.map(label => [label, 0]));
  for (const order of found) {
    for (const label of attentionLabels(order, day)) alertCounts[label]++;
  }
  const active = orderAlerts.includes(selected) && !alertCounts[selected] ? '' : selected;
  return { active, alertCounts, rows: found.filter(order => matchesOrderFilter(order, active, day)) };
}
