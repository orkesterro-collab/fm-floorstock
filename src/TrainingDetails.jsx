import { useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import useOrderSheet from './useOrderSheet';
import { demoId } from './model';
import { taskStatus } from './brand-training';
import { Attachments, FilePicker } from './TrainingFiles';

const clock = new Intl.DateTimeFormat('ru-BY', { timeZone:'Europe/Minsk', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
export const when = value => clock.format(new Date(value));
export const dateText = value => value.split('-').reverse().join('.');
export const taskLabels = {open:'К выполнению', review:'На проверке', approved:'Принято', returned:'На доработке'};
export function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label>; }
function Save({ children }) { return <button className="primary-button" type="submit">{children}</button>; }
const fields = form => Object.fromEntries(new FormData(form));

function Quiz({ lesson, manager, people, run }) {
  const [attempt, setAttempt] = useState(demoId);
  const [answers, setAnswers] = useState({});
  const [feedback, setFeedback] = useState(null);
  const passed = lesson.results[0]?.passed;
  return <>
    <p className="train-prose">{lesson.body}</p>
    {lesson.source && <a className="train-source" href={lesson.source} target="_blank" rel="noopener noreferrer">Материал Berry Alloc <ExternalLink size={15} /></a>}
    <Attachments files={lesson.files} />
    {manager ? <><h3>Прохождение урока</h3><ul className="train-recipients">{people.map(p => {
      const entry = lesson.results.find(r => r.member === JSON.stringify([p.shop, p.id]));
      return <li key={p.id + p.shop}><span>{p.name}</span><small>{entry?.passed ? 'Тест пройден' : entry ? 'В процессе' : 'Не пройден'}</small></li>;
    })}</ul><details><summary>Вопросы теста</summary><ol>{lesson.quiz.map(q => <li key={q.text}>{q.text}</li>)}</ol></details></> :
      passed ? <p className="train-success" role="status"><Check size={18} />Тест пройден · {lesson.quiz.length} из {lesson.quiz.length}</p> :
      <form className="train-form" onSubmit={event => {
        event.preventDefault();
        run(async send => { const result = await send({type:'quiz', id:lesson.id, attempt, answers:lesson.quiz.map((_,i) => answers[i])}); setFeedback(result); setAttempt(demoId()); });
      }}>
        <h3>Тест по теме</h3>
        {lesson.quiz.map((q, i) => <fieldset key={i} className="train-choices"><legend>{i + 1}. {q.text}</legend>
          {q.options.map((opt, j) => <label key={j}><input type="radio" required name={'answer-' + i} checked={answers[i] === j} onChange={() => setAnswers({...answers, [i]:j})} />{opt}</label>)}
        </fieldset>)}
        {feedback && !feedback.passed && <p className="train-feedback" role="status">Верно {feedback.score} из {lesson.quiz.length}. Проверьте ответы на вопросы {feedback.wrong.map(i => i + 1).join(', ')} и попробуйте ещё раз.</p>}
        <Save>Проверить ответы</Save>
      </form>}
  </>;
}
function Notice({ note, manager, run }) {
  const opened = note.people.filter(p => p.opened).length, ack = note.people.filter(p => p.acknowledged).length;
  return <>
    <p className="train-prose">{note.body}</p><Attachments files={note.files} />
    {manager ? <><h3>Статистика по сотрудникам</h3><div className="train-stat">
      <span><strong>{opened} / {note.people.length}</strong>Открыли</span><span><strong>{ack} / {note.people.length}</strong>Усвоили</span>
    </div><ul className="train-recipients">{note.people.map(p => <li key={p.id + p.shop}><span>{p.name}</span><small>{p.acknowledged ? 'Усвоено' : p.opened ? 'Открыто' : 'Не открыто'}</small></li>)}</ul></> :
      note.mine.acknowledged ? <p className="train-success" role="status"><Check size={18} />Усвоено · {when(note.mine.acknowledged)}</p> :
      <button type="button" className="primary-button" onClick={() => run(send => send({ type:'ack', id:note.id }))}><Check size={18} />Усвоено</button>}
  </>;
}
function QuizEditor({ questions, setQuestions }) {
  function change(index, key, value) { setQuestions(questions.map((q,i) => i === index ? {...q, [key]:value} : q)); }
  return <><h3>Тест после урока</h3>{questions.map((q,i) => <fieldset key={i} className="train-create-quiz"><legend>Вопрос {i+1}</legend>
    <Field label="Текст вопроса"><input value={q.text} maxLength={450} required onChange={e => change(i, 'text', e.target.value)} /></Field>
    {q.options.map((opt, j) => <Field key={j} label={'Вариант ' + (j+1)}><input value={opt} maxLength={350} required onChange={e => change(i, 'options', q.options.map((old,k) => k === j ? e.target.value : old))} /></Field>)}
    <Field label="Правильный вариант"><select value={q.correct} onChange={e => change(i,'correct',Number(e.target.value))}>{q.options.map((_, j) => <option value={j} key={j}>{j+1}</option>)}</select></Field>
    {questions.length > 1 && <button className="inline-link" type="button" onClick={() => setQuestions(questions.filter((_,j) => j !== i))}>Убрать вопрос</button>}
  </fieldset>)}<button className="train-muted-button" type="button" onClick={() => setQuestions([...questions, {text:'',options:['',''],correct:0}])}>Добавить вопрос</button></>;
}
function Composer({ panel, view, run, close, day }) {
  const [upload, setUpload] = useState([]);
  const [questions, setQuestions] = useState([{text:'',options:['',''],correct:0}]);
  const task = panel.type === 'newTask', question = panel.type === 'question', lesson = panel.type === 'newLesson';
  return <form className="train-form" onSubmit={e => {
    e.preventDefault(); const values = fields(e.currentTarget);
    run(async send => {
      await send({...values, type:panel.type, id:panel.id, bonus:Number(values.bonus), quiz: questions}, upload);
      close(question ? 'Вопрос отправлен менеджеру' : task ? 'Задание назначено магазину' : 'Материал опубликован');
    });
  }}>
    {task && <Field label="Магазин"><select name="shop" required defaultValue=""><option value="" disabled>Выберите партнёра</option>{view.shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
    <Field label={question ? 'Тема вопроса' : 'Название'}><input required name="title" maxLength={180} /></Field>
    <Field label={task ? 'Задание и сценарий' : question ? 'Вопрос менеджеру' : 'Текст материала'}><textarea required name={question ? 'text' : 'body'} rows={4} maxLength={8000} /></Field>
    {task && <>
      <div className="train-dates"><Field label="Начало"><input type="date" name="start" defaultValue={day} required /></Field><Field label="Срок сдачи"><input type="date" name="end" required /></Field></div>
      <Field label="Бонус, баллы"><input name="bonus" type="number" min="1" step="1" inputMode="numeric" defaultValue="20" required /></Field>
    </>}
    <FilePicker files={upload} onChange={setUpload} />
    {lesson && <QuizEditor questions={questions} setQuestions={setQuestions} />}
    <Save>{task ? 'Назначить задание' : question ? 'Отправить вопрос' : 'Опубликовать'}</Save>
  </form>;
}
function Task({ task, manager, company, day, run }) {
  const [upload, setUpload] = useState([]);
  const [token, setToken] = useState(demoId);
  const status = taskStatus(task), latest = task.reports.at(-1);
  return <>
    <div className="train-facts"><span>{company}</span><strong>{taskLabels[status]}</strong>
      <span>Период</span><strong className={task.end < day && ['open','returned'].includes(status) ? 'train-overdue' : ''}>{dateText(task.start)} – {dateText(task.end)}</strong>
      <span>Бонус после проверки</span><strong>{task.bonus} балл.</strong></div>
    <p className="train-prose">{task.body}</p><Attachments files={task.files} />
    {task.reports.map((r,i) => <article key={r.id} className="train-bubble"><div><strong>{r.name}</strong><small>{when(r.sent)}</small></div>
      <p className="train-kicker">Отчёт {task.reports.length > 1 ? i+1 : ''}</p>{r.text && <p>{r.text}</p>}<Attachments files={r.files} />
      {r.decision && <p className="train-decision">{r.decision === 'approved' ? 'Принято · начислено ' + task.bonus + ' балл.' : 'На доработку'}{r.comment && ' · ' + r.comment}</p>}
    </article>)}
    {manager && status === 'review' && <form className="train-form" onSubmit={e => {
      e.preventDefault(); const values = fields(e.currentTarget);
      const decision = e.nativeEvent.submitter?.value;
      run(send => send({ type:'review', id:task.id, report:latest.id, text:values.text, decision }));
    }}><Field label="Комментарий к решению"><textarea name="text" rows={2} maxLength={8000} /></Field><div className="train-actions">
      <button className="train-muted-button" type="submit" value="returned">На доработку</button><button type="submit" className="primary-button" value="approved">Принять отчёт</button>
    </div></form>}
    {!manager && ['open','returned'].includes(status) && <form className="train-form" onSubmit={e => {
      e.preventDefault(); const values = fields(e.currentTarget);
      run(async send => { await send({ type:'report', id:task.id, token, text:values.text }, upload); setToken(demoId()); setUpload([]); });
    }}><h3>Отчёт о выполнении</h3><Field label="Ссылка или комментарий"><textarea name="text" rows={2} maxLength={8000} /></Field>
      <FilePicker files={upload} onChange={setUpload} label="Приложить подтверждение" /><small>Скриншот, документ, видео или аудио.</small><Save>Передать на проверку</Save></form>}
  </>;
}
function Thread({ thread, manager, company, run, now }) {
  const [upload, setUpload] = useState([]);
  const [token, setToken] = useState(demoId);
  const [text, setText] = useState('');
  return <><div className="train-facts"><span>Магазин</span><strong>{company}</strong><span>Автор</span><strong>{thread.name}</strong>
    <span>{thread.waiting ? 'Ответ до, Минск' : 'Ответ менеджера'}</span><strong className={thread.waiting && Date.parse(thread.due) < now ? 'train-overdue' : ''}>{thread.waiting ? when(thread.due) : 'Получен'}</strong></div>
    <div className="train-messages">{thread.messages.map(m => <article key={m.id} className={'train-bubble' + (m.manager ? ' staff' : '')}><div><strong>{m.name}</strong><small>{when(m.at)}</small></div>
      <p>{m.text}</p><Attachments files={m.files} /></article>)}</div>
    <form className="train-form" onSubmit={e => { e.preventDefault(); run(async send => {
      await send({type:'message', id:thread.id, token, text}, upload); setToken(demoId()); setText(''); setUpload([]);
    }); }}><Field label={manager ? 'Ответ партнёру' : 'Сообщение менеджеру'}><textarea name="text" value={text} onChange={e => setText(e.target.value)} required rows={2} maxLength={8000} /></Field>
    <FilePicker files={upload} onChange={setUpload} /><Save>{manager ? 'Ответить партнёру' : 'Отправить сообщение'}</Save></form>
  </>;
}
const titles = {newLesson:'Новый урок', newNotice:'Важная информация', newTask:'Новое задание', question:'Новый вопрос', sla:'Срок ответа менеджера'};
export default function TrainingDetails({ panel, item, view, company, day, now, send, close }) {
  const dialog = useRef(null), submitting = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    const el = dialog.current;
    el.showModal(); document.body.classList.add('sheet-open');
    return () => { el.close(); document.body.classList.remove('sheet-open'); };
  }, []);
  const dismiss = useOrderSheet(dialog, true, busy, () => close());
  async function run(work) {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try { await work(send); } catch (err) { setError(err.message || 'Не удалось сохранить изменения.'); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <dialog ref={dialog} className="bottom-sheet train-sheet" aria-labelledby="training-dialog-title" onCancel={e => { e.preventDefault(); if (!busy) dismiss(); }}>
    <div className="sheet-heading"><span className="sheet-grip" aria-hidden="true" /><h2 id="training-dialog-title">{item?.title || titles[panel.type]}</h2>
      <button type="button" className="square-button" autoFocus aria-label="Закрыть окно" onClick={dismiss} disabled={busy}><X size={21} /></button></div>
    <div className="sheet-content"><fieldset className="train-controls" disabled={busy}>
      {panel.type === 'lesson' && <Quiz lesson={item} manager={view.manager} people={view.recipients} run={run} />}
      {panel.type === 'notice' && <Notice note={item} manager={view.manager} run={run} />}
      {panel.type === 'task' && <Task task={item} manager={view.manager} company={company} day={day} run={run} />}
      {panel.type === 'thread' && <Thread thread={item} manager={view.manager} company={company} run={run} now={now} />}
      {['newNotice','newTask','newLesson','question'].includes(panel.type) && <Composer panel={panel} view={view} day={day} run={run} close={close} />}
      {panel.type === 'sla' && <form className="train-form" onSubmit={e => {
        e.preventDefault(); const values = fields(e.currentTarget);
        run(async save => { await save({type:'sla', id:panel.id, hours:Number(values.hours)}); close('Срок для новых вопросов обновлён'); });
      }}><Field label="Часов на ответ"><input name="hours" type="number" min="1" max="168" defaultValue={view.replyHours} required /></Field>
        <small>Срок действует для новых вопросов и следующих обращений после ответа.</small><Save>Сохранить срок</Save></form>}
    </fieldset>{error && <p className="form-error" role="alert">{error}</p>}</div>
  </dialog>;
}
