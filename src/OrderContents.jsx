import { orderItems, referenceLimit } from './order-items';

const quantity = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 10 });

export function OrderReferenceField(props) {
  return <label className="field order-reference-field">
    <span>Ваш номер или пометка <small>необязательно</small></span>
    <input type="text" name="reference" maxLength={referenceLimit} autoComplete="off" placeholder="Например, 341 или Иванова" {...props} />
    <small>Пометку видят ваша компания и Флорсток.</small>
  </label>;
}

export default function OrderContents({ order, detailed = false }) {
  return <table className="order-contents" aria-label={'Состав заказа ' + order.id}>
    <tbody>{orderItems(order).map((line, index) => <tr key={index}>
      <th scope="row">{line.name}{detailed && <small>{[line.sku, line.warehouse].filter(Boolean).join(' · ')}</small>}</th>
      <td>{quantity.format(line.qty)} {line.unit || 'м²'}</td>
    </tr>)}</tbody>
  </table>;
}
