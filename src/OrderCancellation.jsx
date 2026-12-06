import { useEffect, useId, useRef, useState } from 'react';
import { Ban, Clock3 } from 'lucide-react';
import { canCancelOrder, cancellationReviewReason } from './order-cancellation';
import { awaitsCancellation, cancelledStatus, isOpenOrder } from './order-status';
import './order-cancellation.css';

export function CancellationBadge({ order }) {
  if (awaitsCancellation(order)) return <span className="cancel-badge"><Clock3 size={14} aria-hidden="true" />Отмена на согласовании</span>;
  if (isOpenOrder(order) && order.cancellation?.state === 'declined') return <span className="cancel-badge declined">Отмена отклонена</span>;
  return null;
}

export default function OrderCancellation({ order, booking, user, busy, onAction }) {
  const [confirming, setConfirming] = useState(false);
  const panelId = useId();
  const heading = useRef(null);
  const trigger = useRef(null);
  useEffect(() => { if (confirming) heading.current?.focus(); }, [confirming]);
  if (!isOpenOrder(order)) {
    return order.status === cancelledStatus && order.cancellation
      ? <p className="cancel-outcome">{order.cancellation.state === 'approved' ? 'Оператор подтвердил отмену. Бронь снята.' : 'Бронь снята.'}
        {order.paidAmount > 0 && ' Возврат оплаты оформляется отдельно.'}</p> : null;
  }
  const pending = awaitsCancellation(order);
  const operator = user.role === 'admin';
  if (!pending && !canCancelOrder(user, order)) return null;
  const reason = cancellationReviewReason(order, booking);
  if (pending) return <section className="cancel-panel pending" aria-label="Запрос на отмену">
    <h3><Clock3 size={17} aria-hidden="true" />{operator ? 'Партнёр запросил отмену' : 'Отмена на согласовании'}</h3>
    {operator && <p>{reason}</p>}
    <p>Бронь сохраняется до решения оператора.</p>
    {operator && <div className="cancel-choices">
      <button className="cancel-confirm" type="button" disabled={busy} onClick={() => onAction('approve')}>Подтвердить отмену</button>
      <button className="cancel-keep" type="button" disabled={busy} onClick={() => onAction('decline')}>Оставить в работе</button>
    </div>}
  </section>;
  return <div className="cancel-section">
    {order.cancellation?.state === 'declined' && <p className="cancel-outcome">Оператор отклонил отмену. Заказ остаётся в работе.</p>}
    <button ref={trigger} className="cancel-trigger" type="button" aria-expanded={confirming} aria-controls={panelId}
      onClick={() => setConfirming(!confirming)} disabled={busy}><Ban size={17} aria-hidden="true" />Отменить заказ</button>
    {confirming && <section id={panelId} className="cancel-panel" aria-labelledby={panelId + '-title'}>
      <h3 id={panelId + '-title'} ref={heading} tabIndex={-1}>{reason ? 'Запросить отмену заказа ' : 'Снять бронь по заказу '}{order.id}?</h3>
      <p>{reason ? reason + ' Бронь сохранится до решения оператора.' : 'Бронь по всем позициям снимется сразу.'}</p>
      <div className="cancel-choices">
        <button type="button" className="cancel-confirm" disabled={busy} onClick={() => onAction(reason ? 'request' : 'cancel')}>
          {reason ? 'Запросить отмену' : 'Снять бронь'}
        </button>
        <button type="button" className="cancel-keep" disabled={busy} onClick={() => { setConfirming(false); trigger.current?.focus(); }}>
          Оставить заказ
        </button>
      </div>
    </section>}
  </div>;
}
