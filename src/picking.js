import { minskDay } from './inquiries.js';
import { commentText } from './order-comments.js';
import { awaitsCancellation, cancelledStatus, readyStatus, searchOrders, validDate } from './order-status.js';

export { readyStatus };
const minskHour = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Minsk', hour: '2-digit', hourCycle: 'h23' });
const statusLabels = {
  sent: 'Отправлена операторам',
  accepted: 'Принята и передана на склад',
  refused: 'Отказано в срочной отгрузке',
  cancelled: 'Сборка отменена',
};

export function pickingStatusLabel(request) {
  return statusLabels[request.status];
}

// Orders and requests belong to the currently displayed shop. A grouped pickup stays
// in the queue until the last order leaves the warehouse.
export function dispatchView(orders, requests, shop, query = '', owner = '') {
  const ready = new Map(orders.filter(order => order.shop === shop && order.status === readyStatus)
    .map(order => [order.id, order]));
  const byOrder = new Map(), pending = [], planned = [];
  for (const request of requests) {
    if (request.shop !== shop || !['sent', 'accepted'].includes(request.status)) continue;
    const outstanding = request.orderIds.map(id => ready.get(id)).filter(Boolean);
    for (const order of outstanding) byOrder.set(order.id, request);
    if (!outstanding.length || (owner && request.author !== owner && !outstanding.some(order => order.seller === owner))) continue;
    if (!searchOrders(outstanding, query).length) continue;
    const section = request.status === 'sent' ? pending : planned;
    section.push({ request, orders: outstanding });
  }
  pending.sort((a, b) => a.request.createdAt.localeCompare(b.request.createdAt) || a.request.date.localeCompare(b.request.date));
  planned.sort((a, b) => a.request.date.localeCompare(b.request.date) || a.request.createdAt.localeCompare(b.request.createdAt));
  return { byOrder, pending, planned, count: pending.length + planned.length };
}

export function pickingMode(day, now = new Date()) {
  if (!validDate(day)) return null;
  // Both ISO dates are parsed at UTC midnight; the cutoff is the warehouse's local time.
  const daysAhead = (Date.parse(day) - Date.parse(minskDay(now))) / 86_400_000;
  if (daysAhead < 0) return null;
  if (daysAhead === 0 || (daysAhead === 1 && Number(minskHour.format(now)) >= 12)) return 'urgent';
  return 'planned';
}

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function readyWarehouse(state, shop, orderIds) {
  const orders = new Map(state.orders.filter(order => order.shop === shop).map(order => [order.id, order]));
  const warehouses = new Set();
  for (const id of orderIds) {
    const order = orders.get(id);
    requireValue(order?.status === readyStatus, 'Заказ больше не доступен для сборки. Обновите выбор.');
    requireValue(!awaitsCancellation(order), 'По заказу запрошена отмена. Дождитесь решения оператора.');
    requireValue(typeof order.warehouse === 'string' && order.warehouse.trim(), 'В заказе не указан склад отгрузки.');
    warehouses.add(order.warehouse.trim());
  }
  requireValue(warehouses.size === 1, 'В одну заявку можно включить только заказы одного склада.');
  return [...warehouses][0];
}

export function createPicking(state, user, action, now = new Date()) {
  const { id, shop, orderIds, date, mode } = action;
  const member = state.people.find(person => person.id === user.id && person.shop === shop && !person.pending);
  const partner = user.shop === shop && member?.role === user.role && ['director', 'seller'].includes(user.role);
  requireValue(user.id && state.shops.some(item => item.id === shop) && (user.role === 'admin' || partner),
    'Заявки доступны только в кабинете своего партнёра.');
  requireValue(typeof id === 'string' && id.trim(), 'Не удалось определить номер заявки.');
  requireValue(Array.isArray(orderIds) && orderIds.length, 'Выберите хотя бы один заказ.');
  const ids = new Set(orderIds);
  requireValue(ids.size === orderIds.length, 'Один заказ выбран несколько раз.');
  const comment = commentText(action.comment);
  const requests = state.pickingRequests ?? [];
  const previous = requests.find(request => request.id === id);
  if (previous) {
    requireValue(previous.shop === shop && previous.author === user.id && previous.date === date &&
      previous.mode === mode && previous.comment === comment && previous.orderIds.length === ids.size &&
      previous.orderIds.every(orderId => ids.has(orderId)) && (!action.warehouse || previous.warehouse === action.warehouse),
    'Номер заявки уже использован. Откройте новую заявку.');
    return previous;
  }
  const currentMode = pickingMode(date, now);
  requireValue(currentMode, 'Выберите сегодняшнюю или будущую дату отгрузки.');
  requireValue(currentMode === mode, 'Условия подачи изменились. Проверьте дату и подтвердите тип заявки.');
  const warehouse = readyWarehouse(state, shop, ids);
  requireValue(!action.warehouse || action.warehouse === warehouse, 'Склад отгрузки изменился. Обновите выбор.');
  requireValue(!requests.some(request => request.shop === shop && request.status !== 'refused' &&
    request.orderIds.some(orderId => ids.has(orderId))), 'Один из заказов уже включён в заявку на сборку.');
  const request = {
    id, shop, warehouse, orderIds: [...ids], date, mode, comment, status: 'sent',
    author: user.id, createdAt: now.toISOString(), decidedAt: null, decidedBy: null, reason: '',
  };
  state.pickingRequests = [request, ...requests];
  return request;
}

export function decidePicking(state, user, { id, shop, decision, reason }, now = new Date()) {
  requireValue(user.role === 'admin' && user.id, 'Подтверждение сборки доступно оператору.');
  const request = state.pickingRequests?.find(item => item.id === id && item.shop === shop);
  requireValue(request, 'Заявка не найдена.');
  requireValue(decision === 'accepted' || (decision === 'refused' && request.mode === 'urgent'),
    'Отказать можно только в срочной отгрузке.');
  const note = decision === 'refused' ? commentText(reason) : '';
  requireValue(decision !== 'refused' || note, 'Укажите причину отказа.');
  if (request.status !== 'sent') {
    requireValue(request.status === decision && request.reason === note, 'По заявке уже принято решение.');
    return request;
  }
  if (decision === 'accepted') {
    const cancelled = new Set(state.orders.filter(order => order.shop === shop && order.status === cancelledStatus).map(order => order.id));
    requireValue(readyWarehouse(state, shop, request.orderIds.filter(id => !cancelled.has(id))) === request.warehouse,
      'Склад отгрузки изменился. Обновите заявку.');
  }
  Object.assign(request, { status: decision, reason: note, decidedBy: user.id, decidedAt: now.toISOString() });
  return request;
}
