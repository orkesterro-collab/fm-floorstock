import test from 'node:test';
import assert from 'node:assert/strict';
import { berry } from '../src/brand-training.js';
import { brandSalesLedger, salesReport, recordSalesTransition } from '../src/brand-sales.js';
import { addDemoBrandSales } from '../src/demo-brand-sales.js';
import { demoOrderProducts } from '../src/demo-order-products.js';
import { readyStatus, sentStatus, shippedStatus } from '../src/order-status.js';
import { apply, empty, visible } from '../src/model.js';

const today = '2026-12-06', manager = {role:'brandManager',id:berry.manager};
const state = () => ({...empty(), shops:[{id:'p-101',name:'Первый'}, {id:'p-102',name:'Второй'}, {id:'x',name:'Без допуска',utFolderIds:[]}],
  brandSales:{version:1,plans:[],documents:[]}});
const line = (qty,extra = {}) => ({sku:'demo',name:'Товар',qty,unit:'м²',brandId:berry.id,...extra});
const order = (id,items,extra = {}) => ({shop:'p-101',status:sentStatus,date:'2026-09-16',id,items,revision:1,...extra});
const doc = (id,date,items,extra = {}) => ({type:'shipment',shop:'p-101',id,date,items,...extra});
const ledger = s => brandSalesLedger(s,manager,today);

test('manager report limits partners, brands and measurement units within each order', () => {
  const s = state();
  const [sku,name] = demoOrderProducts.laminate.rows[0];
  s.orders = [order('mix',[line(4.32),line(3.21,{brandId:undefined,utFolderId:berry.folder}),line(99,{brandId:'alpine'}),line(120,{unit:'пог. м'})]),
    order('kg',[line(5,{unit:'кг'})]), order('legacy',[{sku,name,qty:2,unit:'м2'}],{shop:'p-102'}),
    order('different folder',[{sku,name,qty:10000,utFolderId:'other'}]), order('different brand',[line(1,{sku,name,brandId:'spc'})]),
    order('sku collision',[{sku,name:'Новый товар',qty:60}]), order('blocked',[line(40)],{shop:'x'}),
    order('future',[line(100)],{date:'2027-01-01'})];
  const result = ledger(s);
  assert.deepEqual(result.shops.map(x => x.id),['p-101','p-102']);
  assert.deepEqual(result.events.map(e => e.id),['mix','kg','legacy']);
  assert.equal(salesReport(result,'2026-09').total.orderedM2,9.53);
  assert.equal(salesReport(result,'2026-09',false,'p-101').total.orderCount,2);
  assert.equal(salesReport(result,'2026-09',false,'x').total.orderedM2,0);
  const seller = {id:'123',role:'seller',shop:'p-101'};
  assert.equal(brandSalesLedger(s,seller,today),null);
  assert.equal(brandSalesLedger(s,{id:'other',role:'brandManager'},today),null);
  assert.equal(visible(s,seller).brandSales,undefined);
});

test('three partial deliveries, a combined waybill, duplicate import and return retain their own dates and units', () => {
  const s = state();
  s.orders = [order('A',[line(120)],{status:shippedStatus,saleDate:'2026-11-05'}),
    order('B',[line(12)],{date:'2026-10-05',status:shippedStatus,saleDate:'2026-10-08'}),
    order('A',[line(8)],{shop:'p-102',date:'2026-09-21',status:shippedStatus,saleDate:'2026-09-23'})];
  const first = doc('23','2026-09-23',[line(30,{orderId:'A'})]);
  s.brandSales.documents = [first,structuredClone(first),
    doc('23','2026-09-23',[line(8,{orderId:'A'})],{shop:'p-102'}),
    doc('08','2026-10-08',[line(50,{orderId:'A'}),line(12,{orderId:'B'}),line(19,{orderId:'B',brandId:'spc'})]),
    doc('05','2026-11-05',[line(40,{orderId:'A'})]),doc('ret','2026-11-12',[line(4.8,{orderId:'A'})],{type:'return'}),
    doc('future','2026-12-07',[line(250,{orderId:'A'})])];
  const log = ledger(s);
  const sep = salesReport(log,'2026-09',false,'p-101');
  assert.deepEqual([sep.total.orderCount,sep.total.orderedM2,sep.total.shipmentCount,sep.total.shippedM2],[1,120,1,30]);
  assert.deepEqual(sep.buckets.map(b => [b.start,b.end]),[['2026-09-01','2026-09-06'],['2026-09-07','2026-09-13'],
    ['2026-09-14','2026-09-20'],['2026-09-21','2026-09-27'],['2026-09-28','2026-09-30']]);
  assert.equal(sep.buckets[2].events[0].id,'A');
  const oct = salesReport(log,'2026-10');
  assert.deepEqual([oct.total.orderCount,oct.total.shipmentCount,oct.total.shippedM2],[1,1,62]);
  assert.deepEqual(oct.buckets.flatMap(b => b.events).find(e => e.type === 'shipment').orders,['A','B']);
  const nov = salesReport(log,'2026-11');
  assert.deepEqual([nov.total.orderCount,nov.total.shipmentCount,nov.total.shippedM2,nov.total.returnedM2,nov.netM2],[0,1,40,4.8,35.2]);
  const year = salesReport(log,'2026-12',true);
  assert.deepEqual([year.total.orderCount,year.total.orderedM2,year.total.shipmentCount,year.total.shippedM2,year.netM2],[3,140,4,140,135.2]);
  assert.equal(year.buckets[8].shippedM2,38);
});

