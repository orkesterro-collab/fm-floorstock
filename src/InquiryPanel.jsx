import ProductName from './ProductName';
import { OrderReferenceField } from './OrderContents';
import { referenceLimit } from './order-items';
import { OrderCommentField } from './OrderNotes';
import { commentLimit } from './order-comments';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Clock, MessageSquare, Shield, X } from 'lucide-react';
import { area } from './stock-view';
import { inquiryReplies, inquiryTopic, isPendingInquiry, minskDay, minskMinute, offerExpiryMessage, orderPrice, replyLabels, unreadReplyCount } from './inquiries';
import driver from './art/driver.webp';
import check from './art/check.webp';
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
  if (row.topic === 'protection') return isPendingInquiry(row) ? 'Ждёт приёма' : 'Получение подтверждено';
  if (row.orderId) return 'Заказ оформлен';
  if (!row.reply) return 'Ждёт ответа';
  return row.reply.kind === 'checking' ? 'В работе' : 'Есть ответ';
}

function RequestDetails({ row }) {
  const timing = row.earliestDelivery ? 'Ближайшая дата поставки' : row.neededOn && 'к ' + dateLabel(row.neededOn);
  if (row.qty == null && !timing && !row.comment) return null;
  return <div className="inquiry-details">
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
    const unread = !staff && !reply.readBy?.includes(viewerId);
    if (reply.kind === 'acknowledged') return <div key={index} className="inquiry-receipt">
      <span>{reply.authorRole === 'admin' ? 'Оператор Флорсток' : 'Логист Флорсток'} · <time dateTime={reply.answeredAt}>{replyDate.format(new Date(reply.answeredAt))}</time></span>
      {unread && <button type="button" className="inline-link" onClick={() => onRead(row, index)}>Отметить прочитанным</button>}
    </div>;
    if (staff && index === replies.length - 1) return <ReplyDetails key={index} reply={reply} unit={row.unit} topic={row.topic} />;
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

const inquirySections = [['logistics', 'Запросы логисту'], ['protection', 'Защита проектов']];

export function InquiryList({ rows, topic, base, viewer, shops, people, onRead, onReply, onAcknowledge, onConvert, onOrder, onStock, asOf, expandLatest = false }) {
  const [filters, setFilters] = useState({ logistics: 'all', protection: 'all' });
  const filter = filters[topic];
  const staff = viewer.role === 'logist' || viewer.role === 'admin';
  const viewerId = viewer.id;
  const minute = useMinskMinute(asOf);
  const byTopic = { logistics: [], protection: [] };
  for (const row of rows) byTopic[inquiryTopic(row)]?.push(row);
  const topicRows = byTopic[topic];
  const pending = topicRows.filter(isPendingInquiry).length;
  const filtered = topicRows.filter(row => filter === 'all' || isPendingInquiry(row) === (filter === 'pending'));
  if (staff) filtered.sort((a, b) => Number(isPendingInquiry(b)) - Number(isPendingInquiry(a)) || a.createdAt.localeCompare(b.createdAt));
  return <section className="inquiries-page" aria-label={staff ? 'Входящие запросы' : 'Запросы партнёра'}>
    <div className="inquiry-controls">
      <nav className="inquiry-topics" aria-label="Разделы запросов">
        {inquirySections.map(([key, label]) => {
          const unread = byTopic[key].reduce((sum, row) => sum + unreadReplyCount(row, viewer), 0);
          const Icon = key === 'protection' ? Shield : Clock;
          return <a key={key} href={base + (key === 'protection' ? '/protection' : '')}
            aria-current={topic === key ? 'page' : undefined}><Icon size={14} aria-hidden="true" />{label}
            {unread > 0 && <span className="inquiry-topic-unread" aria-label={'Непрочитанных ответов: ' + unread}>{unread}</span>}
          </a>;
        })}
      </nav>
      {topicRows.length > 0 && <div className="inquiry-filters" role="group" aria-label="Статус запроса">
        {[['all', 'Все статусы', topicRows.length], ['pending', topic === 'protection' ? 'Ожидают' : 'В работе', pending],
          ['answered', topic === 'protection' ? 'Получены' : 'С ответом', topicRows.length - pending]].map(([key, title, count]) =>
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilters(current => ({ ...current, [topic]: key }))}>{title} <span>{count}</span></button>)}
      </div>}
    </div>
    {filtered.map(row => {
      const protection = row.topic === 'protection';
      const Icon = protection ? Shield : Clock;
      const expiry = protection ? '' : offerExpiryMessage(row.reply, minute);
      const phase = row.orderId ? 'ordered' : isPendingInquiry(row) ? (row.reply ? 'checking' : 'waiting') : 'answered';
      return <article className="card inquiry-card" key={row.id}>
        <div className="inquiry-original">
          <div className="inquiry-card-top">
            <span><Icon size={16} aria-hidden="true" /> {protection ? 'Защита проекта' : 'Сроки поставки'} № {row.number} · <time dateTime={row.createdAt}>{createdDate.format(new Date(row.createdAt))}</time></span>
            <span className="inquiry-status" data-phase={phase}>{statusLabel(row)}</span>
          </div>
          <h2>{protection ? row.project : <ProductName item={row} compactSku />}</h2>
          {protection && <p className="inquiry-protection-line"><ProductName item={row} compactSku /><strong>{protectionAmount(row)}</strong></p>}
          {protection && (row.clientName || row.clientPhoneLast4) && <p className="inquiry-by">
            Клиент · {[row.clientName, row.clientPhoneLast4 && '•••• ' + row.clientPhoneLast4].filter(Boolean).join(' · ')}
          </p>}
          {row.source !== '1С УТ · Минск' && <p className="inquiry-by">{row.source}</p>}
          {staff && <p className="inquiry-by">{[shops.find(shop => shop.id === row.shop)?.name, people.find(person => person.id === row.author)?.name || (row.author === 'fs' ? 'Флорсток' : '')].filter(Boolean).join(' · ')}</p>}
          {protection
            ? row.comment && <p className="inquiry-text">{row.comment}</p>
            : <RequestDetails row={row} />}
        </div>
        {row.reply && <div className="inquiry-thread"><InquiryReplies row={row} staff={staff} viewerId={viewerId} onRead={onRead} expandLatest={expandLatest} /></div>}
        {staff && protection && isPendingInquiry(row) && <button className="inquiry-button" onClick={() => onAcknowledge(row)}><Check size={16} aria-hidden="true" />Подтвердить получение</button>}
        {staff && !protection && !row.orderId && <button className="inquiry-button" onClick={() => onReply(row)}><MessageSquare size={16} />{row.reply ? 'Дополнить ответ' : 'Ответить'}</button>}
        {!staff && !protection && !row.orderId && row.reply?.kind === 'available' && !expiry &&
          <button className="primary-button" onClick={() => {
            if (!row.reply.readBy?.includes(viewerId)) onRead(row, row.previousReplies?.length ?? 0);
            onConvert(row);
          }}>Оформить заказ</button>}
        {!staff && !row.orderId && expiry && <p className="inquiry-by" role="status">{expiry}</p>}
        {!protection && row.orderId && (staff || !onOrder ? <p className="inquiry-order-id"><Check size={16} />Заказ {row.orderId}</p>
          : <button className="inquiry-button" onClick={() => onOrder(row)}>Открыть заказ {row.orderId}</button>)}
      </article>;
    })}
    {!filtered.length && <div className="empty-state inquiry-empty">
      <img src={topic === 'protection' ? check : driver} alt="" />
      <h3>{topicRows.length ? 'Запросов с таким статусом пока нет' : topic === 'protection' ? 'Запросов на защиту пока нет'
        : 'Запросов по срокам поставки пока нет'}</h3>
      {!staff && !topicRows.length && onStock && <><p>{topic === 'protection' ? 'В карточке товара выберите «Запрос на защиту» и укажите проект и количество товара.'
        : 'Чтобы уточнить срок поставки, выберите «Запрос логисту» в карточке товара.'}</p><button className="inline-link" onClick={onStock}>Открыть остатки</button></>}
    </div>}
  </section>;
}

