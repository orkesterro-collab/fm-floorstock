import { productSpecs, workingName } from './product-description';

export default function ProductName({ item, compact = item.shortName || item.name || item.sku, compactSku = false, showSku = true }) {
  const sku = item.displaySku || item.sku;
  const specs = [showSku && sku, productSpecs(item)].filter(Boolean).join(' · ');
  return <>
    <span className="product-compact" title={item.name !== compact ? item.name : undefined}>{compactSku && sku ? sku + ' ' : ''}{compact}</span>
    <span className="product-work"><span className="product-work-title">{workingName(item)}</span>
      {specs && <span className="product-work-spec">{specs}</span>}
    </span>
  </>;
}
