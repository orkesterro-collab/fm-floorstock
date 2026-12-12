import { useEffect, useState } from 'react';
import { CircleAlert, ClipboardList, Warehouse, X } from 'lucide-react';
import { dayMonth } from './stock-view';
import './ready-orders.css';

const orderPlural = new Intl.PluralRules('ru');
const orderWords = { one: 'заказ', few: 'заказа', many: 'заказов', other: 'заказов' };
const noSelection = { warehouse: '', ids: [] };

export default function ReadyOrders({ rows, eligibleRows = rows, requests, canCreate, renderCards, onOpen }) {
  const [selection, setSelection] = useState(noSelection);
  const groups = new Map();
  for (const order of rows) {
    const warehouse = order.warehouse || '';
    if (!groups.has(warehouse)) groups.set(warehouse, []);
    groups.get(warehouse).push(order);
  }

  const refused = new Map();
  for (const request of requests) {
    if (request.status !== 'refused' || request.shop !== rows[0]?.shop) continue;
    for (const id of request.orderIds) {
      if (!refused.has(id) || refused.get(id).createdAt < request.createdAt) refused.set(id, request);
    }
  }
  // Search and warehouse filters hide rows without changing their eligibility.
  const selected = canCreate ? eligibleRows.filter(order => order.warehouse === selection.warehouse
    && selection.ids.includes(order.id)) : [];
  const selectedIds = selected.map(order => order.id);
  const selectedWarehouse = selected[0]?.warehouse;
  const visibleIds = new Set(rows.map(order => order.id));
  const hidden = selected.filter(order => !visibleIds.has(order.id));
  useEffect(() => {
    // Remove orders that left the user's scope or are no longer available.
    if (selectedIds.length < selection.ids.length) {
      setSelection(selectedIds.length ? { warehouse: selectedWarehouse, ids: selectedIds } : noSelection);
    }
  }, [selectedIds, selectedWarehouse, selection.ids.length]);

  function toggle(order, checked) {
    const ids = checked ? [...selectedIds, order.id] : selectedIds.filter(id => id !== order.id);
    setSelection(ids.length ? { warehouse: order.warehouse, ids } : noSelection);
  }

  function controls(order) {
    const rejection = refused.get(order.id);
    const rejectionTitle = rejection && 'Отказ на ' + dayMonth(rejection.date);
    const disabled = !order.warehouse || Boolean(selectedWarehouse && selectedWarehouse !== order.warehouse);
    if (!canCreate && !rejection) return null;
    return <span className="ready-order-controls">
      {canCreate && <label className="ready-checkbox" title={!order.warehouse ? 'Склад отгрузки пока не указан'
        : disabled ? 'В одну заявку входят заказы одного склада' : undefined}>
        <input type="checkbox" checked={selectedIds.includes(order.id)} disabled={disabled}
          aria-label={'Выбрать заказ ' + order.id + ' на сборку'} onChange={event => toggle(order, event.target.checked)} />
      </label>}
      {rejection && <button type="button" className="picking-order-link picking-refused-link"
        title={rejectionTitle} aria-label={rejectionTitle + ' · ' + order.id}
        onClick={() => onOpen({ view: 'detail', id: rejection.id })}><CircleAlert size={14} aria-hidden="true" /></button>}
    </span>;
  }

  const history = <button type="button" className="ready-requests-link" onClick={() => onOpen({ view: 'list' })}>
    <ClipboardList size={14} aria-hidden="true" />История заявок
  </button>;
  return <div className={'ready-orders' + (selected.length ? ' has-picking-selection' : '')}>
    {!rows.length ? <><div className="ready-requests-bar">{history}</div>{renderCards(rows, controls)}</> :
    Array.from(groups, ([warehouse, orders], index) => <section className="ready-warehouse" key={warehouse}>
      <div className="ready-requests-bar">
        <h3><Warehouse size={15} aria-hidden="true" />{warehouse || 'Склад не указан'} · {orders.length}</h3>
        {selectedWarehouse && warehouse && selectedWarehouse !== warehouse && <span className="ready-other-warehouse">Для отдельной заявки</span>}
        {index === 0 && history}
      </div>
      {renderCards(orders, controls)}
    </section>)}
    {selected.length > 0 && <div className="ready-dispatch-bar" role="group" aria-label={'Сборка · ' + selectedWarehouse}>
      {hidden.length > 0 && <div className="ready-hidden">
        <span>Вне списка · {hidden.length}</span>
        {hidden.map(order => <button type="button" key={order.id} onClick={() => toggle(order, false)}
          aria-label={'Убрать из сборки ' + order.id}>{order.id}<X size={13} aria-hidden="true" /></button>)}
      </div>}
      <div className="ready-actions">
        <button type="button" className="ready-clear" onClick={() => setSelection(noSelection)}>Снять выбор</button>
        <button type="button" className="primary-button" onClick={() => onOpen({
          view: 'create', warehouse: selectedWarehouse, orderIds: selectedIds,
        })}>На сборку · {selected.length} {orderWords[orderPlural.select(selected.length)]}</button>
      </div>
    </div>}
  </div>;
}
