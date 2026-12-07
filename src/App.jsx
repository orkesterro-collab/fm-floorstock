import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ChartColumnIncreasing, LayoutDashboard, Layers, Package, Target, Users, BookOpen, Coins, ChevronRight, ChevronDown, CalendarDays, X, Plus, Search, Truck, Check, Info, FileText, MessageSquare, Archive, ArrowLeft } from 'lucide-react';
import { demo, demoId, demoDispatchWarehouses, updateDemoCatalogue, visible, apply, placeDraftOrder, period, monthLabel, money, totals, categories } from './model';
import StockScreen, { StockLegend } from './StockScreen';
import OrderDraft, { useOrderDraft } from './OrderDraft';
import { InquiryList, InquirySheet } from './InquiryPanel';
import InquiryExample from './InquiryExample';
import { useProtectionReview } from './ProtectionWarning';
import { activeProductProtections, checkProtectionQuantities } from './project-protections';
import ReadyOrders from './ReadyOrders';
import PickingPanel, { DispatchQueue } from './PickingPanel';
import { createPicking, decidePicking, dispatchView, readyStatus } from './picking';
import { demoWarehouseReport } from './warehouse-load';
import { isPendingInquiry, minskDay as today, unreadReplyCount, updateInquiry } from './inquiries';
import { attentionLabels, awaitsCancellation, dispatchFilter, isOpenOrder, orderFilterView, orderStages, overdueOrderDeadline, remainingPrepayment, sentStatus, shippedStatus, validDate } from './order-status';
import OrderFilters, { OrderLegend, OrderSymbol, useOrderScope } from './OrderFilters';
import OrderNotes, { OrderCommentField } from './OrderNotes';
import OrderContents, { OrderNeededDateField, OrderReferenceField } from './OrderContents';
import OrderCancellation, { CancellationBadge } from './OrderCancellation';
import { changeCancellation } from './order-cancellation';
import useOrderSheet from './useOrderSheet';
import PartnerConditions, { PartnerConditionsDetails } from './PartnerConditions';
import { orderItems, orderPrice, quoteDraft } from './order-items';
import { catalogueProduct, dayMonth } from './stock-view';
import { describeOrders, productDescription } from './product-description';
import { Chart } from './chart';
import { parseCsv } from './csv';

import { useCatalogue } from './catalogue';
import BrandTraining from './BrandTraining';
import ManagerSales from './ManagerSales';
import { berry, trainingAwards } from './brand-training';
import { useTrainingData } from './training-store';

