import { useState } from 'react';
import { Check, Copy, Pin, PinOff, StickyNote, X } from 'lucide-react';
import { orderItems, orderLineName } from './order-items';
import { attentionLabels, awaitsCancellation, cancellationFilter, dispatchFilter, isOpenOrder, missedAlert, overdueOrderDeadline,
  paymentAlert, readyStatus, remainingPrepayment, shippedStatus, shippingAlert, validDate } from './order-status';
import { OrderSymbol } from './OrderFilters';
import { money } from './model';

const prices = new Intl.NumberFormat('ru', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numbers = new Intl.NumberFormat('ru', { maximumFractionDigits: 10 });
const amount = value => Number.isFinite(value) ? prices.format(value) : '—';
const qty = item => numbers.format(item.qty) + ' ' + (item.unit || 'м²');
const shortLabels = { [missedAlert]: 'Срыв', [paymentAlert]: 'К оплате', [shippingAlert]: 'К вывозу', [readyStatus]: 'Готов' };
const shortcuts = [missedAlert, paymentAlert, shippingAlert];

// Personal annotations are separate from order comments sent to the supplier.
export function useOrderPrefs(user, shop) {
  const key = 'floorstock-workspace-v1:' + JSON.stringify([shop, user]);
  const [changes, setChanges] = useState({});
  const [failure, setFailure] = useState(false);
  let saved = changes[key];
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* Storage unavailable */ }
  }
  const pins = Array.isArray(saved?.pins) ? saved.pins : [];
  const notes = saved?.notes || {};
  function save(data) {
    setChanges(previous => ({ ...previous, [key]: data }));
    try { localStorage.setItem(key, JSON.stringify(data)); setFailure(false); }
    catch { setFailure(true); }
  }
  return {
    pins, notes, failure,
    toggle(id) { save({ notes, pins: pins.includes(id) ? pins.filter(pin => pin !== id) : [id, ...pins] }); },
    note(id, value) { save({ pins, notes: { ...notes, [id]: value || undefined } }); },
  };
}

function PinOrder({ prefs, order }) {
  const pinned = prefs.pins.includes(order.id);
  const Icon = pinned ? PinOff : Pin;
  const title = (pinned ? 'Открепить ' : 'Закрепить ') + order.id;
  return <button className="fm-pin" type="button" aria-label={title} title={title} aria-pressed={pinned} onClick={() => prefs.toggle(order.id)}>
    <Icon size={15} /> </button>;
}

function CopyOrder({ order }) {
  const [status, setStatus] = useState('');
  const remainder = remainingPrepayment(order);
  const due = isOpenOrder(order) && remainder > 0;
  const value = due ? remainder : order.amount;
  if (value == null) return null;
  const text = order.id + ' · ' + (due ? 'К предоплате ' : 'Сумма заказа ') + amount(value) + ' BYN';
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
      setTimeout(() => setStatus(''), 2000);
    } catch { setStatus('manual'); }
  }
  return status === 'manual'
    ? <input readOnly aria-label="Скопируйте номер и сумму" autoFocus value={text} onFocus={event => event.target.select()} />
    : <button className="fm-dark fm-copy" type="button" title={text} onClick={copy}>
      {status ? <><Check size={14} />Скопировано</> : <><Copy size={14} />Скопировать номер и сумму</>}
    </button>;
}

function PersonalNote({ prefs, order }) {
  return <label className="fm-note"><span><StickyNote size={14} />Моя заметка</span>
    <textarea rows="2" placeholder="Добавить заметку…" maxLength={1200} value={prefs.notes[order.id] || ''}
      onChange={event => prefs.note(order.id, event.target.value)} />
    <small>{prefs.failure ? 'Хранится до перезагрузки страницы' : 'Только в этом браузере'}</small>
  </label>;
}

export function OrderExtras({ order, prefs }) {
  return <div className="fm-extras">
    <div><PinOrder prefs={prefs} order={order} /><CopyOrder order={order} /></div>
    <PersonalNote prefs={prefs} order={order} />
  </div>;
}

