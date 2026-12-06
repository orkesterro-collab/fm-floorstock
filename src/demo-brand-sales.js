import { berry, hasBerry } from './brand-training.js';
import { readyStatus, shippedStatus } from './order-status.js';
import { shiftDay } from './warehouse-load.js';

// The second sample partner illustrates waybills combining orders and deliveries split across months.
export function addDemoBrandSales(state,today) {
  if (state.brandSales) return;
  const register = { version:1, plans:[], documents:[] };
  state.brandSales = register;
  const year = Number(today.slice(0,4));
  const shops = state.shops.filter(shop => ['p-101','p-102'].includes(shop.id) && hasBerry(shop));
  const partner = shops.find(shop => shop.id === 'p-102');
  const author = partner && state.people.find(p => p.shop === partner.id && p.role === 'director' && !p.pending);
  const taken = new Set(state.orders.filter(o => o.shop === partner?.id).map(o => o.id));
  const waybills = new Map();
  const unitPrice = 69.50, unitCost = 48;
  function addOrder(id,date,qty,legs,reference,shipBy = '') {
    if (!author || date > today || taken.has(id)) return;
    taken.add(id);
    const complete = legs.length > 0 && legs.every(leg => leg.day <= today);
    const amount = Math.round(qty * unitPrice * 100) / 100;
    const item = { sku:'62002712', name:'Ламинат Berry Alloc Chateau+ · Bloom Sand Natural', brandId:berry.id,
      unit:'м²', qty, amount, unitCost, unitPrice, warehouse:'СРП' };
    const order = { id, shop:partner.id, seller:author.id, date, reference, items:[item], amount, warehouse:'СРП',
      status:complete ? shippedStatus : readyStatus, saleDate:complete ? legs.at(-1).day : '',
      neededOn:shipBy || legs.at(-1)?.day || '', shipBy, revision:1, prepayment:50, paidAmount:legs.length ? amount : 0 };
    state.orders.push(order);
    for (const leg of legs) {
      if (leg.day > today) continue;
      const number = 'РН-' + leg.day + '-' + leg.batch;
      if (!waybills.has(number)) waybills.set(number,{id:number, shop:partner.id, type:'shipment',date:leg.day,items:[]});
      waybills.get(number).items.push({orderId:id,brandId:berry.id,qty:leg.qty,unit:'м²'});
    }
    return order;
  }
  for (let y = year-1; y <= year; y++) {
    for (let m = 1; m <= 12; m++) {
      const month = y + '-' + String(m).padStart(2,'0');
      for (const shop of shops) register.plans.push({shop:shop.id,brandId:berry.id,month,area:shop.id === 'p-101' ? 240 + m % 4 * 20 : 150 + m % 3 * 15});
      if (month > today.slice(0,7) || !author) continue;
      for (const [i,d] of ['02','10','22'].entries()) {
        const qty = 16 + (m*7+i*13)%29 + i * 0.24;
        const shippingDay = month + (i === 0 ? '-04' : '-25');
        addOrder('БА-' + month + '-' + (i+1),month+'-'+d,qty,[{day:shippingDay,qty,batch:'01'}],'Образцы и заказы салона');
      }
      if (m === 9) {
        for (const [i, d] of ['14','15','17','18'].entries()) {
          const qty = 16 + 3*i;
          addOrder('БА-' + month + '-Д' + (i+1),month+'-'+d,qty,[{day:month+'-25',qty,batch:'02'}],'Сентябрьская закупка');
        }
        const id = 'БА-' + y + '-0916';
        const added = addOrder(id,month+'-16',120,[
          {day:y+'-09-23',qty:30,batch:'03'}, {day:y+'-10-08',qty:50,batch:'03'}, {day:y+'-11-05',qty:40,batch:'03'},
        ],'Поставка в три этапа');
        if (added && y+'-11-12' <= today) register.documents.push({id:'ВЗ-'+y+'-1112',shop:partner.id,type:'return',date:y+'-11-12',
          items:[{orderId:id,brandId:berry.id,unit:'м²',qty:4.8}]});
      }
    }
  }
  addOrder('БА-В-'+today,shiftDay(today,-7),24,[],'Заказ витрины',shiftDay(today,-2));
  const missed = addOrder('БА-С-'+today,shiftDay(today,-8),18,[],'Пропущен согласованный вывоз',shiftDay(today,3));
  if (missed) {
    missed.paidAmount = missed.amount;
    const bookingDate = shiftDay(today,-1);
    const createdAt = shiftDay(today,-4)+'T09:00:00Z';
    state.pickingRequests ??= [];
    state.pickingRequests.push({id:'СБ-'+missed.id, shop:partner.id, author:author.id, orderIds:[missed.id], warehouse:missed.warehouse,
      date:bookingDate, mode:'planned', status:'accepted', createdAt, decidedAt:createdAt, decidedBy:'fs', comment:'', reason:''});
  }
  register.documents.push(...waybills.values());
}
