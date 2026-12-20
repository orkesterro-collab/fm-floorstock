import ProductTerms, { PrepaymentTerm } from './ProductTerms';
import { QuantityForm } from './OrderDraft';
import { workingName, productSpecs } from './product-description';
import { useId, useMemo, useState, useSyncExternalStore } from 'react';
import { Package, PackageOpen, Warehouse, Factory, CreditCard, Check, ChevronDown, Info, Image, Layers, MessageSquare, Plus, Search, ShieldCheck, Truck, Upload, X } from 'lucide-react';
import { area, metres, dayMonth, stockForDisplay, stockSummary } from './stock-view';
import { productResourceUrl } from './product-resources';
import './stock-screen.css';
import LiveStock, {stockEnabled} from './LiveStock';

const timestamp = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Minsk',
});
const calendarDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
const retailFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const resources = [
  { field: 'photoUrl', label: 'Фото товара', icon: Image, empty: 'Фотографии этого товара пока не добавлены.' },
  { field: 'collectionUrl', label: 'Информация о коллекции', icon: Info, empty: 'Инструкции и документы коллекции пока не добавлены.' },
];

const stockKey = item => JSON.stringify([item.source, item.sku]);
const decor = new Map([['3456', 0], ['PP-208', 1], ['AF-304', 2], ['EV-115', 3], ['PP-220', 4], ['AF-312', 5], ['EV-101', 4]]);
const desktop = window.matchMedia('(min-width: 960px)');
function watchDesktop(listener) {
  desktop.addEventListener('change', listener);
  return () => desktop.removeEventListener('change', listener);
}

function StockIdentity({ item, full = false }) {
  const sample = item.exampleTerms ? decor.get(item.sku) : undefined;
  const title = item.shortName || (item.name === 'Spc Floor Granit Дуб мироока' ? 'Дуб мироока' : item.name);
  const pack = item.pack && area(item.pack.area, item.unit || 'м²') + '/' + (item.pack.label || 'уп.');
  const specs = full ? productSpecs(item) : [item.type, pack].filter(Boolean).join(' · ');
  return <>
    <span className="fm-swatch" data-decor={sample} aria-hidden="true">{sample == null && <Layers size={17} />}</span>
    <div className="inventory-identity">
      <h2 title={item.name}>{full ? workingName(item) : title}</h2>
      <p>{[item.displaySku, specs].filter(Boolean).join(' · ')}</p>
    </div>
  </>;
}