function Deadline({ value, day, order, fallback = '—' }) {
  if (!validDate(value)) return <span>{fallback}</span>;
  const full = value.split('-').reverse().join('.');
  return <time dateTime={value} title={full} className={order && overdueOrderDeadline(order, value, day) ? 'fm-late' : undefined}>
    {value.slice(0, 4) === day.slice(0, 4) ? full.slice(0, 5) : full}
  </time>;
}

function Tag({ status }) {
  return <span className="fm-tag" data-status={status} title={status}>
    <OrderSymbol status={status} size={12} />{shortLabels[status] || status}
  </span>;
}

export function OrderRows({ rows, controls, day, prefs, preview, onPreview, onOpen, bookings, personName, active }) {
  const archive = active === shippedStatus;
  return <div className={'fm-table' + (controls ? ' fm-choosing' : '')}>
    <div className="fm-columns" aria-hidden="true">
      <span>Заказ / продавец</span><span>Товар / количество</span><span>Склад</span><span>Статус</span>
      <span>Клиенту</span><span>{archive ? 'Отгружен' : 'Вывоз до'}</span><span className="fm-due">К предоплате</span><span>Сумма, BYN</span>
    </div>
    {rows.map(order => {
      const booking = bookings.get(order.id);
      const stage = booking ? dispatchFilter : order.status;
      const labels = attentionLabels(order, day, booking);
      const pending = awaitsCancellation(order);
      const primary = pending ? cancellationFilter : labels.includes(active) ? active : shortcuts.find(label => labels.includes(label)) || stage;
      const remainder = isOpenOrder(order) && remainingPrepayment(order);
      const items = orderItems(order);
      const first = items[0];
      const name = orderLineName(first);
      const extra = items.length > 1 ? ' +' + (items.length - 1) : '';
      const owner = personName(order.seller);
      const warehouse = order.warehouse || 'Уточняется';
      const pinned = prefs.pins.includes(order.id);
      const open = () => onOpen(order);
      const selected = preview?.id === order.id;
      return <article className="fm-row" data-selected={selected} key={order.id}>
        <div className="fm-row-actions">{controls?.(order)}
          <button className="fm-star" type="button" aria-pressed={pinned} aria-label={(pinned ? 'Открепить ' : 'Закрепить ') + order.id}
            onClick={() => prefs.toggle(order.id)}><Pin size={13} /></button>
        </div>
        <button type="button" className="fm-row-open" onClick={() => {
          if (selected || !window.matchMedia('(min-width: 1180px)').matches) open();
          else onPreview(order.id);
        }} aria-label={['Заказ ' + order.id, order.reference, name, qty(first), stage, pending && 'Отмена на согласовании', ...labels, owner].filter(Boolean).join(', ')}>
          <span className="fm-ref">
            <strong>{pinned && <Pin size={12} />}{order.reference || <><span className="fm-desktop">{order.id}</span><span className="fm-mobile">{name}</span></>}
              {prefs.notes[order.id] && <StickyNote size={11} />}</strong>
            <small>{order.reference ? order.id : <><span className="fm-desktop">Без пометки</span><span className="fm-mobile">{order.id}</span></>}
              <span className="fm-desktop"> · {owner}</span></small>
          </span>
          <span className="fm-product"><span className="fm-desktop">{name}{extra}</span>
            <small>{order.reference && <span className="fm-mobile">{name} · </span>}{first.sku} · {qty(first)}
              <span className="fm-mobile">{extra} · {warehouse}</span></small>
          </span>
          <span className="fm-warehouse">{warehouse}</span>
          <span className="fm-stage" title={[stage, ...labels].join(' · ')}><Tag status={primary} />
            {order.cancellation?.state === 'declined' && isOpenOrder(order) && <small>Отмена отклонена</small>}
          </span>
          <span className="fm-needed"><span className="fm-mobile">Клиенту </span><Deadline order={order} value={order.neededOn} day={day} fallback={order.earliestDelivery ? 'Ближайшая' : '—'} /></span>
          <span className="fm-deadline"><span className="fm-mobile"> · {archive ? 'Отгружен' : 'Вывезти до'} </span>
            <Deadline order={order} value={archive ? order.saleDate : order.shipBy} day={day} />
          </span>
          <span className="fm-due">{remainder > 0 ? amount(remainder) : '—'}</span>
          <span className="fm-sum">{labels.includes(paymentAlert) && <span className="fm-small-due">{amount(remainder)} <small>BYN</small></span>}
            <span>{labels.includes(paymentAlert) && <small className="fm-total-label">всего </small>}{amount(order.amount)} <small className="fm-mobile">BYN</small></span>
          </span>
        </button>
      </article>;
    })}
  </div>;
}

