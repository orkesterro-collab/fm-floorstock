import { checkProtectionQuantities } from './project-protections.js';
import { sentStatus, validDate } from './order-status.js';
import { orderPrice, orderReference, referenceLimit } from './order-items.js';
import { productDescription } from './product-description.js';
import { catalogueProduct } from './stock-view.js';
import { commentText, initialOrderComment } from './order-comments.js';
export { orderPrice } from './order-items.js';

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const minskDay = (now = new Date()) => calendar.format(now);
export const minskMinute = (now = new Date()) => minskDay(now) + 'T' + clock.format(now);

export const replyLabels = {
  checking: 'Уточняю у поставщика',
  available: 'Можем поставить',
  unavailable: 'Поставить не можем',
  message: 'Ответ на вопрос',
};

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function quantity(value) {
  if (value == null || value === '') return null;
  const normalized = String(value).trim().replace(',', '.');
  const number = Number(normalized);
  requireValue(/^\d+(\.\d{1,10})?$/.test(normalized) && number > 0 && number <= 1e9,
    'Введите количество больше нуля, например 24,5.');
  return number;
}

function date(value, today) {
  if (!value) return '';
  requireValue(validDate(value) && value >= today, 'Выберите сегодняшнюю или будущую дату.');
  return value;
}

export function inquiryFields(values, today = minskDay()) {
  const earliestDelivery = values.earliestDelivery === true || values.earliestDelivery === 'true';
  const neededOn = earliestDelivery ? '' : date(values.neededOn, today);
  const qty = quantity(values.qty), comment = commentText(values.comment);
  requireValue(qty != null || neededOn || earliestDelivery || comment,
    'Укажите количество, выберите дату, отметьте «Ближайшая дата» или напишите вопрос.');
  return { qty, neededOn, ...(earliestDelivery && { earliestDelivery }), comment };
}

function protectionFields(values) {
  const project = typeof values.project === 'string' ? values.project.trim() : '';
  requireValue(project && project.length <= referenceLimit, 'Укажите название или адрес проекта, до ' + referenceLimit + ' символов.');
  const qty = quantity(values.qty);
  requireValue(qty != null, 'Укажите количество товара для защиты проекта.');
  const clientName = typeof values.clientName === 'string' ? values.clientName.trim() : '';
  requireValue(clientName && clientName.length <= referenceLimit, 'Укажите имя клиента, до ' + referenceLimit + ' символов.');
  const clientPhoneLast4 = values.clientPhoneLast4;
  requireValue(typeof clientPhoneLast4 === 'string' && /^[0-9]{4}$/.test(clientPhoneLast4), 'Укажите последние 4 цифры телефона клиента.');
  return { project, qty, clientName, clientPhoneLast4, comment: commentText(values.comment) };
}

export function replyFields(values, currentMinute = minskMinute()) {
  const today = currentMinute.slice(0, 10);
  const kind = values.kind, comment = commentText(values.comment);
  requireValue(Object.hasOwn(replyLabels, kind), 'Выберите вариант ответа.');
  if (kind === 'available') {
    const qty = quantity(values.qty), deliveryOn = date(values.deliveryOn, today);
    requireValue(qty && deliveryOn, 'Укажите доступное количество и дату поставки.');
    const decisionBy = values.decisionBy;
    requireValue(typeof decisionBy === 'string' && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(decisionBy)
      && validDate(decisionBy.slice(0, 10)), 'Укажите дату и время, до которых партнёр должен принять решение.');
    requireValue(decisionBy > currentMinute, 'Срок для решения должен быть в будущем по минскому времени.');
    return { kind, qty, deliveryOn, decisionBy, comment };
  }
  if (kind === 'checking') {
    const answerBy = date(values.answerBy, today);
    requireValue(answerBy, 'Укажите, к какой дате будет ответ.');
    return { kind, answerBy, comment };
  }
  requireValue(kind !== 'message' || comment, 'Напишите ответ на вопрос.');
  return { kind, comment };
}

export function canSeeInquiry(row, user) {
  return user.role === 'logist' || user.role === 'admin' ||
    (row.shop === user.shop && (user.role === 'director' || row.author === user.id));
}

// Supply requests saved before topics were introduced have no topic field.
export const inquiryTopic = row => row.topic ?? 'logistics';

export function isPendingInquiry(row) {
  if (row.topic === 'protection') return row.reply?.kind !== 'acknowledged';
  return !row.orderId && (!row.reply || row.reply.kind === 'checking');
}

export function offerExpiryMessage(reply, currentMinute) {
  if (reply?.kind !== 'available') return '';
  if (reply.decisionBy && reply.decisionBy <= currentMinute) return 'Срок для решения истёк. Уточните условия у логиста.';
  if (reply.deliveryOn < currentMinute.slice(0, 10)) return 'Согласованная дата поставки прошла. Уточните у логиста новый срок.';
  return '';
}

// Older cabinets store just the latest reply. Its index stays stable when a new reply arrives.
export function inquiryReplies(row) {
  return row.reply ? [...(row.previousReplies ?? []), row.reply] : [];
}

export function unreadReplyCount(row, user) {
  if (!['director', 'seller'].includes(user.role) || !canSeeInquiry(row, user)) return 0;
  return inquiryReplies(row).filter(reply => !reply.readBy?.includes(user.id)).length;
}

