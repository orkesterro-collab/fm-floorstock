import { orderItems, orderLineName } from './order-items.js';
import { awaitsCancellation, cancelledStatus, isOpenOrder, readyStatus } from './order-status.js';
import { localSource } from './stock-view.js';

export function canCancelOrder(user, order) {
  return user?.shop === order.shop && (user.role === 'director' ||
    (user.role === 'seller' && (order.seller === user.id || order.createdBy === user.id)));
}

// A reservation records which stock was allocated at placement. Today's free
// inventory can already exclude that reservation or include a later delivery.
export function cancellationReviewReason(order, booking) {
  if (booking) return 'Заказ уже включён в заявку на отгрузку.';
  if (order.status === readyStatus) return 'Склад уже подготовил заказ к выдаче.';
  if (order.inquiryId) return 'Поставку по этому заказу согласовал логист.';
  let unverified = '';
  for (const line of orderItems(order)) {
    const name = orderLineName(line);
    if (line.supplyType === 'Заказной') return 'Под заказ поставляется «' + name + '».';
    if (line.source && line.source !== localSource) return 'Позицию «' + name + '» поставляет внешний поставщик.';
    if (line.factoryQty > 0 || (Number.isFinite(line.stockQty) && line.stockQty < line.qty)) {
      return 'Часть заказа ожидает поставки. На складе не хватает позиции «' + name + '».';
    }
    if (line.source !== localSource || line.supplyType !== 'Складской' || !Number.isFinite(line.qty) || line.qty <= 0 ||
      line.stockQty !== line.qty || line.factoryQty !== 0) {
      unverified ||= name ? 'Оператору нужно уточнить резерв по позиции «' + name + '».' : 'Оператору нужно уточнить резерв по заказу.';
    }
  }
  if (order.paidAmount > 0) return 'По заказу уже внесена оплата.';
  if (order.paidAmount !== 0) return 'Оператору нужно проверить оплату по заказу.';
  return unverified;
}

export function changeCancellation(state, user, { shop, id, revision, action }, now = new Date()) {
  const order = state.orders.find(row => row.shop === shop && row.id === id);
  if (!order) throw new Error('Заказ не найден.');
  const deciding = action === 'approve' || action === 'decline';
  if (deciding) {
    if (user.role !== 'admin' || !user.id) throw new Error('Решение по отмене принимает оператор.');
  } else {
    const member = state.people.find(row => row.shop === shop && row.id === user.id && !row.pending);
    if (!member || member.role !== user.role || !canCancelOrder(member, order)) throw new Error('Нет доступа к отмене этого заказа.');
  }
  if (order.revision !== revision || !isOpenOrder(order)) throw new Error('Заказ изменился. Проверьте его текущий статус.');
  const at = now.toISOString();
  const booking = state.pickingRequests?.find(row => row.shop === shop && ['sent', 'accepted'].includes(row.status) && row.orderIds.includes(id));
  if (deciding) {
    if (!awaitsCancellation(order)) throw new Error('Активного запроса на отмену нет.');
    order.cancellation = { ...order.cancellation, state: action === 'approve' ? 'approved' : 'declined', decidedBy: user.id, decidedAt: at };
  } else {
    if (awaitsCancellation(order)) throw new Error('Запрос на отмену уже у оператора.');
    const reason = cancellationReviewReason(order, booking);
    if (action !== (reason ? 'request' : 'cancel')) throw new Error('Условия отмены изменились. Проверьте заказ ещё раз.');
    order.cancellation = { state: reason ? 'pending' : 'direct', requestedBy: user.id, requestedAt: at };
  }
  if (action === 'approve' || action === 'cancel') {
    order.status = cancelledStatus;
    // Keep the original order list for the picking history. Other orders in a
    // grouped pickup retain their date and can still be processed.
    if (booking && booking.orderIds.every(orderId =>
      state.orders.some(row => row.shop === shop && row.id === orderId && row.status === cancelledStatus))) {
      booking.status = 'cancelled';
    }
  }
  order.revision++;
  return order;
}
