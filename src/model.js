import { canSeeInquiry, minskDay } from './inquiries.js';
import { awaitsCancellation, cancelledStatus, isOpenOrder, normalizeOrderStage, orderStages, sentStatus, shippedStatus, validDate } from './order-status.js';
import { orderItems, orderReference, quoteDraft } from './order-items.js';
import { catalogueProduct, localSource, stockForDisplay } from './stock-view.js';
import { productDescription } from './product-description.js';
import { fulfillment } from './pack-quantity.js';
import { initialOrderComment } from './order-comments.js';
import { getDemoPartnerConditions } from './partner-conditions.js';
import { parsePrepayment } from './prepayment.js';
import { productResources } from './product-resources.js';
import { checkProtectionQuantities, demoTradeProtections } from './project-protections.js';
import { addDemoBrandSales } from './demo-brand-sales.js';
import { recordSalesTransition } from './brand-sales.js';
import { addDemoOrderHistory, addDemoPickingHistory, addDemoSupplyTerms } from './demo-order-history.js';
export const categories=['Обучение','Новости','Сертификаты'];
export const demoDispatchWarehouses = ['Матусевича', 'СРП'];
export const empty=()=>({shops:[],people:[],stock:[],orders:[],inquiries:[],pickingRequests:[],plans:{},posts:[],feeds:{}});
export const period=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Minsk'}).format(d).slice(0,7);
export const monthLabel=m=>new Date(m+'-15T12:00:00').toLocaleDateString('ru',{month:'long',year:'numeric'}).replace(' г.','');
export const money=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});

// The feed is a baseline. Only allocations made by this demo are applied to it.
function stockWithReservations(state) {
 const bySku = new Map();
 for (const order of state.orders) {
  if ((!order.draftToken && !order.localReservation) || (!isOpenOrder(order) && order.status !== shippedStatus)) continue;
  for (const line of orderItems(order)) {
   const warehouse = line.reserveWarehouse || line.warehouse;
   if (line.source !== localSource || !(line.stockQty > 0) || !warehouse) continue;
   if (!bySku.has(line.sku)) bySku.set(line.sku, new Map());
   const warehouses = bySku.get(line.sku);
   const allocated = warehouses.get(warehouse) || { reserved:0, shipped:0 };
   allocated[order.status === shippedStatus ? 'shipped' : 'reserved'] += line.stockQty;
   warehouses.set(warehouse, allocated);
  }
 }
 return state.stock.map(row => row.source === localSource && bySku.has(row.sku) ? {...row, localAllocations:bySku.get(row.sku)} : row);
}
const demoProducts=[['EV-101','Дуб Вирдия светлый','Ламинат',248.6,67],['PP-208','Дуб натуральный','Паркет',146.5,108],['AF-304','Дуб Лаунж','Винил',92,79],['EV-115','Дуб дымчатый','Ламинат',318,68],['PP-220','Дуб жемчужный','Паркет',86.5,110],['AF-312','Травертин светлый','Винил',116,76]];
const soldExamples=[3850,5260,4480,6720,3150,5120,4820,3920,1940];
const demoOrderAmounts=[...soldExamples,3250,2400,4260,1860];
const demoOrderQuantities=[55,50,56,96,28,64,80,35,25,50,20,60,30];
const demoUnitCosts={'EV-101':46.40,'PP-208':82.30,'AF-304':57.50,'EV-115':48.20,'PP-220':85.70,'AF-312':59.10};
const demoWarehouseAt = index => index % 3 === 0 ? 'СРП' : 'Матусевича';
const exampleLeadDays = new Map([['ФС-2410', 14], ['ФС-2411', 18], ['ФС-2413', 21]]);

function addReadyExamples(state, date) {
 const examples = [
  { id:'ФС-2398', warehouse:'Матусевича', sku:'EV-115', name:'Дуб дымчатый', qty:18.36, unit:'м²', unitCost:48.20, unitPrice:68, amount:1248.48 },
  { id:'ФС-2399', warehouse:'СРП', sku:'AF-304', name:'Дуб Лаунж', qty:24.3, unit:'м²', unitCost:57.50, unitPrice:79, amount:1919.7 },
 ];
 for (const example of examples) {
  if (!state.orders.some(order => order.id === example.id && order.shop === 'p-101')) {
   state.orders.push({ ...example, shop:'p-101', seller:'boss', status:'Готов к выдаче', date, saleDate:'', revision:1 });
  }
 }
}

