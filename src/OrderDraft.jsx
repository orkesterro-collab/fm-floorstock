import ProductTerms from './ProductTerms';
import ProductName from './ProductName';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronDown, Pencil, Trash2, Truck, X } from 'lucide-react';
import { stockForDisplay } from './stock-view';
import { packQuantity, fromSaleUnits, fulfillment } from './pack-quantity';
import { demoId } from './model';
import { exampleDraft, quoteDraft, sameProduct } from './order-items';
import { OrderNeededDateField, OrderReferenceField } from './OrderContents';
import { OrderCommentField } from './OrderNotes';
import './order-draft.css';

const changed = 'fm-draft-change';
const number = value => Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 10 });
const sameLine = (left, right) => sameProduct(left, right) && left.warehouse === right.warehouse;
const lineId = row => JSON.stringify([row.source, row.sku, row.warehouse]);

function subscribe(listener) {
  window.addEventListener('storage', listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(changed, listener);
  };
}

function readDraft(raw) {
  const saved = JSON.parse(raw || '[]');
  const value = Array.isArray(saved) ? { rows: saved, reference: '', token: '' } : saved;
  const rows = value?.rows;
  if (!Array.isArray(rows) || !rows.every(row => row && typeof row.sku === 'string'
    && typeof row.source === 'string' && typeof row.warehouse === 'string'
    && typeof row.name === 'string' && Number.isFinite(row.qty) && row.qty > 0)
    || typeof value.reference !== 'string' || typeof value.token !== 'string'
    || (value.orderComment !== undefined && typeof value.orderComment !== 'string')
    || (value.neededOn !== undefined && typeof value.neededOn !== 'string')) {
    throw new Error('Не удалось прочитать сохранённый заказ.');
  }
  const protectionReviews = Array.isArray(value.protectionReviews) ? value.protectionReviews.filter(key => typeof key === 'string') : [];
  return { orderComment: '', neededOn: '', ...value, protectionReviews };
}

export function useOrderDraft(userId, shopId) {
  const key = 'floorstock-order-draft-v1:' + JSON.stringify([shopId, userId]);
  const raw = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key); } catch { return null; }
  });
  const saved = useMemo(() => {
    try { return readDraft(raw); } catch { return { rows: [], reference: '', orderComment: '', neededOn: '', token: '' }; }
  }, [raw]);

  function lock(operation) {
    return navigator.locks ? navigator.locks.request(key, operation) : operation();
  }

  function storeDraft(value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {
      throw new Error('Не удалось сохранить корзину. Проверьте доступ к хранилищу браузера.');
    }
    window.dispatchEvent(new Event(changed));
  }

  function change(update) {
    return lock(() => {
      const current = readDraft(localStorage.getItem(key));
      const next = update(current);
      storeDraft({ ...next, token: demoId() });
    });
  }

  function save(row, original, checkProtections) {
    return change(current => {
      let rows = current.rows;
      if (original && !sameLine(original, row)) {
        if (rows.some(previous => sameLine(previous, row))) {
          throw new Error('Этот склад уже добавлен. Измените его строку в заказе.');
        }
        rows = rows.filter(previous => !sameLine(previous, original));
      }
      const index = rows.findIndex(previous => sameLine(previous, row));
      if (index === -1) rows.push(row);
      else rows[index] = row;
      const protectionReviews = checkProtections(rows, current.protectionReviews);
      return { ...current, rows, protectionReviews };
    });
  }

  function remove(row) {
    return change(current => {
      const rows = current.rows.filter(previous => !sameLine(previous, row));
      return { ...current, rows, protectionReviews: rows.length ? current.protectionReviews : [] };
    });
  }

  function loadExample(rows) {
    return change(current => {
      if (current.rows.length) throw new Error('В корзине уже есть позиции.');
      return { ...current, rows };
    });
  }

  function checkout({ reference, orderComment, neededOn }, place) {
    return lock(async () => {
      const current = readDraft(localStorage.getItem(key));
      if (!current.rows.length || current.reference !== reference || current.orderComment !== orderComment || current.neededOn !== neededOn
        || JSON.stringify(current.rows) !== JSON.stringify(saved.rows)) {
        throw new Error('Корзина изменилась. Проверьте её перед отправкой.');
      }
      if (!current.token) { current.token = demoId(); storeDraft(current); }
      const order = await place(current);
      if (readDraft(localStorage.getItem(key)).token === current.token) {
        localStorage.removeItem(key);
        window.dispatchEvent(new Event(changed));
      }
      return order;
    });
  }

  return { draft: saved.rows, reference: saved.reference, orderComment: saved.orderComment, neededOn: saved.neededOn, save, remove, loadExample, checkout,
    saveReference: reference => change(current => ({ ...current, reference })),
    saveNeededOn: neededOn => change(current => ({ ...current, neededOn })),
    saveComment: orderComment => change(current => ({ ...current, orderComment })) };
}

