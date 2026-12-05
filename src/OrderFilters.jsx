import { useState } from 'react';
import { AlarmClock, ArrowDownWideNarrow, ClipboardCheck, CreditCard, List, PackageCheck, Send, Truck } from 'lucide-react';
import { openStages, orderAlerts, orderStages, paymentAlert, readyStatus, sentStatus, shippedStatus, shippingAlert } from './order-status';

const symbols = {
  [paymentAlert]: [CreditCard, 'До полной предоплаты осталась сумма к внесению.'],
  [shippingAlert]: [AlarmClock, 'Наступил указанный в заказе срок отгрузки.'],
  '': [List, 'Заказы до отгрузки. Поиск по номеру, пометке, товару, артикулу или количеству.'],
  [sentStatus]: [Send, 'Заказ отправлен и ждёт подтверждения Флорстока.'],
  'Принят': [ClipboardCheck, 'Флорсток принял заказ. В карточке видна желаемая дата поставки партнёра.'],
  [readyStatus]: [PackageCheck, 'Можно выбрать заказы одного склада и отправить заявку на сборку к дате отгрузки.'],
  [shippedStatus]: [Truck, 'Под списком заказов открывается архив отгрузок за текущий год со своим поиском.'],
};

const filterTitles = { '': 'Все заказы', [sentStatus]: 'Ждут подтверждения', 'Принят': 'В работе', [readyStatus]: 'Можно отгружать', [shippedStatus]: 'Архив отгрузок' };
const filterLabel = status => filterTitles[status] || status;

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

export default function OrderFilters({ view, onSelect, onlyMine, onMineChange, sort, onSort }) {
  const toggle = value => onSelect(view.active === value ? '' : value);
  const keys = [...orderAlerts.filter(label => view.alertCounts[label] > 0), '', ...openStages];
  const scope = onlyMine ? 'Мои заказы' : 'Заказы компании';
  const heading = view.archiveYear ? 'Отгружено за ' + view.archiveYear + ' год' : view.active ? filterLabel(view.active) : scope;
  const sorts = [
    ['recent', 'Новые', view.archiveYear ? 'Сначала последние отгрузки' : 'Сначала новые заказы'],
    ['neededOn', 'Клиенту к', 'Сначала ближайшая дата, указанная клиентом'],
    ['shipBy', 'Вывезти до', 'Сначала ближайший срок вывоза со склада'],
  ];
  return <div className="order-keys" role="group" aria-label="Фильтры заказов">
    {!view.archiveYear && <div className="order-key-bank" role="group" aria-label="Этапы и отметки заказа">
      {keys.map(status => <button key={status} type="button"
        className={'order-key' + (orderAlerts.includes(status) ? ' urgent-key' : status === readyStatus ? ' ready-key' : '')}
        aria-label={status === readyStatus ? filterLabel(status) + ' · ' + view.readyCount : filterLabel(status)} title={filterLabel(status)}
        aria-pressed={view.active === status} onClick={() => toggle(status)}>
        {status === readyStatus ? <>
          <span className="ready-key-total"><OrderSymbol status={status} size={24} /><b>{view.readyCount}</b></span>
          <span className="ready-key-label">{filterLabel(status)}</span>
        </> : <OrderSymbol status={status} size={22} />}
        {view.alertCounts[status] > 0 && <b aria-hidden="true">{view.alertCounts[status] > 99 ? '99+' : view.alertCounts[status]}</b>}
      </button>)}
    </div>}
    <div className="order-sort" role="group" aria-label="Сортировка заказов">
      <span className="order-sort-caption"><ArrowDownWideNarrow size={15} aria-hidden="true" />Сортировка</span>
      <div className="order-sort-options">{sorts.map(([key, label, hint]) =>
        <button key={key} type="button" aria-pressed={sort === key} title={hint} onClick={() => onSort(key)}>{label}</button>)}
      </div>
    </div>
    <div className="order-list-scope">
      <span role="status" aria-atomic="true">{heading}{' · '}{view.rows.length}</span>
      {onMineChange && <label className="order-mine"><span>Только мои</span>
        <input type="checkbox" checked={onlyMine} onChange={event => onMineChange(event.target.checked)} />
      </label>}
    </div>
  </div>;
}
