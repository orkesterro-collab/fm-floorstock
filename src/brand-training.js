import { minskDay } from './inquiries.js';
import { validDate } from './order-status.js';

export const berry = { id: 'berry-alloc', name: 'Berry Alloc', folder: 'demo-ut-berry', manager: 'berry-manager' };
const pilotFolders = { 'p-101': ['demo-ut-alpine', berry.folder], 'p-102': [berry.folder, 'demo-ut-spc'] };
export function hasBerry(shop) {
  const folders = shop?.utFolderIds ?? pilotFolders[shop?.id];
  return Array.isArray(folders) && folders.includes(berry.folder);
}
export const managesBerry = user => (user?.role === 'brandManager' && user.id === berry.manager) || (user?.role === 'admin' && user.id === 'fs');
const memberKey = user => JSON.stringify([user.shop, user.id]);
const active = person => !person.pending && ['director', 'seller'].includes(person.role);
export const eligibleStaff = directory => directory.people.filter(person => active(person) && directory.shops.some(shop => shop.id === person.shop && hasBerry(shop)));
const isMember = (user, people) => people.some(person => person.id === user.id && person.shop === user.shop && person.role === user.role);
const need = (condition, message) => { if (!condition) throw new Error(message); };
function clean(value, label, max = 8000, required = true) {
  const text = typeof value === 'string' ? value.trim() : '';
  need((text || !required) && text.length <= max, label);
  return text;
}
function shiftedDay(now, days) {
  const value = new Date(now);
  value.setUTCDate(value.getUTCDate() + days);
  return minskDay(value);
}
const dueAt = (now, hours) => new Date(now.getTime() + hours * 3_600_000).toISOString();
export const guideFiles = [
  { id: 'berry-label-memo', name: 'Памятка по маркировке.txt', text: 'Памятка магазина · Berry Alloc\n\nУкажите коллекцию, название декора и артикул. Сфотографируйте этикетку целиком, включая номер партии. Добавьте общий вид покрытия и крупный план интересующего участка. Запишите вопрос клиента своими словами. Передайте материалы менеджеру бренда.' },
  { id: 'berry-post-brief', name: 'Сценарий публикации.txt', text: 'Berry Alloc · сценарий поста\n\n1. Покажите общий вид образца Chateau+.\n2. Снимите декор при дневном свете.\n3. Подпишите коллекцию и артикул с этикетки.\n4. Пригласите клиента посмотреть образец в вашем магазине.\n5. Приложите ссылку или скриншот опубликованного поста к отчёту.' },
];
function guideMeta(index) {
  const {id, name, text} = guideFiles[index];
  return { id, name, type: 'text/plain', size: new TextEncoder().encode(text).length };
}
const collectionSource = 'https://www.berryalloc.com/en/laminate/chateau-plus';
const documentSource = 'https://www.berryalloc.com/en/professional/document-centre-bochures';
export function initialTraining(now = new Date()) {
  const stamp = now.toISOString();
  const day = minskDay(now);
  return { brand: berry.id, replyHours: 24, results: [], lessons: [
    { id: 'assortment', title: 'Коллекция, декор и артикул', body: 'В каталоге Berry Alloc название Chateau+ обозначает коллекцию. Bloom Sand Natural — один из её декоров. На странице этого декора завод указывает два артикула: 62002712 и 62002713.\n\nКогда клиент показывает фотографию пола, сначала найдите коллекцию и декор, а затем сверьте нужный артикул с этикеткой образца. В запрос логисту внесите именно этот артикул и нужный метраж.', source: collectionSource, files: [], quiz: [
      { text: 'Что обозначает Chateau+?', options: ['Декор', 'Коллекцию', 'Номер партии'], correct: 1 },
      { text: 'Что точнее всего указывает нужную позицию в заказе?', options: ['Цвет на фото', 'Название магазина', 'Артикул с этикетки'], correct: 2 },
    ] },
    { id: 'documents', title: 'Как подобрать инструкцию к коллекции', body: 'В центре документов Berry Alloc выберите тип покрытия и коллекцию. Например, для Chateau+ откройте документы именно этой коллекции. Проверьте название на первой странице и назначение файла: монтаж, уход или технические данные.\n\nСохраните ссылку на выбранный документ вместе с артикулом. Если коллекцию установить не удалось, отправьте фото маркировки менеджеру до консультации клиента.', source: documentSource, files: [], quiz: [
      { text: 'Как выбрать инструкцию?', options: ['По коллекции и типу покрытия', 'По похожему цвету', 'По первой картинке в поиске'], correct: 0 },
      { text: 'Маркировка образца нечитаема. Что делать?', options: ['Отправить любой документ', 'Сверить позицию с менеджером', 'Выбрать самую новую коллекцию'], correct: 1 },
    ] },
    { id: 'customer', title: 'Как разобрать вопрос покупателя', body: 'Запишите, какую позицию выбрал покупатель и что именно он хочет уточнить. Для вопроса о различии декора соберите название коллекции, артикул, номер партии с упаковки и фотографии. Нужны общий вид и крупный план.\n\nПриложите эти данные к обращению и сформулируйте один конкретный вопрос менеджеру. Пример: «На двух упаковках разные номера партии. Можно ли подобрать нужный объём из одной?»', files: [], quiz: [
      { text: 'Где посмотреть номер партии?', options: ['В названии магазина', 'На этикетке упаковки', 'В названии цвета'], correct: 1 },
      { text: 'Что приложить к вопросу о разнице декора?', options: ['Только цену', 'Только общий план комнаты', 'Маркировку, общий вид и крупный план'], correct: 2 },
    ] },
  ], notices: [
    { id: 'label-notice', title: 'Что сфотографировать при обращении по декору', body: 'Чтобы менеджер мог сравнить партии, пришлите этикетку каждой упаковки, общий вид пола и крупный план участка. В сообщении укажите коллекцию, артикул и вопрос покупателя. Во вложении — памятка для торгового зала.', created: stamp, files: [guideMeta(0)], receipts: {} },
  ], tasks: [
    { id: 'studio-post', shop: 'p-101', title: 'Пост о Chateau+ в Instagram', body: 'Покажите образец в интерьере, подпишите декор и пригласите покупателей в ваш магазин. Сценарий — во вложении. Пришлите скриншот или ссылку на опубликованный пост.', start: day, end: shiftedDay(now, 7), bonus: 30, files: [guideMeta(1)], reports: [] },
    { id: 'web-collection', shop: 'p-102', title: 'Обновить страницу коллекции', body: 'Добавьте название коллекции и артикул рядом с фотографией декора на сайте магазина. В отчёте приложите ссылку или снимок обновлённой страницы.', start: day, end: shiftedDay(now, 10), bonus: 20, files: [], reports: [] },
  ], threads: [{
    id:'sample-label-question', title:'Какой артикул у образца Chateau+?', shop:'p-101', author:'alex', name:'Алексей Миронов', created:stamp, due:dueAt(now, 24), waiting:true,
    messages:[{id:'sample-label-question', text:'В карточке декора два артикула. Как сверить их с этикеткой нашего образца?', name:'Алексей Миронов', manager:false, at:stamp, files:[]}],
  }] };
}

