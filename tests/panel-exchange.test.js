import test from 'node:test';
import assert from 'node:assert/strict';
import { demo, placeDraftOrder, visible } from '../src/model.js';
import { exampleDraft } from '../src/order-items.js';
import { applyReceipts, exchangeRequest, markForPanel, synchronize, toPanelOrder } from '../src/panel-exchange.js';

function checkout() {
  const db = demo();
  const shop = db.shops[0], person = db.people.find(p => p.shop === shop.id && p.role === 'director');
  const draft = {token:'do-not-send', reference:'do-not-send', orderComment:'do-not-send', rows:exampleDraft(db.stock)};
  const order = markForPanel(placeDraftOrder(db, person, shop.id, draft), shop);
  const partner = visible(db, person).orders.find(r => r.id === order.id);
  return {db,order,partner,shop};
}

test('checkout uses a stable, minimal item list in the partner view', () => {
  const {db,order,partner,shop} = checkout();
  const wire = toPanelOrder(partner);
  assert.equal(wire.shop, shop.name);
  assert.deepEqual(Object.keys(wire), ['id','shop','createdAt','items']);
  assert.doesNotMatch(JSON.stringify(wire), /do-not-send|amount|price|notes|comment|phone|seller|email|address/i);
  assert.equal(wire.items.length,4);
  assert.equal(new Set(wire.items.map(i => i.warehouse)).size,2);
  assert.deepEqual(wire.items,order.items.map(({sku,name,warehouse,qty,unit})=>({sku,name,warehouse,qty,unit})));
  assert.deepEqual(toPanelOrder(markForPanel(order,shop)), wire);
  assert.throws(() => toPanelOrder(db.orders[0]));
});

test('apply matching responses only, keep changes monotonic and shipment final', () => {
  const {db,order} = checkout(), orig = structuredClone(db.orders.slice(0,-1));
  const remote = {...toPanelOrder(order), status:'accepted'};
  const apply = patch => applyReceipts(db.orders, [{...remote,...patch}]);
  for (const patch of [{id:'wrong'},{shop:'wrong'},{createdAt:'wrong'},{status:'invalid'}]) assert.equal(apply(patch), false);
  assert.equal(apply({}),true);
  assert.equal(order.status,'Принят');
  assert.equal(order.revision,2);
  assert.equal(apply({}),false);
  assert.equal(apply({status:'new'}),false);
  assert.equal(apply({status:'ready'}),true);
  assert.equal(order.status,'Готов к выдаче');
  order.status='Отгружен';
  assert.equal(apply({}),false);
  assert.equal(order.status,'Отгружен');
  assert.deepEqual(db.orders.slice(0,-1), orig);
});

test('lost response and retry do not duplicate orders or replay into an expired session', async () => {
  const {db,order} = checkout();
  let requests=[],server=[];
  const request = async body => {
    requests.push(body.action);
    if(body.action==='create') {
      server=[{...body.order,status:'new'}];
      throw new Error('lost response');
    }
    return server;
  };
  const sync = () => synchronize(db.orders, r => applyReceipts(db.orders,r), request);
  assert.deepEqual((await sync()).failed,[order.id]);
  assert.deepEqual((await sync()).failed,[]);
  server=[];
  await sync();
  assert.deepEqual(requests,['list','create','list','list']);
});

test('pending cancellation waits for operator, final cancellation reaches Panel once', async () => {
  const {db,order} = checkout();
  const receipt={...toPanelOrder(order),status:'accepted'};
  const calls=[];
  const sync=()=>synchronize(db.orders,r=>applyReceipts(db.orders,r),async data=>{
    calls.push(data);
    if (data.action==='cancel') receipt.status='cancelled';
    return [receipt];
  });
  await sync();
  order.cancellation={state:'pending'};
  await sync();
  assert.equal(receipt.status,'accepted');
  order.cancellation.state='approved';
  order.status='Отменён';
  await sync();
  await sync();
  assert.deepEqual(calls.filter(r=>r.action!=='list'),[{action:'cancel',id:order.id}]);
  assert.equal(order.panel.received,'cancelled');
  assert.equal(order.status,'Отменён');
});

test('only the dedicated demo API with disabled 1C may answer', async t => {
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://panel.floorstock.by/fm-exchange-v1.php');
    assert.equal(options.credentials,'include');
    assert.equal(options.redirect,'error');
    return {ok:true,json:async()=>({ok:true,orders:[],oneCEnabled:true})};
  });
  await assert.rejects(exchangeRequest({action:'list'}),/недоступен/);
});
