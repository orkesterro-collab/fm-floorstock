import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { InquiryList, InquirySheet } from './InquiryPanel';
import { updateInquiry } from './inquiries';

const exampleTime = new Date('2026-12-05T11:07:00Z');
const partner = { id: 'example-partner', name: 'Партнёр', shop: 'example-shop', role: 'director' };
const logist = { id: 'logist', role: 'logist' };
const product = { sku: '3456', source: '1С УТ · Минск', name: 'Spc Floor Granit Дуб мироока', unit: 'м²' };

function createExample() {
  const state = { shops: [{id: partner.shop, name: 'Магазин партнёра'}], people: [partner], stock: [product], inquiries: [], orders: [] };
  updateInquiry(state, partner, {
    type: 'protection', id: 'example-project', sku: product.sku, source: product.source,
    project: 'ЖК «Сосны», корпус 2', qty: 72.5, clientName: 'Ирина', clientPhoneLast4: '0042',
  }, null, new Date('2026-11-29T08:00:00Z'));
  const row = updateInquiry(state, partner, {
    type: 'ask', id: 'example', sku: product.sku, source: product.source, qty: 50,
    neededOn: '2026-12-31', comment: 'Нужен одной партии',
  }, null, new Date('2026-11-30T08:00:00Z'));
  updateInquiry(state, logist, {
    type: 'reply', id: row.id, revision: row.revision, kind: 'available', qty: 50,
    deliveryOn: '2026-12-24', decisionBy: '2026-12-10T15:00', comment: 'Все 50 м² можем привезти из одной партии.',
  }, null, exampleTime);
  return state;
}

export default function InquiryExample({ topic, base }) {
  const [sample, setSample] = useState(createExample);
  const [panel, setPanel] = useState(null);
  const [staffView, setStaffView] = useState(false);

  function readReply(request, replyIndex) {
    setSample(current => {
      const next = structuredClone(current);
      updateInquiry(next, partner, {type: 'read', id: request.id, replyIndex}, null, exampleTime);
      return next;
    });
  }
  function change(user, action) {
    const next = structuredClone(sample);
    updateInquiry(next, user, action, null, exampleTime);
    setSample(next);
  }
  function submit(values) {
    change(staffView ? logist : partner, { ...values, type: panel.mode, id: panel.row.id, revision: panel.row.revision });
    setPanel(null);
  }

  return <>
    <div className="example-tools">
      <small>Демо на 05.12.2026</small>
      <button type="button" className="inquiry-button" onClick={() => setStaffView(!staffView)}>
        <MessageSquare size={16} aria-hidden="true" />{staffView ? 'Посмотреть как партнёр' : topic === 'protection' ? 'Посмотреть как сотрудник' : 'Ответить как логист'}
      </button>
      {sample.inquiries.some(row => row.orderId || row.reply?.kind === 'acknowledged') &&
        <button type="button" className="inline-link" onClick={() => { setSample(createExample()); setStaffView(false); }}>Повторить пример</button>}
    </div>
    <InquiryList rows={sample.inquiries} topic={topic} base={base} viewer={staffView ? logist : partner}
      shops={sample.shops} people={sample.people} asOf={exampleTime} expandLatest
      onRead={readReply} onReply={row => setPanel({mode: 'reply', row})}
      onAcknowledge={row => change(logist, { type: 'acknowledge', id: row.id, revision: row.revision })}
      onConvert={row => setPanel({mode: 'convert', row})} />
    {panel && <InquirySheet panel={panel} product={product} asOf={exampleTime} onClose={() => setPanel(null)} onSubmit={submit} />}
  </>;
}