export function taskStatus(task) {
  const last = task.reports.at(-1);
  return last?.decision || (last ? 'review' : 'open');
}
function noticeAudience(receipts, eligible) {
  const audience = new Map(eligible.map(person => [memberKey(person), person]));
  for (const [key, receipt] of Object.entries(receipts)) {
    if (!audience.has(key) && receipt.person) audience.set(key, receipt.person);
  }
  return Array.from(audience, ([key, person]) => ({ ...person, ...receipts[key] }));
}
export function trainingView(data, user, directory, day = minskDay()) {
  const people = eligibleStaff(directory);
  const manager = managesBerry(user);
  if (!data || (!manager && !isMember(user, people))) return null;
  const mine = memberKey(user);
  return {
    manager, replyHours: data.replyHours,
    recipients: manager ? people : [],
    shops: manager ? directory.shops.filter(hasBerry) : [],
    lessons: data.lessons.map(({ quiz, ...lesson }) => ({
      ...lesson, quiz: quiz.map(({ text, options }) => ({ text, options })),
      results: data.results.filter(row => row.lesson === lesson.id && (manager || row.member === mine)),
    })),
    notices: data.notices.map(({ receipts, ...notice }) => ({
      ...notice, mine: receipts[mine] || {},
      people: manager ? noticeAudience(receipts, people) : [],
    })),
    tasks: data.tasks.filter(task => manager || (task.shop === user.shop && task.start <= day)),
    threads: data.threads.filter(thread => manager || (thread.shop === user.shop && (user.role === 'director' || thread.author === user.id))),
  };
}