const STORAGE_KEY = 'floorstock-fm-mobile-demo-v1';
const ROLES = { admin: 'Флорсток', director: 'Директор магазина', seller: 'Продавец', logist: 'Логист', brandManager: 'Менеджер Berry Alloc' };
const CONDITIONS_PAGE = 'Условия партнёра';
const INQUIRY_EXAMPLE = 'Примеры запросов';
const PAGES = {
  'Обзор': ['Обзор', LayoutDashboard], 'Остатки': ['Остатки покрытий', Layers], 'Заказы': ['Заказы', Package],
  'Планы продаж': ['План продаж', Target], 'Команда': ['Команда магазина', Users], 'Баллы': ['Баллы за продажи', Coins],
  'Обучение': ['Обучение', BookOpen], 'Статистика': ['Статистика', ChartColumnIncreasing],
  'Запросы': ['Мои запросы', MessageSquare], [CONDITIONS_PAGE]: [CONDITIONS_PAGE, FileText],
};
const PRIMARY_PAGES = ['Остатки', 'Запросы', 'Заказы', 'Обучение'];
const MANAGER_HASH = '#training/manager';
const MANAGER_STATS_HASH = '#manager/stats';
const isManagerHash = hash => hash === MANAGER_HASH || hash === MANAGER_STATS_HASH;
const ARCHIVE_HASH = '#orders/shipped';
const READY_HASH = '#orders/ready';
const DISPATCH_HASH = '#orders/dispatch';
const requestPages = {
  '#requests': 'Запросы', '#requests/protection': 'Запросы',
  '#logist': 'Запросы', '#logist/protection': 'Запросы',
  '#requests/example': INQUIRY_EXAMPLE, '#requests/example/protection': INQUIRY_EXAMPLE,
  '#logist/example': INQUIRY_EXAMPLE, '#logist/example/protection': INQUIRY_EXAMPLE,
};
const requestTopicForHash = hash => hash.endsWith('/protection') ? 'protection' : 'logistics';
const HASH_PAGES = { '#stock': 'Остатки', '#orders': 'Заказы', [ARCHIVE_HASH]: 'Заказы', [READY_HASH]: 'Заказы', [DISPATCH_HASH]: 'Заказы', ...requestPages, '#training': 'Обучение', [MANAGER_HASH]: 'Обучение', [MANAGER_STATS_HASH]: 'Статистика', '#conditions': CONDITIONS_PAGE };
const isLogistHash = hash => hash.startsWith('#logist') && Object.hasOwn(requestPages, hash);
const stageHash = { [readyStatus]: READY_HASH, [shippedStatus]: ARCHIVE_HASH, [dispatchFilter]: DISPATCH_HASH };
const orderHash = stage => stageHash[stage] || '#orders';
const hashStage = hash => Object.keys(stageHash).find(stage => stageHash[stage] === hash) || '';
const LOCAL_NOTE = 'Демонстрация: изменения сохраняются только в этом браузере.';
const PROFILE_KEY = 'floorstock-fm-demo-person-v1';
const dateLabel = value => value ? `${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}` : '—';
const cardDate = (value, day) => value.slice(0, 4) === day.slice(0, 4) ? dayMonth(value) : dateLabel(value);
const initials = name => name.split(' ').slice(0, 2).map(part => part[0]).join('');
const countLabel = (count, forms) => forms[count % 100 >= 11 && count % 100 <= 14 ? 2 : count % 10 === 1 ? 0 : count % 10 >= 2 && count % 10 <= 4 ? 1 : 2];
const validState = value => value && ['shops', 'people', 'stock', 'orders', 'posts'].every(key => Array.isArray(value[key])) && value.plans && value.feeds && value.people.some(person => person.role === 'director' && person.shop === 'p-101') && value.people.some(person => person.role === 'seller' && person.shop === 'p-101');
function readState(fallback, saveHistory = false) {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const previousVersion = stored?.demoOrderHistoryVersion;
    const previousSalesVersion = stored?.brandSales?.version;
    const needsProtectionRegister = !stored || !Object.hasOwn(stored, 'tradeProtections');
    const state = validState(stored) ? updateDemoCatalogue(stored) : fallback;
    if (saveHistory && state.demoOrderHistoryVersion && (state.demoOrderHistoryVersion !== previousVersion || state.brandSales?.version !== previousSalesVersion || needsProtectionRegister)) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* Available for this visit. */ }
    }
    return state;
  } catch { return fallback; }
}
function initialProfile() {
  if (isManagerHash(window.location.hash)) return { role: 'brandManager' };
  if (isLogistHash(window.location.hash)) return { role: 'logist' };
  try {
    const saved = JSON.parse(sessionStorage.getItem(PROFILE_KEY));
    if (saved?.id && saved.shop) return { id: saved.id, shop: saved.shop };
  } catch { /* Use the initial demo profile. */ }
  return {};
}
function Field({ label, children, hint }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
function Select({ children, ...props }) { return <span className="select-wrap"><select {...props}>{children}</select><ChevronDown size={18} aria-hidden="true" /></span>; }
function Empty({ icon: Icon = Package, title, text }) { return <div className="empty-state"><Icon size={30} strokeWidth={1.5} aria-hidden="true" /><h3>{title}</h3>{text && <p>{text}</p>}</div>; }
function SectionTitle({ title, children }) { return <div className="section-heading"><h2>{title}</h2>{children}</div>; }

function AlertBadges({ labels }) {
  if (!labels.length) return null;
  return <span className="order-alerts">{labels.map(label => <span className="status order-alert" key={label}><OrderSymbol status={label} size={14} />{label}</span>)}</span>;
}

function OrderDate({ value, day, deadlineFor, short = false, fallback = '—' }) {
  if (!validDate(value)) return fallback;
  const late = deadlineFor && overdueOrderDeadline(deadlineFor, value, day);
  return <time dateTime={value} className={late ? 'order-date-overdue' : undefined} title={dateLabel(value)}>
    {late && <span className="visually-hidden">Срок прошёл. </span>}
    {short ? cardDate(value, day) : dateLabel(value)}
  </time>;
}

function OrderDeadline({ label, value, day, order, fallback }) {
  return <div><dt>{label}</dt><dd>
    <OrderDate value={value} day={day} deadlineFor={order} short fallback={fallback ||
      <span className="deadline-empty"><span aria-hidden="true">—</span><span className="visually-hidden">Не указан</span></span>} />
  </dd></div>;
}

function OrderDetails({ order, booking, day, user, company, sellerName, busy, onCancellation }) {
  const admin = user.role === 'admin';
  const stage = booking ? dispatchFilter : order.status;
  const editable = admin && orderStages.includes(order.status) && !awaitsCancellation(order);
  const remaining = remainingPrepayment(order);
  const perItemTerms = order.prepayment == null && order.items?.some(line => line.prepayment != null);
  const prepaymentExpected = order.prepayment > 0 || (perItemTerms && order.items.some(line => line.prepayment > 0));
  const info = [
    ['Магазин', company], ['Продавец', sellerName], ['Склад отгрузки', order.warehouse || 'Уточняется'],
    ['Дата заказа', <OrderDate value={order.date} />],
    ['Клиенту к', <OrderDate value={order.neededOn} day={day} deadlineFor={order} fallback={order.earliestDelivery ? 'Ближайшая дата' : '—'} />],
    ['Вывезти до', <OrderDate value={order.shipBy} day={day} deadlineFor={order} />],
  ];
  if (booking) info.push([booking.status === 'accepted' ? 'Подтверждённый вывоз' : 'Запрошен вывоз',
    <OrderDate value={booking.date} day={day} deadlineFor={order} />]);
  if (order.status === shippedStatus && order.saleDate) info.push(['Дата отгрузки', <OrderDate value={order.saleDate} />]);
  if (order.inquiryId) info.push(['Основание', 'Запрос № ' + order.inquiryNumber],
    ['Согласованная поставка', <OrderDate value={order.deliveryOn} day={day} deadlineFor={order} />]);
  const items = orderItems(order);
  if (admin && items.every(line => Number.isFinite(line.unitCost))) {
    const totalCost = items.reduce((sum, line) => sum + Math.round(line.qty * Math.round(line.unitCost * 100)), 0) / 100;
    info.push(['Себестоимость заказа', money(totalCost) + ' BYN']);
  }
  if (order.prepayment != null) info.push(['Предоплата', money(order.prepayment) + '%']);
  else if (perItemTerms) info.push(['Предоплата', 'По условиям позиций']);
  if (prepaymentExpected || order.paidAmount > 0) info.push(['Внесено', money(order.paidAmount ?? 0) + ' BYN']);
  if (prepaymentExpected && remaining != null && isOpenOrder(order)) info.push(['К предоплате', money(remaining) + ' BYN']);
  return <>
    <dl className="order-facts" aria-label="Сведения о заказе">{info.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="order-detail-status">
      <span className="status order-stage"><OrderSymbol status={stage} />{stage}</span><AlertBadges labels={attentionLabels(order, day, booking)} />
      {order.status === sentStatus && <small className="secondary-text">Ждёт подтверждения</small>}
      {order.status === 'Принят' && <small className="secondary-text">Условия подтверждены</small>}
    </div>
    <OrderContents order={order} detailed showCosts={admin} />
    <div className="order-detail-total"><span>Итого по заказу</span><strong>{order.amount == null ? 'Уточняется' : money(order.amount) + ' BYN'}</strong></div>
    <OrderNotes notes={order.notes} />
    <OrderCancellation order={order} booking={booking} user={user} busy={busy} onAction={onCancellation} />
    {editable && <details className="order-disclosure"><summary>Изменить заказ</summary><div className="order-edit-fields">
      <Field label="Статус заказа"><Select name="status" defaultValue={order.status}>{orderStages.map(stage => <option key={stage}>{stage}</option>)}</Select></Field>
      <Field label="Склад отгрузки"><Select name="warehouse" defaultValue={order.warehouse || ''}>
        <option value="">Уточняется</option>
        {[...new Set([...demoDispatchWarehouses, order.warehouse].filter(Boolean))].map(name => <option key={name}>{name}</option>)}
      </Select></Field>
      {order.amount == null && <Field label="Сумма заказа, BYN"><input type="number" min="0" max="1000000000" step="0.01" name="amount" inputMode="decimal" /></Field>}
      <div className="order-terms-fields">
        <Field label="Предоплата, %"><input name="prepayment" type="number" inputMode="decimal" min="0" max="100" step="0.01" defaultValue={order.prepayment ?? ''} placeholder={perItemTerms ? 'По позициям' : 'Не указана'} /></Field>
        <Field label="Внесено, BYN"><input name="paidAmount" type="number" inputMode="decimal" min="0" max="1000000000" step="0.01" defaultValue={order.paidAmount ?? ''} placeholder="0" /></Field>
      </div>
      <Field label="Вывезти со склада до"><input type="date" name="shipBy" defaultValue={order.shipBy || ''} /></Field>
      <p className="form-note">{LOCAL_NOTE}</p>
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить в демо'}</button>
    </div></details>}
  </>;
}

function setPageHash(hash) {
  const url = new URL(window.location.href);
  url.hash = hash;
  window.history.replaceState(null, '', url);
}

export default function App() {
  const [sample, setSample] = useState(() => readState(demo()));
  const [profile, setProfile] = useState(initialProfile);
  const [shop, setShop] = useState('p-101');
  const [page, setPage] = useState(() => HASH_PAGES[window.location.hash] || 'Обзор');
  const [requestTopic, setRequestTopic] = useState(() => requestTopicForHash(window.location.hash));
  const [draftPanel, setDraftPanel] = useState(null);
  const [inquiryPanel, setInquiryPanel] = useState(null);
  const [pickingPanel, setPickingPanel] = useState(null);
  const [month, setMonth] = useState(period());
  const [query, setQuery] = useState('');
  const [archiveQuery, setArchiveQuery] = useState('');
  const [filter, setFilter] = useState(() => hashStage(window.location.hash));
  const [materialKind, setMaterialKind] = useState('Обучение');
  const [orderDay, setOrderDay] = useState(today);
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  const titleRef = useRef(null);
  const archiveOrigin = useRef('');
  useEffect(() => {
    const initialize = () => setSample(readState(sample, true));
    if (navigator.locks) navigator.locks.request(STORAGE_KEY, initialize).catch(() => {});
    else initialize();
  }, []);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 4500); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => { const sync = event => { if (event.key === STORAGE_KEY) setSample(readState(demo())); }; window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync); }, []);
  useEffect(() => {
    let timer;
    function refreshDay() {
      window.clearTimeout(timer);
      const now = new Date();
      setOrderDay(today(now));
      timer = window.setTimeout(refreshDay, 60_000 - now.getTime() % 60_000);
    }
    refreshDay();
    document.addEventListener('visibilitychange', refreshDay);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', refreshDay); };
  }, []);
  useEffect(() => {
    const element = dialog.current; if (!element) return;
    if (modal) { if (!element.open) element.showModal(); document.body.classList.add('sheet-open'); }
    else { if (element.open) element.close(); document.body.classList.remove('sheet-open'); }
    return () => document.body.classList.remove('sheet-open');
  }, [modal]);
  function finishClose() { setModal(null); setError(''); }
  const orderOpen = modal === 'Заказ';
  const dismissOrder = useOrderSheet(dialog, orderOpen, busy, finishClose);
  const logist = profile.role === 'logist', admin = profile.role === 'admin';
  const brandManager = profile.role === 'brandManager';
  const user = brandManager ? { id: berry.manager, role: 'brandManager', name: ROLES.brandManager, shop: '' } : admin || logist ? { id: logist ? 'logist' : 'fs', name: ROLES[profile.role], role: profile.role, shop: '' }
    : sample.people.find(person => person.id === profile.id && person.shop === profile.shop && !person.pending)
      || sample.people.find(person => person.role === 'director' && person.shop === 'p-101');
  const role = user.role, seller = role === 'seller', partner = seller || role === 'director';
  const [minePreference, setMinePreference] = useOrderScope(user);
  const onlyMine = partner && minePreference;
  const catalogue = useCatalogue();
  const state = visible(sample, user);
  state.stock = state.stock.map(row => catalogueProduct(row, catalogue.rows.get(row.sku)));
  const shopId = admin ? state.shops.find(item => item.id === shop)?.id || state.shops[0]?.id || '' : user.shop;
  const cart = useOrderDraft(user.id, shopId);
  const { review, warning } = useProtectionReview(JSON.stringify([user.id, shopId, page, modal, Boolean(draftPanel), inquiryPanel?.id || inquiryPanel?.row?.id]));
  const { draft } = cart;
  const draftCount = new Set(draft.map(line => line.displaySku || line.sku)).size;
  const activeShop = state.shops.find(item => item.id === shopId);
  const company = activeShop?.name || 'Магазин';
  const headerPartner = brandManager ? berry.name : logist ? 'Все партнёры' : company;
  useEffect(() => {
    document.title = `${headerPartner} · Кабинет партнёра`;
  }, [headerPartner]);
  const companyOrders = describeOrders(state.orders.filter(order => order.shop === shopId), state.stock).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const myOrders = companyOrders.filter(order => order.seller === user.id);
  const pickingRequests = state.pickingRequests.filter(request => request.shop === shopId);
  const ownOrderIds = new Set(myOrders.map(order => order.id));
  const listPicking = onlyMine ? pickingRequests.filter(request =>
    request.author === user.id || request.orderIds.some(id => ownOrderIds.has(id))) : pickingRequests;
  const listOrders = onlyMine ? myOrders : companyOrders;
  const orders = seller ? myOrders : companyOrders;
  const people = state.people.filter(person => person.shop === shopId);
  const reportMonth = page === 'Обзор' ? orderDay.slice(0, 7) : month;
  const { sales, sold } = totals(orders, reportMonth);
  const training = useTrainingData(page === 'Обучение' || page === 'Баллы');
  const awards = page === 'Баллы' ? trainingAwards(training.data, user, shopId, month) : [];
  const points = totals(orders.filter(order => order.seller), month).points + awards.reduce((sum, award) => sum + award.points, 0);
  const target = state.plans[`${shopId}/${reportMonth}`] || 0;
  const percentage = target ? Math.round(sales / target * 100) : 0;
  const pendingOrders = listOrders.filter(isOpenOrder);
  const personName = id => sample.people.find(person => person.id === id && person.shop === shopId)?.name || 'Без привязки';
  const inArchive = filter === shippedStatus;
  const searchText = inArchive ? archiveQuery : query;
  const setSearchText = inArchive ? setArchiveQuery : setQuery;
  const dispatch = dispatchView(companyOrders, pickingRequests, shopId, query, onlyMine ? user.id : '');
  const list = orderFilterView(listOrders, query, filter, orderDay, archiveQuery, dispatch.byOrder);
  const accountPages = seller ? ['Баллы'] : ['Планы продаж', 'Команда', 'Баллы'];
  const navigation = brandManager ? ['Статистика','Обучение'] : logist ? ['Запросы'] : PRIMARY_PAGES;
  const materials = page === 'Обучение' ? state.posts.filter(post => !materialKind || post.kind === materialKind) : [];
  const inquiries = state.inquiries.filter(row => !admin || row.shop === shopId);
  const inquiryBadgeCount = partner
    ? inquiries.reduce((count, row) => count + unreadReplyCount(row, user), 0)
    : inquiries.filter(isPendingInquiry).length;
  const ordersPage = page === 'Заказы';
  useEffect(() => {
    if (ordersPage && filter !== list.active) setFilter(list.active);
  }, [ordersPage, filter, list.active]);
  const examplePage = page === INQUIRY_EXAMPLE;
  const requestBase = (logist ? '#logist' : '#requests') + (examplePage ? '/example' : '');
  const fullHeading = page !== 'Обзор' && page !== 'Остатки' && !ordersPage && page !== 'Запросы' && !examplePage;
  const activeInquiry = inquiryPanel?.row || inquiryPanel?.item;
  const inquiryProduct = activeInquiry && state.stock.find(item => item.sku === activeInquiry.sku && item.source === activeInquiry.source);

  function focusPageTitle() {
    window.scrollTo({ top: 0, behavior: 'instant' });
    requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }
  function go(nextPage, { nextRole = role, orderStage = '', topic = requestTopic } = {}) {
    setPickingPanel(null);
    archiveOrigin.current = '';
    const topicSuffix = topic === 'protection' ? '/protection' : '';
    setRequestTopic(topic);
    const requestsHash = nextRole === 'logist' ? 'logist' : 'requests';
    const hashes = { 'Статистика': MANAGER_STATS_HASH.slice(1), 'Остатки': 'stock', 'Заказы': orderHash(orderStage), 'Запросы': requestsHash + topicSuffix, [INQUIRY_EXAMPLE]: requestsHash + '/example' + topicSuffix, 'Обучение': nextRole === 'brandManager' ? MANAGER_HASH.slice(1) : 'training', [CONDITIONS_PAGE]: 'conditions' };
    setPageHash(hashes[nextPage] || '');
    setPage(nextPage); setQuery(''); setArchiveQuery(''); setFilter(orderStage);
    if (nextPage === 'Обучение') setMaterialKind('Обучение');
    focusPageTitle();
  }
  function selectOrderFilter(stage) {
    setFilter(stage);
    setPageHash(orderHash(stage));
  }
  function changeShop(id) {
    setPickingPanel(null);
    setDraftPanel(null);
    setShop(id);
    if (ordersPage) go('Заказы');
  }
  const followBookmark = useEffectEvent(() => {
    const hash = window.location.hash;
    if (hash && !Object.hasOwn(HASH_PAGES, hash)) return;
    if (isLogistHash(hash) !== logist || isManagerHash(hash) !== brandManager) {
      window.location.reload();
      return;
    }
    setModal(null); setDraftPanel(null); setInquiryPanel(null);
    setPickingPanel(null);
    if (ordersPage && hash === ARCHIVE_HASH) {
      archiveOrigin.current = list.active;
      setFilter(shippedStatus);
      focusPageTitle();
    } else if (ordersPage && inArchive && hash === orderHash(archiveOrigin.current)) {
      setFilter(archiveOrigin.current);
      focusPageTitle();
    } else if (hash === ARCHIVE_HASH) go('Заказы', { orderStage: shippedStatus });
    else if (hashStage(hash)) go('Заказы', { orderStage: hashStage(hash) });
    else if (Object.hasOwn(requestPages, hash)) {
      const topic = requestTopicForHash(hash);
      if (page === requestPages[hash]) setRequestTopic(topic);
      else go(requestPages[hash], { topic });
    }
    else go(HASH_PAGES[hash] || 'Обзор');
  });
  useEffect(() => {
    const follow = () => followBookmark();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  function openModal(name, item) { setError(''); if (item) setSelected(item); setModal(name); }
  function closeModal() {
    if (busy) return;
    if (orderOpen) dismissOrder();
    else finishClose();
  }
  function persist(next) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { throw new Error('Браузер не смог сохранить изменения. Проверьте доступное место и настройки хранения.'); } setSample(next); }
  function mutate(edit) {
    const write = () => { const fresh = structuredClone(readState(sample)); const result = edit(fresh); persist(fresh); return result; };
    return navigator.locks ? navigator.locks.request(STORAGE_KEY, write) : write();
  }
  function openPicking(panel) {
    setPickingPanel(panel.view === 'create' ? { ...panel, id: demoId() } : panel);
  }
  async function submitPicking(values) {
    const { id, warehouse, orderIds } = pickingPanel;
    const request = await mutate(fresh => createPicking(fresh, user, { ...values, id, warehouse, orderIds, shop: shopId }));
    setPickingPanel({ view: 'detail', id: request.id });
  }
  async function reviewPicking(values) {
    await mutate(fresh => decidePicking(fresh, user, { ...values, shop: shopId }));
  }
  async function cancelOrder(order, action) {
    setBusy(true); setError('');
    try {
      await mutate(fresh => changeCancellation(fresh, user, {shop: order.shop, id: order.id, revision: order.revision, action}));
      setNotice(action === 'request' ? 'Запрос на отмену передан оператору' : action === 'decline' ? 'Заказ остался в работе' : 'Заказ ' + order.id + ' отменён');
    } catch (failure) { setError(failure.message || 'Не удалось сохранить отмену.'); }
    finally { setBusy(false); }
  }
  function saveDraftRow(row, original) {
    return review(accepted => cart.save(row, original, (rows, prior) =>
      checkProtectionQuantities(readState(sample).tradeProtections, rows, today(), [...prior, ...accepted])));
  }
  async function submitDraft(details) {
    const prices = quoteDraft(draft, state.stock).lines.map(line => line.price);
    const order = await review(accepted => cart.checkout(details, current => mutate(fresh =>
      placeDraftOrder(fresh, user, shopId, { ...current, prices, protectionReviews: [...current.protectionReviews, ...accepted] }, catalogue.rows))));
    if (!order) return;
    setDraftPanel(null);
    go('Заказы');
    setNotice('Заказ ' + order.id + ' выслан');
  }
  async function submitInquiry(values) {
    const { mode, id, item, row } = inquiryPanel;
    const target = item || row;
    const action = { ...values, type: mode, id: id || row.id, sku: target.sku, source: target.source, shop: shopId, revision: row?.revision };
    const result = await review(accepted => mutate(fresh => {
      const saved = updateInquiry(fresh, user, { ...action, protectionReviews: accepted }, catalogue.rows.get(target.sku));
      return { saved, linkedOrder: mode === 'convert' && fresh.orders.find(order => order.shop === saved.shop && order.id === saved.orderId) };
    }));
    if (!result) return;
    const { saved, linkedOrder } = result;
    setInquiryPanel(null);
    if (mode === 'convert') {
      go('Заказы'); setNotice('Оформлен заказ ' + saved.orderId);
      if (onlyMine && linkedOrder && linkedOrder.seller !== user.id) openModal('Заказ', linkedOrder);
    }
    else if (mode === 'ask' || mode === 'protection') {
      const title = mode === 'protection' ? 'Запрос на защиту' : 'Запрос логисту';
      setNotice({ message: title + ' № ' + saved.number + ' отправлен', page: 'Запросы', topic: saved.topic, label: 'Открыть' });
    }
    else setNotice('Ответ сохранён');
  }
  async function readReply(row, replyIndex) {
    try { await mutate(fresh => updateInquiry(fresh, user, {type: 'read', id: row.id, replyIndex})); }
    catch (failure) { setNotice(failure.message || 'Не удалось отметить ответ прочитанным.'); }
  }
  async function acknowledgeProtection(row) {
    try {
      await mutate(fresh => updateInquiry(fresh, user, { type: 'acknowledge', id: row.id, revision: row.revision }));
      setNotice('Получение запроса на защиту подтверждено');
    } catch (failure) { setNotice(failure.message || 'Не удалось подтвердить получение.'); }
  }
  async function submit(event) {
    event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); setBusy(true); setError('');
    try {
      const fresh = structuredClone(readState(sample)); let action;
      if (modal === 'План на месяц') action = { type: 'plan', shop: shopId, month: values.month, amount: Number(values.amount) };
      if (modal === 'Приглашение') action = { type: 'invite', shop: shopId, ...values };
      if (modal === 'Новый магазин') action = { type: 'shop', ...values };
      if (modal === 'Публикация') action = { type: 'publish', ...values };
      if (modal === 'Импорт остатков') { if (values.file.size > 1_600_000) throw new Error('Выберите CSV размером не больше 1,6 МБ.'); action = { type: 'stock', source: `Поставщик · ${values.source.trim()}`, rows: parseCsv(await values.file.text()) }; }
      if (modal === 'Новый заказ') {
        const product = fresh.stock.map(item => catalogueProduct(item, catalogue.rows.get(item.sku)))
          .find(item => item.sku === values.sku && orderPrice(item) != null);
        if (!product) throw new Error('У выбранного покрытия нет цены.');
        if (fresh.orders.some(order => order.shop === shopId && order.id === values.id.trim())) throw new Error('Такой номер заказа уже используется.');
        const qty = Number(values.qty);
        action = { type: 'order', order: { id: values.id, reference: values.reference, orderComment: values.orderComment, neededOn: values.neededOn, shop: shopId, seller: values.seller, sku: product.sku, name: product.name, shortName: product.shortName, ...productDescription(product), source: product.source, supplyType: product.supplyType, brandId: product.brandId, utFolderId: product.utFolderId, unit: product.unit || 'м²', qty, amount: Math.round(qty * Math.round(orderPrice(product) * 100)) / 100, prepayment: product.prepayment ?? null, paidAmount: 0, status: sentStatus, revision: 1, date: today(), saleDate: '' } };
      }
      if (modal === 'Заказ') {
        const current = fresh.orders.find(order => order.shop === shopId && order.id === selected.id);
        if (!current || current.revision !== liveOrder?.revision) throw new Error('Заказ изменился. Закройте карточку и откройте его снова.');
        action = { type: 'order', order: { ...current, amount: current.amount ?? (values.amount ? Number(values.amount) : null),
          prepayment: values.prepayment === '' ? null : Number(values.prepayment), paidAmount: Number(values.paidAmount),
          warehouse: values.warehouse, shipBy: values.shipBy, status: values.status, saleDate: values.status === 'Отгружен' ? current.saleDate || today() : '', revision: current.revision + 1 } };
      }
      if (!action) throw new Error('Не удалось определить действие. Откройте форму снова.');
      const saved = await review(accepted => mutate(latest => {
        if (modal === 'Заказ' && latest.orders.find(row => row.shop === shopId && row.id === selected.id)?.revision !== liveOrder.revision) throw new Error('Заказ изменился. Откройте его ещё раз.');
        if (modal === 'Новый заказ') {
          if (latest.orders.some(row => row.shop === shopId && row.id === action.order.id)) throw new Error('Такой номер заказа уже используется.');
          checkProtectionQuantities(latest.tradeProtections, [action.order], today(), accepted);
        }
        apply(latest, user, action);
        return true;
      }));
      if (!saved) return;
      if (modal === 'Публикация') setMaterialKind(values.kind);
      setModal(null); setNotice(modal === 'Приглашение' ? 'Приглашение добавлено в демо. Письмо не отправлено.' : 'Сохранено в демо-кабинете');
    } catch (failure) { setError(failure.message || 'Не удалось сохранить изменения.'); } finally { setBusy(false); }
  }
  function changeProfile(account) {
    const nextRole = account.role;
    if (nextRole === 'seller' || nextRole === 'director') {
      try { sessionStorage.setItem(PROFILE_KEY, JSON.stringify({id: account.id, shop: account.shop})); } catch { /* Keep this profile in memory. */ }
    }
    setDraftPanel(null); setInquiryPanel(null); setProfile({role: nextRole, id: account.id, shop: account.shop});
    setShop(account.shop || shopId || 'p-101'); setSelected(null); setModal(null); setNotice('');
    go(nextRole === 'brandManager' ? 'Статистика' : nextRole === 'logist' ? 'Запросы' : 'Обзор', { nextRole, topic: 'logistics' });
  }
  function orderCards(rows, getPickingControls) {
    if (!rows.length) {
      if (inArchive) {
        if (archiveQuery.trim()) return <Empty icon={Search} title="В архиве ничего не найдено" text="Проверьте номер заказа, пометку или название товара." />;
        return <Empty icon={Truck} title={(onlyMine ? 'Ваших отгрузок' : 'Отгрузок') + ' за ' + list.archiveYear + ' год пока нет'}
          text={onlyMine ? 'Снимите галочку «Только мои», чтобы посмотреть отгрузки компании.' : undefined} />;
      }
      if (query || list.active) return <Empty title="Заказы не найдены" text="Попробуйте другое название или статус." />;
      if (onlyMine) return <Empty title="У вас пока нет текущих заказов" text="Снимите галочку «Только мои», чтобы увидеть заказы компании." />;
      return <Empty title="Текущих заказов пока нет" />;
    }
    return <div className="order-list">{rows.map(order => {
      const booking = dispatch.byOrder.get(order.id);
      const stage = booking ? dispatchFilter : order.status;
      const labels = attentionLabels(order, orderDay, booking);
      const owner = onlyMine ? '' : personName(order.seller);
      const date = inArchive ? order.saleDate : order.date;
      return <article className="order-card" key={`${order.shop}/${order.id}`}>
        <div className="order-card-top">{getPickingControls?.(order)}<button type="button" className="order-card-open" onClick={() => openModal('Заказ', order)}
          aria-label={['Заказ ' + order.id, order.reference, stage, awaitsCancellation(order) && 'Отмена на согласовании', ...labels, owner].filter(Boolean).join(', ')}>
          <strong>{order.id}</strong>{order.reference && <span className="order-reference"> · {order.reference}</span>}
        </button></div>
        <dl className="order-deadlines">
          <OrderDeadline label="Клиенту к" value={order.neededOn} day={orderDay} order={order} fallback={order.earliestDelivery && 'Ближайшая дата'} />
          <OrderDeadline label="Вывезти до" value={order.shipBy} day={orderDay} order={order} />
          {booking && <OrderDeadline label={booking.status === 'accepted' ? 'Вывоз на' : 'Запрошен вывоз'} value={booking.date}
            day={orderDay} order={order} />}
        </dl>
        <OrderContents order={order} />
        <div className="order-meta">
          <span>{order.warehouse ? 'Склад ' + order.warehouse : 'Склад уточняется'}</span>
          {owner && <span>{owner}</span>}
          {validDate(date) && <time dateTime={date} title={(inArchive ? 'Дата отгрузки ' : 'Дата заказа ') + dateLabel(date)}>
            {inArchive ? 'Отгружен ' : 'от '}{cardDate(date, orderDay)}</time>}
        </div>
        <span className="order-card-bottom"><span className="status order-stage"><OrderSymbol status={stage} />{stage}</span><strong className="amount">{order.amount == null ? 'Цена уточняется' : <>{money(order.amount)} <span>BYN</span></>}</strong></span>
        <AlertBadges labels={labels} />
        <CancellationBadge order={order} />
      </article>;
    })}</div>;
  }
  const monthControl = <label className="month-control"><CalendarDays size={18} aria-hidden="true" /><span>{monthLabel(month)}</span><ChevronDown size={16} aria-hidden="true" /><input type="month" aria-label="Отчётный месяц" value={month} onChange={event => event.target.value && setMonth(event.target.value)} onClick={event => { try { event.currentTarget.showPicker(); } catch {} }} /></label>;
  const productOptions = state.stock.filter((item, index, all) => orderPrice(item) != null && all.findIndex(candidate => candidate.sku === item.sku && orderPrice(candidate) != null) === index);
  const profiles = modal === 'Профиль' ? [
    {id:'fs', role:'admin', name:'Флорсток', detail:'Все магазины и управление'},
    {id:berry.manager, role:'brandManager', name:ROLES.brandManager, detail:'Продажи, обучение и вопросы партнёров'},
    {id:'logist', role:'logist', name:'Логист', detail:'Входящие запросы и ответы партнёрам'},
    ...sample.people.filter(person => (brandManager || person.shop === (shopId || shop || 'p-101')) && !person.pending),
  ] : [];
  const liveOrder = selected && companyOrders.find(order => order.id === selected.id && order.shop === selected.shop);
  const conditionOpen = modal === 'Условие партнёра';
  const modalTitle = conditionOpen ? selected.title : modal === 'Заказ' ? selected.id : modal;
  return <div className="app-frame">
    <header className="app-header">
      <button className="brand" onClick={() => go(brandManager ? 'Статистика' : logist ? 'Запросы' : 'Обзор')}
        aria-label={`${headerPartner} — ${brandManager ? 'Статистика' : logist ? 'Входящие запросы' : 'Обзор'}`} aria-current={page === (brandManager ? 'Статистика' : 'Обзор') ? 'page' : undefined}>
        {headerPartner}
      </button>
      <nav className={brandManager ? 'bottom-nav sales-manager-nav' : logist ? 'bottom-nav logistics-nav' : 'bottom-nav'} aria-label="Основная навигация">
        {!brandManager && !logist && <button className="desktop-nav-home" onClick={() => go('Обзор')}
          aria-current={page === 'Обзор' ? 'page' : undefined}><LayoutDashboard size={20} aria-hidden="true" /><span>Обзор</span></button>}
        {navigation.map(name => {
          const Icon = PAGES[name][1];
          const requests = name === 'Запросы';
          const active = page === name || (examplePage && requests);
          const count = requests ? inquiryBadgeCount : name === 'Заказы' ? pendingOrders.length : 0;
          const countLabel = requests ? (partner ? 'непрочитанных ответов' : 'ждут ответа') : 'в работе';
          return <button key={name} className={requests || name === 'Заказы' ? 'nav-counted' : undefined}
            onClick={() => go(name)} aria-current={active ? 'page' : undefined}
            aria-label={count ? `${name}, ${countLabel} ${count}` : undefined}>
            <span className="nav-icon" aria-hidden="true"><Icon size={22} strokeWidth={active ? 2.2 : 1.7} />
              {count > 0 && <span className={requests && partner ? 'nav-count unread-count' : 'nav-count'}>{count > 99 ? '99+' : count}</span>}
            </span><span>{name}</span>
          </button>;
        })}
      </nav>
      {(page === 'Остатки' || ordersPage) && <button className="stock-info" aria-label={ordersPage ? 'Условные обозначения заказов' : 'Условные обозначения'} aria-haspopup="dialog"
        onClick={() => openModal('Условные обозначения')}><Info size={21} aria-hidden="true" /></button>}
      {(brandManager || logist) ? <button className="inline-link" onClick={() => openModal('Профиль')}>{brandManager ? 'Профиль менеджера' : 'Логист'}</button> : <button className="header-draft" onClick={() => setDraftPanel({review: true})} aria-label={`Мой заказ, позиций: ${draftCount}`}>
        <Truck size={26} strokeWidth={1.6} aria-hidden="true" />
        <span className="desktop-label">Мой заказ</span><span>{draftCount}</span>
      </button>}
    </header>
    <main data-page={page} className={page === 'Остатки' ? 'main-content stock-page' : ordersPage ? 'main-content orders-page' : page === 'Обучение' ? 'main-content training-page' : page === 'Статистика' ? 'main-content sales-page' : 'main-content'}>
      {(page === 'Обзор' || page === 'Остатки') && <h1 className="visually-hidden desktop-page-title" ref={titleRef} tabIndex={-1}>{PAGES[page][0]}</h1>}
      {(page === CONDITIONS_PAGE || accountPages.includes(page)) && <button type="button" className="inline-link" onClick={() => go('Обзор')}>К обзору</button>}
      {fullHeading && <div className="page-heading"><h1 ref={titleRef} tabIndex={-1}>{PAGES[page][0]}</h1>{['Планы продаж', 'Баллы'].includes(page) && monthControl}</div>}
      {(page === 'Запросы' || examplePage) && <div className="page-heading inquiry-heading">
        <h1 ref={titleRef} tabIndex={-1}>{examplePage ? INQUIRY_EXAMPLE : partner ? 'Запросы' : 'Входящие запросы'}</h1>
        <button type="button" className="inline-link" onClick={() => go(examplePage ? 'Запросы' : INQUIRY_EXAMPLE)}>
          {examplePage ? 'К запросам' : INQUIRY_EXAMPLE}
        </button>
      </div>}
      {admin && page !== 'Обучение' && <div className="admin-context"><Field label="Магазин"><Select aria-label="Выбрать магазин" value={shopId} onChange={event => changeShop(event.target.value)}>{state.shops.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field><button className="square-button" aria-label="Добавить магазин" onClick={() => openModal('Новый магазин')}><Plus size={20} /></button></div>}
      {page === CONDITIONS_PAGE && <PartnerConditionsDetails conditions={activeShop?.conditions} />}
      {page === 'Обзор' && <div className="overview-layout"><div className="overview-column">
        <section className="card overview-account" aria-label="Профиль и разделы обзора">
          <button type="button" className="profile-card" aria-haspopup="dialog" onClick={() => openModal('Профиль')}>
            <span className="person-avatar" aria-hidden="true">{initials(user.name)}</span>
            <span><strong>{user.name}</strong><small>{ROLES[role]}</small></span>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
          <nav className="overview-shortcuts" aria-label="Разделы обзора">
            {accountPages.map(name => {
              const Icon = PAGES[name][1];
              return <button key={name} type="button" onClick={() => go(name)}>
                <Icon size={18} aria-hidden="true" />{name}
              </button>;
            })}
          </nav>
        </section>
        <PartnerConditions key={shopId} conditions={activeShop?.conditions} onOpenCondition={term => openModal('Условие партнёра', term)} />
        </div><div className="overview-column">
        <button className="metric-card overview-orders" onClick={() => go('Заказы')}>
          <span className="metric-label"><Package size={19} />В работе</span>
          <strong>{pendingOrders.length}<small>{countLabel(pendingOrders.length, ['заказ', 'заказа', 'заказов'])}</small></strong>
          <span className="metric-foot">От отправки до выдачи</span>
        </button>
        {!seller && <section className="card plan-card"><SectionTitle title="Выполнение плана"><span className="plan-percent">{target ? `${percentage}%` : '—'}</span></SectionTitle><div className="progress-track" role="progressbar" aria-label="Выполнение плана продаж" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(percentage, 100)}><span style={{ width: `${Math.min(percentage, 100)}%` }} /></div><div className="plan-summary"><span>{target ? `${money(sales)} из ${money(target)} BYN` : 'План на этот месяц ещё не задан'}</span><button className="inline-link" onClick={() => { setMonth(reportMonth); go('Планы продаж'); }}>Открыть</button></div></section>}
        <section className="card chart-card"><SectionTitle title="Динамика продаж"><span className="secondary-text">BYN</span></SectionTitle><div className="chart-legend"><span><i />Продажи</span>{target > 0 && <span><i className="legend-plan" />План</span>}</div><Chart month={reportMonth} sold={sold} target={target} /></section>
      </div></div>}
      {page === 'Остатки' && <StockScreen offline={catalogue.offline} stock={state.stock} feeds={state.feeds} draft={draft}
        onAsk={(item, mode) => setInquiryPanel({mode, id: demoId(), item})}
        onAdd={item => setDraftPanel({item})} onImport={admin ? () => openModal('Импорт остатков') : undefined} />}
      {page === 'Запросы' && <InquiryList key={JSON.stringify([shopId, user.id])} rows={inquiries} viewer={user} topic={requestTopic} base={requestBase}
        people={state.people} shops={state.shops} onRead={readReply} onAcknowledge={acknowledgeProtection}
        onReply={row => setInquiryPanel({mode: 'reply', row})} onConvert={row => setInquiryPanel({mode: 'convert', row})}
        onOrder={row => { const order = companyOrders.find(entry => entry.shop === row.shop && entry.id === row.orderId); if (order) openModal('Заказ', order); }} onStock={() => go('Остатки')} />}
      {examplePage && <InquiryExample topic={requestTopic} base={requestBase} />}
      {ordersPage && <>
        {inArchive && <div className="order-archive-heading">
          <a className="archive-back" href={orderHash(archiveOrigin.current)}><ArrowLeft size={16} aria-hidden="true" />К заказам</a>
          <h1 ref={titleRef} tabIndex={-1}>Архив отгрузок</h1>
        </div>}
        {admin && !inArchive && <button className="primary-button page-action" onClick={() => openModal('Новый заказ')}><Plus size={19} />Новый демо-заказ</button>}
        <div className="search-controls">
          {!inArchive && <h1 className="visually-hidden desktop-page-title" ref={titleRef} tabIndex={-1}>Заказы</h1>}
          <label className="search-field"><Search size={20} aria-hidden="true" />
          <input aria-label={inArchive ? 'Поиск в архиве отгрузок' : 'Поиск по текущим заказам'} value={searchText}
            onChange={event => setSearchText(event.target.value)} placeholder={inArchive ? 'Поиск в архиве отгрузок' : 'Номер, пометка, товар, метраж'} />
          {searchText && <button aria-label="Очистить поиск" onClick={() => setSearchText('')}><X size={18} /></button>}</label>
          {!inArchive && <a className="desktop-archive" href={ARCHIVE_HASH}><Archive size={17} aria-hidden="true" />Архив отгрузок</a>}
          <OrderFilters view={list} onSelect={selectOrderFilter} onlyMine={onlyMine} onMineChange={partner ? setMinePreference : undefined}
            dispatchCount={dispatch.count} />
        </div>
        {list.active === readyStatus
          ? <ReadyOrders key={JSON.stringify([shopId, user.id])} rows={list.rows} requests={pickingRequests} canCreate={partner}
              renderCards={orderCards} onOpen={openPicking} />
          : list.active === dispatchFilter ? <DispatchQueue queue={dispatch} day={orderDay} query={query} onOpen={openPicking} />
          : orderCards(list.rows)}
        {!inArchive && <a className="order-archive-link" href={ARCHIVE_HASH}>
          <Archive size={18} aria-hidden="true" />Архив отгрузок<ChevronRight size={16} aria-hidden="true" />
        </a>}
        <div aria-hidden="true" className="paper-vignette" data-page="Заказы" />
      </>}
      {page === 'Планы продаж' && <>
        <section className="sales-hero plan-hero"><div className="hero-label"><Target size={20} /><span>План на месяц</span></div><div className="hero-amount">{target ? money(target) : '—'} <span>{target > 0 && 'BYN'}</span></div><p>{target ? `${percentage}% выполнено` : 'План ещё не задан'}</p><div className="progress-track"><span style={{ width: `${Math.min(percentage, 100)}%` }} /></div></section>
        <div className="metric-grid"><div className="metric-card"><span className="metric-label">Продано, BYN</span><strong>{money(sales)}</strong></div><div className="metric-card"><span className="metric-label">До плана, BYN</span><strong>{target ? money(Math.max(target - sales, 0)) : '—'}</strong></div></div>
        {admin && shopId && <button className="primary-button page-action" onClick={() => openModal('План на месяц')}><Target size={18} />{target ? 'Изменить план' : 'Задать план'}</button>}
        <section className="card chart-card"><SectionTitle title="План и факт" /><div className="chart-legend"><span><i />Факт</span><span><i className="legend-plan" />План</span></div><Chart month={month} sold={sold} target={target} /></section><p className="page-note">В факте учитываются отгруженные заказы. Полный возврат исключает продажу из расчёта.</p>
      </>}
      {page === 'Команда' && <>
        <button className="primary-button page-action" onClick={() => openModal('Приглашение')}><Plus size={19} />Пригласить сотрудника</button><div className="list-intro"><p>Сотрудники · {people.length}</p></div>
        <div className="people-list">{people.map(person => <article className="card person-card" key={person.id}><div className="person-top"><span className="person-avatar">{initials(person.name)}</span><div><h2>{person.name}</h2><p>{ROLES[person.role]}</p></div></div><div className="person-meta"><span className={person.pending ? 'pending-label' : 'active-label'}>{person.pending ? 'Демо-приглашение' : 'Активен в демо'}</span><span className="person-code">Код для 1С: <code>{person.id}</code></span></div></article>)}</div>
        <p className="page-note">Приглашения в демонстрации остаются в этом браузере. Письма сотрудникам не отправляются.</p>
      </>}
      {page === 'Баллы' && <>
        <section className="points-hero"><span className="points-icon"><Coins size={25} /></span><p>{seller ? 'Мои начисления' : 'Начисления команды'}</p><strong>{money(points)} <span>балл.</span></strong></section><div className="info-card"><Info size={19} /><p>1 балл за каждые полные 100 BYN в отгруженном заказе. Полный возврат снимает начисление. За принятый маркетинговый отчёт начисляется бонус задания.</p></div><SectionTitle title="История начислений" />
        {training.problem && <p className="form-error" role="alert">{training.problem} <button className="inline-link" onClick={training.reload}>Обновить бонусы</button></p>}
        <div className="points-list">{awards.map(award => <div className="card point-row" key={award.id}>
          <span><strong>{award.title}</strong><span>{personName(award.author)}</span><small>Маркетинг · {dateLabel(today(new Date(award.at)))}</small></span><strong className="point-value">+{award.points}</strong>
        </div>)}{sold.filter(order => order.seller).map(order => <button className="card point-row" key={order.id} onClick={() => openModal('Заказ', order)}><span><strong>{order.id}</strong><span>{personName(order.seller)}</span><small>{money(order.amount)} BYN · {dateLabel(order.saleDate)}</small></span><strong className="point-value">+{Math.floor(order.amount / 100)}</strong></button>)}</div>
        {!awards.length && !sold.some(order => order.seller) && <Empty icon={Coins} title="Начислений пока нет" text="Баллы появятся после отгрузки заказов." />}
      </>}
      {brandManager && page === 'Статистика' && <ManagerSales database={sample} user={user} day={orderDay} />}
      {page === 'Обучение' && <BrandTraining key={user.role + '/' + user.shop + '/' + user.id} store={training} user={user} directory={sample} day={orderDay} notify={setNotice}>
        {!brandManager && <details className="legacy-training"><summary>Общие материалы Флорстока</summary>
        {admin && <button className="primary-button page-action" onClick={() => openModal('Публикация')}><Plus size={19} />Добавить материал</button>}
        <div className="material-filters" role="group" aria-label="Раздел обучения">
          {[...categories, ''].map(kind => <button key={kind} type="button" aria-pressed={materialKind === kind}
            className={materialKind === kind ? 'selected' : ''} onClick={() => setMaterialKind(kind)}>
            {kind === 'Обучение' ? 'Уроки' : kind || 'Все'}
          </button>)}
        </div>
        {materials.length ? <div className="material-list">{materials.map(post => <article className="card material-card" key={post.id}>
          <div className="material-meta"><span>{post.kind}</span><time dateTime={post.date}>{dateLabel(post.date)}</time></div>
          <h2>{post.title}</h2><p>{post.body}</p>
          {post.url && <a className="material-link" href={post.url} target="_blank" rel="noopener noreferrer"><FileText size={18} />Открыть материал</a>}
        </article>)}</div> : <Empty icon={BookOpen} title={materialKind === 'Обучение' ? 'Уроков пока нет' : 'Материалов пока нет'} />}
        </details>}
      </BrandTraining>}
      {['Остатки', 'Баллы', 'Планы продаж'].includes(page) &&
        <div aria-hidden="true" className="paper-vignette" data-page={page} />}
    </main>
    {inquiryPanel && <InquirySheet panel={inquiryPanel} product={inquiryProduct}
      protections={inquiryPanel.mode === 'protection' ? activeProductProtections(sample.tradeProtections, inquiryProduct, orderDay) : null}
      onClose={() => setInquiryPanel(null)} onSubmit={submitInquiry} />}
    {pickingPanel && <PickingPanel day={orderDay} panel={pickingPanel} shop={shopId} requests={pickingRequests} listRequests={listPicking} orders={companyOrders}
      canDecide={admin} onClose={() => setPickingPanel(null)} onOpen={openPicking} onCreate={submitPicking} onDecide={reviewPicking}
      report={pickingPanel.view === 'create' ? demoWarehouseReport(pickingPanel.warehouse, orderDay, sample.pickingRequests) : null} />}
    <OrderDraft key={JSON.stringify([user.id, shopId])} panel={draftPanel} onClose={() => setDraftPanel(null)}
      stock={state.stock} {...cart} save={saveDraftRow} onSubmit={submitDraft} />
    <dialog ref={dialog} className={orderOpen ? 'bottom-sheet order-sheet' : 'bottom-sheet'} aria-labelledby="sheet-title" onCancel={event => { event.preventDefault(); closeModal(); }} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeModal(); } }}>
      {modal && <>{!orderOpen && <div className="sheet-grip" aria-hidden="true" />}<div className="sheet-heading">
        {orderOpen && <span className="sheet-grip" aria-hidden="true" />}
        <h2 id="sheet-title">{modalTitle}
        {modal === 'Заказ' && selected.reference && <small className="order-sheet-reference"><span className="visually-hidden">Пометка партнёра. </span>{selected.reference}</small>}
      </h2><button className="square-button" autoFocus aria-label="Закрыть окно" disabled={busy} onClick={closeModal}><X size={22} /></button></div>
        {conditionOpen ? <div className="sheet-content"><PartnerConditionsDetails conditions={activeShop?.conditions} termId={selected.id} /></div>
          : modal === 'Условные обозначения' ? (ordersPage ? <OrderLegend /> : <StockLegend />) : modal === 'Профиль' ? <div className="sheet-content"><p className="sheet-description">Выберите профиль для просмотра кабинета.</p><div className="role-options">{profiles.map(account => {
            const active = user.id === account.id && user.role === account.role;
            return <button type="button" key={JSON.stringify([account.shop, account.id])} className={active ? 'role-option chosen' : 'role-option'} onClick={() => changeProfile(account)}>
              <span><strong>{account.name}</strong><small>{account.detail || [ROLES[account.role], sample.shops.find(item => item.id === account.shop)?.name].filter(Boolean).join(' · ')}</small></span>{active && <Check size={21} aria-hidden="true" />}
            </button>;
          })}</div><p className="form-note">Демонстрационные профили.</p></div>
          : <form className="sheet-content" onSubmit={submit}>
                {orderOpen && (liveOrder ? <OrderDetails key={JSON.stringify([liveOrder.shop, liveOrder.id, liveOrder.revision])}
                  order={liveOrder} booking={dispatch.byOrder.get(liveOrder.id)} day={orderDay} user={user}
                  company={company} sellerName={personName(liveOrder.seller)} busy={busy} onCancellation={action => cancelOrder(liveOrder, action)} />
                  : <p className="form-error" role="alert">Заказ больше недоступен.</p>)}
                {modal === 'План на месяц' && <><Field label="Месяц"><input type="month" name="month" defaultValue={month} required /></Field><Field label="План продаж, BYN"><input type="number" inputMode="decimal" name="amount" min="0" max="1000000000" step="0.01" defaultValue={target || ''} required /></Field></>}
                {modal === 'Приглашение' && <><Field label="Имя сотрудника"><input name="name" autoComplete="off" maxLength={160} placeholder="Имя и фамилия" required /></Field><Field label="Email сотрудника"><input type="email" name="email" inputMode="email" autoComplete="off" maxLength={160} placeholder="name@example.com" required /></Field><Field label="Роль"><Select name="role"><option value="seller">Продавец</option>{admin && <option value="director">Директор магазина</option>}</Select></Field><div className="info-card"><Info size={18} /><p>Будет создано демо-приглашение. Письмо на этот адрес не отправляется.</p></div></>}
                {modal === 'Новый магазин' && <><Field label="Название магазина"><input name="name" maxLength={160} required /></Field><Field label="Код партнёра из 1С" hint="Латинские буквы, цифры, дефис или подчёркивание"><input name="id" autoCapitalize="none" autoComplete="off" pattern="[A-Za-z0-9_-]+" maxLength={160} required /></Field></>}
                {modal === 'Публикация' && <><Field label="Раздел"><Select name="kind" defaultValue={materialKind || 'Обучение'}>{categories.map(kind => <option key={kind}>{kind}</option>)}</Select></Field><Field label="Заголовок"><input name="title" maxLength={160} required /></Field><Field label="Текст"><textarea name="body" rows={4} maxLength={10000} required /></Field><Field label="Ссылка на документ или урок" hint="Для сертификата ссылка обязательна"><input type="url" name="url" inputMode="url" placeholder="https://" /></Field></>}
                {modal === 'Импорт остатков' && <>
                  <Field label="Название поставщика"><input name="source" maxLength={140} placeholder="Например, Север" required /></Field>
                  <Field label="CSV-файл в UTF-8"><input className="file-input" type="file" name="file" accept=".csv,text/csv" required /></Field>
                  <p className="sheet-description">Обязательные колонки — <code>sku</code>, <code>name</code> и <code>qty</code>. Для розничной цены в BYN используйте <code>retail</code>, для фото — <code>photo_url</code>, для папки коллекции — <code>collection_url</code>. Импорт заменит остатки этого поставщика в демо.</p>
                  <a className="download-link" download="supplier-example.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFFsku;name;qty;type;price;retail;photo_url;collection_url\nEV-101;Дуб Вирдия светлый;48,5;Ламинат;67;;;')}`}><FileText size={18} />Скачать пример CSV</a>
                </>}
                {modal === 'Новый заказ' && <>
                  <Field label="Номер заказа"><input name="id" maxLength={160} defaultValue={`ФС-${Date.now().toString().slice(-7)}`} required /></Field>
                  <OrderReferenceField />
                  <OrderNeededDateField />
                  <Field label="Товар"><Select name="sku" required>{productOptions.map(product => <option key={product.sku} value={product.sku}>
                    {product.name} · {money(orderPrice(product))} BYN/{product.unit || 'м²'}
                  </option>)}</Select></Field>
                  <Field label="Количество"><input type="number" name="qty" inputMode="decimal" min="0.001" max="1000000000" step="0.001" required /></Field>
                  <Field label="Продавец"><Select name="seller"><option value="">Без привязки</option>{people.filter(person => !person.pending).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</Select></Field>
                  <OrderCommentField />
                </>}
                {error && <p className="form-error" role="alert">{error}</p>}{modal !== 'Заказ' && <><p className="form-note">{LOCAL_NOTE}</p><button className="primary-button" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить в демо'}</button></>}
              </form>}
      </>}
    </dialog>
    {warning}
    {notice && <div className="toast" role="status"><Check size={18} /><span>{notice.message || notice}</span>
      {notice.page && <button className="toast-action" onClick={() => { go(notice.page, { topic: notice.topic }); setNotice(''); }}>{notice.label}</button>}</div>}
  </div>;
}