function StockDetails({ item, feed, today, onAsk, side, onClose }) {
  const [selectedResource, setSelectedResource] = useState(null);
  const noticeId = useId();
  const { reserved, factory, incoming } = item;
  const updated = Date.parse(feed);
  const names = new Set(item.warehouses.map(row => row.name));
  if (reserved) names.add(reserved.warehouse);
  if (incoming) names.add(incoming.warehouse);
  return <div className="inventory-details">
    {side && <header className="inventory-side-heading"><StockIdentity item={item} full />
      <button type="button" className="square-button" aria-label="Свернуть остатки" onClick={onClose}><X size={16} /></button>
    </header>}
    {!side && (item.workName || item.dimensions || item.shortName) &&
      <p className="inventory-specs">{[workingName(item), item.dimensions].filter(Boolean).join(' · ')}</p>}
    <table className="warehouse-table" aria-label="Остатки по складам">
      <thead><tr><th>{(item.supplier ? 'Склад, ' : 'Минск, ') + (item.unit || 'м²')}</th><th>Свободно</th><th>Резерв</th><th>Приход</th></tr></thead>
      <tbody>{Array.from(names, name => {
        const row = item.warehouses.find(warehouse => warehouse.name === name);
        return <tr key={name}><th scope="row">{name}</th>
          <td><strong>{row ? metres(row.qty) : '—'}</strong></td>
          <td>{row?.reservedQty != null ? metres(row.reservedQty) : reserved?.warehouse === name ? metres(reserved.qty) : '—'}</td>
          <td>{incoming?.warehouse === name ? <><strong>{metres(incoming.qty)}</strong><small>{incoming.date < today && 'План '}{dayMonth(incoming.date)}</small></> : '—'}</td>
        </tr>;
      })}</tbody>
    </table>
    {factory && <section className="factory-stock">
      <h3>Завод</h3>
      <dl>
        {factory.availableLabel && <div><dt>В наличии</dt><dd>{factory.availableLabel}</dd></div>}
        {factory.incomingDate && <div><dt>{factory.incomingDate < today ? 'План на' : 'Приход'} {dayMonth(factory.incomingDate)}</dt><dd>{area(factory.incomingQty)}</dd></div>}
        {factory.supplyFrom && <div><dt>Возможная поставка</dt><dd>{factory.supplyFrom >= today ? 'С ' + dayMonth(factory.supplyFrom) : 'Срок уточняется'}</dd></div>}
      </dl>
    </section>}
    <div className="warehouse-foot"><PrepaymentTerm item={item} />
      {Number.isFinite(updated) && <span>Обновлено {timestamp.format(updated)}</span>}
    </div>
    <div className="inventory-detail-actions">
      <div className="inventory-resources" role="group" aria-label="Материалы товара">
        {resources.map(resource => {
          const Icon = resource.icon;
          const content = <Icon size={19} aria-hidden="true" />;
          const href = productResourceUrl(item[resource.field]);
          return href
            ? <a key={resource.field} className="inventory-resource" href={href} target="_blank" rel="noopener noreferrer"
                aria-label={resource.label} title={resource.label + ' · откроется в новой вкладке'}>{content}</a>
            : <button key={resource.field} type="button" className="inventory-resource pending-resource"
                aria-label={resource.label} title={resource.label} aria-controls={noticeId} aria-expanded={selectedResource === resource}
                onClick={() => setSelectedResource(selectedResource === resource ? null : resource)}>{content}</button>;
        })}
      </div>
      <button type="button" className="inquiry-button" aria-label="Запрос логисту" aria-haspopup="dialog" onClick={() => onAsk(item, 'ask')}>
        <MessageSquare size={14} aria-hidden="true" />Логисту
      </button>
      <button type="button" className="inquiry-button" aria-label="Запрос на защиту" aria-haspopup="dialog" onClick={() => onAsk(item, 'protection')}>
        <ShieldCheck size={14} aria-hidden="true" />На защиту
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
    [CreditCard, 'Условия предоплаты — в раскрытой карточке товара'],
    [ChevronDown, 'Раскрыть или свернуть остатки по складам'],
    [Plus, 'Добавить товар в заказ'],
    [Check, 'В заказе. Рядом указано выбранное количество'],
  ];
  return <ul className="sheet-content stock-legend">{entries.map(([Icon, label]) =>
    <li key={label}><Icon size={20} aria-hidden="true" /><span>{label}</span></li>)}</ul>;
}

