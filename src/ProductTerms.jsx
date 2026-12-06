import { Warehouse, Factory, PackageOpen, Package, CreditCard, CircleHelp } from 'lucide-react';
import { metres } from './stock-view';

export function PrepaymentTerm({ item }) {
  const rate = item.prepayment;
  const label = rate === 0 ? 'Без предоплаты' : Number.isFinite(rate) ? `Предоплата ${metres(rate)}%` : 'Предоплата не указана';
  return <span className="product-prepayment"><CreditCard size={16} aria-hidden="true" />{label}</span>;
}

export default function ProductTerms({ item, legend = false }) {
  const TypeIcon = { Складской: Warehouse, Заказной: Factory }[item.supplyType] || CircleHelp;
  const ShipIcon = item.pack?.split ? PackageOpen : Package;
  const shipLabel = item.pack?.split ? "Упаковки и штуки" : "Только упаковки";
  if (legend) return <div className="draft-product-legend">
    <span><TypeIcon size={16} aria-hidden="true" /> — {item.supplyType || 'Тип не указан'}</span>
    {item.pack && <span><ShipIcon size={16} aria-hidden="true" /> — {item.pack.split ? 'Уп. и шт.' : 'Только упаковками'}</span>}
    <PrepaymentTerm item={item} />
  </div>;
  return <div className="stock-kind-icons">
    {item.pack && <span role="img" aria-label={shipLabel} title={shipLabel}><ShipIcon size={23} aria-hidden="true" /></span>}
    <span role="img" aria-label={item.supplyType || 'Тип не указан'} title={item.supplyType || 'Тип не указан'}>
      <TypeIcon size={23} aria-hidden="true" />
    </span>
  </div>;
}