function migratePickingExamples(state) {
 if (Array.isArray(state.pickingRequests)) return;
 state.pickingRequests = [];
 let exampleDate;
 for (const [index, amount] of demoOrderAmounts.entries()) {
  const [sku, name] = demoProducts[index % demoProducts.length];
  const order = state.orders.find(row => row.shop === 'p-101' && row.id === 'ФС-' + (2401 + index)
   && row.sku === sku && row.name === name && row.amount === amount && row.revision === 1);
  if (!order) continue;
  if (!Object.hasOwn(order, 'warehouse')) order.warehouse = demoWarehouseAt(index);
  exampleDate = order.date;
 }
 if (exampleDate && state.people.some(user => user.shop === 'p-101' && user.id === 'boss')) addReadyExamples(state, exampleDate);
}

function isOriginalMixedExample(order) {
 if (!order.items) return !Object.hasOwn(order, 'reference');
 if (order.reference !== '341' || order.items.length !== 4) return false;
 const oldLines = [
  [order.sku, order.name, 31.2, 'м²'], ['KL-02', 'Клей для винила', 2, 'вед.'],
  ['PL-80', 'Плинтус белый 80 мм', 6, 'шт.'], ['PR-01', 'Профиль стыковочный', 1, 'шт.'],
 ];
 return oldLines.every(([sku, name, qty, unit], i) => {
  const line = order.items[i];
  return line && Object.keys(line).length === 4 && line.sku === sku &&
   line.name === name && line.qty === qty && line.unit === unit;
 });
}

