import { canSeeInquiry, minskDay } from './inquiries.js';
import { isOpenOrder, normalizeOrderStage, orderStages, sentStatus } from './order-status.js';
import { orderReference, quoteDraft } from './order-items.js';
export const categories=['Новости','Обучение','Сертификаты'];
export const empty=()=>({shops:[],people:[],stock:[],orders:[],inquiries:[],plans:{},posts:[],feeds:{}});
export const period=(d=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Minsk'}).format(d).slice(0,7);
export const monthLabel=m=>new Date(m+'-15T12:00:00').toLocaleDateString('ru',{month:'long',year:'numeric'}).replace(' г.','');
export const money=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});
export function updateDemoCatalogue(state) {
 for (const order of state.orders) order.status = normalizeOrderStage(order.status);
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
  if (order?.id === 'ФС-2412' && order.name === 'Травертин светлый' &&
    !order.items && !Object.hasOwn(order, 'reference') && !order.notes?.length) {
   order.reference = '341';
   order.items = [
    {sku:order.sku, name:order.name, qty:31.2, unit:'м²'},
    {sku:'KL-02', name:'Клей для винила', qty:2, unit:'вед.'},
    {sku:'PL-80', name:'Плинтус белый 80 мм', qty:6, unit:'шт.'},
    {sku:'PR-01', name:'Профиль стыковочный', qty:1, unit:'шт.'},
   ];
  }
 }
 return state;
}
export function demo(){
 // Synthetic sample data for the local prototype; no live accounts or 1C connection.
 const s=empty(), m=period();
 s.shops=[{id:'p-101',name:'Паркет Студио'},{id:'p-102',name:'Дом паркета'}];
 s.people=[{id:'boss',name:'Анна Волкова',role:'director',shop:'p-101'},{id:'alex',name:'Алексей Миронов',role:'seller',shop:'p-101'},{id:'lena',name:'Елена Соколова',role:'seller',shop:'p-101'},{id:'boss2',name:'Ольга Крылова',role:'director',shop:'p-102'}];
 const products=[['EV-101','Дуб Вирдия светлый','Ламинат',248.6,67],['PP-208','Дуб натуральный','Паркет',146.5,108],['AF-304','Дуб Лаунж','Винил',92,79],['EV-115','Дуб дымчатый','Ламинат',318,68],['PP-220','Дуб жемчужный','Паркет',86.5,110],['AF-312','Травертин светлый','Винил',116,76]];
 s.stock=products.map(([sku,name,type,qty,price])=>({sku,name,type,qty,price,source:'1С УТ · Минск'}));
 s.stock.push({...s.stock[0],source:'Поставщик · Север',qty:516},{...s.stock[2],source:'Поставщик · Север',qty:260});
 const today=Number(new Intl.DateTimeFormat('ru',{day:'numeric',timeZone:'Europe/Minsk'}).format(new Date()));
 const sold=[3850,5260,4480,6720,3150,5120,4820,3920,1940];
 const recentStages=['Принят','Принят','Готов к выдаче',sentStatus];
 const recentOwners=['lena','boss','boss','alex'];
 s.orders=[...sold,3250,2400,4260,1860].map((amount,i)=>{const x=s.stock[i%6],date=m+'-'+String(Math.min(today,1+Math.round(i*(today-1)/12))).padStart(2,'0');return {id:'ФС-'+(2401+i),shop:'p-101',seller:recentOwners[i-sold.length] ?? (i%3?'alex':'lena'),sku:x.sku,name:x.name,qty:Math.round(amount/x.price*100)/100,amount,status:i<9?'Отгружен':recentStages[i-sold.length],date,saleDate:i<9?date:'',revision:1}});
 s.plans['p-101/'+m]=60000;s.plans['p-102/'+m]=35000;
 s.posts=[{id:'p1',kind:'Новости',title:'Пополнение коллекции EVERSENSE',body:'В демонстрационном каталоге обновились остатки светлых древесных декоров. Доступный объём смотрите отдельно по каждому источнику.',date:m+'-01'}, {id:'p2',kind:'Обучение',title:'Как проверить наличие перед заказом',body:'Найдите товар по артикулу. Проверьте доступный метраж на складе Флорсток и дату выгрузки. Остаток поставщика учитывается отдельно. Согласуйте срок поставки перед подтверждением клиенту.',date:m+'-01'}];
 s.feeds=Object.fromEntries([...new Set(s.stock.map(x=>x.source))].map(k=>[k,new Date().toISOString()]));return updateDemoCatalogue(s);
}
export function visible(s,user){
 check(user&&['admin','logist','director','seller'].includes(user.role),'Нет доступа');
 const inquiries=(s.inquiries || []).filter(row=>canSeeInquiry(row,user));
 if(user.role==='logist')return {...empty(),inquiries,user,
  shops:s.shops.map(({id,name})=>({id,name})),people:s.people.map(({id,name})=>({id,name}))};
 const admin=user.role==='admin',director=user.role==='director',shop=user.shop;
 return {...s,inquiries,shops:s.shops.filter(x=>admin||x.id===shop),people:s.people.filter(x=>admin||(x.shop===shop&&(director||x.id===user.id))).map(({email,...x})=>x),
 orders:s.orders.filter(x=>admin||x.shop===shop),plans:Object.fromEntries(Object.entries(s.plans).filter(([k])=>admin||(director&&k.startsWith(shop+'/')))),user};
}
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const word=(v,n=160)=>{check(typeof v==='string'&&v.trim()&&v.trim().length<=n,'Проверьте текстовые поля');return v.trim()};
const num=(v,max=1e9)=>{check(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max,'Проверьте числовое значение');return v};
const fixed=(v,ds)=>{num(v);return Number(v.toFixed(ds))};
const validMonth=v=>/^\d{4}-(0[1-9]|1[012])$/.test(v);
const validDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const date=new Date(v+'T12:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===v};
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
 const stock = state.stock.map(product => ({ ...product, ...catalogue?.get(product.sku) }));
 const { lines, total } = quoteDraft(draft.rows, stock);
 const items = lines.map(({row, product, price, cents}, index) => {
  check(product && product.warehouses.some(warehouse => warehouse.name === row.warehouse),
   'Обновите позицию в корзине — ' + row.name + '.');
  check(num(row.qty) > 0 && (!row.unit || row.unit === (product.unit || 'м²')), 'Проверьте количество и единицу позиции «' + row.name + '».');
  check(!draft.prices || draft.prices[index] === price, 'Цена позиции «' + row.name + '» изменилась. Проверьте корзину.');
  if (price != null) num(price);
  return {
   ...row, name:product.name, unit:product.unit || 'м²', unitPrice:price,
   amount:cents == null ? null : cents / 100, prepayment:product.prepayment ?? null,
  };
 });
 if (total != null) num(total);
 const last = state.orders.reduce((largest, order) => {
  const number = /^ФС-(\d+)$/.exec(order.id);
  return number ? Math.max(largest, Number(number[1])) : largest;
 }, 0);
 check(Number.isSafeInteger(last + 1), 'Не удалось присвоить номер заказу.');
 const order = {
  id:'ФС-' + (last + 1), shop, seller:staff ? '' : user.id, createdBy:user.id, draftToken:token,
  reference, items, amount:total, paidAmount:0, status:sentStatus, date:minskDay(now), saleDate:'', revision:1,
 };
 state.orders.push(order);
 return order;
}

