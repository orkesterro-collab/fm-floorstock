import { berry, hasBerry, managesBerry } from './brand-training.js';
import { demoOrderProducts } from './demo-order-products.js';
import { orderItems } from './order-items.js';
import { attentionLabels, isOpenOrder, missedAlert, overdueOrderDeadline, paymentAlert, shippedStatus, shippingAlert, validDate } from './order-status.js';
import { dispatchView } from './picking.js';
import { shiftDay } from './warehouse-load.js';

export const salesIssues = [
  { id:'payment', title:'К оплате' },
  { id:'overdue', title:'Просрочен вывоз' },
  { id:'missed', title:'Срыв отгрузки' },
];
const sampleLaminate = new Map(demoOrderProducts.laminate.rows.map(([sku,name]) => [sku,name]));
const thousands = value => Math.round(value * 1000);
const addArea = (a,b) => (thousands(a) + thousands(b)) / 1000;
const documentKey = (shop,id) => JSON.stringify([shop,id]);
const metricNames = { order:['orderCount','orderedM2'], shipment:['shipmentCount','shippedM2'], return:['returnCount','returnedM2'] };

function isBrandLine(line) {
  if (line.brandId) return line.brandId === berry.id;
  if (line.utFolderId) return line.utFolderId === berry.folder;
  // Only the four exact original demo products have this implicit mapping in old order snapshots.
  return sampleLaminate.has(line.sku) && sampleLaminate.get(line.sku) === line.name;
}
function lineArea(line) {
  const unit = String(line.unit || 'м²').trim().toLowerCase();
  return /^[мm](²|2)$/.test(unit) && Number.isFinite(line.qty) && line.qty > 0 ? thousands(line.qty) / 1000 : 0;
}
function orderArea(order) {
  const lines = orderItems(order).filter(isBrandLine);
  return lines.length ? lines.reduce((sum,line) => addArea(sum,lineArea(line)),0) : null;
}

function eventsOnDocument(doc) {
  const lines = doc.items.filter(isBrandLine);
  if (!lines.length) return null;
  return { id:doc.id, shop:doc.shop, date:doc.date, type:doc.type,
    area:lines.reduce((sum,line) => addArea(sum,lineArea(line)),0),
    orders:[...new Set(lines.map(line => line.orderId).filter(Boolean))] };
}

// Preserve recorded shipments when an operator subsequently marks a full return.
// Completing a partially shipped order posts the remaining quantity once.
export function recordSalesTransition(state, previous, order) {
  const register = state.brandSales;
  if (!register || (order.status !== shippedStatus && order.status !== 'Возврат') || !validDate(order.saleDate)) return;
  const area = orderArea(order);
  if (area === null) return;
  if (previous?.status === order.status) {
    // Only the editor's final document moves when its date is corrected.
    const type = order.status === shippedStatus ? 'shipment' : 'return';
    const posted = register.documents.findLast(doc => doc.shop === order.shop && doc.editorOrder === order.id && doc.type === type);
    if (posted) {
      posted.date = order.saleDate;
      if (type === 'shipment') {
        const change = addArea(area,-(orderArea(previous) ?? area));
        posted.items[0].qty = Math.max(0,addArea(posted.items[0].qty,change));
      }
    }
    return;
  }
  let shipped = 0, returned = 0, hasShipment = false;
  for (const doc of register.documents) {
    if (doc.shop !== order.shop) continue;
    for (const line of doc.items) {
      if (line.orderId !== order.id || !isBrandLine(line)) continue;
      if (doc.type === 'shipment') { shipped = addArea(shipped,lineArea(line)); hasShipment = true; }
      if (doc.type === 'return') returned = addArea(returned,lineArea(line));
    }
  }
  function post(type, date, qty, revision) {
    const id = order.id + '/' + revision + (type === 'shipment' ? '/О' : '/В');
    if (!register.documents.some(doc => doc.shop === order.shop && doc.id === id && doc.type === type)) {
      register.documents.push({ id, shop:order.shop, editorOrder:order.id, type, date, items:[{ orderId:order.id, brandId:berry.id, qty, unit:'м²' }] });
    }
  }
  if (order.status === shippedStatus) {
    const remaining = addArea(area, returned - shipped);
    if (remaining > 0 || !hasShipment) post('shipment',order.saleDate,Math.max(0,remaining),order.revision);
    return;
  }
  if (previous?.status === shippedStatus && !hasShipment && validDate(previous.saleDate)) {
    shipped = orderArea(previous) ?? area;
    post('shipment',previous.saleDate,shipped,previous.revision);
  }
  if (shipped > returned) post('return',order.saleDate,addArea(shipped,-returned),order.revision);
}

