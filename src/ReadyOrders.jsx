import { useEffect, useState } from 'react';
import { ClipboardList, Warehouse } from 'lucide-react';
import { dayMonth } from './stock-view';
import './ready-orders.css';

const orderPlural = new Intl.PluralRules('ru');
const orderWords = { one: 'заказ', few: 'заказа', many: 'заказов', other: 'заказов' };
const noSelection = { warehouse: '', ids: [] };

export default function ReadyOrders({ rows, requests, canCreate, groupByWarehouse = true, renderCards, onOpen }) {
  const [selection, setSelection] = useState(noSelection);
  const groups = new Map();
  for (const order of rows) {
    const warehouse = order.warehouse || '';
    if (!groups.has(warehouse)) groups.set(warehouse, []);
    groups.get(warehouse).push(order);
  }

  const active = new Map();
  const refused = new Map();
  for (const request of requests) {
    if (request.shop !== rows[0]?.shop) continue;
    for (const id of request.orderIds) {
      if (request.status !== 'refused') active.set(id, request);
      else if (!refused.has(id) || refused.get(id).createdAt < request.createdAt) refused.set(id, request);
    }
  }
  const selected = canCreate ? rows.filter(order => order.warehouse === selection.warehouse
    && selection.ids.includes(order.id) && !active.has(order.id)) : [];
  const selectedIds = selected.map(order => order.id);
  const selectedWarehouse = selected[0]?.warehouse;
  useEffect(() => {
    // An order can disappear after a search, a scope change or a request from another tab.
    if (selectedIds.length < selection.ids.length) {
      setSelection(selectedIds.length ? { warehouse: selectedWarehouse, ids: selectedIds } : noSelection);
    }
  }, [selectedIds, selectedWarehouse, selection.ids.length]);

  function toggle(order, checked) {
    const ids = checked ? [...selectedIds, order.id] : selectedIds.filter(id => id !== order.id);
    setSelection(ids.length ? { warehouse: order.warehouse, ids } : noSelection);
  }

  function controls(order) {
    const booking = active.get(order.id);
    const rejection = refused.get(order.id);
    const disabled = !order.warehouse || Boolean(selectedWarehouse && selectedWarehouse !== order.warehouse);
    if (booking) return <button type="button" className="picking-order-link"
      onClick={() => onOpen({ view: 'detail', id: booking.id })}>В заявке на {dayMonth(booking.date)}</button>;
    if (!canCreate && !rejection) return null;
    return <span className="ready-order-controls">
      {canCreate && <label className="ready-checkbox" title={!order.warehouse ? 'Склад отгрузки пока не указан'
        : disabled ? 'В одну заявку входят заказы одного склада' : undefined}>
        <input type="checkbox" checked={selectedIds.includes(order.id)} disabled={disabled}
          aria-label={'Выбрать заказ ' + order.id + ' на сборку'} onChange={event => toggle(order, event.target.checked)} />
      </label>}
      {rejection && <button type="button" className="picking-order-link picking-refused-link"
        onClick={() => onOpen({ view: 'detail', id: rejection.id })}>Отказ на {dayMonth(rejection.date)}</button>}
    </span>;
  }

  return <div className={'ready-orders' + (selected.length ? ' has-picking-selection' : '')}>
    <div className="ready-requests-bar">
      <button type="button" className="ready-requests-link" onClick={() => onOpen({ view: 'list' })}>
        <ClipboardList size={17} aria-hidden="true" />Заявки на сборку
      </button>
    </div>
    {(!groupByWarehouse || !rows.length) ? renderCards(rows, controls) :
    Array.from(groups, ([warehouse, orders]) => <section className="ready-warehouse" key={warehouse}>
      <h3><Warehouse size={16} aria-hidden="true" />{warehouse || 'Склад не указан'}</h3>
      {selectedWarehouse && warehouse && selectedWarehouse !== warehouse && <p className="ready-other-warehouse">Для отдельной заявки</p>}
      {renderCards(orders, controls)}
    </section>)}
    {selected.length > 0 && <div className="ready-dispatch-bar">
      <button type="button" className="primary-button" onClick={() => onOpen({
        view: 'create', warehouse: selectedWarehouse, orderIds: selectedIds,
      })}>На сборку · {selected.length} {orderWords[orderPlural.select(selected.length)]}</button>
    </div>}
  </div>;
}
