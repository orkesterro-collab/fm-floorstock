import { Warehouse, Factory, PackageOpen, Package, CreditCard, CircleHelp } from 'lucide-react';
import { metres } from './stock-view';

export default function ProductTerms({ item, legend = false }) {
  const TypeIcon = { Складской: Warehouse, Заказной: Factory }[item.supplyType] || CircleHelp;
  const ShipIcon = item.pack?.split ? PackageOpen : Package;
  const shipLabel = item.pack?.split ? "Упаковки и штуки" : "Только упаковки";
  const rate = Number.isFinite(item.prepayment) ? `${metres(item.prepayment)}%` : null;
  const paymentText = item.prepayment === 0 ? '—' : rate ?? 'Не указана';
  const paymentLabel = item.prepayment === 0 ? 'Без предоплаты' : rate ? `Предоплата ${rate}` : 'Предоплата не указана';
  if (legend) return <div className="draft-product-legend">
    <span><TypeIcon size={16} aria-hidden="true" /> — {item.supplyType || 'Тип не указан'}</span>
    {item.pack && <span><ShipIcon size={16} aria-hidden="true" /> — {item.pack.split ? 'Уп. и шт.' : 'Только упаковками'}</span>}
    <span><CreditCard size={16} aria-hidden="true" /> — {paymentLabel}</span>
  </div>;
  return <div className="inventory-terms">
    <div className="stock-kind-icons">
      {item.pack && <span role="img" aria-label={shipLabel} title={shipLabel}><ShipIcon size={17} /></span>}
      <span role="img" aria-label={item.supplyType || 'Тип не указан'} title={item.supplyType || 'Тип не указан'}>
        <TypeIcon size={18} aria-hidden="true" />
      </span>
    </div>
    <span role="img" aria-label={paymentLabel} title={paymentLabel}>
      <CreditCard size={16} aria-hidden="true" />{paymentText}
    </span>
  </div>;
}