export function updateDemoCatalogue(state) {
 migratePickingExamples(state);
 for (const shop of state.shops) shop.conditions = getDemoPartnerConditions(shop.id);
 const inquiries = new Map((state.inquiries ?? []).map(row => [row.id, row]));
 for (const order of state.orders) {
  order.status = normalizeOrderStage(order.status);
  if (Object.hasOwn(order, 'neededOn')) continue;
  if (order.inquiryId) {
   const inquiry = inquiries.get(order.inquiryId);
   if (inquiry && inquiry.shop === order.shop && inquiry.orderId === order.id && validDate(inquiry.neededOn)) order.neededOn = inquiry.neededOn;
   continue;
  }
  // Only the original sample orders get illustrative dates when opening an older cabinet.
  const leadDays = exampleLeadDays.get(order.id);
  if (!leadDays || order.shop !== 'p-101' || order.revision !== 1 || order.draftToken || order.items || !validDate(order.date)) continue;
  const index = Number(order.id.slice(3)) - 2401;
  const [sku, name] = demoProducts[index % demoProducts.length];
  if (order.sku === sku && order.name === name && order.amount === demoOrderAmounts[index]) {
   const target = new Date(order.date + 'T12:00:00Z');
   target.setUTCDate(target.getUTCDate() + leadDays);
   order.neededOn = target.toISOString().slice(0, 10);
  }
 }
 const legacy = state.stock.find(item => item.source === '1С УТ · Минск' && item.sku === 'EV-101' && item.name === 'Дуб Вирдия светлый');
 if (legacy) Object.assign(legacy, {sku:'3456', name:'Spc Floor Granit Дуб мироока', type:'SPC'});
 // Illustrative terms for the built-in demo catalogue, including saved demo sessions.
 const samples = {
  '3456': ['Spc Floor Granit Дуб мироока','Складской',50],
  'PP-208': ['Дуб натуральный','Складской',0],
  'AF-304': ['Дуб Лаунж','Складской',25],
  'EV-115': ['Дуб дымчатый','Складской',0],
  'PP-220': ['Дуб жемчужный','Складской',75],
  'AF-312': ['Травертин светлый','Складской',50],
  'EV-101': ['Дуб Вирдия светлый','Заказной',100],
 };
 for (const row of state.stock) {
  const sample = samples[row.sku];
  if (!Object.hasOwn(row, 'supplyType') && ['1С УТ · Минск','Поставщик · Север'].includes(row.source) && sample?.[0] === row.name) {
   row.exampleTerms = true;
   row.supplyType = sample[1];
   row.prepayment = sample[2];
  }
  if (!Object.hasOwn(row, 'pack') && row.exampleTerms && row.type === 'Ламинат' && sample?.[0] === row.name) {
   row.pack = {area: 2.15, boards: 8, split: row.sku === 'EV-115', demo: true};
  }
 }
 // Populate only the original, untouched example orders in previously saved demo cabinets.
 const examples = [
  { id:'ФС-2411', sku:'PP-220', amount:2400, prepayment:75, paidAmount:1200 },
  { id:'ФС-2412', sku:'AF-312', amount:4260, prepayment:50, paidAmount:2130 },
 ];
 for (const example of examples) {
  const order = state.orders.find(row => row.shop === 'p-101' && row.id === example.id &&
   row.sku === example.sku && row.amount === example.amount && row.revision === 1);
  if (order && !['prepayment','paidAmount','shipBy'].some(key => Object.hasOwn(order,key))) {
   order.prepayment = example.prepayment;
   order.paidAmount = example.paidAmount;
   if (order.id === 'ФС-2412') order.shipBy = order.date;
  }
  if (order?.id === 'ФС-2412' && order.name === 'Травертин светлый' && !order.notes?.length &&
    !order.draftToken && !order.inquiryId && isOriginalMixedExample(order)) {
   order.reference = '341';
   order.items = [
    [order.sku, order.name, 31.2, 'м²', 79.20, 109],
    ['KL-02', 'Клей для винила', 24, 'кг', 15.80, 21],
    ['PL-80', 'Плинтус белый 80 мм', 14.4, 'пог. м', 14.90, 21.50],
    ['PR-01', 'Профиль стыковочный', 1, 'шт.', 32.40, 45.60],
   ].map(([sku, name, qty, unit, unitCost, unitPrice]) => ({
    sku, name, qty, unit, unitCost, unitPrice, amount:Math.round(qty * Math.round(unitPrice * 100)) / 100,
   }));
  }
 }
 const today = minskDay();
 if (!Object.hasOwn(state, 'tradeProtections')) state.tradeProtections = demoTradeProtections(today);
 for (const [index, supplyType] of [[9,'Складской'], [10,'Складской'], [12,'Заказной']]) {
  const [sku, name] = demoProducts[index % demoProducts.length];
  const original = state.orders.find(row => row.id === 'ФС-' + (2401 + index) && row.shop === 'p-101' && row.revision === 1 &&
   row.sku === sku && row.name === name && row.amount === demoOrderAmounts[index] && row.qty === demoOrderQuantities[index] &&
   !row.items && !row.draftToken && !row.inquiryId && !Object.hasOwn(row, 'supplyType'));
  if (original) Object.assign(original, { supplyType, source:localSource, paidAmount:original.paidAmount ?? 0,
   stockQty:supplyType === 'Складской' ? original.qty : 0, factoryQty:supplyType === 'Заказной' ? original.qty : 0 });
 }
 addDemoOrderHistory(state, today, demoDispatchWarehouses);
 addDemoSupplyTerms(state);
 addDemoPickingHistory(state, today);
 addDemoBrandSales(state, today);
 return state;
}
export function demo(){
 // Synthetic sample data for the local prototype; no live accounts or 1C connection.
 const s=empty(), m=period();
 s.shops=[{id:'p-101',name:'Паркет Студио'},{id:'p-102',name:'Дом паркета'}];
 s.people=[{id:'boss',name:'Анна Волкова',role:'director',shop:'p-101'},{id:'alex',name:'Алексей Миронов',role:'seller',shop:'p-101'},{id:'lena',name:'Елена Соколова',role:'seller',shop:'p-101'},{id:'boss2',name:'Ольга Крылова',role:'director',shop:'p-102'}];
 s.stock=demoProducts.map(([sku,name,type,qty,price])=>({sku,name,type,qty,price,source:'1С УТ · Минск'}));
 s.stock.push({...s.stock[0],source:'Поставщик · Север',qty:516},{...s.stock[2],source:'Поставщик · Север',qty:260});
 const today=Number(new Intl.DateTimeFormat('ru',{day:'numeric',timeZone:'Europe/Minsk'}).format(new Date()));
 const recentStages=['Принят','Принят','Готов к выдаче',sentStatus];
 const recentOwners=['lena','boss','boss','alex'];
 s.orders=demoOrderAmounts.map((amount,i)=>{
  const x=s.stock[i%demoProducts.length],date=m+'-'+String(Math.min(today,1+Math.round(i*(today-1)/12))).padStart(2,'0');
  const shipped=i<soldExamples.length;
  return {id:'ФС-'+(2401+i),shop:'p-101',seller:recentOwners[i-soldExamples.length] ?? (i%3?'alex':'lena'),
   warehouse:demoWarehouseAt(i),sku:x.sku,name:x.name,qty:demoOrderQuantities[i],unit:'м²',amount,
   unitPrice:Math.round(amount / demoOrderQuantities[i] * 100) / 100,unitCost:demoUnitCosts[x.sku],
   status:shipped?'Отгружен':recentStages[i-soldExamples.length],date,saleDate:shipped?date:'',revision:1};
 });
 addReadyExamples(s, minskDay());
 s.plans['p-101/'+m]=60000;s.plans['p-102/'+m]=35000;
 s.posts=[{id:'p1',kind:'Новости',title:'Пополнение коллекции EVERSENSE',body:'В демонстрационном каталоге обновились остатки светлых древесных декоров. Доступный объём смотрите отдельно по каждому источнику.',date:m+'-01'}, {id:'p2',kind:'Обучение',title:'Как проверить наличие перед заказом',body:'Найдите товар по артикулу. Проверьте доступный метраж на складе Флорсток и дату выгрузки. Остаток поставщика учитывается отдельно. Согласуйте срок поставки перед подтверждением клиенту.',date:m+'-01'}];
 s.feeds=Object.fromEntries([...new Set(s.stock.map(x=>x.source))].map(k=>[k,new Date().toISOString()]));return updateDemoCatalogue(s);
}
export function visible(s,user){
 if(user?.role==='brandManager')return {...empty(),user};
 check(user&&['admin','logist','director','seller'].includes(user.role),'Нет доступа');
 const inquiries=(s.inquiries || []).filter(row=>canSeeInquiry(row,user));
 if(user.role==='logist')return {...empty(),inquiries,user,
  shops:s.shops.map(({id,name})=>({id,name})),people:s.people.map(({id,name})=>({id,name}))};
 const admin=user.role==='admin',director=user.role==='director',shop=user.shop;
 const {brandSales, tradeProtections, ...account}=s;
 const pickingRequests=(s.pickingRequests ?? []).filter(request=>admin||request.shop===shop);
 return {...account,inquiries,pickingRequests,stock:stockWithReservations(s),shops:s.shops.filter(x=>admin||x.id===shop),people:s.people.filter(x=>admin||(x.shop===shop&&(director||x.id===user.id))).map(({email,...x})=>x),
 orders:admin ? [...s.orders] : s.orders.filter(x=>x.shop===shop).map(partnerOrder),plans:Object.fromEntries(Object.entries(s.plans).filter(([k])=>admin||(director&&k.startsWith(shop+'/')))),user};
}
function partnerOrder(order) {
 const {unitCost, ...view} = order;
 if (view.items) view.items = view.items.map(({unitCost, ...item}) => item);
 return view;
}
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const word=(v,n=160)=>{check(typeof v==='string'&&v.trim()&&v.trim().length<=n,'Проверьте текстовые поля');return v.trim()};
const num=(v,max=1e9)=>{check(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max,'Проверьте числовое значение');return v};
const fixed=(v,ds)=>{num(v);return Number(v.toFixed(ds))};
const validMonth=v=>/^\d{4}-(0[1-9]|1[012])$/.test(v);
// Local demo identifiers only. getRandomValues also works when HTTP hides randomUUID.
export const demoId=()=>{
 const c=globalThis.crypto;if(typeof c.randomUUID==='function')return c.randomUUID();
 const bytes=c.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
};

