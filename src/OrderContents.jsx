import { orderItems, orderLineName, referenceLimit } from './order-items';
import { minskDay } from './inquiries';

const quantity = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 10 });
const price = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const priceText = value => Number.isFinite(value) ? price.format(value) : '—';

export function OrderNeededDateField(props) {
  return <label className="field order-reference-field">
    <span>Желаемая дата поставки <small>необязательно</small></span>
    <input type="date" name="neededOn" min={minskDay()} {...props} />
  </label>;
}

export function OrderReferenceField(props) {
  return <label className="field order-reference-field">
    <span>Ваш номер или пометка <small>необязательно</small></span>
    <input type="text" name="reference" maxLength={referenceLimit} autoComplete="off" placeholder="Например, 341 или Иванова" {...props} />
    <small>Пометку видят ваша компания и Флорсток.</small>
  </label>;
}

export default function OrderContents({ order, detailed = false, showCosts = false }) {
  const items = orderItems(order);
  if (!detailed) {
    return <ul className="order-lines" aria-label={'Состав заказа ' + order.id}>
      {items.map((line, index) => <li key={index}>
        <span className="order-line-name" title={line.name}>{orderLineName(line)}</span>
        <span className="order-line-qty">{quantity.format(line.qty)} {line.unit || 'м²'}</span>
      </li>)}
    </ul>;
  }
  if (items.some(line => Number.isFinite(line.unitPrice))) {
    const costs = showCosts && items.some(line => Number.isFinite(line.unitCost));
    return <table className="draft-table order-prices" aria-label={'Состав и стоимость заказа ' + order.id}>
      <caption>Стоимость в BYN</caption>
      <thead><tr><th scope="col">Кол-во</th>
        {costs && <th scope="col"><abbr title="Себестоимость за единицу">Себест.</abbr></th>}
        <th scope="col">Опт</th><th scope="col">Сумма</th></tr></thead>
      {items.map((line, index) => <tbody key={index}>
        <tr><th colSpan={costs ? 4 : 3} scope="rowgroup">{line.name}
          <small>{[line.sku, line.warehouse].filter(Boolean).join(' · ')}</small>
        </th></tr>
        <tr><td>{quantity.format(line.qty)} {line.unit || 'м²'}</td>
          {costs && <td>{priceText(line.unitCost)}</td>}
          <td>{priceText(line.unitPrice)}</td><td><strong>{priceText(line.amount)}</strong></td></tr>
      </tbody>)}
    </table>;
  }
  return <table className="order-contents" aria-label={'Состав заказа ' + order.id}>
    <tbody>{items.map((line, index) => <tr key={index}>
      <th scope="row">{line.name}<small>{[line.sku, line.warehouse].filter(Boolean).join(' · ')}</small></th>
      <td>{quantity.format(line.qty)} {line.unit || 'м²'}</td>
    </tr>)}</tbody>
  </table>;
}