// All mutations run on the newest cabinet snapshot under the same storage lock.
export function updateInquiry(state, user, action, productTerms, now = new Date()) {
  const today = minskDay(now);
  const rows = state.inquiries ?? [];
  const row = rows.find(request => request.id === action.id);
  const staff = user.role === 'logist' || user.role === 'admin';
  if (action.type === 'ask' || action.type === 'protection') {
    const protection = action.type === 'protection';
    const shopId = user.role === 'admin' ? action.shop : user.shop;
    requireValue(user.role !== 'logist' && state.shops.some(shop => shop.id === shopId), 'Отправьте запрос из кабинета партнёра.');
    if (row) {
      requireValue(row.author === user.id && row.shop === shopId && row.sku === action.sku && row.source === action.source
        && (row.topic === 'protection') === protection, 'Не удалось отправить запрос.');
      return row;
    }
    const product = state.stock.find(item => item.sku === action.sku && item.source === action.source);
    requireValue(product, 'Позиция больше не найдена в каталоге.');
    const fields = protection ? protectionFields(action) : inquiryFields(action, today);
    const listed = catalogueProduct(product, productTerms);
    const shortName = listed.shortName;
    const next = {
      id: action.id, number: rows.reduce((last, entry) => Math.max(last, entry.number), 0) + 1,
      topic: protection ? 'protection' : 'logistics',
      sku: product.sku, source: product.source, name: listed.name, ...(shortName && {shortName}), ...productDescription(listed),
      unit: listed.unit || 'м²', shop: shopId, author: user.id,
      ...fields, createdAt: now.toISOString(), revision: 1, reply: null, orderId: '',
    };
    checkProtectionQuantities(state.tradeProtections, [next], today, action.protectionReviews);
    state.inquiries = [next, ...rows];
    return next;
  }
  requireValue(row && canSeeInquiry(row, user), 'Запрос не найден.');
  if (action.type === 'read') {
    const reply = inquiryReplies(row)[action.replyIndex];
    requireValue(!staff && Number.isSafeInteger(action.replyIndex) && reply, 'Ответ не найден.');
    if (!reply.readBy?.includes(user.id)) (reply.readBy ??= []).push(user.id);
    return row;
  }
  if (action.type === 'reply' || action.type === 'acknowledge') {
    requireValue(staff, 'Ответ доступен сотруднику Флорсток.');
    const receipt = action.type === 'acknowledge';
    requireValue(receipt === (row.topic === 'protection'), receipt
      ? 'Подтвердить получение можно для запроса на защиту.' : 'Подтвердите получение запроса на защиту.');
    if (receipt && row.reply?.kind === 'acknowledged') return row;
    requireValue(!row.orderId && row.revision === action.revision, 'Запрос обновился. Откройте его ещё раз.');
    const fields = receipt ? { kind: 'acknowledged' } : replyFields(action, minskMinute(now));
    const reply = { ...fields, answeredAt: now.toISOString(), authorRole: user.role };
    if (row.reply) (row.previousReplies ??= []).push(row.reply);
    row.reply = reply;
    row.revision++;
    return row;
  }
  requireValue(action.type === 'convert' && !staff, 'Оформление доступно партнёру.');
  requireValue(row.topic !== 'protection', 'Оформить заказ можно по предложению поставки.');
  if (row.orderId) return row;
  requireValue(row.reply?.kind === 'available' && row.revision === action.revision, 'Проверьте актуальный ответ логиста.');
  const expiry = offerExpiryMessage(row.reply, minskMinute(now));
  requireValue(!expiry, expiry);
  const current = state.stock.find(item => item.sku === row.sku && item.source === row.source);
  const product = current && catalogueProduct(current, productTerms);
  const price = orderPrice(product);
  const base = 'ЗЛ-' + String(row.number).padStart(4, '0');
  let id = base;
  for (let suffix = 2; state.orders.some(order => order.shop === row.shop && order.id === id); suffix++) id = base + '-' + suffix;
  const { qty, deliveryOn } = row.reply;
  const shortName = row.shortName || product?.shortName;
  const order = {
    id, reference: orderReference(action.reference), shop: row.shop, seller: state.people.some(person => person.id === row.author && person.shop === row.shop) ? row.author : '',
    ...initialOrderComment(action.orderComment, user, now),
    ...productDescription(product), ...productDescription(row),
    sku: row.sku, source: row.source, name: row.name, ...(shortName && {shortName}), unit: row.unit,
    qty, amount: price == null ? null : Math.round(qty * Math.round(price * 100)) / 100,
    ...(product?.brandId && {brandId:product.brandId}), ...(product?.utFolderId && {utFolderId:product.utFolderId}),
    unitPrice: price, prepayment: product?.prepayment ?? null, paidAmount: 0,
    status: sentStatus, date: today, saleDate: '', revision: 1,
    inquiryId: row.id, inquiryNumber: row.number, neededOn: row.neededOn || '', deliveryOn,
    ...(row.earliestDelivery && { earliestDelivery: true }),
  };
  checkProtectionQuantities(state.tradeProtections, [order], today, action.protectionReviews);
  state.orders.push(order);
  row.orderId = id;
  row.revision++;
  return row;
}