test('current problems respect payment, due date, pickup confirmation, closed orders and store scope', () => {
  const s = state();
  const ready = (id,extra) => order(id,[line(10)],{status:readyStatus,shipBy:'2026-12-05',prepayment:50,amount:100,paidAmount:50,...extra});
  s.orders = [ready('late',{paidAmount:20}),ready('today',{shipBy:today}),ready('booked only',{shipBy:''}),
    ready('closed',{status:shippedStatus,saleDate:'2026-12-02',paidAmount:0}),
    ready('future',{shipBy:'2026-12-07'}),ready('other shop',{shop:'p-102',shipBy:'',paidAmount:0})];
  const booking = (id,date,status) => ({id,shop:'p-101',date,status,createdAt:'2026-12-01T10:00:00Z',orderIds:[id]});
  s.pickingRequests = [booking('late','2026-12-04','accepted'),booking('today',today,'accepted'),
    booking('booked only','2026-12-02','sent'),booking('closed','2026-12-01','accepted'),booking('future','2026-12-01','refused')];
  const data = ledger(s), past = salesReport(data,'2026-03'), now = salesReport(data,'2026-12',false,'p-101');
  assert.deepEqual(now.issues.map(i => [i.order,i.type]),[['late','payment'],['late','overdue'],['late','missed']]);
  assert.equal(past.issues.length,4);
  assert.equal(salesReport(data,'2026-12',false,'p-102').issues[0].order,'other shop');
  assert.equal(past.shops[0].issues.size,1);
});

test('plans aggregate in square metres and distinguish a missing target from zero', () => {
  const s = state();
  const plan = (shop,month,area,brandId=berry.id) => ({shop,month,area,brandId});
  s.plans = {'p-101/2026-09':70000};
  s.brandSales.plans = [plan('p-101','2026-09',90),plan('p-101','2026-09',100),plan('p-102','2026-09',25),
    plan('p-102','2026-09',500,'other'),plan('x','2026-09',2000), plan('p-101','2026-10',0)];
  const log = ledger(s);
  const sep = salesReport(log,'2026-09'), oct = salesReport(log,'2026-10'), year = salesReport(log,'2026-12',true);
  assert.deepEqual([sep.total.planM2,sep.total.planCount,sep.planSlots],[125,2,2]);
  assert.deepEqual([oct.total.planM2,oct.total.planCount,oct.planSlots],[0,1,2]);
  assert.deepEqual([year.total.planM2,year.total.planCount,year.planSlots],[125,3,24]);
  assert.equal(salesReport(log,'2026-09',false,'p-102').total.planM2,25);
});

test('the order editor posts only the outstanding metres, preserves shipment on return and ignores replay', () => {
  const s = state(), admin = {role:'admin',id:'fs'};
  const original = order('A',[line(120)],{status:readyStatus,amount:1000});
  s.orders.push(original);
  s.brandSales.documents.push(doc('partial','2026-09-23',[line(30,{orderId:'A'})]));
  const completion = {type:'order',order:{...original,status:shippedStatus,saleDate:'2026-10-08',revision:2}};
  apply(s,admin,completion);
  apply(s,admin,completion);
  assert.equal(s.brandSales.documents.length,2);
  assert.equal(salesReport(ledger(s),'2026-10').total.shippedM2,90);
  const correction = {type:'order',order:{...completion.order,saleDate:'2026-10-26',revision:3}};
  apply(s,admin,correction);
  assert.equal(ledger(s).events.find(event => event.type === 'shipment' && event.area === 90).date,'2026-10-26');
  const returned = {type:'order',order:{...original,status:'Возврат',saleDate:'2026-11-05',revision:4}};
  apply(s,admin,returned);
  apply(s,admin,returned);
  assert.equal(s.brandSales.documents.length,3);
  assert.equal(salesReport(ledger(s),'2026-11').netM2,-120);
  s.orders.push(order('old return',[line(21)],{status:'Возврат',saleDate:'2026-08-26'}));
  assert.equal(salesReport(ledger(s),'2026-08').netM2,-21);
  const old = order('old',[line(18)],{status:shippedStatus,saleDate:'2026-08-10'});
  recordSalesTransition(s,old,{...old,status:'Возврат',saleDate:'2026-10-12',revision:2});
  assert.equal(salesReport(ledger(s),'2026-08').total.shippedM2,18);
  assert.equal(salesReport(ledger(s),'2026-10').total.returnedM2,18);
});

test('demo upgrade is idempotent and the September order links to three different actual shipment dates', () => {
  const s = state();
  delete s.brandSales;
  s.people = [{id:'director',role:'director',shop:'p-102'}];
  addDemoBrandSales(s,today);
  const before = structuredClone(s);
  addDemoBrandSales(s,today);
  assert.deepEqual(s,before);
  const data = ledger(s);
  const issues = salesReport(data,'2026-09',false,'p-102').issues;
  assert.deepEqual(issues.map(i => i.type),['payment','overdue','missed']);
  assert.equal(issues.find(i => i.type === 'missed').due,'2026-12-05');
  const id = 'БА-2026-0916';
  assert.equal(data.events.find(e => e.type === 'order' && e.id === id)?.area,120);
  assert.deepEqual(data.events.filter(e => e.type === 'shipment' && e.orders.includes(id)).map(e => [e.date,e.area]).sort(),
    [['2026-09-23',30],['2026-10-08',50],['2026-11-05',40]]);
});
