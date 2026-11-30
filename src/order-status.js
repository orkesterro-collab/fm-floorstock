export const sentStatus = 'Выслан';
const openStages = [sentStatus, 'Принят', 'Комплектуется', 'Готов к выдаче'];
export const orderStages = [...openStages, 'Отгружен'];
export const paymentAlert = 'Требует оплаты';
export const shippingAlert = 'Требует отгрузки';
export const orderAlerts = [paymentAlert, shippingAlert];

export const isOpenOrder = order => openStages.includes(order.status);

// The agreed percentage and recorded payment belong to this particular order.
export function remainingPrepayment(order) {
  if (!Number.isFinite(order.prepayment) || !Number.isFinite(order.amount)) return null;
  const totalCents = Math.round(order.amount * 100);
  const requiredCents = Math.round(totalCents * Math.round(order.prepayment * 100) / 10000);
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
