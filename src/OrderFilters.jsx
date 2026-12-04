import { useState } from 'react';
import { AlarmClock, ClipboardCheck, CreditCard, List, PackageCheck, Send, Truck } from 'lucide-react';
import { orderAlerts, orderStages, paymentAlert, sentStatus, shippedStatus, shippingAlert } from './order-status';

const symbols = {
  [paymentAlert]: [CreditCard, 'До полной предоплаты осталась сумма к внесению.'],
  [shippingAlert]: [AlarmClock, 'Наступил указанный в заказе срок отгрузки.'],
  '': [List, 'Заказы до отгрузки. Поиск по номеру, пометке, товару или артикулу.'],
  [sentStatus]: [Send, 'Заказ отправлен и ждёт подтверждения Флорстока.'],
  'Принят': [ClipboardCheck, 'Флорсток подтвердил условия заказа.'],
  'Готов к выдаче': [PackageCheck, 'Можно выбрать заказы одного склада и отправить заявку на сборку к дате отгрузки.'],
  [shippedStatus]: [Truck, 'Заказы, отгруженные в текущем календарном году. В архиве свой поиск.'],
};

function filterLabel(status) {
  return status === shippedStatus ? 'Архив отгрузок' : status || 'Текущие заказы';
}

export function OrderSymbol({ status, size = 16 }) {
  const Icon = symbols[status]?.[0];
  return Icon ? <Icon size={size} strokeWidth={1.8} aria-hidden="true" /> : null;
}

export function OrderLegend() {
  return <ul className="sheet-content stock-legend order-legend">
    {[...orderAlerts, '', ...orderStages].map(status => <li key={status}>
      <span className={orderAlerts.includes(status) ? 'legend-symbol urgent' : 'legend-symbol'}><OrderSymbol status={status} size={23} /></span>
      <div><strong>{filterLabel(status)}</strong><span>{symbols[status][1]}</span></div>
    </li>)}
  </ul>;
}

export function useOrderScope(user) {
  const key = 'floorstock-order-scope-v1:' + JSON.stringify([user.shop, user.id]);
  const [choices, setChoices] = useState({});
  let mine = choices[key];
  if (mine === undefined) {
    try { mine = localStorage.getItem(key) !== 'company'; }
    catch { mine = true; }
  }
  function setMine(value) {
    setChoices(previous => ({ ...previous, [key]: value }));
    try { localStorage.setItem(key, value ? 'mine' : 'company'); } catch { /* Available for this visit. */ }
  }
  return [mine, setMine];
}

export default function OrderFilters({ view, onSelect, onlyMine, onMineChange }) {
  const toggle = value => onSelect(view.active === value ? '' : value);
  const keys = [...orderAlerts.filter(label => view.alertCounts[label] > 0), '', ...orderStages];
  return <div className="order-keys" role="group" aria-label="Фильтры заказов">
    <div className="order-key-bank" role="group" aria-label="Этапы и отметки заказа">
      {keys.map(status => <button key={status} type="button"
        className={'order-key' + (orderAlerts.includes(status) ? ' urgent-key' : '')}
        aria-label={filterLabel(status)} title={filterLabel(status)}
        aria-pressed={view.active === status} onClick={() => toggle(status)}>
        <OrderSymbol status={status} size={22} />
        {view.alertCounts[status] > 0 && <b aria-hidden="true">{view.alertCounts[status] > 99 ? '99+' : view.alertCounts[status]}</b>}
      </button>)}
    </div>
    <div className={'order-list-scope' + (onMineChange ? ' with-mine' : '')}>
      <span role="status" aria-atomic="true">{view.archiveYear ? 'Отгружено за ' + view.archiveYear + ' год' : view.active || (onlyMine ? 'Мои заказы' : 'Заказы компании')}{' · '}{view.rows.length}</span>
      {onMineChange && <label className="order-mine"><span>Только мои</span>
        <input type="checkbox" checked={onlyMine} onChange={event => onMineChange(event.target.checked)} />
      </label>}
    </div>
  </div>;
}
