import { useState } from 'react';
import { AlarmClock, Ban, CalendarX, ClipboardCheck, Clock3, CreditCard, List, PackageCheck, Send, Truck } from 'lucide-react';
import { cancellationFilter, cancelledStatus, dispatchFilter, missedAlert, openStages, orderAlerts, paymentAlert, readyStatus, sentStatus, shippedStatus, shippingAlert } from './order-status';

const symbols = {
  [cancellationFilter]: [Clock3, 'Партнёр запросил отмену. Бронь сохраняется до решения оператора.'],
  [cancelledStatus]: [Ban, 'Заказы, по которым снята бронь.'],
  [missedAlert]: [CalendarX, 'Подтверждённая дата вывоза прошла, заказ ещё на складе.'],
  [dispatchFilter]: [Truck, 'Заявки на отгрузку. Сначала ожидающие решения оператора, затем подтверждённые по датам вывоза.'],
  [paymentAlert]: [CreditCard, 'До полной предоплаты осталась сумма к внесению.'],
  [shippingAlert]: [AlarmClock, 'Наступил указанный в заказе срок отгрузки.'],
  '': [List, 'Заказы до отгрузки. Поиск по номеру, пометке, товару, артикулу или количеству.'],
  [sentStatus]: [Send, 'Заказ отправлен и ждёт подтверждения Флорстока.'],
  'Принят': [ClipboardCheck, 'Флорсток принял заказ. В карточке видна желаемая дата поставки партнёра.'],
  [readyStatus]: [PackageCheck, 'Можно выбрать заказы одного склада и отправить заявку на сборку к дате отгрузки.'],
  [shippedStatus]: [Truck, 'Под списком заказов открывается архив отгрузок за текущий год со своим поиском.'],
};

const filterTitles = { '': 'Все заказы', [sentStatus]: 'Ждут подтверждения', 'Принят': 'В работе', [readyStatus]: 'К отгрузке', [shippedStatus]: 'Архив отгрузок', [cancelledStatus]: 'Отменённые' };
const shortAlerts = { [paymentAlert]: 'К оплате', [shippingAlert]: 'К вывозу', [missedAlert]: 'Срыв отгрузки' };
const filterLabel = status => filterTitles[status] || status;

export function OrderSymbol({ status, size = 16 }) {
  const Icon = symbols[status]?.[0];
  return Icon ? <Icon size={size} strokeWidth={1.8} aria-hidden="true" /> : null;
}

export function OrderLegend() {
  return <ul className="sheet-content stock-legend order-legend">
    {['', ...openStages, dispatchFilter, ...orderAlerts, cancellationFilter, cancelledStatus, shippedStatus].map(status => <li key={status}>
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

export default function OrderFilters({ view, dispatchCount, onSelect, onlyMine, onMineChange }) {
  const toggle = value => onSelect(view.active === value ? '' : value);
  const alerts = orderAlerts.filter(label => label === missedAlert || view.alertCounts[label] > 0);
  const showCancelled = view.cancelledCount > 0 || view.active === cancelledStatus;
  const showPending = view.cancellationCount > 0 || view.active === cancellationFilter;
  const scope = onlyMine ? 'Мои заказы' : 'Заказы компании';
  const heading = view.archiveYear ? 'Отгружено за ' + view.archiveYear + ' год'
    : view.active === dispatchFilter ? 'Заявки в отгрузке' : view.active ? filterLabel(view.active) : scope;
  return <div className="order-keys" role="group" aria-label="Фильтры заказов">
    {!view.archiveYear && <>
      <div className="order-key-bank" role="group" aria-label="Этапы заказов и отгрузка">
        {['', ...openStages, dispatchFilter].map(status => {
          const count = status === readyStatus ? view.readyCount : status === dispatchFilter ? dispatchCount : undefined;
          const title = filterLabel(status);
          return <button key={status} type="button" title={title} aria-pressed={view.active === status}
            aria-label={count === undefined ? title : title + ' · ' + count}
            className={'order-key' + (status === readyStatus ? ' ready-key' : status === dispatchFilter ? ' dispatch-key' : '')}
            onClick={() => toggle(status)}>
            {count === undefined ? <><OrderSymbol status={status} size={22} />
              <span className="desktop-label">{title}</span></> : <>
              <span className="order-key-total"><OrderSymbol status={status} size={23} /><b>{count}</b></span>
              <span className="order-key-label">{title}</span>
            </>}
          </button>;
        })}
      </div>
      <div className={'order-urgent-bank' + (showCancelled && alerts.length > 1 ? ' compact-filters' : '')}
        role="group" aria-label="Дополнительные фильтры заказов">
        {showCancelled && <button type="button" className="urgent-key cancelled-key"
          aria-label={filterLabel(cancelledStatus) + ' · ' + view.cancelledCount} aria-pressed={view.active === cancelledStatus}
          onClick={() => toggle(cancelledStatus)}>
          <OrderSymbol status={cancelledStatus} size={15} /><span>{filterLabel(cancelledStatus)}</span><b>{view.cancelledCount}</b>
        </button>}
        {alerts.map(status => {
          const count = view.alertCounts[status];
          return <button key={status} type="button" className={status === missedAlert ? 'urgent-key missed-key' : 'urgent-key'} title={status}
            aria-label={shortAlerts[status] + ' · ' + count} aria-pressed={view.active === status}
            disabled={count === 0} onClick={() => toggle(status)}>
            <OrderSymbol status={status} size={15} /><span>{shortAlerts[status]}</span><b>{count}</b>
          </button>;
        })}
      </div>
      {showPending && <div className="cancel-filters" role="group" aria-label="Отмена заказов">
        <button type="button" className="cancel-filter"
          aria-pressed={view.active === cancellationFilter} onClick={() => toggle(cancellationFilter)}>
          <OrderSymbol status={cancellationFilter} />{filterLabel(cancellationFilter)} <b>{view.cancellationCount}</b>
        </button>
      </div>}
    </>}
    <div className="order-list-scope">
      <span role="status" aria-atomic="true">{heading}{' · '}{view.active === dispatchFilter ? dispatchCount : view.rows.length}</span>
      {onMineChange && <label className="order-mine"><span>Только мои</span>
        <input type="checkbox" checked={onlyMine} onChange={event => onMineChange(event.target.checked)} />
      </label>}
    </div>
  </div>;
}
