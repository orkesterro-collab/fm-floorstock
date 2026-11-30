import { useRef, useState } from 'react';
import { commentLimit } from './order-comments';

const time = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Minsk',
});

export function OrderCommentField({ value, onChange }) {
  const [localText, setLocalText] = useState('');
  const panel = useRef(null);
  const text = value ?? localText;
  function finish() {
    panel.current.open = false;
    panel.current.querySelector('summary').focus();
  }
  return <details className="order-comment-field" ref={panel}>
    <summary>{text.trim() ? 'Комментарий к заказу' : 'Добавить комментарий'}
      {text.trim() && <span className="order-comment-preview">{text}</span>}
    </summary>
    <label className="field"><span>Комментарий к заказу</span>
      <textarea name="orderComment" rows={2} maxLength={commentLimit} value={text}
        onChange={onChange ?? (event => setLocalText(event.target.value))} />
    </label>
    <button className="secondary-button" type="button" disabled={!text.trim()} onClick={finish}>Добавить</button>
  </details>;
}

export default function OrderNotes({ order }) {
  const notes = order.notes;
  if (!notes?.length) return null;
  return <section className="order-notes" aria-label="Комментарии к заказу">
    <h3>{notes.length === 1 ? 'Комментарий к заказу' : 'Комментарии к заказу'}</h3>
    {notes.map(note => <article key={note.id}><div><strong>{note.name}</strong>
      <time dateTime={note.at}>{time.format(new Date(note.at))}</time></div><p>{note.text}</p></article>)}
  </section>;
}
