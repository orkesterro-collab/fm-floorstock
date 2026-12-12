import { productSpecs } from './product-description.js';
import { orderItems, orderLineName } from './order-items.js';

export const sentStatus = 'Выслан';
export const shippedStatus = 'Отгружен';
export const readyStatus = 'Готов к выдаче';
export const cancelledStatus = 'Отменён';
export const cancellationFilter = 'На отмену';
export const openStages = [sentStatus, 'Принят', readyStatus];
export const orderStages = [...openStages, shippedStatus];
export const paymentAlert = 'Требует оплаты';
export const shippingAlert = 'Требует отгрузки';
export const missedAlert = 'Срыв отгрузки';
export const dispatchFilter = 'В отгрузке';
export const orderAlerts = [paymentAlert, shippingAlert, missedAlert];

export const normalizeOrderStage = stage => stage === 'Комплектуется' ? 'Принят' : stage;
export const isOpenOrder = order => openStages.includes(order.status);
export const awaitsCancellation = order => isOpenOrder(order) && order.cancellation?.state === 'pending';

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T12:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function overdueOrderDeadline(order, value, day) {
  return isOpenOrder(order) && validDate(value) && value < day;
}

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

export function missedPickup(request, day) {
  return request?.status === 'accepted' && validDate(request.date) && request.date < day;
}

export function attentionLabels(order, day, booking) {
  if (!isOpenOrder(order) || order.status === sentStatus) return [];
  const labels = [];
  if (remainingPrepayment(order) > 0) labels.push(paymentAlert);
  if (order.shipBy && order.shipBy <= day) labels.push(shippingAlert);
  if (order.status === readyStatus && missedPickup(booking, day)) labels.push(missedAlert);
  return labels;
}

export function matchesOrderFilter(order, filter, day, booking) {
  if (filter === cancellationFilter) return awaitsCancellation(order);
  if (order.status === cancelledStatus || filter === cancelledStatus) return order.status === filter;
  if (filter === shippedStatus) {
    return order.status === shippedStatus && validDate(order.saleDate) && order.saleDate.slice(0, 4) === day.slice(0, 4);
  }
  if (filter === readyStatus) return order.status === readyStatus && !booking && !awaitsCancellation(order);
  if (filter === dispatchFilter) return order.status === readyStatus && Boolean(booking);
  return order.status !== shippedStatus && (!filter || order.status === filter || attentionLabels(order, day, booking).includes(filter));
}

const searchText = text => text.toLocaleLowerCase('ru').replace(/(\d)[.,](?=\d)/g, '$1,')
  .replace(/(\d)\s*[xх×]\s*(?=\d)/g, '$1×');

export function searchOrders(orders, query) {
  const words = searchText(query).trim().split(/\s+/).filter(Boolean);
  return words.length ? orders.filter(order => {
    const text = searchText([order.id, order.reference, ...orderItems(order).flatMap(line =>
      [line.sku, line.name, orderLineName(line), line.workName, line.dimensions, productSpecs(line), line.qty, line.unit || 'м²'])].join(' '));
    return words.every(word => text.includes(word));
  }) : orders;
}

export function orderFilterView(orders, currentQuery, selected, day, archiveQuery = currentQuery, bookings = new Map()) {
  const found = searchOrders(orders.filter(order => order.status !== shippedStatus), currentQuery);
  const alertCounts = Object.fromEntries(orderAlerts.map(label => [label, 0]));
  const stageCounts = { '': 0, [sentStatus]: 0, 'Принят': 0 };
  for (const order of found) {
    if (matchesOrderFilter(order, '', day)) stageCounts['']++;
    if (order.status === sentStatus || order.status === 'Принят') stageCounts[order.status]++;
    for (const label of attentionLabels(order, day, bookings.get(order.id))) alertCounts[label]++;
  }
  if (selected === shippedStatus) {
    const year = day.slice(0, 4);
    const shipments = orders.filter(order => matchesOrderFilter(order, shippedStatus, day));
    const rows = searchOrders(shipments, archiveQuery).sort((a, b) =>
      b.saleDate.localeCompare(a.saleDate) || b.id.localeCompare(a.id));
    return { active: shippedStatus, archiveYear: year, alertCounts, stageCounts, rows };
  }
  return { active: selected, alertCounts, stageCounts, cancellationCount: found.filter(awaitsCancellation).length,
    cancelledCount: found.filter(order => order.status === cancelledStatus).length,
    readyCount: found.filter(order => matchesOrderFilter(order, readyStatus, day, bookings.get(order.id))).length,
    rows: found.filter(order => matchesOrderFilter(order, selected, day, bookings.get(order.id))) };
}
