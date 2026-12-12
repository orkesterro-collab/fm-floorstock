import { Fragment, useMemo, useState } from 'react';
import { AlarmClock, CalendarDays, CalendarX, ChevronDown, ChevronLeft, ChevronRight, CreditCard, Send, Truck } from 'lucide-react';
import { berry } from './brand-training';
import { brandSalesLedger, monthOffset, salesIssues, salesReport } from './brand-sales';
import { dayMonth, metres } from './stock-view';
import './manager-sales.css';

const ru = new Intl.PluralRules('ru');
const forms = {order:['заказ','заказа','заказов'],shipment:['отгрузка','отгрузки','отгрузок'],plan:['план','плана','планов']};
const countText = (n,type) => n + ' ' + forms[type][{one:0,few:1,many:2}[ru.select(n)] ?? 2];
const areaText = n => metres(n) + ' м²';
const monthDate = new Intl.DateTimeFormat('ru',{month:'long',timeZone:'UTC'});
const monthName = month => monthDate.format(new Date(month+'-15T12:00:00Z'));
const fullDate = date => date.split('-').reverse().join('.');
const issueIcons = {payment:CreditCard,overdue:AlarmClock,missed:CalendarX};
const eventLabels = {order:'Заказ',shipment:'Отгрузка',return:'Возврат'};
const bucketLabel = (row,yearView) => yearView ? monthName(row.start.slice(0,7)) : row.start === row.end ? dayMonth(row.start) : row.start.slice(8) + '–' + dayMonth(row.end);

function RangeControl({ month, yearView, minMonth, maxMonth, onMonth, onMode }) {
  const year = month.slice(0,4), minYear = minMonth.slice(0,4), maxYear = maxMonth.slice(0,4);
  const years = Array.from({length:Number(maxYear)-Number(minYear)+1},(_,i) => String(Number(maxYear)-i));
  function move(direction) { onMonth(monthOffset(month,direction * (yearView ? 12 : 1))); }
  return <div className="sales-range">
    <div className="sales-mode" role="group" aria-label="Период отчёта">
      <button type="button" aria-pressed={!yearView} onClick={() => onMode(false)}>Месяц</button>
      <button type="button" aria-pressed={yearView} onClick={() => onMode(true)}>Год</button>
    </div>
    <div className="sales-period">
      <button aria-label="Предыдущий период" disabled={yearView ? year <= minYear : month <= minMonth} onClick={() => move(-1)}><ChevronLeft size={17} /></button>
      {yearView ? <label><span>{year}</span><ChevronDown size={14} /><select aria-label="Отчётный год" value={year} onChange={e => onMonth(e.target.value+month.slice(4))}>{years.map(y => <option key={y}>{y}</option>)}</select></label> :
        <label><span>{monthName(month)} {year}</span><CalendarDays size={14} />
          <input type="month" aria-label="Отчётный месяц" value={month} min={minMonth} max={maxMonth} onChange={e => { if (e.target.value) onMonth(e.target.value); }} onClick={e => { try { e.currentTarget.showPicker(); } catch {} }} /></label>}
      <button aria-label="Следующий период" disabled={yearView ? year >= maxYear : month >= maxMonth} onClick={() => move(1)}><ChevronRight size={17} /></button>
    </div>
  </div>;
}

function Plan({ report }) {
  const {total,netM2,planSlots} = report;
  const complete = total.planCount > 0 && total.planCount === planSlots;
  const percent = complete && total.planM2 > 0 ? Math.round(100 * netM2 / total.planM2) : null;
  return <section className="sales-plan" aria-label="Выполнение плана продаж">
    <div><h2>План продаж</h2>{percent !== null && <strong>{percent}%</strong>}</div>
    <p>{percent !== null ? <><b>{metres(netM2)}</b> из {areaText(total.planM2)}</> : <><b>Факт {areaText(netM2)}</b> · {total.planCount ? 'План ' + areaText(total.planM2) : 'План не задан'}</>}</p>
    {percent !== null && <progress aria-label="Выполнение плана" max={100} value={Math.min(100,Math.max(0,percent))} />}
    <small>Факт по отгрузкам за вычетом возвратов{total.returnCount > 0 ? ' · возвраты ' + areaText(total.returnedM2) : ''}.</small>
    {total.planCount > 0 && !complete && <small>Задано {total.planCount} из {countText(planSlots,'plan')} по магазинам и месяцам.</small>}
  </section>;
}