export function placeDraftOrder(state, user, shop, draft, catalogue, now = new Date()) {
 const staff = user.role === 'admin';
 const author = state.people.find(person => person.id === user.id && person.shop === shop && !person.pending);
 check(state.shops.some(entry => entry.id === shop) && (staff ||
  (user.shop === shop && ['seller','director'].includes(user.role) && author?.role === user.role)), 'Нет доступа к оформлению заказа.');
 const token = word(draft.token);
 const previous = state.orders.find(order => order.shop === shop && order.createdBy === user.id && order.draftToken === token);
 if (previous) return previous;
 check(Array.isArray(draft.rows) && draft.rows.length, 'Добавьте позиции в заказ.');
 const reference = orderReference(draft.reference);
 const neededOn = draft.neededOn ?? '';
 const date = minskDay(now);
 check(neededOn === '' || (validDate(neededOn) && neededOn >= date), 'Выберите сегодняшнюю или будущую дату желаемой поставки.');
 const stock = stockWithReservations(state).map(product => catalogueProduct(product, catalogue?.get(product.sku)));
 const { lines, total } = quoteDraft(draft.rows, stock);
 const allocated = new Map();
 const items = lines.map(({row, product, price, cents}, index) => {
  const warehouse = product?.warehouses.find(entry => entry.name === row.warehouse);
  check(warehouse,
   'Обновите позицию в корзине — ' + row.name + '.');
  check(num(row.qty) > 0 && (!row.unit || row.unit === (product.unit || 'м²')), 'Проверьте количество и единицу позиции «' + row.name + '».');
  check(!draft.prices || draft.prices[index] === price, 'Цена позиции «' + row.name + '» изменилась. Проверьте корзину.');
  if (price != null) num(price);
  const key = JSON.stringify([row.source, row.sku, row.warehouse]);
  const used = allocated.get(key) ?? 0;
  const available = Number.isFinite(warehouse.qty) ? Math.max(0, warehouse.qty - used) : 0;
  const pack = product.pack && {...product.pack, split:product.pack.split && (row.splitPacks ?? Boolean(row.boards))};
  const allocation = fulfillment(row.qty, available, pack);
  allocated.set(key, used + allocation.stockQty);
  return {
   ...row, ...allocation, ...productDescription(product), supplyType:product.supplyType ?? null, name:product.name, ...(product.brandId && {brandId:product.brandId}), ...(product.utFolderId && {utFolderId:product.utFolderId}), ...(product.shortName && {shortName:product.shortName}), unit:product.unit || 'м²', unitPrice:price,
   amount:cents == null ? null : cents / 100, prepayment:product.prepayment ?? null,
  };
 });
 if (total != null) num(total);
 const last = state.orders.reduce((largest, order) => {
  const number = /^ФС-(\d+)$/.exec(order.id);
  return number ? Math.max(largest, Number(number[1])) : largest;
 }, 0);
 check(Number.isSafeInteger(last + 1), 'Не удалось присвоить номер заказу.');
 const chosenWarehouse = items[0].warehouse;
 const warehouse = demoDispatchWarehouses.includes(chosenWarehouse) &&
  items.every(item => item.warehouse === chosenWarehouse && item.source === '1С УТ · Минск') ? chosenWarehouse : '';
 const order = {
  id:'ФС-' + (last + 1), shop, seller:staff ? '' : user.id, createdBy:user.id, draftToken:token,
  reference, neededOn, items, warehouse, amount:total, paidAmount:0, status:sentStatus, date, saleDate:'', revision:1,
  ...initialOrderComment(draft.orderComment, staff ? user : author, now),
 };
 checkProtectionQuantities(state.tradeProtections, items, date, draft.protectionReviews);
 state.orders.push(order);
 return order;
}

