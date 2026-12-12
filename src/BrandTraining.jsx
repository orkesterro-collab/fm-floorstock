import { useEffect, useState } from 'react';
import { BookOpen, Check, ChevronRight, ClipboardList, Clock3, MessageSquare, Paperclip, Plus, StickyNote } from 'lucide-react';
import { berry, taskStatus, trainingView } from './brand-training';
import { demoId } from './model';
import TrainingDetails, { dateText, taskLabels, when } from './TrainingDetails';
import './brand-training.css';

const questionForms = new Intl.PluralRules('ru');
const questionLabel = count => count + ' ' + ({one:'вопрос',few:'вопроса',many:'вопросов',other:'вопроса'}[questionForms.select(count)]);
const sections = [['study','Обучение',BookOpen], ['tasks','Маркетинг',ClipboardList], ['inbox','Менеджер',MessageSquare]];
function Entry({ title, meta, status, done, fileCount, late, icon, onClick }) {
  return <button className="train-entry" data-late={late} type="button" aria-haspopup="dialog" onClick={onClick}>
    <span className="train-mark" aria-hidden="true">{icon}</span>
    <span className="train-entry-text"><strong>{title}</strong>{meta && <small className={late ? 'train-overdue' : ''}>{meta}</small>}</span>
    <span className={'train-entry-state' + (done ? ' done' : '')}>{!!fileCount && <Paperclip size={14} aria-label="Есть вложения" />}{done && <Check size={15} />}{status}</span>
    <ChevronRight size={16} aria-hidden="true" />
  </button>;
}
function Bar({ title, action, onAction }) {
  return <div className="train-section-heading"><h2>{title}</h2>{action && <button type="button" className="inline-link" onClick={onAction}><Plus size={16} />{action}</button>}</div>;
}
export default function BrandTraining({ store, user, directory, day, children, notify }) {
  const [section, setSection] = useState('study');
  const [panel, setPanel] = useState(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (section !== 'inbox') return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); };
  }, [section]);
  const view = trainingView(store.data, user, directory, day);
  if (store.problem) return <><section className="train-empty" role="alert"><p>{store.problem}</p><button className="inline-link" onClick={store.reload}>Попробовать снова</button></section>{children}</>;
  if (!store.data) return <p className="train-empty" role="status">Открываем обучение…</p>;
  if (!view) return <><p className="train-empty">Для вашего магазина пока нет доступных программ по брендам.</p>{children}</>;
  const {manager, lessons, notices, tasks, threads} = view;
  const passed = lessons.filter(lesson => lesson.results[0]?.passed).length;
  const send = (action, files) => store.commit(user, directory, action, files);
  function open(type, id = demoId()) {
    setPanel({type, id});
    if (type === 'notice' && !manager && !notices.find(n => n.id === id)?.mine.opened)
      send({ type:'open', id }).catch(err => notify(err.message));
  }
  function close(message) { setPanel(null); if (message) notify(message); }
  const sources = {lesson:lessons, notice:notices, task:tasks, thread:threads};
  const item = sources[panel?.type]?.find(row => row.id === panel.id);
  const shopName = id => directory.shops.find(shop => shop.id === id)?.name || '';
  const byDate = (a,b) => Number(b.waiting) - Number(a.waiting) || (a.waiting ? a.due.localeCompare(b.due) : b.messages.at(-1).at.localeCompare(a.messages.at(-1).at));
  return <section className="training-hub" data-section={section} aria-label={'Программа ' + berry.name}>
    <div className="train-toolbar">
      <header className="train-brand"><strong>{berry.name}</strong><span>{manager ? 'Кабинет менеджера' : 'Программа бренда'}</span></header>
      <div className="train-nav" role="group" aria-label="Направления бренда">{sections.map(([id, label, Icon]) =>
        <button type="button" key={id} aria-pressed={section === id} onClick={() => setSection(id)}><Icon size={17} aria-hidden="true" />{label}</button>)}</div>
    </div>
    {section === 'study' && <>
      <div className="train-study">
        <section>
          <Bar title="Обязательные уроки" action={manager && 'Новый урок'} onAction={() => open('newLesson')} />
          {!manager && <div className="train-progress"><span>Пройдено <strong>{passed} из {lessons.length}</strong></span><progress aria-label="Пройденные уроки" max={lessons.length || 1} value={passed} /></div>}
          <div className="train-list">{lessons.map((lesson, index) => {
            const passedCount = lesson.results.filter(r => r.passed && view.recipients.some(p => JSON.stringify([p.shop,p.id]) === r.member)).length;
            return <Entry key={lesson.id} icon={index + 1} title={lesson.title} meta={'Тест · ' + questionLabel(lesson.quiz.length)} done={!manager && lesson.results[0]?.passed}
              status={manager ? passedCount + ' / ' + view.recipients.length : lesson.results[0]?.passed ? 'Пройден' : lesson.results.length ? 'Повторить' : ''} onClick={() => open('lesson', lesson.id)} />;
          })}</div>
        </section>
        <section className="train-news">
          <Bar title="Важная информация" action={manager && 'Добавить'} onAction={() => open('newNotice')} />
          <div className="train-list">{notices.map(note => <Entry key={note.id} icon={<StickyNote size={14} />} title={note.title} fileCount={note.files.length}
            meta={manager ? 'Открыли ' + note.people.filter(p => p.opened).length + ' · Усвоили ' + note.people.filter(p => p.acknowledged).length + ' из ' + note.people.length : when(note.created).split(',')[0]}
            status={manager ? '' : note.mine.acknowledged ? 'Усвоено' : note.mine.opened ? 'Открыто' : 'Новое'} done={!!note.mine.acknowledged} onClick={() => open('notice', note.id)} />)}</div>
        </section>
      </div>
      {children}
    </>}
    {section === 'tasks' && <><Bar title={manager ? 'Задания партнёрам' : 'Задания магазину'} action={manager && 'Назначить'} onAction={() => open('newTask')} />
      {tasks.length ? <div className="train-list">{tasks.map(task => {
        const status = taskStatus(task);
        const end = task.end < day && ['open','returned'].includes(status);
        return <Entry key={task.id} icon={<ClipboardList size={14} />} title={task.title} meta={[manager && shopName(task.shop), (end ? 'Срок прошёл ' : 'До ') + dateText(task.end), '+' + task.bonus + ' балл.'].filter(Boolean).join(' · ')}
          late={end} status={taskLabels[status]} done={status === 'approved'} onClick={() => open('task', task.id)} />;
      })}</div> : <p className="train-empty">На этот период заданий нет.</p>}</>}
    {section === 'inbox' && <><Bar title={manager ? 'Вопросы партнёров' : 'Вопросы менеджеру'} action={!manager && 'Написать'} onAction={() => open('question')} />
      <div className="train-sla"><Clock3 size={16} /><span>Срок ответа · {view.replyHours} ч</span>{manager && <button className="inline-link" onClick={() => open('sla')}>Изменить</button>}</div>
      {threads.length ? <div className="train-list">{[...threads].sort(byDate).map(thread => <Entry key={thread.id} icon={<MessageSquare size={14} />} title={thread.title}
        meta={[shopName(thread.shop), thread.name, thread.waiting ? 'Ответ до ' + when(thread.due) : when(thread.messages.at(-1).at)].join(' · ')}
        late={thread.waiting && Date.parse(thread.due) < now} status={thread.waiting ? 'Ждёт ответа' : 'С ответом'} done={!thread.waiting} onClick={() => open('thread', thread.id)} />)}</div>
        : <p className="train-empty">{manager ? 'Новых вопросов от партнёров пока нет.' : 'Здесь появятся ваши вопросы и ответы менеджера Berry Alloc.'}</p>}</>}
    <p className="train-local">Демо · данные и вложения хранятся в этом браузере.</p>
    {panel && (item || !sources[panel.type]) && <TrainingDetails key={panel.id} panel={panel} item={item} view={view} now={now} company={shopName(item?.shop)} day={day} send={send} close={close} />}
  </section>;
}
