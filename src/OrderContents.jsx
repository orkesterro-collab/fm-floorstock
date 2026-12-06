import { orderItems, orderLineName, referenceLimit } from './order-items';
import ProductName from './ProductName';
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
        <span className="order-line-name"><ProductName item={line} compact={orderLineName(line)} /></span>
        <span className="order-line-qty">{quantity.format(line.qty)} {line.unit || 'м²'}</span>
      </li>)}
    </ul>;
  }
  return <table className="order-detail-items" aria-label={'Состав и стоимость заказа ' + order.id + ' в BYN'}>
    <thead><tr><th scope="col">Товар</th><th scope="col">Кол-во</th><th scope="col">Опт</th><th scope="col">Сумма</th></tr></thead>
    <tbody>{items.map((line, index) => {
      const itemInfo = [line.sku, line.warehouse !== order.warehouse && line.warehouse].filter(Boolean).join(' · ');
      return <tr key={index}>
        <th scope="row"><ProductName item={line} compact={line.name || line.sku} showSku={false} />{itemInfo && <small>{itemInfo}</small>}</th>
        <td>{quantity.format(line.qty)} <span className="order-item-unit">{line.unit || 'м²'}</span></td>
        <td>{priceText(line.unitPrice)}{showCosts && Number.isFinite(line.unitCost) &&
          <small><abbr title="Себестоимость за единицу">Себ.</abbr> {priceText(line.unitCost)}</small>}</td>
        <td><strong>{priceText(line.amount)}</strong></td>
      </tr>;
    })}</tbody>
  </table>;
}
