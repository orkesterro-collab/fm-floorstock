import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { InquiryList, InquirySheet } from './InquiryPanel';
import { updateInquiry } from './inquiries';

const exampleTime = new Date('2026-12-05T11:07:00Z');
const partner = { id: 'example-partner', name: 'Партнёр', shop: 'example-shop', role: 'director' };
const logist = { id: 'logist', role: 'logist' };
const product = { sku: '3456', source: '1С УТ · Минск', name: 'Spc Floor Granit Дуб мироока', unit: 'м²' };

function createExample() {
  const state = { shops: [{id: partner.shop}], people: [partner], stock: [product], inquiries: [], orders: [] };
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

export default function InquiryExample() {
  const [sample, setSample] = useState(createExample);
  const [panel, setPanel] = useState(null);
  const row = sample.inquiries[0];

  function readReply(request, replyIndex) {
    setSample(current => {
      const next = structuredClone(current);
      updateInquiry(next, partner, {type: 'read', id: request.id, replyIndex}, null, exampleTime);
      return next;
    });
  }
  function submit(values) {
    const next = structuredClone(sample);
    updateInquiry(next, panel.mode === 'reply' ? logist : partner, {
      ...values, type: panel.mode, id: row.id, revision: panel.row.revision,
    }, null, exampleTime);
    setSample(next);
    setPanel(null);
  }

  return <>
    <div className="example-tools">
      <small>Демо на 05.12.2026</small>
      {row.orderId ? <button type="button" className="inquiry-button" onClick={() => setSample(createExample())}>Повторить пример</button>
        : <button type="button" className="inquiry-button" onClick={() => setPanel({mode: 'reply', row})}>
          <MessageSquare size={16} aria-hidden="true" />Ответить как логист
        </button>}
    </div>
    <InquiryList rows={sample.inquiries} viewerId={partner.id} asOf={exampleTime} expandLatest
      onRead={readReply} onConvert={request => setPanel({mode: 'convert', row: request})} />
    {panel && <InquirySheet panel={panel} product={product} asOf={exampleTime} onClose={() => setPanel(null)} onSubmit={submit} />}
  </>;
}
