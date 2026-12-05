import ProductTerms from './ProductTerms';
import { useId, useMemo, useState } from 'react';
import { Package, PackageOpen, Warehouse, Factory, CreditCard, Check, ChevronDown, FolderOpen, Images, Layers, MessageSquare, Plus, Search, Upload, X } from 'lucide-react';
import { area, metres, dayMonth, stockForDisplay, stockSummary } from './stock-view';
import { productResourceUrl } from './product-resources';
import './stock-screen.css';

const timestamp = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Minsk',
});
const calendarDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
const resources = [
  { field: 'photoUrl', label: 'Фото', icon: Images, empty: 'Фотографии этого товара пока не добавлены.' },
  { field: 'collectionUrl', label: 'О коллекции', icon: FolderOpen, empty: 'Инструкции и документы коллекции пока не добавлены.' },
];

function positionLabel(n) {
  if (n % 100 >= 11 && n % 100 <= 14) return 'позиций';
  if (n % 10 === 1) return 'позиция';
  if (n % 10 >= 2 && n % 10 <= 4) return 'позиции';
  return 'позиций';
}

function StockDetails({ item, feed, today, onAsk }) {
  const [selectedResource, setSelectedResource] = useState(null);
  const noticeId = useId();
  const { reserved, factory, incoming } = item;
  const updated = Date.parse(feed);
  const names = new Set(item.warehouses.map(row => row.name));
  if (reserved) names.add(reserved.warehouse);
  if (incoming) names.add(incoming.warehouse);
  return <div className="inventory-details">
    <table className="warehouse-table" aria-label="Остатки по складам">
      <thead><tr><th>{(item.supplier ? 'Склад, ' : 'Минск, ') + (item.unit || 'м²')}</th><th>Свободно</th><th>Резерв</th><th>Приход</th></tr></thead>
      <tbody>{Array.from(names, name => {
        const row = item.warehouses.find(warehouse => warehouse.name === name);
        return <tr key={name}><th scope="row">{name}</th>
          <td><strong>{row ? metres(row.qty) : '—'}</strong></td>
          <td>{reserved?.warehouse === name ? metres(reserved.qty) : '—'}</td>
          <td>{incoming?.warehouse === name ? <><strong>{metres(incoming.qty)}</strong><small>{incoming.date < today && 'План '}{dayMonth(incoming.date)}</small></> : '—'}</td>
        </tr>;
      })}</tbody>
    </table>
    {factory && <section className="factory-stock">
      <h3>Завод · под заказ</h3>
      <dl>
        {factory.availableLabel && <div><dt>Сейчас на складе</dt><dd>{factory.availableLabel}</dd></div>}
        {factory.incomingDate && <div><dt>{factory.incomingDate < today ? 'План на' : 'Приход'} {dayMonth(factory.incomingDate)}</dt><dd>{area(factory.incomingQty)}</dd></div>}
        {factory.supplyFrom && <div><dt>Возможная поставка</dt><dd>{factory.supplyFrom >= today ? 'С ' + dayMonth(factory.supplyFrom) : 'Срок уточняется'}</dd></div>}
      </dl>
    </section>}
    <div className="warehouse-foot">{factory?.note && <span>{factory.note}</span>}
      {Number.isFinite(updated) && <span>Обновлено {timestamp.format(updated)}</span>}
    </div>
    <div className="inventory-detail-actions">
      <div className="inventory-resources" role="group" aria-label="Материалы товара">
        {resources.map(resource => {
          const Icon = resource.icon;
          const content = <><Icon size={16} aria-hidden="true" />{resource.label}</>;
          const href = productResourceUrl(item[resource.field]);
          return href
            ? <a key={resource.field} className="inventory-resource" href={href} target="_blank" rel="noopener noreferrer"
                title={resource.label + ' · откроется в новой вкладке'}>{content}</a>
            : <button key={resource.field} type="button" className="inventory-resource pending-resource"
                aria-controls={noticeId} aria-expanded={selectedResource === resource}
                onClick={() => setSelectedResource(selectedResource === resource ? null : resource)}>{content}</button>;
        })}
      </div>
      <button type="button" className="inquiry-button" aria-haspopup="dialog" onClick={() => onAsk(item)}>
        <MessageSquare size={16} aria-hidden="true" />Запрос логисту
      </button>
    </div>
    <p id={noticeId} className="inventory-resource-notice" role="status">
      {selectedResource && !productResourceUrl(item[selectedResource.field]) ? selectedResource.empty : ''}
    </p>
  </div>;
}

export function StockLegend() {
  const entries = [
    [Package, 'Отгрузка только целыми упаковками, банками и т. д.'],
    [PackageOpen, 'Можно брать упаковками и поштучно'],
    [Warehouse, 'Складской товар'],
    [Factory, 'Заказной товар — поставляем с завода под заказ'],
    [CreditCard, 'Предоплата указана в процентах. Прочерк — без предоплаты'],
    [ChevronDown, 'Раскрыть или свернуть остатки по складам'],
    [Plus, 'Добавить товар в заказ'],
    [Check, 'В заказе. Рядом указано выбранное количество'],
  ];
  return <ul className="sheet-content stock-legend">{entries.map(([Icon, label]) =>
    <li key={label}><Icon size={20} aria-hidden="true" /><span>{label}</span></li>)}</ul>;
}