function Issues({ rows, shops, day }) {
  const [selected,setSelected] = useState('');
  const open = rows.filter(row => row.type === selected);
  return <section className="sales-block" aria-label="Текущие проблемы">
    <div className="sales-heading"><h2>Текущие проблемы</h2><small>на {fullDate(day)}</small></div>
    <div className="sales-issues">{salesIssues.map(issue => {
      const count = rows.filter(row => row.type === issue.id).length;
      const Icon = issueIcons[issue.id];
      return <button key={issue.id} type="button" className={'sales-issue ' + issue.id} data-active={count > 0} disabled={!count}
        aria-expanded={count > 0 && selected === issue.id} onClick={() => setSelected(selected === issue.id ? '' : issue.id)}>
        <span><Icon size={17} aria-hidden="true" /><b>{count}</b></span>{issue.title}
      </button>;
    })}</div>
    {open.length > 0 && <ul className="sales-issue-list">{[...open].sort((a,b)=>(a.due||'').localeCompare(b.due||'') || a.order.localeCompare(b.order)).map(row =>
      <li key={JSON.stringify([row.shop,row.order])}><span><strong>{row.order}</strong> · {shops.get(row.shop)}{row.reference && <small>{row.reference}</small>}</span>
        {row.due && <small className="sales-late">{selected === 'missed' ? 'Назначено ' : 'Вывезти до '}{fullDate(row.due)}</small>}</li>)}</ul>}
  </section>;
}

function ShopTable({ report, select }) {
  return <section className="sales-block"><h2>По магазинам</h2><table className="sales-table sales-shops"><caption className="visually-hidden">Заказы, отгрузки и проблемы магазинов</caption>
    <thead><tr><th scope="col">Магазин</th><th scope="col">Заказы</th><th scope="col">Отгрузки</th></tr></thead>
    <tbody>{report.shops.map(shop => <tr key={shop.id}>
      <th scope="row"><button type="button" aria-label={'Статистика магазина ' + shop.name} onClick={() => select(shop.id)}>{shop.name}<ChevronRight size={14} /></button>
        <small>{shop.planCount ? 'План ' + areaText(shop.planM2) : 'План не задан'}</small>
        {shop.issues.size > 0 && <small className="sales-late">С проблемами · {shop.issues.size}</small>}</th>
      <td><b>{areaText(shop.orderedM2)}</b><small>{countText(shop.orderCount,'order')}</small></td>
      <td><b>{areaText(shop.shippedM2)}</b><small>{countText(shop.shipmentCount,'shipment')}</small></td>
    </tr>)}</tbody></table></section>;
}

function PeriodEvents({ events, shops }) {
  return <ul className="sales-events">{[...events].sort((a,b)=>a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).map(event =>
    <li key={JSON.stringify([event.type,event.shop,event.id])}><time dateTime={event.date}>{dayMonth(event.date)}</time>
      <span><strong>{eventLabels[event.type]} {event.id}</strong><small>{shops.get(event.shop)}</small>
        {event.orders?.length > 0 && <small>{event.orders.length > 1 ? 'По заказам ' : 'По заказу '}{event.orders.join(', ')}</small>}</span>
      <b>{areaText(event.area)}</b></li>)}</ul>;
}

