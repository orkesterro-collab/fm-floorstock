import { FileText } from 'lucide-react';
import { money } from './model';
import { metres } from './stock-view';
import './partner-conditions.css';

const dayFormat = new Intl.NumberFormat('ru-RU', { style: 'unit', unit: 'day', unitDisplay: 'long' });
const days = value => value == null ? null : dayFormat.format(value);
const byn = value => value == null ? null : `${money(value)} BYN`;
const percent = value => value == null ? null : `${money(value)}%`;
const prepayment = terms => terms.prepaymentMode === 'product' ? 'По каждой позиции' : percent(terms.prepaymentPercent);
const emptyMessage = 'Для этого партнёра условия пока не указаны.';

function FreeLimit({ limit }) {
  if (limit?.available == null) return 'Нет данных';
  if (limit.total == null) return byn(limit.available);
  return <>{money(limit.available)} <span className="partner-summary-total">из {byn(limit.total)}</span></>;
}

export default function PartnerConditions({ conditions }) {
  return <section className="partner-summary" aria-label="Условия партнёра">
    <div className="card partner-summary-sheet">
      <header className="partner-summary-heading">
        <h2>Условия партнёра</h2>
        {conditions?.isDemo && <span>Пример условий</span>}
      </header>
      {conditions ? <table aria-label="Краткие условия партнёра"><tbody>
        <tr><th scope="row">Резерв</th><td>{conditions.reserveDays == null ? 'Нет данных' : `${days(conditions.reserveDays)} без оплаты`}</td></tr>
        <tr><th scope="row">Предоплата</th><td>{conditions.prepaymentMode === 'product' ? 'По товару' : percent(conditions.prepaymentPercent) ?? 'Нет данных'}</td></tr>
        <tr><th scope="row">Лимит брони</th><td><FreeLimit limit={conditions.stockLimit} /></td></tr>
      </tbody></table> : <p className="partner-terms-empty">{emptyMessage}</p>}
    </div>
    {conditions && <a className="partner-summary-link" href="#conditions"><FileText size={15} aria-hidden="true" />Подробные условия</a>}
  </section>;
}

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
    ? zeroNote : total && `${available ? 'из' : 'Общий лимит'} ${total}`;
  return <Term label={label} note={note}>{available}</Term>;
}

function WeeklyRate({ terms, partial = false }) {
  const rate = byn(terms.storageWeekRate);
  const area = terms.storageArea == null ? null : `${metres(terms.storageArea)} м²`;
  if (partial && rate === null) return area && <Term label="Метраж для тарифа">{area}</Term>;
  const note = !area && rate && !partial ? 'База расчёта не указана' : null;
  return <Term label="Тариф за неделю" note={note}>{rate && area ? `${rate} за ${area}` : rate}</Term>;
}

function PromotionTerms({ terms }) {
  if (!terms || !Object.values(terms).some(value => value != null)) {
    return <p>Условия акций пока не указаны.</p>;
  }
  const advance = prepayment(terms);
  return <>
    {terms.scope && <p>{terms.scope}</p>}
    <dl>
      {advance != null && <Term label="Предоплата">{advance}</Term>}
      {terms.paymentDays != null && <Term label="Срок оплаты">{days(terms.paymentDays)}</Term>}
      {terms.reserveDays != null && <Term label="Резерв без оплаты">{days(terms.reserveDays)}</Term>}
      {terms.stockLimit && <AvailableLimit label="Доступно для резерва" totalLabel="Лимит резерва" limit={terms.stockLimit} />}
      {terms.factoryLimit && <AvailableLimit label="Доступно для заказа с завода" totalLabel="Лимит заказов с завода" limit={terms.factoryLimit} zeroNote="Только по предоплате" />}
      {terms.storageDays != null && <Term label="Бесплатное хранение">{days(terms.storageDays)}</Term>}
      <WeeklyRate terms={terms} partial />
    </dl>
    {terms.storageFrom && <p>{terms.storageFrom}</p>}
    {terms.storageBilling && <p>{terms.storageBilling}</p>}
    {terms.finalPayment && <p>{terms.finalPayment}</p>}
    {terms.cancellation && <p>{terms.cancellation}</p>}
    {terms.extension && <p>{terms.extension}</p>}
  </>;
}

export function PartnerConditionsDetails({ conditions }) {
  if (!conditions) return <p className="partner-terms-empty">{emptyMessage}</p>;

  return <article className="partner-terms-document">
    <p className="partner-terms-meta">{conditions.isDemo && 'Пример условий. '}Сроки указаны в календарных днях. Лимиты общие для всех продавцов партнёра.</p>
    <section>
      <h2>Резерв со склада</h2>
      <dl>
        <Term label="Срок без оплаты">{days(conditions.reserveDays)}</Term>
        <AvailableLimit label="Доступно для резерва" limit={conditions.stockLimit} />
      </dl>
      {conditions.extension && <p>{conditions.extension}</p>}
    </section>
    <section>
      <h2>Оплата заказа</h2>
      <dl><Term label="Предоплата">{prepayment(conditions)}</Term></dl>
      {conditions.prepaymentMode === 'product' && <p>Процент предоплаты указан в карточке каждого товара.</p>}
      {conditions.finalPayment && <p>{conditions.finalPayment}</p>}
    </section>
    <section>
      <h2>Заказ с завода</h2>
      <dl><AvailableLimit label="Доступно без предоплаты" limit={conditions.factoryLimit} zeroNote="Только по предоплате" /></dl>
      {conditions.cancellation && <p>{conditions.cancellation}</p>}
    </section>
    <section>
      <h2>Хранение и выдача</h2>
      <dl>
        <Term label="Бесплатное хранение">{days(conditions.storageDays)}</Term>
        <WeeklyRate terms={conditions} />
      </dl>
      {conditions.storageFrom && <p>{conditions.storageFrom}</p>}
      {conditions.storageBilling && <p>{conditions.storageBilling}</p>}
    </section>
    <section>
      <h2>Акционные товары</h2>
      <PromotionTerms terms={conditions.promotion} />
    </section>
  </article>;
}