export function trainingAwards(data, user, shop, month) {
  if (!data || !shop || (!managesBerry(user) && (user.shop !== shop || !active(user)))) return [];
  return data.tasks.filter(task => task.shop === shop && taskStatus(task) === 'approved').flatMap(task => {
    const report = task.reports.at(-1);
    if (user.role === 'seller' && report.author !== user.id) return [];
    return minskDay(new Date(report.reviewed)).startsWith(month) ? [{ id: task.id, title: task.title, author: report.author, at: report.reviewed, points: task.bonus }] : [];
  }).sort((a,b) => b.at.localeCompare(a.at));
}

function checkedFiles(files = []) {
  need(Array.isArray(files) && files.every(file => typeof file.id === 'string' && typeof file.name === 'string' && Number.isFinite(file.size) && file.size >= 0), 'Не удалось прочитать вложение.');
  return files.map(({ id, name, size, type }) => ({ id, name, size, type }));
}

export function actOnTraining(data, user, directory, action, now = new Date()) {
  const people = eligibleStaff(directory);
  const manager = managesBerry(user);
  const member = isMember(user, people);
  need(member || manager, 'У профиля нет допуска к этому бренду.');
  const stamp = now.toISOString(), key = memberKey(user), day = minskDay(now);
  const requireManager = () => need(manager, 'Действие доступно менеджеру бренда.');
  const requireMember = () => need(member, 'Действие доступно сотруднику партнёра.');
  const find = (rows, id) => {
    const item = rows.find(row => row.id === id);
    need(item, 'Запись не найдена.');
    return item;
  };
  const id = clean(action.id, 'Не указан номер записи.', 180);
  if (['newLesson', 'newNotice', 'newTask'].includes(action.type)) {
    requireManager();
    const field = {newLesson:'lessons', newNotice:'notices', newTask:'tasks'}[action.type];
    if (data[field].some(row => row.id === id)) return false;
    const title = clean(action.title, 'Введите заголовок.', 180);
    const body = clean(action.body, 'Заполните описание.');
    const base = { id, title, body, created: stamp, files: checkedFiles(action.files) };
    if (action.type === 'newNotice') data.notices.unshift({ ...base, receipts: {} });
    if (action.type === 'newLesson') {
      need(Array.isArray(action.quiz) && action.quiz.length > 0, 'Добавьте вопрос к тесту.');
      const quiz = action.quiz.map(q => {
        need(Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length, 'Отметьте правильный ответ.');
        const options = q.options.map(opt => clean(opt, 'Заполните варианты ответа.', 350));
        need(new Set(options).size === options.length, 'Варианты ответа должны различаться.');
        return { text: clean(q.text, 'Введите вопрос.', 450), options, correct: q.correct };
      });
      data.lessons.push({ ...base, quiz });
    }
    if (action.type === 'newTask') {
      need(directory.shops.some(shop => shop.id === action.shop && hasBerry(shop)), 'У магазина нет допуска к бренду.');
      need(validDate(action.start) && validDate(action.end) && action.end >= action.start, 'Проверьте период задания.');
      need(Number.isSafeInteger(action.bonus) && action.bonus > 0, 'Введите количество бонусных баллов больше нуля.');
      data.tasks.unshift({ ...base, shop: action.shop, start: action.start, end: action.end, bonus: action.bonus, reports: [] });
    }
    return;
  }
  if (action.type === 'quiz') {
    requireMember();
    const lesson = find(data.lessons, id);
    need(Array.isArray(action.answers) && action.answers.length === lesson.quiz.length && lesson.quiz.every((q,i) => Number.isInteger(action.answers[i]) && action.answers[i] >= 0 && action.answers[i] < q.options.length), 'Ответьте на все вопросы.');
    const previous = data.results.find(row => row.member === key && row.lesson === id);
    if (previous?.passed || (previous && previous.attempt === action.attempt)) return previous;
    const attempt = clean(action.attempt, 'Откройте тест ещё раз.', 180);
    const wrong = lesson.quiz.flatMap((q,i) => q.correct === action.answers[i] ? [] : [i]);
    const result = { member: key, lesson: id, attempt, tries: (previous?.tries || 0) + 1, score: lesson.quiz.length - wrong.length, passed: !wrong.length, wrong, at: stamp };
    if (previous) Object.assign(previous, result); else data.results.push(result);
    return result;
  }
  if (action.type === 'open' || action.type === 'ack') {
    requireMember();
    const note = find(data.notices, id);
    const receipt = note.receipts[key] ??= { opened: stamp };
    receipt.person ??= { id: user.id, shop: user.shop, name: user.name };
    if (action.type === 'ack') receipt.acknowledged ||= stamp;
    return;
  }
  if (action.type === 'report' || action.type === 'review') {
    const task = find(data.tasks, id);
    if (action.type === 'report') {
      requireMember();
      need(task.shop === user.shop && task.start <= day, 'Задание недоступно.');
      const token = clean(action.token, 'Откройте отчёт ещё раз.', 180);
      if (task.reports.some(r => r.id === token && r.author === user.id)) return false;
      need(['open','returned'].includes(taskStatus(task)), 'Отчёт уже передан менеджеру.');
      const text = clean(action.text, 'Сократите текст отчёта.', 8000, false);
      const files = checkedFiles(action.files);
      need(text || files.length, 'Добавьте комментарий, ссылку или вложение.');
      task.reports.push({ id: token, author: user.id, name: user.name, text, files, sent: stamp });
    } else {
      requireManager();
      const report = task.reports.at(-1);
      need(report && report.id === action.report, 'Поступил новый отчёт. Откройте задание ещё раз.');
      need(['approved','returned'].includes(action.decision), 'Выберите решение.');
      if (report.decision === action.decision) return;
      need(!report.decision, 'Решение уже принято.');
      const comment = clean(action.text, 'Укажите, что нужно исправить.', 8000, action.decision === 'returned');
      Object.assign(report, { decision: action.decision, comment, reviewed: stamp });
    }
    return;
  }
  if (action.type === 'sla') {
    requireManager();
    need(Number.isSafeInteger(action.hours) && action.hours >= 1 && action.hours <= 168, 'Выберите от 1 до 168 часов.');
    data.replyHours = action.hours;
    return;
  }
  if (action.type === 'question') {
    requireMember();
    const existing = data.threads.find(t => t.id === id);
    if (existing) { need(existing.author === user.id && existing.shop === user.shop, 'Вопрос недоступен.'); return false; }
    const title = clean(action.title, 'Напишите тему вопроса.', 180);
    const text = clean(action.text, 'Напишите вопрос менеджеру.');
    data.threads.unshift({ id, title, shop: user.shop, author: user.id, name: user.name, created: stamp, due: dueAt(now, data.replyHours), waiting: true,
      messages: [{ id, text, name: user.name, manager: false, at: stamp, files: checkedFiles(action.files) }] });
    return;
  }
  need(action.type === 'message', 'Неизвестное действие.');
  const thread = find(data.threads, id);
  need(manager || (thread.shop === user.shop && (user.role === 'director' || thread.author === user.id)), 'Вопрос недоступен.');
  const token = clean(action.token, 'Откройте вопрос ещё раз.', 180);
  if (thread.messages.some(message => message.id === token)) return false;
  const text = clean(action.text, 'Напишите сообщение.');
  if (!manager && !thread.waiting) thread.due = dueAt(now, data.replyHours);
  thread.messages.push({ id: token, text, name: user.name, manager, at: stamp, files: checkedFiles(action.files) });
  thread.waiting = !manager;
}