function PeriodFlow({ buckets, yearView, day, shops, onMonth }) {
  const [open,setOpen] = useState('');
  const max = Math.max(1,...buckets.flatMap(row => [row.orderedM2,row.shippedM2]));
  function cell(area,count,type,future) {
    if (future) return <span className="sales-future" aria-label="Период ещё не наступил">—</span>;
    return <><b>{areaText(area)}</b><small>{countText(count,type)}</small><i aria-hidden="true" className={'sales-bar '+type}><i style={{width:(100 * area / max)+'%'}} /></i></>;
  }
  return <section className="sales-block"><div className="sales-heading"><h2>{yearView ? 'Динамика по месяцам' : 'Динамика по неделям'}</h2></div>
    <p className="sales-explainer">Заказы по дате размещения, отгрузки по дате реализации.</p>
    <table className="sales-table"><caption className="visually-hidden">Заказы и отгрузки за период</caption>
      <thead><tr><th scope="col">{yearView ? 'Месяц' : 'Неделя'}</th><th scope="col">Заказы</th><th scope="col">Отгрузки</th></tr></thead><tbody>
      {buckets.map(row => {
        const future = row.start > day;
        const expandable = !future && (yearView || row.events.length > 0);
        return <Fragment key={row.key}><tr>
          <th scope="row">{expandable ? <button type="button" aria-expanded={yearView ? undefined : open === row.key}
            aria-label={yearView ? 'По неделям за ' + bucketLabel(row,true) : 'Документы за '+bucketLabel(row,false)}
            onClick={() => yearView ? onMonth(row.key) : setOpen(open === row.key ? '' : row.key)}>
            {bucketLabel(row,yearView)}{yearView ? <ChevronRight size={13} /> : <ChevronDown size={13} />}</button> : bucketLabel(row,yearView)}</th>
          <td>{cell(row.orderedM2,row.orderCount,'order',future)}</td><td>{cell(row.shippedM2,row.shipmentCount,'shipment',future)}
            {row.returnCount > 0 && <small>Возврат {areaText(row.returnedM2)}</small>}</td>
        </tr>{!yearView && open === row.key && <tr><td colSpan={3} className="sales-events-cell"><PeriodEvents events={row.events} shops={shops} /></td></tr>}</Fragment>;
      })}</tbody></table>
  </section>;
}

export default function ManagerSales({ database, user, day }) {
  const [selectedShop,setShop] = useState(''), [period,setPeriod] = useState(day.slice(0,7)), [yearView,setYearView] = useState(false);
  const ledger = useMemo(() => brandSalesLedger(database,user,day),[database,user.id,user.role,day]);
  if (!ledger) return null;
  const shops = new Map(ledger.shops.map(shop => [shop.id,shop.name]));
  if (!shops.size) return <p className="sales-empty">У бренда пока нет подключённых магазинов.</p>;
  const shopId = shops.has(selectedShop) ? selectedShop : '';
  const maxMonth = day.slice(0,7);
  const minMonth = [...ledger.events.map(e => e.date.slice(0,7)), ...ledger.plans.map(p => p.month)].reduce((a,b) => a < b ? a : b,maxMonth);
  const month = period > maxMonth ? maxMonth : period < minMonth ? minMonth : period;
  const report = salesReport(ledger,month,yearView,shopId);
  const viewKey = [shopId,month,yearView].join('/');
  return <div className="manager-sales"><div className="sales-brand"><strong>{berry.name}</strong><span>Данные демо-кабинета</span></div>
    <label className="sales-shop"><span>Магазин</span><select aria-label="Магазин в статистике" value={shopId} onChange={e => setShop(e.target.value)}>
      <option value="">Весь бренд · все магазины</option>{ledger.shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}</select><ChevronDown size={16} /></label>
    <RangeControl month={month} yearView={yearView} minMonth={minMonth} maxMonth={maxMonth} onMonth={setPeriod} onMode={setYearView} />
    <div className="sales-summary">
      <div className="sales-metrics">
        <div><span><Send size={16} />Заказано</span><strong>{areaText(report.total.orderedM2)}</strong><small>{countText(report.total.orderCount,'order')}</small></div>
        <div><span><Truck size={17} />Отгружено</span><strong>{areaText(report.total.shippedM2)}</strong><small>{countText(report.total.shipmentCount,'shipment')}</small></div>
      </div>
      <Plan report={report} />
      <Issues key={shopId} rows={report.issues} shops={shops} day={day} />
    </div>
    <div className="sales-breakdown">
      {!shopId && <ShopTable report={report} select={setShop} />}
      <PeriodFlow key={viewKey} buckets={report.buckets} yearView={yearView} day={day} shops={shops} onMonth={value => {setPeriod(value);setYearView(false);}} />
    </div>
  </div>;
}
