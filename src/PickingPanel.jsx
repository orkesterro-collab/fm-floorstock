import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarCheck, CalendarX, ChevronRight, Clock, X } from 'lucide-react';
import { awaitsCancellation, cancelledStatus, missedPickup, missedAlert, readyStatus } from './order-status';
import { pickingMode, pickingStatusLabel } from './picking';
import { commentLimit } from './order-comments';
import ShippingCalendar from './ShippingCalendar';
import driver from './art/driver.webp';
import './picking-panel.css';

const formatDate = date => date.split('-').reverse().join('.');
const demoNote = 'Демо · Заявка сохраняется только в этом браузере.';

function OrderNumbers({ ids, orders }) {
  return <ul className="picking-order-numbers" aria-label="Заказы в заявке">
    {ids.map(id => {
      const order = orders.get(id);
      return <li key={id}><strong>{id}</strong>{order?.reference && <span> / {order.reference}</span>}
        {order?.status === cancelledStatus && <span> · Отменён</span>}
        {order && awaitsCancellation(order) && <span> · Запрошена отмена</span>}</li>;
    })}
  </ul>;
}

function PickingForm({ panel, orders, report, onCreate, run, busy, error }) {
  const [date, setDate] = useState('');
  const [now, setNow] = useState(() => new Date());
  const mode = pickingMode(date, now);
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setTimeout(refresh, 60000 - Date.now() % 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [now]);

  function submit(event) {
    event.preventDefault();
    const { comment } = Object.fromEntries(new FormData(event.currentTarget));
    run(async () => {
      const current = new Date();
      const actualMode = pickingMode(date, current);
      if (!actualMode || actualMode !== mode) {
        setNow(current);
        throw new Error(!actualMode ? 'Выберите актуальную дату отгрузки.' : 'Плановый приём на завтра завершён. Теперь можно отправить срочную заявку.');
      }
      await onCreate({ orderIds: panel.orderIds, warehouse: panel.warehouse, date, mode: actualMode, comment });
    });
  }

  return <form className="sheet-content picking-content" onSubmit={submit}>
    <dl className="picking-facts">
      <div><dt>Склад отгрузки</dt><dd>{panel.warehouse}</dd></div>
      <div><dt>Заказы · {panel.orderIds.length}</dt><dd><OrderNumbers ids={panel.orderIds} orders={orders} /></dd></div>
    </dl>
    <ShippingCalendar warehouse={panel.warehouse} date={date} onChange={setDate} now={now} report={report} />
    <label className="field"><span>Комментарий <small>необязательно</small></span>
      <textarea name="comment" rows={2} maxLength={commentLimit} disabled={busy} />
    </label>
    <p className="form-note">{demoNote}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button" type="submit" disabled={!mode || busy}>
      {busy ? 'Отправляем…' : mode === 'urgent' ? 'Запросить срочную отгрузку' : 'Отправить на сборку'}
    </button>
  </form>;
}

function PickingEntry({ request, orders, onOpen, queue = false, missed = false }) {
  const partial = queue && orders.length < request.orderIds.length;
  return <button className="picking-list-entry" type="button" onClick={() => onOpen({ view: 'detail', id: request.id })}>
    <ChevronRight className="picking-list-chevron" size={16} aria-hidden="true" />
    <span className="picking-list-title"><strong>{request.warehouse}</strong>
      <span>{request.status === 'accepted' ? 'Вывоз на' : 'Запрошено на'}{' '}
        <time dateTime={request.date}>{formatDate(request.date)}</time></span></span>
    <span className="picking-list-orders">{orders.map(order => <span key={order.id}>
      <b>{order.id}</b>{order.reference && ' · ' + order.reference}
    </span>)}</span>
    {partial && <span className="picking-urgent">Осталось заказов на складе · {orders.length} из {request.orderIds.length}</span>}
    {!queue && <span className="picking-state" data-status={request.status}>{pickingStatusLabel(request)}</span>}
    {request.mode === 'urgent' && request.status === 'sent' && <span className="picking-urgent">Срочная заявка</span>}
    {missed && <span className="status order-alert"><CalendarX size={14} aria-hidden="true" />{missedAlert}</span>}
  </button>;
}

export function DispatchQueue({ queue, day, query, onOpen }) {
  if (!queue.count) return <div className="empty-state dispatch-empty"><img src={driver} alt="" /><h3>{query.trim() ? 'Заявки не найдены' : 'Пока нет заявок в отгрузке'}</h3>
    <p>{query.trim() ? 'Проверьте номер заказа, пометку, товар или количество.' : 'Оформить заявку можно в разделе «К отгрузке».'}</p></div>;
  return <div className="dispatch-queue">
    {[[queue.pending, 'Ждут оператора', Clock], [queue.planned, 'Запланированы', CalendarCheck]].map(([entries, title, Icon]) =>
      entries.length > 0 && <section key={title} aria-label={title} data-state={entries === queue.pending ? 'pending' : 'planned'}>
        <h3><Icon size={15} aria-hidden="true" />{title} <span>{entries.length}</span></h3>
        {entries.map(({ request, orders }) => <PickingEntry key={request.id} request={request} orders={orders}
          onOpen={onOpen} queue missed={missedPickup(request, day)} />)}
      </section>)}
  </div>;
}

function PickingList({ requests, orders, onOpen }) {
  return <div className="sheet-content picking-content">
    {!requests.length && <div className="empty-state dispatch-empty picking-empty"><img src={driver} alt="" /><h3>Заявок пока нет</h3><p>Выберите готовые к выдаче заказы одного склада.</p></div>}
    {requests.map(request => <PickingEntry key={request.id} request={request} onOpen={onOpen}
      orders={request.orderIds.map(id => orders.get(id) || { id })} />)}
  </div>;
}