function StockCard({ item, selectedQty, onAdd, today, expanded, onToggle, detailId, children }) {
  const summary = stockSummary(item, today);
  const unit = item.unit || 'м²';
  const hasRetail = Number.isFinite(item.retail);
  const priceLabel = item.exampleRetail ? 'Пример розничной цены' : 'Розничная цена';
  return <article className="inventory-card">
    <div className="inventory-card-head">
      <StockIdentity item={item} />
      <span className="inventory-shipment">{summary || item.warehouses[0]?.name}</span>
      <PrepaymentTerm item={item} />
      <ProductTerms item={item} />
      <div className="inventory-figures">
        <strong className="inventory-availability">{area(item.qty, unit)}</strong>
        {hasRetail ? <span className="inventory-retail" title={priceLabel}>
          <span className="visually-hidden">{priceLabel}. </span>
          {retailFormat.format(item.retail)} <span className="inventory-price-unit">BYN/{unit}</span>
        </span> : <span className="inventory-status">{item.qty ? 'В наличии' : 'Нет на складе'}</span>}
        {item.supplier && <span className="inventory-source" title={item.source}>
          <Truck size={13} aria-hidden="true" />{item.source.replace(/^Поставщик · /, '')}
        </span>}
        {selectedQty > 0 && <span className="inventory-in-cart">В заказе · {area(selectedQty, unit)}</span>}
      </div>
      <button type="button" className="inventory-disclosure" aria-expanded={expanded} aria-controls={expanded ? detailId : undefined}
        aria-label={`${expanded ? 'Скрыть' : 'Показать'} остатки по складам: ${item.displaySku} ${item.name}`}
        onClick={onToggle}>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <button type="button" className="inventory-add" onClick={() => onAdd(item)} aria-haspopup="dialog"
        aria-label={`${selectedQty ? 'Изменить количество в заказе, ' + area(selectedQty, unit) : 'Добавить в заказ'}: ${item.displaySku} ${item.name}`}>
        {selectedQty ? <Check size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
      </button>
    </div>
    {children}
  </article>;
}

export default function StockScreen(props) {
  const [live, setLive] = useState(stockEnabled);
  if (!stockEnabled) return <DemoStock {...props}/>;
  return <>
    <div className="inventory-categories" role="group" aria-label="Источник данных">
      <button type="button" aria-pressed={live} onClick={()=>setLive(true)}>Остатки 1С</button>
      <button type="button" aria-pressed={!live} onClick={()=>setLive(false)}>Демо и корзина</button>
    </div>
    {live ? <LiveStock/> : <DemoStock {...props}/>}
  </>;
}

function DemoStock({ offline, stock, feeds = {}, draft = [], save, onAdd, onAsk, onImport }) {
  const [query, setQuery] = useState('');
  const [minimum, setMinimum] = useState('');
  const items = useMemo(() => stock.map(stockForDisplay), [stock]);
  const [category, setCategory] = useState('');
  const [opened, setOpened] = useState(null);
  const side = useSyncExternalStore(watchDesktop, () => desktop.matches);
  const detailId = useId();
  const categories = Array.from(new Set(items.map(item => item.type).filter(Boolean)));
  const activeCategory = categories.includes(category) ? category : '';
  const today = calendarDate.format(Date.now());
  const words = query.trim().toLocaleLowerCase('ru').split(/\s+/);
  const validMinimum = /^\d*(?:[.,]\d*)?$/.test(minimum) && Number.isFinite(Number(minimum.replace(',', '.')));
  const minQty = Number(minimum.replace(',', '.'));
  const matches = items.filter(item => {
    if (activeCategory && item.type !== activeCategory) return false;
    const terms = [item.sku, item.displaySku, item.name, item.shortName, workingName(item), productSpecs(item), item.type, item.source].join(' ').toLocaleLowerCase('ru');
    return validMinimum && (!minQty || !item.unit || item.unit === 'м²') && item.qty >= minQty && words.every(word => terms.includes(word));
  });

  const chosen = opened === false ? null : matches.find(item => stockKey(item) === opened) || matches[0];
  const selected = chosen && draft.filter(row => row.source === chosen.source && row.sku === chosen.sku);
  const details = chosen && <div key={stockKey(chosen)} id={detailId} className="inventory-panel">
    <StockDetails item={chosen} feed={feeds[chosen.source]} today={today} onAsk={onAsk}
      side={side} onClose={() => setOpened(false)} />
    {side && save && <QuantityForm key={JSON.stringify(selected)} item={chosen} draft={draft} save={save} inline />}
  </div>;

  function clearFilters() {
    setCategory('');
    setQuery('');
    setMinimum('');
  }

  return <section className="inventory-screen" aria-label="Остатки покрытий">
    <div className="inventory-search">
      <label className="search-field"><Search size={18} aria-hidden="true" />
        <input aria-label="Название или артикул" type="text" value={query} placeholder="Название или артикул" onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" aria-label="Очистить поиск" onClick={() => setQuery('')}><X size={15} /></button>}
      </label>
      <input className="inventory-minimum" aria-label="Минимальная площадь, м²" aria-invalid={!validMinimum} inputMode="decimal" placeholder="м² от" value={minimum} onChange={event => setMinimum(event.target.value)} />
    </div>
    {categories.length > 0 && <div className="inventory-categories" role="group" aria-label="Категория покрытия">
      {['', ...categories].map(type => <button type="button" key={type} aria-pressed={activeCategory === type}
        onClick={() => { setCategory(type); setOpened(null); }}>{type || 'Все'}</button>)}
    </div>}
    {!validMinimum && <p className="inventory-error" role="alert">Введите площадь в м², например 24,5.</p>}
    {offline && <p className="draft-note">Таблица недоступна. Показаны сохранённые условия.</p>}
    <div className="inventory-catalog">
      <div className="stock-list">
        {matches.map(item => <StockCard key={stockKey(item)} item={item} today={today} onAdd={onAdd}
          expanded={chosen === item} detailId={detailId} onToggle={() => setOpened(chosen === item ? false : stockKey(item))}
          selectedQty={draft.filter(row => row.sku === item.sku && row.source === item.source).reduce((sum, row) => sum + row.qty, 0)}>
          {!side && chosen === item && details}
        </StockCard>)}
        {matches.length > 0 && <footer className="inventory-summary">
          <div className="fm-workers" aria-hidden="true" />
          <span role="status">{matches.length} из {items.length} позиций
            {matches.some(item => item.exampleTerms && decor.has(item.sku)) && <small>Образцы декоров условные</small>}
          </span>
        </footer>}
      </div>
      {side && details}
    </div>
    {!matches.length && <div className="card inventory-empty"><Layers size={26} /><h2>Покрытия не найдены</h2>
      {(query || minimum || activeCategory) && <button className="inline-link" onClick={clearFilters}>Сбросить фильтры</button>}
    </div>}
    {onImport && <button className="inline-link inventory-import" onClick={onImport}><Upload size={16} />Загрузить CSV</button>}
  </section>;
}