export function OrderPreview({ order, day, prefs, personName, booking, onOpen, onClose }) {
  const stage = booking ? dispatchFilter : order.status;
  const remaining = isOpenOrder(order) && remainingPrepayment(order);
  const paid = order.paidAmount || 0;
  const required = paid + remaining;
  const items = orderItems(order);
  return <aside className="fm-inspector" aria-label="Выбранный заказ">
    <div className="fm-preview-top">
      {attentionLabels(order, day, booking).map(label => <Tag key={label} status={label} />)}
      <Tag status={stage} />{awaitsCancellation(order) && <Tag status={cancellationFilter} />}
      <PinOrder order={order} prefs={prefs} />
      <button type="button" onClick={onClose} aria-label="Скрыть карточку"><X size={16} /></button>
    </div>
    <h2>{order.reference || order.id}</h2>
    <p>{[order.reference && order.id, personName(order.seller), order.warehouse].filter(Boolean).join(' · ')}</p>
    <div className="fm-pay">
      {remaining > 0 && <>
        <div><b>К предоплате</b>{order.prepayment != null && <mark>{money(order.prepayment)}%</mark>}</div>
        <strong>{money(remaining)} BYN</strong>
        <progress value={paid} max={required} aria-label="Внесено в счёт предоплаты" />
        <div><span>Внесено {money(paid)}</span><span>Нужно {money(required)}</span></div>
      </>}
      <div><span>Сумма заказа</span><b>{order.amount == null ? 'Уточняется' : amount(order.amount) + ' BYN'}</b></div>
      <CopyOrder order={order} />
    </div>
    <div className="fm-dates">
      <div>Дата заказа <Deadline value={order.date} day={day} /></div>
      <div>Клиенту к <Deadline value={order.neededOn} day={day} order={order} fallback={order.earliestDelivery ? 'Ближайшая дата' : '—'} /></div>
      <div>Вывезти до <Deadline value={order.shipBy} day={day} order={order} /></div>
      {booking && <div>{booking.status === 'accepted' ? 'Подтверждён вывоз' : 'Запрошен вывоз'}<Deadline value={booking.date} day={day} order={order} /></div>}
      {order.status === shippedStatus && <div>Отгружен <Deadline value={order.saleDate} day={day} order={order} /></div>}
    </div>
    <h3>Состав заказа · {items.length}</h3>
    {items.map((item, i) => <div className="fm-item" key={i}><b>{orderLineName(item)}<small>{item.sku}</small></b><span>{qty(item)}</span></div>)}
    <button className="secondary-button" type="button" onClick={() => onOpen(order)}>Все детали заказа</button>
    <PersonalNote order={order} prefs={prefs} />
    <div className="fm-ledger" aria-hidden="true" />
  </aside>;
}

export function Totals({ rows }) {
  if (!rows.length) return null;
  const sum = rows.every(o => Number.isFinite(o.amount)) ? rows.reduce((cents, o) => cents + Math.round(o.amount * 100), 0) / 100 : null;
  return <div className="fm-totals" role="status"><span>Показано заказов · {rows.length}</span>
    {sum != null && <span>Сумма заказов <b>{amount(sum)} BYN</b></span>}</div>;
}