function PickingDetails({ request, orders, day, canDecide, onDecide, onOpen, run, busy, error }) {
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  if (!request) return <div className="sheet-content"><p>Заявка недоступна.</p>
    <button type="button" className="secondary-button" onClick={() => onOpen({ view: 'list' })}>Все заявки на сборку</button></div>;
  const urgent = request.mode === 'urgent';
  const awaitingOrder = request.orderIds.find(id => orders.has(id) && awaitsCancellation(orders.get(id)));
  return <div className="sheet-content picking-content">
    <div className="picking-state-line" aria-live="polite">
      <strong className="picking-state" data-status={request.status}>{pickingStatusLabel(request)}</strong>
      {missedPickup(request, day) && request.orderIds.some(id => orders.get(id)?.status === readyStatus) &&
        <span className="status order-alert"><CalendarX size={14} aria-hidden="true" />{missedAlert}</span>}
      {urgent && request.status === 'sent' && <p>Ждём подтверждения склада. Оператор может отказать в срочной отгрузке.</p>}
    </div>
    <dl className="picking-facts">
      <div><dt>{request.status === 'accepted' ? 'Подтверждённая дата' : 'Запрошенная дата'}</dt>
        <dd><time dateTime={request.date}>{formatDate(request.date)}</time>{urgent && ' · Срочная'}</dd></div>
      <div><dt>Склад отгрузки</dt><dd>{request.warehouse}</dd></div>
      <div><dt>Заказы · {request.orderIds.length}</dt><dd><OrderNumbers ids={request.orderIds} orders={orders} /></dd></div>
    </dl>
    {request.comment && <div className="picking-text"><h3>Комментарий к сборке</h3><p>{request.comment}</p></div>}
    {request.status === 'refused' && <div className="picking-text picking-refusal">
      <h3>Причина отказа</h3><p>{request.reason}</p>
      <p>В разделе «К отгрузке» можно выбрать эти заказы и запросить другую дату.</p>
    </div>}
    {canDecide && request.status === 'sent' && <div className="picking-decisions">
      {!refusing && <>
        {awaitingOrder && <p>Партнёр запросил отмену {awaitingOrder}. Откройте «На отмену» в заказах.</p>}
        <button type="button" className="primary-button" disabled={busy || Boolean(awaitingOrder)}
          onClick={() => run(() => onDecide({ id: request.id, decision: 'accepted', reason: '' }))}>
          Подтвердить и передать на склад
        </button>
        {urgent && <button type="button" className="secondary-button" disabled={busy}
          onClick={() => setRefusing(true)}>Отказать в срочной отгрузке</button>}
      </>}
      {refusing && <form className="picking-decisions" onSubmit={event => {
        event.preventDefault();
        run(() => onDecide({ id: request.id, decision: 'refused', reason: reason.trim() }));
      }}>
        <label className="field"><span>Причина отказа для партнёра</span>
          <textarea autoFocus required maxLength={commentLimit} rows={2} disabled={busy}
            value={reason} onChange={event => setReason(event.target.value)} /></label>
        <button type="submit" className="primary-button" disabled={busy || !reason.trim()}>Отправить отказ</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => setRefusing(false)}>Отмена</button>
      </form>}
    </div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <p className="form-note">{demoNote}</p>
    <button type="button" className="secondary-button" disabled={busy} onClick={() => onOpen({ view: 'list' })}>Все заявки на сборку</button>
  </div>;
}

function PickingSheet({ day, panel, onClose, requests, listRequests = requests, orders, canDecide, onCreate, onDecide, onOpen, report }) {
  const ref = useRef(null);
  const heading = useRef(null);
  const titleId = useId();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const orderMap = useMemo(() => new Map(orders.map(order => [order.id, order])), [orders]);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    document.body.classList.add('draft-sheet-open');
    return () => {
      dialog.close();
      document.body.classList.remove('draft-sheet-open');
      if (opener?.isConnected) opener.focus?.({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    setError('');
    ref.current.scrollTop = 0;
    heading.current.focus({ preventScroll: true });
  }, [panel.view, panel.id]);
  async function run(task) {
    if (sending.current) return;
    sending.current = true; setBusy(true); setError('');
    try { await task(); }
    catch (failure) { setError(failure.message || 'Не удалось сохранить заявку. Попробуйте ещё раз.'); }
    finally { sending.current = false; setBusy(false); }
  }
  function close() { if (!sending.current) onClose(); }
  return <dialog ref={ref} className="bottom-sheet picking-sheet" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => {
      if (event.target !== ref.current) return;
      const box = ref.current.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
    }}>
    <div className="sheet-grip" aria-hidden="true" />
    <header className="sheet-heading"><h2 id={titleId} ref={heading} tabIndex={-1}>
      {panel.view === 'list' ? 'Заявки на сборку' : 'Заявка на сборку'}</h2>
      <button className="square-button" type="button" aria-label="Закрыть окно" onClick={close} disabled={busy}><X size={20} /></button></header>
    {panel.view === 'create' && <PickingForm panel={panel} orders={orderMap} report={report} onCreate={onCreate} run={run} busy={busy} error={error} />}
    {panel.view === 'list' && <PickingList requests={listRequests} orders={orderMap} onOpen={onOpen} />}
    {panel.view === 'detail' && <PickingDetails day={day} key={panel.id} request={requests.find(row => row.id === panel.id)} orders={orderMap}
      canDecide={canDecide} onDecide={onDecide} onOpen={onOpen} run={run} busy={busy} error={error} />}
  </dialog>;
}

export default function PickingPanel(props) {
  return props.panel ? <PickingSheet {...props} /> : null;
}