export function apply(s,u,a){
 const admin=u.role==='admin',director=u.role==='director';
 if(a.type==='order-note'){
  const author=admin?u:s.people.find(p=>p.shop===u.shop&&p.id===u.id&&!p.pending);
  check(admin||((director||u.role==='seller')&&author&&u.shop===a.shop),'Нет доступа к заказу');
  const order=s.orders.find(o=>o.shop===a.shop&&o.id===a.orderId);
  check(order,'Заказ не найден');
  const id=word(a.noteId), text=word(a.text,1200);
  const notes=order.notes||[];
  const existing=notes.find(note=>note.id===id);
  if(existing){check(existing.author===u.id&&existing.text===text,'Комментарий уже изменился');return}
  check(isOpenOrder(order),'Заказ уже закрыт');
  order.notes=[...notes,{id,author:u.id,name:admin?'Флорсток':author.name,text,at:new Date().toISOString()}];
  return;
 }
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
  const prepayment = percent == null || percent === '' ? null : num(Number(percent),100);
  let pack = prior.get(sku)?.pack ?? null;
  if ([x.packarea, x.packboards, x.packsale].some(value => value != null && value !== '')) {
   const area = Number(String(x.packarea).replace(',', '.'));
   const boards = Number(x.packboards);
   check(Number.isFinite(area) && area > 0 && Number.isSafeInteger(boards) && boards > 0 &&
    ['packs','boards'].includes(x.packsale), 'Проверьте площадь пачки, количество досок и способ продажи');
   pack = {area, boards, split: x.packsale === 'boards'};
  }
  const unit = x.unit || prior.get(sku)?.unit;
  return {sku,name:word(x.name),type:word(x.type||'Покрытие'),qty:fixed(x.qty,3),price:x.price==null?null:fixed(x.price,2),source,pack,supplyType,prepayment,...(unit && {unit:word(unit)}),exampleTerms: !!prior.get(sku)?.exampleTerms && (x.supplytype === undefined || x.prepayment === undefined)};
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
 const unpriced=(previous?.inquiryId || previous?.items?.length) && o.amount==null;
 check(!unpriced||!['Отгружен','Возврат'].includes(status),'Укажите сумму перед отгрузкой');
 const line=previous?.items?.length ? {} : {sku:word(o.sku),name:word(o.name),qty:previous?.inquiryId?previous.qty:fixed(o.qty,3)};
 const row={...previous,...line,id,shop:o.shop,seller:o.seller||'',amount:unpriced?null:fixed(o.amount,2),status,date:o.date,saleDate:o.saleDate||'',revision:o.revision};
 if(idx<0 && o.reference!==undefined) row.reference=orderReference(o.reference);
 if(idx<0 && o.unit) row.unit=word(o.unit);
 if(o.prepayment!==undefined) row.prepayment=o.prepayment===null?null:fixed(num(o.prepayment,100),2);
 if(o.paidAmount!==undefined) row.paidAmount=fixed(o.paidAmount,2);
 if(o.shipBy!==undefined) {
  check(o.shipBy===''||validDate(o.shipBy),'Проверьте срок отгрузки');
  row.shipBy=o.shipBy;
 }
 if(idx<0)s.orders.push(row);else s.orders[idx]=row;return}
 throw Error('Неизвестное действие')
}
export function totals(orders,m){const sold=orders.filter(x=>x.status==='Отгружен'&&validDate(x.saleDate)&&x.saleDate.slice(0,7)===m);return {sales:sold.reduce((a,x)=>a+Math.round(x.amount*100),0)/100,points:sold.reduce((a,x)=>a+Math.floor(x.amount/100),0),sold}}
