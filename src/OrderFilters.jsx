import { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, User, Pin, Warehouse, X, AlarmClock, Ban, CalendarX, ClipboardCheck, Clock3, CreditCard, List, PackageCheck, Send, Truck } from 'lucide-react';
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
      <span data-status={status} className={orderAlerts.includes(status) ? 'legend-symbol urgent' : 'legend-symbol'}><OrderSymbol status={status} size={23} /></span>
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

export function OrderSearch({ archive, value, onChange, onlyMine, onMineChange, extra, onExtra }) {
  const input = useRef(null);
  useEffect(() => {
    function shortcut(event) {
      if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey || event.target.closest('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  return <div className="fm-search">
    <label><Search size={16} /><input ref={input} aria-label={archive ? 'Поиск в архиве отгрузок' : 'Поиск по текущим заказам'}
      placeholder={archive ? 'Поиск в архиве' : 'Номер, объект, товар, м²'} value={value} onChange={event => onChange(event.target.value)} />
      {value ? <button type="button" aria-label="Очистить поиск" onClick={() => { onChange(''); input.current?.focus(); }}><X size={16} /></button> : <kbd>/</kbd>}
    </label>
    {onMineChange && <button className="fm-chip fm-mine" role="checkbox" aria-checked={onlyMine}
      aria-label="Только мои" onClick={() => onMineChange(!onlyMine)}><User size={14} />Мои</button>}
    {onExtra && <button className="fm-chip fm-more" aria-expanded={extra} aria-label="Фильтры и архив"
      onClick={onExtra}><SlidersHorizontal size={16} /></button>}
  </div>;
}

export default function OrderFilters({ view, dispatchCount, onSelect, onlyMine, onMineChange, tools, archiveLink }) {
  const toggle = value => onSelect(view.active === value ? '' : value);
  const alerts = [...orderAlerts];
  if (view.cancellationCount || view.active === cancellationFilter) alerts.push(cancellationFilter);
  if (view.cancelledCount || view.active === cancelledStatus) alerts.push(cancelledStatus);
  const alertCounts = { ...view.alertCounts, [cancellationFilter]: view.cancellationCount, [cancelledStatus]: view.cancelledCount };
  const stageCounts = {...view.stageCounts, [readyStatus]: view.readyCount, [dispatchFilter]: dispatchCount};
  const scope = onMineChange && <label className="fm-scope">Только мои
    <input type="checkbox" checked={onlyMine} onChange={e => onMineChange(e.target.checked)} />
  </label>;
  if (view.archiveYear) return <div className="fm-archive-head">{archiveLink}
    <span role="status">Отгружено за {view.archiveYear} год · {view.rows.length}</span>{scope}</div>;
  return <div className="fm-filters" role="group" aria-label="Фильтры заказов">
    <div className="fm-stages" role="group" aria-label="Этапы заказов и отгрузка">
      {['', ...openStages, dispatchFilter].map(status => {
        const title = status === readyStatus ? 'К отгрузке' : status || 'Все';
        return <button key={status} type="button" title={filterLabel(status)} aria-pressed={view.active === status}
          aria-label={title + ' · ' + stageCounts[status]} onClick={() => toggle(status)}>
          {title}<span><OrderSymbol status={status} size={14} /><b>{stageCounts[status]}</b></span>
        </button>;
      })}
      {scope}
    </div>
    <div className="fm-alerts" role="group" aria-label="Дополнительные фильтры заказов">
      {alerts.map(status => {
        const count = alertCounts[status];
        const title = shortAlerts[status] || filterLabel(status);
        return <button key={status} type="button" className="fm-chip" title={status}
          aria-label={title + ' · ' + count} aria-pressed={view.active === status}
          disabled={!count && view.active !== status} onClick={() => toggle(status)}>
          <OrderSymbol status={status} size={14} />{title}<b data-status={status}>{count}</b>
        </button>;
      })}
    </div>
    <div className="fm-order-tools" data-open={tools.open}>
      {view.active !== dispatchFilter && <>
        <button className="fm-chip" type="button" aria-pressed={tools.pinned} onClick={tools.togglePins} disabled={!tools.count && !tools.pinned}>
          <Pin size={13} />Закреплённые {tools.count}
        </button>
        <label className="fm-chip"><Warehouse size={14} />
          <select aria-label="Склад заказов" value={tools.warehouse} onChange={e => tools.pickWarehouse(e.target.value)}>
            <option value="">Все склады</option>
            {tools.names.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
      </>}
      {archiveLink}
    </div>
  </div>;
}
