import ProductName from './ProductName';
import { OrderReferenceField } from './OrderContents';
import { referenceLimit } from './order-items';
import { OrderCommentField } from './OrderNotes';
import { commentLimit } from './order-comments';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, MessageSquare, X } from 'lucide-react';
import { area } from './stock-view';
import { inquiryReplies, isPendingInquiry, minskDay, minskMinute, offerExpiryMessage, orderPrice, replyLabels } from './inquiries';
import './inquiries.css';

const dateLabel = value => value ? value.slice(8, 10) + '.' + value.slice(5, 7) + '.' + value.slice(0, 4) : '';
const deadlineLabel = value => dateLabel(value) + ', ' + value.slice(11, 16);
const createdDate = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Minsk' });
const replyDate = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Minsk' });
const cash = value => value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' BYN';

function useMinskMinute(asOf) {
  const [minute, setMinute] = useState(() => minskMinute(asOf));
  useEffect(() => {
    if (asOf) return;
    let timer;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setMinute(minskMinute(now));
      timer = setTimeout(refresh, 60_000 - now.getTime() % 60_000);
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [asOf]);
  return minute;
}

function statusLabel(row) {
  if (row.orderId) return 'Заказ оформлен';
  if (!row.reply) return 'Ждёт ответа';
  return row.reply.kind === 'checking' ? 'В работе' : 'Есть ответ';
}

function RequestDetails({ row }) {
  const timing = row.earliestDelivery ? 'Ближайшая дата поставки' : row.neededOn && 'к ' + dateLabel(row.neededOn);
  return <div className="inquiry-details">
    {row.topic === 'protection' && <p>Проект · <strong>{row.project}</strong></p>}
    {(row.qty != null || timing) && <p>{[row.qty != null && area(row.qty, row.unit), timing]
      .filter(Boolean).join(row.earliestDelivery ? ' · ' : ' ')}</p>}
    {row.comment && <p className="inquiry-text">{row.comment}</p>}
  </div>;
}

function ReplyDetails({ reply, unit, topic }) {
  if (reply.kind === 'available') return <div className="inquiry-response supply-offer">
    <strong>Можем поставить {area(reply.qty, unit)}</strong>
    <dl className="offer-terms">
      <div><dt>Дата поставки</dt><dd><time dateTime={reply.deliveryOn}>{dateLabel(reply.deliveryOn)}</time></dd></div>
      <div className="offer-deadline"><dt>Принять решение до</dt><dd>{reply.decisionBy
        ? <><time dateTime={reply.decisionBy}>{deadlineLabel(reply.decisionBy)}</time><small>по Минску</small></>
        : 'Срок не указан'}</dd></div>
    </dl>
    {reply.comment && <div className="offer-comment"><span>Комментарий</span><p className="inquiry-text">{reply.comment}</p></div>}
  </div>;
  return <div className="inquiry-response">
    <strong>{topic === 'protection' ? 'Ответ по защите проекта' : replyLabels[reply.kind]}</strong>
    {reply.kind === 'checking' && <p>Ответ до {dateLabel(reply.answerBy)}</p>}
    {reply.comment && <p className="inquiry-text">{reply.comment}</p>}
  </div>;
}

function InquiryReplies({ row, staff, viewerId, onRead, expandLatest }) {
  const replies = inquiryReplies(row);
  return replies.map((reply, index) => {
    if (staff && index === replies.length - 1) return <ReplyDetails key={index} reply={reply} unit={row.unit} topic={row.topic} />;
    const unread = !staff && !reply.readBy?.includes(viewerId);
    const author = { admin: 'Ответ оператора', logist: 'Ответ логиста' }[reply.authorRole] || 'Ответ';
    return <details key={index} className="inquiry-reply" open={expandLatest && index === replies.length - 1 ? true : undefined} onToggle={event => {
      if (event.currentTarget.open && unread) onRead(row, index);
    }}>
      <summary><span className="reply-summary"><strong>{author}</strong>
        {reply.answeredAt && <time dateTime={reply.answeredAt}>{replyDate.format(new Date(reply.answeredAt))}</time>}
        {unread && <span className="reply-new">Новый</span>}
      </span>{index === replies.length - 1 && !row.orderId && reply.decisionBy &&
        <small className="reply-deadline-preview">Решение до {deadlineLabel(reply.decisionBy)} по Минску</small>}</summary>
      <ReplyDetails reply={reply} unit={row.unit} topic={row.topic} />
    </details>;
  }).reverse();
}

export function InquiryList({ rows, staff, viewerId, shops, people, onRead, onReply, onConvert, onOrder, onStock, asOf, expandLatest = false }) {
  const [filter, setFilter] = useState('all');
  const minute = useMinskMinute(asOf);
  const pending = rows.filter(isPendingInquiry);
  const filtered = rows.filter(row => filter === 'all' || isPendingInquiry(row) === (filter === 'pending'));
  if (staff) filtered.sort((a, b) => Number(isPendingInquiry(b)) - Number(isPendingInquiry(a)) || a.createdAt.localeCompare(b.createdAt));
  return <section className="inquiries-page" aria-label={staff ? 'Входящие запросы логисту' : 'Запросы партнёра'}>
    {rows.length > 0 && <div className="inquiry-filters" aria-label="Статус запроса">
      {[['all', 'Все', rows.length], ['pending', 'В работе', pending.length], ['answered', 'С ответом', rows.length - pending.length]].map(([key, title, count]) =>
        <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{title} <span>{count}</span></button>)}
    </div>}
    {filtered.map(row => {
      const expiry = offerExpiryMessage(row.reply, minute);
      return <article className="card inquiry-card" key={row.id}>
        <div className="inquiry-card-top"><span>{row.topic === 'protection' ? 'Запрос защиты' : 'Запрос'} № {row.number} · <time dateTime={row.createdAt}>{createdDate.format(new Date(row.createdAt))}</time></span><span className="inquiry-status">{statusLabel(row)}</span></div>
        <h2><ProductName item={row} compactSku /></h2>
        {row.source !== '1С УТ · Минск' && <p className="inquiry-by">{row.source}</p>}
        {staff && <p className="inquiry-by">{[shops.find(shop => shop.id === row.shop)?.name, people.find(person => person.id === row.author)?.name || (row.author === 'fs' ? 'Флорсток' : '')].filter(Boolean).join(' · ')}</p>}
        <RequestDetails row={row} />
        {row.reply && <InquiryReplies row={row} staff={staff} viewerId={viewerId} onRead={onRead} expandLatest={expandLatest} />}
        {staff && !row.orderId && <button className="inquiry-button" onClick={() => onReply(row)}><MessageSquare size={16} />{row.reply ? 'Дополнить ответ' : 'Ответить'}</button>}
        {!staff && !row.orderId && row.reply?.kind === 'available' && !expiry &&
          <button className="primary-button" onClick={() => {
            if (!row.reply.readBy?.includes(viewerId)) onRead(row, row.previousReplies?.length ?? 0);
            onConvert(row);
          }}>Оформить заказ</button>}
        {!staff && !row.orderId && expiry && <p className="inquiry-by" role="status">{expiry}</p>}
        {row.orderId && (staff || !onOrder ? <p className="inquiry-order-id"><Check size={16} />Заказ {row.orderId}</p>
          : <button className="inquiry-button" onClick={() => onOrder(row)}>Открыть заказ {row.orderId}</button>)}
      </article>;
    })}
    {!filtered.length && <div className="empty-state"><MessageSquare size={28} aria-hidden="true" />
      <h3>{rows.length ? 'Таких запросов пока нет' : staff ? 'Входящих запросов пока нет' : 'У вас пока нет запросов'}</h3>
      {!staff && !rows.length && <><p>В карточке товара можно обратиться к логисту или запросить защиту проекта.</p><button className="inline-link" onClick={onStock}>Открыть остатки</button></>}
    </div>}
  </section>;
}

function QuantityField({ unit, initial, required = false }) {
  return <label className="field"><span>Количество, {unit}</span>
    <input name="qty" inputMode="decimal" type="text" maxLength={20} placeholder="Например, 40" required={required} defaultValue={initial ?? ''} />
  </label>;
}

function CalendarField({ label, name, initial, min = minskDay(), required = false }) {
  return <label className="field"><span>{label}</span>
    <input name={name} type="date" min={min} defaultValue={initial || ''} required={required} />
  </label>;
}

function RequestFields({ unit, today }) {
  const [earliest, setEarliest] = useState(false);
  return <div className="inquiry-fields inquiry-ask-fields">
    <QuantityField unit={unit} />
    <label className="field"><span>К какой дате нужен товар?</span>
      <input type="date" name="neededOn" min={today} disabled={earliest} hidden={earliest} />
      {earliest && <span className="inquiry-date-pending">Уточнит логист</span>}
    </label>
    <label className="inquiry-earliest">Ближайшая дата
      <input type="checkbox" name="earliestDelivery" value="true" checked={earliest}
        onChange={event => setEarliest(event.target.checked)} />
    </label>
  </div>;
}

function CommentField({ isReply, required = false, initial = '', placeholder }) {
  return <label className="field"><span>{isReply ? 'Комментарий к ответу' : 'Комментарий'}</span>
    <textarea name="comment" rows={3} maxLength={commentLimit} required={required} defaultValue={initial}
      placeholder={placeholder ?? (isReply ? 'Что передать партнёру?' : 'Можно задать вопрос только здесь')} /></label>;
}

function ReplyForm({ row, minute }) {
  const previous = row.reply;
  const [kind, setKind] = useState(previous?.kind || (row.qty || row.neededOn || row.earliestDelivery ? 'available' : 'message'));
  if (row.topic === 'protection') return <>
    <RequestDetails row={row} /><input type="hidden" name="kind" value="message" />
    <CommentField isReply required initial={previous?.comment} />
  </>;
  return <>
    <RequestDetails row={row} />
    <label className="field"><span>Вариант ответа</span>
      <span className="select-wrap"><select name="kind" aria-label="Вариант ответа" value={kind} onChange={event => setKind(event.target.value)}>
        {Object.entries(replyLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select><ChevronDown size={18} aria-hidden="true" /></span>
    </label>
    {kind === 'available' && <><div className="inquiry-fields">
      <QuantityField unit={row.unit} required initial={previous?.qty ?? row.qty} />
      <CalendarField label="Дата поставки" name="deliveryOn" min={minute.slice(0, 10)} initial={previous?.deliveryOn} required />
    </div>
      <label className="field"><span>Принять решение до (по Минску)</span>
        <input type="datetime-local" name="decisionBy" min={minute} step="60" required defaultValue={previous?.decisionBy || ''} />
      </label>
    </>}
    {kind === 'checking' && <CalendarField label="Когда дадите ответ?" name="answerBy" min={minute.slice(0, 10)} initial={previous?.answerBy} required />}
    <CommentField isReply required={kind === 'message'} initial={previous?.comment} />
  </>;
}

export function InquirySheet({ panel, product, onClose, onSubmit, asOf }) {
  const ref = useRef(null), submitting = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const { mode, item, row } = panel;
  const minute = useMinskMinute(asOf);
  const expiry = mode === 'convert' ? offerExpiryMessage(row.reply, minute) : '';
  const title = { ask: 'Запрос логисту', protection: 'Запрос защиты', reply: 'Ответ на запрос', convert: 'Заказ по запросу' }[mode];
  const unit = (row || item).unit || 'м²';
  const price = orderPrice(product);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    document.body.classList.add('draft-sheet-open');
    return () => { dialog.close(); document.body.classList.remove('draft-sheet-open'); };
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try { await onSubmit(Object.fromEntries(new FormData(event.currentTarget))); }
    catch (failure) { setError(failure.message || 'Не удалось сохранить. Попробуйте ещё раз.'); }
    finally { submitting.current = false; setBusy(false); }
  }
  function close() { if (!submitting.current) onClose(); }
  return <dialog className="bottom-sheet" ref={ref} aria-labelledby="inquiry-title"
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === ref.current && event.clientY < ref.current.getBoundingClientRect().top) close(); }}>
    <div className="sheet-grip" aria-hidden="true" />
    <header className="sheet-heading"><h2 id="inquiry-title">{title}</h2>
      <button className="square-button" type="button" autoFocus disabled={busy} onClick={close} aria-label="Закрыть окно"><X size={20} /></button></header>
    <form className="sheet-content inquiry-form" onSubmit={submit}>
      <div className="inquiry-product">{row && <small>Запрос № {row.number}</small>}<h3><ProductName item={row || item} compactSku /></h3></div>
      {mode === 'ask' && <><RequestFields unit={unit} today={minute.slice(0, 10)} /><CommentField />
        <p className="form-note">В демо запрос появится у логиста в этом браузере.</p></>}
      {mode === 'protection' && <>
        <label className="field"><span>Название или адрес проекта</span>
          <input type="text" name="project" required maxLength={referenceLimit} placeholder="Например, ЖК «Сосны», корпус 2" /></label>
        <CommentField placeholder="Что учесть при рассмотрении проекта?" />
        <p className="form-note">В демо обращение сохранится в разделе «Запросы» этого браузера.</p>
      </>}
      {mode === 'reply' && <ReplyForm row={row} minute={minute} />}
      {mode === 'convert' && <><ReplyDetails reply={row.reply} unit={unit} /><OrderReferenceField />
        <dl className="detail-list"><div><dt>Опт за {unit}</dt><dd>{price == null ? 'Уточняется' : cash(price)}</dd></div>
          <div><dt>Сумма заказа</dt><dd>{price == null ? 'Уточняется' : cash(Math.round(row.reply.qty * Math.round(price * 100)) / 100)}</dd></div></dl>
        <OrderCommentField />{asOf && <p className="form-note">Заказ сохранится только в этом примере.</p>}</>}
      {(error || expiry) && <p className="form-error" role="alert">{error || expiry}</p>}
      <button className="primary-button" type="submit" disabled={busy || !!expiry}>{busy ? 'Сохраняем…' : { ask: 'Отправить запрос', protection: 'Отправить запрос', reply: 'Отправить ответ', convert: 'Подтвердить заказ' }[mode]}</button>
    </form>
  </dialog>;
}