export function apply(s,u,a){
 const admin=u.role==='admin',director=u.role==='director';
 if(a.type==='order-note') throw new Error('Комментарий можно оставить только при оформлении заказа.');
 if(a.type==='plan'){check(admin&&s.shops.some(x=>x.id===a.shop)&&validMonth(a.month),'План задаёт Флорсток');s.plans[a.shop+'/'+a.month]=num(a.amount);return}
 if(a.type==='shop'){check(admin,'Нет доступа');const id=word(a.id);check(/^[a-zA-Z0-9_-]+$/.test(id)&&!s.shops.some(x=>x.id===id),'Нужен уникальный код магазина');s.shops.push({id,name:word(a.name)});return}
 if(a.type==='invite'){
 check((admin||director)&&s.shops.some(x=>x.id===a.shop)&&(admin||a.shop===u.shop),'Нет доступа');
 check(a.role==='seller'||(admin&&a.role==='director'),'Недоступная роль');const email=word(a.email).toLowerCase();check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!s.people.some(x=>x.email===email),'Проверьте адрес. Возможно, он уже зарегистрирован');
 s.people.push({id:demoId(),name:word(a.name),email,shop:a.shop,role:a.role,pending:true});return}
 if(a.type==='publish'){check(admin&&categories.includes(a.kind),'Нет доступа');const url=a.url?new URL(a.url):null;check(!url||url.protocol==='https:','Укажите ссылку HTTPS');check(a.kind!=='Сертификаты'||url,'Добавьте ссылку на сертификат');s.posts.unshift({id:demoId(),kind:a.kind,title:word(a.title),body:word(a.body,10000),url:url?.href||'',date:new Date().toISOString().slice(0,10)});return}
 if(a.type==='stock'){
 check(admin&&Array.isArray(a.rows)&&a.rows.length>0&&a.rows.length<=2000,'Нужен файл с 1–2000 строками');const source=word(a.source);const keys=new Set();
 const prior = new Map(s.stock.filter(row => row.source === source).map(row => [row.sku,row]));
 const rows=a.rows.map(x=>{
  const sku=word(x.sku);check(!keys.has(sku),'Повтор артикула '+sku);keys.add(sku);
  const supplyType = x.supplytype ?? prior.get(sku)?.supplyType ?? null;
  check(!supplyType || ['Складской','Заказной'].includes(supplyType),'Тип товара: Складской или Заказной');
  const percent = x.prepayment === undefined ? prior.get(sku)?.prepayment : x.prepayment;
  const prepayment = parsePrepayment(percent);
  check(prepayment !== undefined, 'Проверьте ставку предоплаты');
  let pack = prior.get(sku)?.pack ?? null;
  if ([x.packarea, x.packboards, x.packsale].some(value => value != null && value !== '')) {
   const area = Number(String(x.packarea).replace(',', '.'));
   const boards = Number(x.packboards);
   check(Number.isFinite(area) && area > 0 && Number.isSafeInteger(boards) && boards > 0 &&
    ['packs','boards'].includes(x.packsale), 'Проверьте площадь пачки, количество досок и способ продажи');
   pack = {area, boards, split: x.packsale === 'boards'};
  }
  const unit = x.unit || prior.get(sku)?.unit;
  const shortName = x.shortname ?? x.shortName ?? prior.get(sku)?.shortName;
  const workName = x.workname ?? x.workName ?? prior.get(sku)?.workName;
  const printName = x.printname ?? x.printName ?? prior.get(sku)?.printName;
  const dimensions = x.dimensions ?? prior.get(sku)?.dimensions;
  const retail = x.retail === undefined ? prior.get(sku)?.retail : x.retail;
  const resources = productResources(x.photo_url ?? prior.get(sku)?.photoUrl, x.collection_url ?? prior.get(sku)?.collectionUrl);
  check(!x.photo_url || resources.photoUrl, 'Проверьте ссылку на фото в строке ' + sku + '.');
  check(!x.collection_url || resources.collectionUrl, 'Проверьте ссылку на материалы коллекции в строке ' + sku + '.');
  return {sku,name:word(x.name),...(shortName && {shortName:word(shortName)}),
   ...(workName && {workName:word(workName, 700)}), ...(printName && {printName:word(printName, 700)}), ...(dimensions && {dimensions:word(dimensions)}),
   ...resources,type:word(x.type||'Покрытие'),qty:fixed(x.qty,3),price:x.price==null?null:fixed(x.price,2),...(retail != null && { retail: fixed(retail, 2) }),source,pack,supplyType,prepayment,...(unit && {unit:word(unit)}),exampleTerms: !!prior.get(sku)?.exampleTerms && (x.supplytype === undefined || x.prepayment === undefined)};
 });
 s.stock=s.stock.filter(x=>x.source!==source).concat(rows);s.feeds[source]=new Date().toISOString();return}
 if(a.type==='order'){check(admin,'Статусы передаёт Флорсток');const o=a.order,shop=s.shops.find(x=>x.id===o.shop),status=normalizeOrderStage(o.status);
 check(shop&&(!o.seller||s.people.some(x=>x.id===o.seller&&x.shop===o.shop)),'Проверьте магазин и код сотрудника');
 check((orderStages.includes(status)||['Отменён','Возврат'].includes(status))&&validDate(o.date)&&Number.isSafeInteger(o.revision)&&o.revision>0,'Проверьте статус, дату и версию');
 check(!o.saleDate||validDate(o.saleDate),'Проверьте дату реализации');
 check(!['Отгружен','Возврат'].includes(status)||validDate(o.saleDate),'Укажите дату реализации');
 const id=word(o.id), idx=s.orders.findIndex(x=>x.id===id&&x.shop===o.shop);
 if(idx>=0&&s.orders[idx].revision>=o.revision)return;
 const previous=s.orders[idx];
 if(previous && awaitsCancellation(previous)) check(status===previous.status, 'Сначала примите решение по запросу на отмену.');
 if(previous?.cancellation && previous.status===cancelledStatus) check(status===cancelledStatus, 'Заказ уже отменён.');
 const unpriced=(previous?.inquiryId || previous?.items?.length) && o.amount==null;
 check(!unpriced||!['Отгружен','Возврат'].includes(status),'Укажите сумму перед отгрузкой');
 const line=previous?.items?.length ? {} : {...productDescription(o),sku:word(o.sku),name:word(o.name),qty:previous?.inquiryId?previous.qty:fixed(o.qty,3)};
 if (!previous?.items?.length && o.shortName !== undefined) line.shortName = o.shortName ? word(o.shortName) : '';
 const row={...previous,...line,id,shop:o.shop,seller:o.seller||'',amount:unpriced?null:fixed(o.amount,2),status,date:o.date,saleDate:o.saleDate||'',revision:o.revision};
 if (!previous && status === sentStatus && o.source) {
  const raw = stockWithReservations(s).find(product => product.sku === row.sku && product.source === o.source);
  if (raw) {
   const product = stockForDisplay(raw);
   const warehouse = o.warehouse ? product.warehouses.find(entry => entry.name === o.warehouse) : product.warehouses.find(entry => entry.qty >= row.qty) || product.warehouses[0];
   if (warehouse) Object.assign(row, {source:raw.source, warehouse:warehouse.name, reserveWarehouse:warehouse.name, supplyType:o.supplyType ?? raw.supplyType ?? null,
    ...fulfillment(row.qty, warehouse.qty, product.pack), localReservation:true});
  }
 }
 if (o.warehouse !== undefined) row.warehouse = o.warehouse === '' || o.warehouse === null ? '' : word(o.warehouse);
 if (previous?.status === 'Готов к выдаче') {
  const picking = s.pickingRequests?.find(request => request.shop === o.shop && request.status !== 'refused' && request.orderIds.includes(id));
  if (picking) {
   check(row.warehouse === picking.warehouse, 'Заказ уже в заявке на сборку. Склад закреплён за заявкой.');
   check(status === 'Готов к выдаче' || status === 'Отгружен', 'Заказ уже в заявке на сборку.');
   check(status !== 'Отгружен' || picking.status === 'accepted', 'Сначала оператор должен принять заявку на сборку.');
  }
 }
 if(idx<0) Object.assign(row, initialOrderComment(o.orderComment, u));
 if(idx<0 && o.reference!==undefined) row.reference=orderReference(o.reference);
 if(idx<0 && o.unit) row.unit=word(o.unit);
 if(idx<0 && o.brandId) row.brandId=word(o.brandId);
 if(idx<0 && o.utFolderId) row.utFolderId=word(o.utFolderId);
 if(o.prepayment!==undefined) row.prepayment=o.prepayment===null?null:fixed(num(o.prepayment,100),2);
 if(o.paidAmount!==undefined) row.paidAmount=fixed(o.paidAmount,2);
 if(o.shipBy!==undefined) {
  check(o.shipBy===''||validDate(o.shipBy),'Проверьте срок отгрузки');
  row.shipBy=o.shipBy;
 }
 if(o.neededOn!==undefined) {
  check(o.neededOn===null || o.neededOn==='' || validDate(o.neededOn), 'Проверьте желаемую дату поставки.');
  row.neededOn=o.neededOn ?? '';
 }
 recordSalesTransition(s,previous,row);
 if(idx<0)s.orders.push(row);else s.orders[idx]=row;return}
 throw Error('Неизвестное действие')
}
export function totals(orders,m){const sold=orders.filter(x=>x.status==='Отгружен'&&validDate(x.saleDate)&&x.saleDate.slice(0,7)===m);return {sales:sold.reduce((a,x)=>a+Math.round(x.amount*100),0)/100,points:sold.reduce((a,x)=>a+Math.floor(x.amount/100),0),sold}}
