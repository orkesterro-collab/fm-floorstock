import { useId, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react';
import { minskDay } from './inquiries.js';
import { validDate } from './order-status.js';
import { pickingMode } from './picking.js';
import { daysApart, shiftDay } from './warehouse-load.js';
import './shipping-calendar.css';

const weekDay = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' });
const range = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const formatCount = new Intl.NumberFormat('ru-RU');
const calendarDate = day => new Date(day + 'T12:00:00Z');
const knownCount = value => Number.isSafeInteger(value) && value >= 0;
function reportCount(value, sign = '') {
  return knownCount(value) ? sign + formatCount.format(value) : '—';
}

export default function ShippingCalendar({ warehouse, date, onChange, now = new Date(), report }) {
  const heading = useId();
  const today = minskDay(now);
  const [week, setWeek] = useState(() => validDate(date) ? Math.max(0, Math.floor(daysApart(today, date) / 7)) : 0);
  const touchStart = useRef(null);
  const ignoreClickUntil = useRef(0);
  const first = shiftDay(today, week * 7);
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(first, i));
  const loads = report?.warehouse === warehouse ? report.days : null;
  const selected = loads?.[date];
  // Compare volumes within the visible week, without assuming warehouse capacity.
  const peak = Math.max(1, ...days.map(day => loads?.[day]?.outgoing).filter(knownCount));
  const mode = pickingMode(date, now);

  function moveWeek(step) {
    setWeek(current => Math.max(0, current + step));
  }
  function endSwipe(e) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      ignoreClickUntil.current = Date.now() + 400;
      moveWeek(dx < 0 ? 1 : -1);
    }
  }

  return <section className="shipping-calendar" aria-labelledby={heading}>
    <div className="shipping-calendar-heading">
      <h3 id={heading}>Дата отгрузки</h3>
      <label className="shipping-date-jump">
        <CalendarDays size={15} aria-hidden="true" /> Другая дата
        <input type="date" aria-label="Выбрать другую дату отгрузки" min={today} value={date}
          onChange={e => {
            const day = e.target.value;
            if (validDate(day) && day >= today) {
              setWeek(Math.floor(daysApart(today, day) / 7));
              onChange(day);
            }
          }} />
      </label>
    </div>
    <div className="shipping-week-heading">
      <button type="button" aria-label="Предыдущая неделя" disabled={!week} onClick={() => moveWeek(-1)}><ChevronLeft size={18} /></button>
      <strong aria-live="polite">{range.formatRange(calendarDate(first), calendarDate(days[6]))}</strong>
      <button type="button" aria-label="Следующая неделя" onClick={() => moveWeek(1)}><ChevronRight size={18} /></button>
    </div>
    <div className="shipping-days" role="group" aria-label="Даты и загрузка склада"
      onTouchStart={e => { const t = e.touches[0]; touchStart.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }}
      onTouchEnd={endSwipe} onTouchCancel={() => { touchStart.current = null; }}
      onClickCapture={e => { if (e.detail && Date.now() < ignoreClickUntil.current) e.stopPropagation(); }}>
      {days.map(day => {
        const dateObject = calendarDate(day), load = loads?.[day];
        const label = fullDate.format(dateObject);
        const loadLabel = knownCount(load?.incoming) || knownCount(load?.outgoing)
          ? `машин на приёмку ${reportCount(load?.incoming)}, отгрузок ${reportCount(load?.outgoing)}`
          : 'нет данных о загрузке';
        return <button type="button" key={day} className={load?.high ? 'shipping-day busy' : 'shipping-day'}
          aria-label={label + ', ' + loadLabel + (load?.high ? ', высокая загрузка' : '')} aria-pressed={day === date}
          aria-current={day === today ? 'date' : undefined}
          title={day === today ? 'Сегодня' : label} onClick={() => onChange(day)}>
          <span className="shipping-day-label">{weekDay.format(dateObject)}</span>
          <strong>{Number(day.slice(8))}</strong>
          <span className="shipping-day-count">{reportCount(load?.incoming, '+')}</span>
          <span className="shipping-day-count">{reportCount(load?.outgoing, '−')}</span>
          <span className="shipping-volume" aria-hidden="true" title="Отгрузки относительно максимума за неделю">
            {knownCount(load?.outgoing) && <i style={{ width: (100 * load.outgoing / peak) + '%' }} />}
          </span>
        </button>;
      })}
    </div>
    <div className="shipping-legend">
      <p className="shipping-calendar-key"><span><b>+</b> Машины на приёмку</span><span><b>−</b> Отгрузки</span></p>
      {days.some(day => loads?.[day]?.high) && <p className="shipping-load-key"><i aria-hidden="true" /> Высокая загрузка</p>}
      {report?.isDemo && <small className="shipping-calendar-source">Пример загрузки склада</small>}
    </div>
    {validDate(date) && <div className="shipping-date-summary" aria-live="polite">
      <div className="shipping-summary-day"><strong>{fullDate.format(calendarDate(date))}</strong>
        {mode && <span data-mode={mode}>{mode === 'urgent' ? 'Срочная' : 'Плановая'}</span>}
      </div>
      <p>{knownCount(selected?.incoming) || knownCount(selected?.outgoing)
        ? `Машин на приёмку — ${reportCount(selected?.incoming)}. Отгрузок — ${reportCount(selected?.outgoing)}.`
        : 'Данных о загрузке склада пока нет.'}</p>
      {selected?.high && <p className="shipping-load-advice"><TriangleAlert size={14} aria-hidden="true" /> Высокая загрузка. Можно выбрать другой день.</p>}
    </div>}
    {mode === 'urgent' ? <p className="shipping-cutoff urgent"><strong>Срочная отгрузка.</strong> Склад может подтвердить заявку или отказать.</p>
      : <p className="shipping-cutoff">На сегодня принимаем срочные заявки. На завтра до 12:00 по Минску — плановые, с 12:00 — срочные.</p>}
  </section>;
}
