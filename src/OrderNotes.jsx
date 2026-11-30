import { useRef, useState } from 'react';
import { demoId } from './model';
import { isOpenOrder } from './order-status';

const time = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Minsk',
});

export default function OrderNotes({ order, onAdd }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);
  const notes = order.notes || [];
  const open = isOpenOrder(order);
  if (!open && !notes.length) return null;
  async function submit(event) {
    event.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true); setError('');
    try {
      if (pending.current?.text !== message) pending.current = { noteId: demoId(), text: message };
      await onAdd(order, pending.current);
      setText(''); pending.current = null;
    } catch (failure) {
      setError(failure.message || 'Не удалось сохранить комментарий.');
    } finally { setBusy(false); }
  }
  return <details className="order-notes">
    <summary>{notes.length ? 'Комментарии · ' + notes.length : 'Добавить комментарий'}</summary>
    {notes.map(note => <article key={note.id}><div><strong>{note.name}</strong>
      <time dateTime={note.at}>{time.format(new Date(note.at))}</time></div><p>{note.text}</p></article>)}
    {open && <form onSubmit={submit}>
      <label className="field"><span>Комментарий к заказу</span>
        <textarea rows={2} maxLength={1200} value={text} onChange={event => setText(event.target.value)} required />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="secondary-button" disabled={busy || !text.trim()}>{busy ? 'Сохраняем…' : 'Добавить'}</button>
    </form>}
  </details>;
}