function protectionAmount(row) {
  if (row.qty != null) return area(row.qty, row.unit);
  return (row.unit || 'м²') === 'м²' ? 'Метраж не указан' : 'Количество не указано';
}

function CurrentProtections({ rows }) {
  return <section className="current-protections" aria-labelledby="current-protections-title">
    <h3 id="current-protections-title"><Shield size={14} aria-hidden="true" />Действующие защиты по этой позиции</h3>
    {rows?.length ? <ul>{rows.map((row, index) =>
      <li key={index}><span>{row.name}</span><strong>{protectionAmount(row)}</strong></li>
    )}</ul> : <p>{rows ? 'По этой позиции сейчас нет действующих защит.' : 'Сведения о защитах пока недоступны.'}</p>}
  </section>;
}

function QuantityField({ unit, initial, required = false, label = 'Количество' }) {
  return <label className="field"><span>{label}, {unit}</span>
    <input name="qty" inputMode="decimal" type="text" maxLength={20} placeholder="40" required={required} defaultValue={initial ?? ''} />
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

function CommentField({ isReply, required = false, initial = '', placeholder, rows = 3 }) {
  return <label className="field"><span>{isReply ? 'Комментарий к ответу' : 'Комментарий'}</span>
    <textarea name="comment" rows={rows} maxLength={commentLimit} required={required} defaultValue={initial}
      placeholder={placeholder ?? (isReply ? 'Что передать партнёру?' : 'Можно задать вопрос только здесь')} /></label>;
}

function ReplyForm({ row, minute }) {
  const previous = row.reply;
  const [kind, setKind] = useState(previous?.kind || (row.qty || row.neededOn || row.earliestDelivery ? 'available' : 'message'));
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

export function InquirySheet({ panel, product, protections, onClose, onSubmit, asOf }) {
  const ref = useRef(null), submitting = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const { mode, item, row } = panel;
  const minute = useMinskMinute(asOf);
  const expiry = mode === 'convert' ? offerExpiryMessage(row.reply, minute) : '';
  const title = { ask: 'Запрос логисту', protection: 'Запрос на защиту', reply: 'Ответ по срокам поставки', convert: 'Заказ по запросу' }[mode];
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
    <form className={mode === 'protection' ? 'sheet-content inquiry-form protection-form' : 'sheet-content inquiry-form'} onSubmit={submit}>
      <div className="inquiry-product">{row && <small>Запрос № {row.number}</small>}<h3><ProductName item={row || item} compactSku /></h3></div>
      {mode === 'ask' && <><RequestFields unit={unit} today={minute.slice(0, 10)} /><CommentField />
        <p className="form-note">В демо запрос появится у логиста в этом браузере.</p></>}
      {mode === 'protection' && <>
        <div className="inquiry-fields protection-fields">
          <label className="field"><span>Название или адрес проекта</span>
            <input type="text" name="project" required maxLength={referenceLimit} placeholder="ЖК «Сосны»" /></label>
          <QuantityField unit={unit} label={unit === 'м²' ? 'Метраж' : 'Количество'} required />
        </div>
        <div className="inquiry-fields protection-client-fields">
          <label className="field"><span>Имя клиента</span>
            <input name="clientName" type="text" maxLength={referenceLimit} autoComplete="off" placeholder="Ирина" required /></label>
          <label className="field"><span>Последние 4 цифры телефона</span>
            <input name="clientPhoneLast4" type="text" inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4}
              autoComplete="off" placeholder="0042" required onPaste={event => {
                const pasted = event.clipboardData.getData('text').trim();
                const digits = pasted.replace(/[^0-9]/g, '');
                if (/^[+0-9 ().-]+$/.test(pasted) && digits.length > 4) {
                  event.preventDefault();
                  event.currentTarget.value = digits.slice(-4);
                }
              }} /></label>
        </div>
        <CommentField rows={2} placeholder="Что важно знать о проекте?" />
        <CurrentProtections rows={protections} />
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