export function brandSalesLedger(state, user, today) {
  if (!managesBerry(user)) return null;
  const shops = state.shops.filter(hasBerry).map(({id,name}) => ({id,name}));
  const allowed = new Set(shops.map(shop => shop.id));
  const register = state.brandSales || {};
  const events = [], issues = [], covered = {shipment:new Set(),return:new Set()}, documents = new Set();
  for (const doc of register.documents || []) {
    if (!allowed.has(doc.shop) || !['shipment','return'].includes(doc.type) || !validDate(doc.date) || doc.date > today) continue;
    const key = JSON.stringify([doc.shop,doc.type,doc.id]);
    if (documents.has(key)) continue;
    const event = eventsOnDocument(doc);
    if (!event) continue;
    documents.add(key);
    events.push(event);
    for (const id of event.orders) covered[doc.type].add(documentKey(doc.shop,id));
  }
  const bookings = new Map();
  for (const shop of shops) bookings.set(shop.id,dispatchView(state.orders,state.pickingRequests || [],shop.id).byOrder);
  for (const order of state.orders) {
    if (!allowed.has(order.shop) || !validDate(order.date) || order.date > today) continue;
    const area = orderArea(order);
    if (area === null) continue;
    events.push({id:order.id, shop:order.shop, type:'order', date:order.date, area});
    const legacyType = order.status === shippedStatus ? 'shipment' : order.status === 'Возврат' ? 'return' : null;
    if (legacyType && validDate(order.saleDate) && order.saleDate <= today && !covered[legacyType].has(documentKey(order.shop,order.id))) {
      events.push({id:order.id,shop:order.shop,type:legacyType,date:order.saleDate,area,orders:[order.id]});
    }
    if (!isOpenOrder(order)) continue;
    const booking = bookings.get(order.shop)?.get(order.id);
    const labels = attentionLabels(order,today,booking);
    const base = { shop:order.shop, order:order.id, reference:order.reference || '' };
    if (labels.includes(paymentAlert)) issues.push({...base,type:'payment'});
    if (labels.includes(shippingAlert) && overdueOrderDeadline(order,order.shipBy,today)) issues.push({...base,type:'overdue',due:order.shipBy});
    if (labels.includes(missedAlert)) issues.push({...base,type:'missed',due:booking.date});
  }
  const plans = (register.plans || []).filter(p => allowed.has(p.shop) && p.brandId === berry.id);
  return {shops,events,issues,plans,asOf:today};
}

export function monthOffset(month, offset) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0,7);
}
function monthEnd(month) { return shiftDay(monthOffset(month,1) + '-01',-1); }
function counts() {
  return {orderCount:0,orderedM2:0,shipmentCount:0,shippedM2:0,returnCount:0,returnedM2:0,planM2:0,planCount:0};
}
function addEvent(row,event) {
  const [countField, areaField] = metricNames[event.type];
  row[countField]++;
  row[areaField] = addArea(row[areaField],event.area);
}
function addPlan(row,area) {
  row.planCount++;
  row.planM2 = addArea(row.planM2,area);
}
function periodRows(month,yearView) {
  if (yearView) return Array.from({length:12},(_,i) => {
    const key = month.slice(0,4) + '-' + String(i+1).padStart(2,'0');
    return {key, start:key+'-01', end:monthEnd(key), ...counts(), events:[]};
  });
  const end = monthEnd(month), rows = [];
  for (let start = month + '-01'; start <= end;) {
    const weekday = new Date(start+'T12:00:00Z').getUTCDay();
    const sunday = shiftDay(start,(7-weekday)%7);
    const last = sunday < end ? sunday : end;
    rows.push({key:start,start,end:last,...counts(),events:[]});
    start = shiftDay(last,1);
  }
  return rows;
}

export function salesReport(ledger, month, yearView = false, shopId = '') {
  const buckets = periodRows(month,yearView);
  const first = buckets[0].start, last = buckets.at(-1).end;
  const shops = ledger.shops.filter(shop => !shopId || shop.id === shopId);
  const perShop = new Map(shops.map(shop => [shop.id,{...shop,...counts(),issues:new Set()}]));
  const total = counts();
  for (const event of ledger.events) {
    const shop = perShop.get(event.shop);
    if (!shop || event.date < first || event.date > last) continue;
    const bucket = yearView ? buckets[Number(event.date.slice(5,7))-1] : buckets.find(b => event.date <= b.end);
    addEvent(shop,event); addEvent(total,event); addEvent(bucket,event);
    if (!yearView) bucket.events.push(event);
  }
  const byPlan = new Map();
  for (const plan of ledger.plans) {
    if (perShop.has(plan.shop) && plan.month >= first.slice(0,7) && plan.month <= last.slice(0,7) && Number.isFinite(plan.area) && plan.area >= 0)
      byPlan.set(documentKey(plan.shop,plan.month),plan);
  }
  for (const plan of byPlan.values()) {
    addPlan(perShop.get(plan.shop),plan.area); addPlan(total,plan.area);
  }
  const issues = ledger.issues.filter(issue => perShop.has(issue.shop));
  for (const issue of issues) perShop.get(issue.shop).issues.add(issue.order);
  return { total, shops:[...perShop.values()], issues, buckets, planSlots:shops.length * (yearView ? 12 : 1),
    netM2:addArea(total.shippedM2,-total.returnedM2) };
}