function Counter({ label, value, onValue, onStep, canSubtract, disabled = false }) {
  return <div className="pack-counter">
    <div className="counter-heading">{label}</div>
      <input disabled={disabled} aria-label={label} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={8}
        placeholder="0" value={value || ''} onChange={event => {
          if (/^\d*$/.test(event.target.value)) onValue(Number(event.target.value));
        }} />
    <button type="button" aria-label={'Убавить: ' + label} disabled={disabled || !canSubtract} onClick={() => onStep(-1)}>−</button>
    <button disabled={disabled} type="button" aria-label={'Добавить: ' + label} onClick={() => onStep(1)}>+</button>
  </div>;
}

export function QuantityForm({ item, original, draft, save, onSaved, inline = false }) {
  const errorId = useId();
  const previous = draft.find(row => sameProduct(row, item));
  const initialWarehouse = original?.warehouse || previous?.warehouse;
  const warehouses = item.warehouses;
  const first = warehouses.find(entry => entry.name === initialWarehouse) || warehouses.find(entry => entry.qty > 0) || warehouses[0];
  const [warehouse, setWarehouse] = useState(first?.name || '');
  const existing = draft.find(row => sameProduct(row, item) && row.warehouse === warehouse);
  const [amount, setAmount] = useState(existing ? number(existing.qty).replace(/\s/g, '') : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const available = warehouses.find(entry => entry.name === warehouse)?.qty || 0;
  const normalized = amount.trim().replace(',', '.');
  const requested = Number(normalized);
  const validArea = /^\d+(\.\d{1,10})?$/.test(normalized) && requested > 0;
  const unit = item.unit || 'м²';
  const [wholeOnly, setWholeOnly] = useState(() => !existing?.boards);
  const intendedQty = useRef(existing?.qty ?? 0);
  const pack = useMemo(() => item.pack && {...item.pack, split: item.pack.split && !wholeOnly}, [item.pack, wholeOnly]);
  const packLabel = pack?.label || 'уп.';
  const pieceLabel = pack?.piece || 'шт.';
  function savedUnits(row) {
    if (!pack || !Number.isInteger(row?.packs) || !Number.isInteger(row.boards)) return null;
    const units = row.packs * (pack.split ? pack.boards : 1) + row.boards;
    return fromSaleUnits(units, pack).qty === row.qty ? units : null;
  }
  const [manualUnits, setManualUnits] = useState(() => savedUnits(existing));
  const counts = pack && (manualUnits == null ? packQuantity(validArea ? requested : 0, pack) : fromSaleUnits(manualUnits, pack));
  const qty = counts ? counts.qty : requested;
  const {stockQty, factoryQty} = fulfillment(qty, available, pack);
  const perPack = pack?.split ? pack.boards : 1;

  function setUnits(value) {
    if (!Number.isSafeInteger(value) || value < 0) return;
    intendedQty.current = fromSaleUnits(value, pack).qty;
    setManualUnits(value);
    setAmount(String(intendedQty.current).replace('.', ','));
    setError('');
  }

  function changeMode(checked) {
    const nextPack = {...item.pack, split: !checked};
    const next = packQuantity(intendedQty.current, nextPack);
    setWholeOnly(checked);
    setManualUnits(next.units);
    setAmount(next.qty ? String(next.qty).replace('.', ',') : '');
    setError('');
  }

  function selectWarehouse(name) {
    setWarehouse(name);
    const row = draft.find(line => sameProduct(line, item) && line.warehouse === name);
    if (!original) { intendedQty.current = row?.qty ?? 0; setWholeOnly(!row?.boards); setManualUnits(null); setAmount(row ? number(row.qty).replace(/\s/g, '') : ''); }
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    if (!(pack ? validArea : /^\d+(\.\d{1,3})?$/.test(normalized)) || !Number.isFinite(qty) || qty <= 0) {
      setError('Введите количество в ' + unit + ' или число единиц отгрузки.');
      return;
    }
    setSaving(true);
    try {
      const result = await save({ sku: item.sku, source: item.source, displaySku: item.displaySku, name: item.name, qty, stockQty, factoryQty, warehouse, unit, packLabel, pieceLabel, ...(counts && {packs: counts.packs, boards: counts.boards, splitPacks: pack.split}) }, original);
      if (result !== null) onSaved?.();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <form className={inline ? 'draft-content draft-inline' : 'sheet-content draft-content'} onSubmit={submit}>
    {!inline && <div className="draft-product-heading">
      <h3><ProductName item={item} compactSku /></h3>
      <ProductTerms item={item} legend />
    </div>}
    <label className="field"><span>Склад</span>
      <span className="select-wrap"><select value={warehouse} onChange={event => selectWarehouse(event.target.value)}>
        {warehouses.map(entry => <option key={entry.name} value={entry.name} disabled={Boolean(original && entry.name !== original.warehouse && draft.some(line => sameProduct(line, item) && line.warehouse === entry.name))}>{entry.name} · доступно {number(entry.qty)} {unit}</option>)}
      </select><ChevronDown size={18} aria-hidden="true" /></span>
    </label>
    <label className="field"><span>Количество, {unit}</span>
      <input type="text" inputMode="decimal" autoComplete="off" maxLength={16} required placeholder="0" value={amount}
        onChange={event => { intendedQty.current = Number(event.target.value.replace(',', '.')) || 0; setManualUnits(null); setAmount(event.target.value); setError(''); }} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
    </label>
    {pack && <>
      {item.pack.split && <label className="pack-mode"><input type="checkbox" checked={wholeOnly}
        onChange={event => changeMode(event.target.checked)} />Кратно упаковкам</label>}
      <div className="pack-counters">
        {item.pack.split && <Counter label={pieceLabel} value={counts.boards} disabled={wholeOnly} canSubtract={counts.units > 0}
          onValue={value => setUnits(counts.packs * perPack + value)}
          onStep={step => setUnits(counts.units + step)} />}
        <Counter label={packLabel} value={counts.packs} canSubtract={counts.packs > 0}
          onValue={value => setUnits(value * perPack + counts.boards)}
          onStep={step => setUnits(counts.units + step * perPack)} />
      </div>
      <p className="draft-note">{pack.demo && 'Пример · '}1 {packLabel} = {number(pack.area)} {unit}{pack.split && ` · 1 ${pieceLabel} = ${number(pack.area / pack.boards)} ${unit}`}.</p>
      {validArea && <output className="draft-rounded">
        <span>{counts.packs} {packLabel}{counts.boards ? ` + ${counts.boards} ${pieceLabel}` : ''}</span>
        <strong>{number(qty)} {unit}</strong>
      </output>}
    </>}
    {factoryQty > 0 && <section className="draft-supply" role="status">
      <strong>Поставка с завода</strong>
      <p>{stockQty > 0 ? `Со склада — ${number(stockQty)} ${unit}. С завода — ${number(factoryQty)} ${unit}.` : 'Весь объём — с завода.'}</p>
    </section>}
    {error && <p id={errorId} className="form-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={saving} type="submit">
      <Truck size={16} aria-hidden="true" />
      {existing || original ? 'Сохранить' : inline ? 'В заказ' : 'Добавить'} {qty > 0 && Number.isFinite(qty) ? number(qty) + ' ' + unit : ''}
    </button>
  </form>;
}

const formatPrice = new Intl.NumberFormat('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const priceText = price => price == null ? '—' : formatPrice.format(price);

function DraftTable({ draft, stock, onEdit, onDelete }) {
  const { lines, total } = quoteDraft(draft, stock);
  return <table className="draft-table">
    <caption>Цены в BYN за единицу товара</caption>
    <thead><tr><th scope="col">Кол-во</th><th scope="col">Опт</th><th scope="col"><abbr title="Рекомендуемая розничная цена">РРЦ</abbr></th><th scope="col">Сумма</th></tr></thead>
    {lines.map(({row, product, base, price, cents}) => {
      const unit = row.unit || product?.unit || 'м²';
      const available = product?.warehouses.find(entry => entry.name === row.warehouse)?.qty || 0;
      return <tbody key={lineId(row)}>
        <tr><th colSpan={4} scope="rowgroup"><div className="draft-table-heading">
          <span><ProductName item={product || row} compactSku />
            <small className="draft-table-source">{row.warehouse}</small>
          </span>
          {product && <button className="square-button" onClick={() => onEdit(row)} aria-label={'Изменить ' + row.name}><Pencil size={16}/></button>}
          <button className="square-button" onClick={() => onDelete(row)} aria-label={'Удалить ' + row.name}><Trash2 size={16}/></button>
        </div></th></tr>
        <tr><td>{number(row.qty)} {unit}{row.packs != null && <small>{row.packs} {row.packLabel || 'уп.'}{row.boards > 0 && ` + ${row.boards} ${row.pieceLabel || 'шт.'}`}</small>}</td>
          <td><strong>{priceText(price)}</strong>{product?.promo != null && <small className="draft-promo">Акция {base != null && <del>{priceText(base)}</del>}</small>}</td>
          <td>{priceText(product?.retail)}</td><td><strong>{priceText(cents == null ? null : cents / 100)}</strong></td></tr>
        {(row.factoryQty > 0 || available < row.qty) && <tr><td colSpan={4} className="draft-table-source">
          {row.factoryQty > 0 ? `Со склада ${number(row.stockQty || 0)} ${unit} · с завода ${number(row.factoryQty)} ${unit}`
            : `Сейчас доступно ${number(available)} ${unit}`}</td></tr>}
      </tbody>;
    })}
    <tfoot><tr><th colSpan={3}>Итого, BYN</th><td>{priceText(total)}</td></tr>
      {total == null && <tr><td colSpan={4}>Для части позиций оптовая цена не указана.</td></tr>}</tfoot>
  </table>;
}

function useDraftText(stored, persist, setError) {
  const [typed, setTyped] = useState(null);
  const lastEdit = useRef(0);
  async function onChange(event) {
    const value = event.target.value;
    const edit = ++lastEdit.current;
    setTyped(value);
    try {
      await persist(value);
      if (edit === lastEdit.current) { setTyped(null); setError(''); }
    } catch (failure) { if (edit === lastEdit.current) setError(failure.message); }
  }
  return { value: typed ?? stored, onChange };
}

function DraftSheet({ panel, onClose, stock, draft, save, remove, reference, saveReference, orderComment, saveComment, neededOn, saveNeededOn, loadExample, onSubmit }) {
  const ref = useRef(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const referenceInput = useDraftText(reference, saveReference, setError);
  const commentInput = useDraftText(orderComment, saveComment, setError);
  const dateInput = useDraftText(neededOn, saveNeededOn, setError);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const examples = draft.length ? [] : exampleDraft(stock);
  const chosen = edit || panel.item;
  const raw = chosen && stock.find(row => sameProduct(row, chosen));
  const item = raw && stockForDisplay(raw);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    document.body.classList.add('draft-sheet-open');
    return () => { dialog.close(); document.body.classList.remove('draft-sheet-open'); };
  }, []);

  async function deleteRow(row) {
    try { await remove(row); setError(''); } catch (failure) { setError(failure.message); }
  }
  async function send() {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try { await onSubmit({ reference: referenceInput.value, orderComment: commentInput.value, neededOn: dateInput.value }); }
    catch (failure) { setError(failure.message); }
    finally { sendingRef.current = false; setSending(false); }
  }
  function close() { if (!sendingRef.current) onClose(); }
  return <dialog className="bottom-sheet draft-sheet" ref={ref} aria-labelledby="order-draft-heading"
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === ref.current && event.clientY < ref.current.getBoundingClientRect().top) close(); }}>
    <div className="sheet-grip" aria-hidden="true" />
    <header className="sheet-heading"><h2 id="order-draft-heading">{chosen ? 'В заказ' : 'Мой заказ'}</h2>
      <button className="square-button" type="button" disabled={sending} onClick={close} aria-label="Закрыть"><X size={20} /></button>
    </header>
    {chosen && (item
      ? <QuantityForm key={lineId(chosen)} item={item} original={edit} draft={draft} save={save} onSaved={() => edit ? setEdit(null) : onClose()} />
      : <p className="sheet-content">Этой позиции больше нет в остатках.</p>)}
    {!chosen && <div className="sheet-content draft-content">
      {draft.length === 0 && <div className="draft-empty"><span className="paper-driver" aria-hidden="true" /><p>Заказ пока пуст</p><small>Нажмите «+» рядом с нужным покрытием.</small>
        {examples.length === 4 && <button type="button" className="inline-link" onClick={async () => {
          try { await loadExample(examples); setError(''); } catch (failure) { setError(failure.message); }
        }}>Добавить пример на 4 позиции</button>}</div>}
      {draft.length > 0 && <fieldset className="draft-checkout" disabled={sending}>
        <div className="draft-reference">
          <OrderReferenceField {...referenceInput} placeholder="Например, 341" />
          <OrderNeededDateField value={dateInput.value} onInput={dateInput.onChange}
            onBlur={event => { if (event.target.value !== dateInput.value) dateInput.onChange(event); }} />
        </div>
        <DraftTable draft={draft} stock={stock} onEdit={setEdit} onDelete={deleteRow} />
        <OrderCommentField {...commentInput} />
        <p className="form-note">Тестовый заказ появится в Panel в этом браузере. Передадим номер, время, демомагазин и состав заказа по складам. Цены и комментарий останутся в FM. В 1С заказ не поступит.</p>
        <div className="draft-actions">
          <button className="secondary-button" type="button" onClick={close}>Продолжить подбор</button>
          <button className="primary-button" type="button" onClick={send}>{sending ? 'Отправляем…' : 'Отправить заказ'}</button>
        </div>
      </fieldset>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!draft.length && <button className="primary-button" type="button" onClick={close}>Продолжить подбор</button>}
    </div>}
  </dialog>;
}

export default function OrderDraft(props) {
  return props.panel ? <DraftSheet {...props} /> : null;
}
