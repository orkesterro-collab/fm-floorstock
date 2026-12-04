import { ChevronDown } from 'lucide-react';
import { money } from './model';
import { metres } from './stock-view';
import './partner-conditions.css';

const dayFormat = new Intl.NumberFormat('ru-RU', { style: 'unit', unit: 'day', unitDisplay: 'long' });
const days = value => value == null ? null : dayFormat.format(value);
const byn = value => value == null ? null : `${money(value)} BYN`;
const percent = value => value == null ? null : `${money(value)}%`;

function Term({ label, children, note }) {
  return <div className="partner-term">
    <dt>{label}</dt>
    <dd>{children ?? <span className="partner-term-unknown">Нет данных</span>}{note && <small>{note}</small>}</dd>
  </div>;
}

function AvailableLimit({ label, limit, totalLabel, zeroNote }) {
  const total = byn(limit?.total);
  const available = byn(limit?.available);
  if (totalLabel && available === null) return total && <Term label={totalLabel}>{total}</Term>;
  const note = limit?.total === 0 && limit?.available === 0 && zeroNote
    ? zeroNote : total && `${available ? 'из' : 'Лимит'} ${total}`;
  return <Term label={label} note={note}>{available}</Term>;
}

function WeeklyRate({ terms, partial = false }) {
  const rate = byn(terms.storageWeekRate);
  const area = terms.storageArea == null ? null : `${metres(terms.storageArea)} м²`;
  if (partial && rate === null) return area && <Term label="Метраж для тарифа">{area}</Term>;
  const note = !area && rate && !partial ? 'База расчёта не указана' : null;
  return <Term label="Тариф за неделю" note={note}>{rate && area ? `${rate} за ${area}` : rate}</Term>;
}

function ChangeNotes({ terms }) {
  return <>
    {terms.finalPayment && <p>{terms.finalPayment}</p>}
    {terms.cancellation && <p>{terms.cancellation}</p>}
    {terms.extension && <p>{terms.extension}</p>}
  </>;
}

function PromotionTerms({ terms }) {
  if (!terms || !Object.values(terms).some(value => value != null)) {
    return <p>Условия акций пока не указаны.</p>;
  }
  const prepayment = terms.prepaymentMode === 'product' ? 'По каждой позиции' : percent(terms.prepaymentPercent);
  return <>
    <dl>
      {prepayment != null && <Term label="Предоплата">{prepayment}</Term>}
      {terms.paymentDays != null && <Term label="Срок оплаты">{days(terms.paymentDays)}</Term>}
      {terms.reserveDays != null && <Term label="Резерв без оплаты">{days(terms.reserveDays)}</Term>}
      {terms.stockLimit && <AvailableLimit label="Доступно для резерва" totalLabel="Лимит резерва" limit={terms.stockLimit} />}
      {terms.factoryLimit && <AvailableLimit label="Доступно для заказа с завода" totalLabel="Лимит заказов с завода" limit={terms.factoryLimit} zeroNote="Только по предоплате" />}
      {terms.storageDays != null && <Term label="Бесплатное хранение">{days(terms.storageDays)}</Term>}
      <WeeklyRate terms={terms} partial />
    </dl>
    {terms.scope && <p>{terms.scope}</p>}
    {terms.storageFrom && <p>{terms.storageFrom}</p>}
    {terms.storageBilling && <p>{terms.storageBilling}</p>}
    <ChangeNotes terms={terms} />
  </>;
}

export default function PartnerConditions({ conditions }) {
  const title = 'Условия партнёра';
  if (!conditions) return <section className="card partner-conditions" aria-label={title}>
    <h2>{title}</h2><p className="partner-terms-empty">Для этого партнёра условия пока не указаны.</p>
  </section>;

  const { prepaymentMode, prepaymentPercent } = conditions;
  const prepayment = prepaymentMode === 'product' ? 'По каждой позиции' : percent(prepaymentPercent);

  return <section className="card partner-conditions" aria-label={title}>
    <header className="partner-terms-heading">
      <h2>{title}</h2>
      {conditions.isDemo && <span>Пример условий</span>}
    </header>
    <dl>
      <Term label="Резерв на складе без оплаты">{days(conditions.reserveDays)}</Term>
      <Term label="Предоплата">{prepayment}</Term>
      <AvailableLimit label="Доступно для резерва" limit={conditions.stockLimit} />
    </dl>
    <details className="partner-terms-details">
      <summary>Все условия<ChevronDown size={18} aria-hidden="true" /></summary>
      <p className="partner-terms-calendar">Сроки указаны в календарных днях.</p>
      <div className="partner-terms-group">
        <h3>Заказ с завода</h3>
        <dl><AvailableLimit label="Доступно без предоплаты" limit={conditions.factoryLimit} zeroNote="Только по предоплате" /></dl>
      </div>
      <div className="partner-terms-group">
        <h3>Хранение на складе</h3>
        <dl>
          <Term label="Бесплатно">{days(conditions.storageDays)}</Term>
          <WeeklyRate terms={conditions} />
        </dl>
        {conditions.storageFrom && <p>{conditions.storageFrom}</p>}
        {conditions.storageBilling && <p>{conditions.storageBilling}</p>}
      </div>
      <div className="partner-terms-group">
        <h3>Акционный товар</h3>
        <PromotionTerms terms={conditions.promotion} />
      </div>
      {(conditions.finalPayment || conditions.cancellation || conditions.extension) && <div className="partner-terms-group">
        <h3>Оплата и изменение заказа</h3>
        <ChangeNotes terms={conditions} />
      </div>}
    </details>
  </section>;
}
