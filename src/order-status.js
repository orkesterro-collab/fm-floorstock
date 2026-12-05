import { orderItems, orderLineName } from './order-items.js';

export const sentStatus = 'Выслан';
export const shippedStatus = 'Отгружен';
export const readyStatus = 'Готов к выдаче';
export const openStages = [sentStatus, 'Принят', readyStatus];
export const orderStages = [...openStages, shippedStatus];
export const paymentAlert = 'Требует оплаты';
export const shippingAlert = 'Требует отгрузки';
export const orderAlerts = [paymentAlert, shippingAlert];

export const normalizeOrderStage = stage => stage === 'Комплектуется' ? 'Принят' : stage;
export const isOpenOrder = order => openStages.includes(order.status);

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T12:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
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

export function attentionLabels(order, day) {
  if (!isOpenOrder(order) || order.status === sentStatus) return [];
  const labels = [];
  if (remainingPrepayment(order) > 0) labels.push(paymentAlert);
  if (order.shipBy && order.shipBy <= day) labels.push(shippingAlert);
  return labels;
}

export function matchesOrderFilter(order, filter, day) {
  if (filter === shippedStatus) {
    return order.status === shippedStatus && validDate(order.saleDate) && order.saleDate.slice(0, 4) === day.slice(0, 4);
  }
  return order.status !== shippedStatus && (!filter || order.status === filter || attentionLabels(order, day).includes(filter));
}

const searchText = text => text.toLocaleLowerCase('ru').replace(/(\d)[.,](?=\d)/g, '$1,');

function searchOrders(orders, query) {
  const words = searchText(query).trim().split(/\s+/).filter(Boolean);
  return words.length ? orders.filter(order => {
    const text = searchText([order.id, order.reference, ...orderItems(order).flatMap(line =>
      [line.sku, line.name, orderLineName(line), line.qty, line.unit || 'м²'])].join(' '));
    return words.every(word => text.includes(word));
  }) : orders;
}

function sortByDeadline(rows, field) {
  if (field !== 'neededOn' && field !== 'shipBy') return rows;
  // Stable ties retain the original list order. ISO dates sort before the missing-date key.
  const key = row => validDate(row[field]) ? row[field] : '\uffff';
  return rows.sort((a, b) => {
    const first = key(a), second = key(b);
    return first < second ? -1 : first > second ? 1 : 0;
  });
}

export function orderFilterView(orders, currentQuery, selected, day, archiveQuery = currentQuery, sort = 'recent') {
  const found = searchOrders(orders.filter(order => order.status !== shippedStatus), currentQuery);
  const alertCounts = Object.fromEntries(orderAlerts.map(label => [label, 0]));
  for (const order of found) {
    for (const label of attentionLabels(order, day)) alertCounts[label]++;
  }
  if (selected === shippedStatus) {
    const year = day.slice(0, 4);
    const shipments = orders.filter(order => matchesOrderFilter(order, shippedStatus, day));
    const rows = searchOrders(shipments, archiveQuery).sort((a, b) =>
      b.saleDate.localeCompare(a.saleDate) || b.id.localeCompare(a.id));
    return { active: shippedStatus, archiveYear: year, alertCounts, rows: sortByDeadline(rows, sort) };
  }
  const active = orderAlerts.includes(selected) && !alertCounts[selected] ? '' : selected;
  return { active, alertCounts, readyCount: found.filter(order => order.status === readyStatus).length,
    rows: sortByDeadline(found.filter(order => matchesOrderFilter(order, active, day)), sort) };
}
