import { sentStatus, readyStatus, cancelledStatus, openStages } from './order-status.js';

const stages = {new:sentStatus, accepted:'Принят', ready:readyStatus, cancelled:cancelledStatus};
export const panelOrigin = 'https://panel.floorstock.by';

// Only explicit new checkouts are eligible. No history, names entered during
// registration, project details, comments, prices or contacts go to Panel.
export function markForPanel(order, shop) {
  order.panel ??= {
    shop: ['p-101','p-102'].includes(shop?.id) ? shop.name : 'Тестовый магазин',
    createdAt: new Date().toISOString(),
    received: '',
  };
  return order;
}

export function toPanelOrder(order) {
  if (!order.panel) throw new Error('В обмен попадают только новые заказы.');
  return {
    id:order.id, shop:order.panel.shop, createdAt:order.panel.createdAt,
    items:order.items.map(({sku,name,warehouse,qty,unit}) => ({sku,name,warehouse,qty,unit})),
  };
}

export function matchesReceipt(order, receipt) {
  return !!order.panel && order.id === receipt?.id && order.panel.createdAt === receipt.createdAt
    && order.panel.shop === receipt.shop && Object.hasOwn(stages, receipt.status);
}

export function applyReceipts(orders, receipts) {
  let changed = false;
  for (const order of orders) {
    if (!order.panel) continue;
    const receipt = receipts.find(r => matchesReceipt(order, r));
    if (!receipt) continue;
    const next = stages[receipt.status];
    const previous = stages[order.panel.received];
    if (previous === cancelledStatus || (previous && next !== cancelledStatus &&
      openStages.indexOf(previous) > openStages.indexOf(next))) continue;
    if (order.panel.received !== receipt.status) {
      order.panel.received = receipt.status;
      changed = true;
    }
    // Cancellations originate in FM and must pass FM's operator and booking rules.
    if (openStages.includes(order.status) && openStages.indexOf(next) > openStages.indexOf(order.status)) {
      order.status = next;
      order.revision++;
      changed = true;
    }
  }
  return changed;
}

export async function exchangeRequest(body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(panelOrigin + '/fm-exchange-v1.php', {
      method:'POST', credentials:'include', cache:'no-store', redirect:'error',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal:controller.signal,
    });
    const data = await response.json();
    if (!response.ok || data?.ok !== true || data.oneCEnabled !== false || !Array.isArray(data.orders)) {
      throw new Error('Обмен недоступен');
    }
    return data.orders;
  } finally { clearTimeout(timeout); }
}

export const pending = order => order.panel && (!order.panel.received ||
  (order.status === cancelledStatus && order.panel.received !== 'cancelled'));

// A session can expire independently of local storage. Never replay a
// previously acknowledged order into another session, even on manual refresh.
export async function synchronize(orders, receive, request = exchangeRequest) {
  let receipts = await request({action:'list'});
  const failed = [];
  for (const row of orders.filter(pending)) {
    try {
      let match = receipts.find(r => matchesReceipt(row, r));
      if (!match && !row.panel.received) {
        receipts = await request({action:'create', order:toPanelOrder(row)});
        match = receipts.find(r => matchesReceipt(row, r));
        if (!match) throw new Error('Нет подтверждения');
      }
      if (row.status === cancelledStatus && match && match.status !== 'cancelled') {
        receipts = await request({action:'cancel', id:row.id});
        if (!receipts.some(r => matchesReceipt(row, r) && r.status === 'cancelled')) throw new Error('Отмена не подтверждена');
      }
    } catch { failed.push(row.id); }
  }
  await receive(receipts);
  return {failed, receipts};
}