function StockCard({ item, feed, selectedQty, onAdd, onAsk, today, initiallyExpanded }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const detailId = useId();
  const summary = stockSummary(item, today);
  return <article className="card inventory-card">
    <h2>{item.displaySku} {item.name}</h2>
    <div className="inventory-summary">
      <div>
        <p className="inventory-availability"><strong>{area(item.qty,item.unit)}</strong> {item.supplier && 'у поставщика'}</p>
        {!expanded && item.warehouses.length > 1 && <p className="inventory-shipment">
          {item.warehouses.map(warehouse => warehouse.name + ' ' + area(warehouse.qty,item.unit)).join(' · ')}
        </p>}
        {!expanded && summary && <p className="inventory-shipment">{summary}</p>}
        {!expanded && item.supplier && <p className="inventory-shipment">{item.source}</p>}
      </div>
      <div className="inventory-actions">
        <ProductTerms item={item} />
        <button type="button" className="inventory-disclosure" aria-expanded={expanded} aria-controls={detailId}
          aria-label={`${expanded ? 'Скрыть' : 'Показать'} остатки по складам: ${item.displaySku} ${item.name}`}
          onClick={() => setExpanded(!expanded)}>
          <ChevronDown size={20} aria-hidden="true" />
        </button>
        <button type="button" className="inventory-add" onClick={() => onAdd(item)}
          aria-label={`${selectedQty ? 'Изменить количество в заказе' : 'Добавить в заказ'}: ${item.displaySku} ${item.name}`}>
          {selectedQty ? <><Check size={16} aria-hidden="true" />{area(selectedQty,item.unit)}</> : <Plus size={20} aria-hidden="true" />}
        </button>
      </div>
    </div>
    <div id={detailId} hidden={!expanded}>
      {expanded && <StockDetails item={item} feed={feed} today={today} onAsk={onAsk} />}
    </div>
  </article>;
}

export default function StockScreen({ offline, stock, feeds = {}, draft = [], onAdd, onAsk, onInquiries, onImport }) {
  const [query, setQuery] = useState('');
  const [minimum, setMinimum] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [withSupply, setWithSupply] = useState(false);
  const items = useMemo(() => stock.map(stockForDisplay), [stock]);
  const today = calendarDate.format(Date.now());
  const words = query.trim().toLocaleLowerCase('ru').split(/\s+/);
  const validMinimum = /^\d*(?:[.,]\d*)?$/.test(minimum) && Number.isFinite(Number(minimum.replace(',', '.')));
  const minQty = Number(minimum.replace(',', '.'));
  const matches = items.filter(item => {
    const terms = [item.sku, item.displaySku, item.name, item.type, item.source].join(' ').toLocaleLowerCase('ru');
    return validMinimum && (!minQty || !item.unit || item.unit === 'м²') && item.qty >= minQty && words.every(word => terms.includes(word))
      && (!availableOnly || item.qty > 0)
      && (!withSupply || Boolean(stockSummary(item, today)));
  });

  function clearFilters() {
    setQuery('');
    setMinimum('');
    setAvailableOnly(false);
    setWithSupply(false);
  }

  return <section className="inventory-screen" aria-label="Остатки покрытий">
    <div className="inventory-search">
      <label className="search-field"><Search size={18} aria-hidden="true" />
        <input aria-label="Название или артикул" type="text" value={query} placeholder="Название или артикул" onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" aria-label="Очистить поиск" onClick={() => setQuery('')}><X size={15} /></button>}
      </label>
      <input className="inventory-minimum" aria-label="Минимальная площадь, м²" aria-invalid={!validMinimum} inputMode="decimal" placeholder="м² от" value={minimum} onChange={event => setMinimum(event.target.value)} />
    </div>
    {!validMinimum && <p className="inventory-error" role="alert">Введите площадь в м², например 24,5.</p>}
    <div className="inventory-filters" aria-label="Отбор по наличию">
      <button type="button" aria-pressed={availableOnly} onClick={() => setAvailableOnly(!availableOnly)}>{availableOnly && <Check size={14} />}В наличии</button>
      <button type="button" aria-pressed={withSupply} onClick={() => setWithSupply(!withSupply)}>{withSupply && <Check size={14} />}С поступлением</button>
    </div>
    <div className="inventory-count"><p role="status">{matches.length} {positionLabel(matches.length)}{matches.some(item => item.exampleTerms) && ' · Примеры условий'}</p>
      {onImport ? <button className="inline-link" onClick={onImport}><Upload size={16} />Загрузить CSV</button>
        : <button className="inline-link" onClick={onInquiries}>Мои запросы</button>}
    </div>
    {offline && <p className="draft-note">Таблица недоступна. Показаны сохранённые условия.</p>}
    <div className="stock-list">
      {matches.map((item, index) => <StockCard initiallyExpanded={index === 0} key={JSON.stringify([item.source, item.sku])} item={item} today={today} feed={feeds[item.source]} onAdd={onAdd} onAsk={onAsk}
        selectedQty={draft.filter(row => row.sku === item.sku && row.source === item.source).reduce((sum, row) => sum + row.qty, 0)} />)}
    </div>
    {!matches.length && <div className="card inventory-empty"><Layers size={26} /><h2>Покрытия не найдены</h2>
      {(query || minimum || availableOnly || withSupply) && <button className="inline-link" onClick={clearFilters}>Сбросить фильтры</button>}
    </div>}
  </section>;
}
