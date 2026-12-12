import { CalendarClock, CreditCard, Factory, Info, PackageCheck, Percent, ReceiptText, Timer, Warehouse } from 'lucide-react';
import { money } from './model';
import { metres } from './stock-view';
import './partner-conditions.css';

const dayFormat = new Intl.NumberFormat('ru-RU', { style: 'unit', unit: 'day', unitDisplay: 'long' });
const days = value => value == null ? null : dayFormat.format(value);
const byn = value => value == null ? null : `${money(value)} BYN`;
const percent = value => value == null ? null : `${money(value)}%`;
const area = value => value == null ? null : `${metres(value)} м²`;
const prepayment = terms => terms?.prepaymentMode === 'product' ? 'По товару' : percent(terms?.prepaymentPercent);
const unknown = 'Нет данных';
const sharedLimit = 'Лимит общий для всех продавцов партнёра.';

function balanceSummary(limit) {
  const available = byn(limit?.available);
  const total = byn(limit?.total);
  if (available === null) return { value: total, note: total && 'общий лимит' };
  return { value: available, note: total && `из ${total}` };
}

function Term({ label, children, note }) {
  return <div className="partner-term">
    <dt>{label}</dt>
    <dd>{children ?? <span className="partner-term-unknown">{unknown}</span>}{note && <small>{note}</small>}</dd>
  </div>;
}

function AvailableLimit({ limit, factory = false }) {
  return <>
    <Term label="Общий лимит">{byn(limit?.total)}</Term>
    <Term label="Доступно без предоплаты">{byn(limit?.available)}</Term>
    {factory && limit?.total === 0 && <Term label="Порядок заказа">Только по предоплате</Term>}
  </>;
}

function WeeklyRate({ terms, partial = false }) {
  const rate = byn(terms.storageWeekRate);
  const basis = area(terms.storageArea);
  if (rate === null && partial) return basis && <Term label="Метраж для тарифа">{basis}</Term>;
  const note = basis && !rate ? `Метраж для тарифа — ${basis}` : !basis && rate ? 'Метраж для тарифа не указан' : null;
  return <Term label="Тариф за неделю" note={note}>{rate && basis ? `${rate} за ${basis}` : rate}</Term>;
}

function hasPromotion(terms) {
  return terms && Object.values(terms).some(value => value != null);
}

function PromotionTerms({ terms }) {
  if (!hasPromotion(terms)) return <p>Условия акций для партнёра пока не указаны.</p>;
  const advance = prepayment(terms);
  return <>
    {terms.scope && <p>{terms.scope}</p>}
    <dl>
      {advance != null && <Term label="Предоплата">{advance}</Term>}
      {terms.paymentDays != null && <Term label="Срок оплаты">{days(terms.paymentDays)}</Term>}
      {terms.reserveDays != null && <Term label="Резерв без оплаты">{days(terms.reserveDays)}</Term>}
      {terms.stockLimit && <Term label="Лимит резерва" note={byn(terms.stockLimit.available) && `Доступно: ${byn(terms.stockLimit.available)}`}>{byn(terms.stockLimit.total)}</Term>}
      {terms.factoryLimit && <Term label="Лимит заказов с завода" note={byn(terms.factoryLimit.available) && `Доступно: ${byn(terms.factoryLimit.available)}`}>{byn(terms.factoryLimit.total)}</Term>}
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

function conditionRows(conditions) {
  const terms = conditions ?? {};
  const promo = terms.promotion;
  const promoAdvance = prepayment(promo);
  const promoDays = days(promo?.paymentDays);
  const rateBasis = area(terms.storageArea);
  const deferral = terms.paymentDeferral;
  const deferralPeriod = days(deferral?.days);
  return [
    {
      id: 'reserve', icon: Timer, title: 'Резерв без оплаты', value: days(terms.reserveDays),
      detail: <>
        <dl><Term label="Срок резерва">{days(terms.reserveDays)}</Term></dl>
        <p>Срок брони складского товара считается в календарных днях.</p>
        {terms.extension && <p>{terms.extension}</p>}
      </>,
    },
    {
      id: 'payment', icon: CreditCard, title: 'Предоплата', value: prepayment(terms),
      detail: <>
        <dl><Term label="Предоплата">{prepayment(terms)}</Term></dl>
        {terms.prepaymentMode === 'product' && <p>Процент предоплаты указан в карточке каждого товара.</p>}
        {terms.prepaymentMode === 'fixed' && terms.prepaymentPercent != null && <p>Для позиций на обычных условиях действует единый процент предоплаты.</p>}
        {terms.finalPayment && <p>{terms.finalPayment}</p>}
      </>,
    },
    {
      id: 'payment-deferral', icon: CalendarClock, title: 'Отсрочка оплаты',
      value: byn(deferral?.total), note: deferralPeriod && `на ${deferralPeriod}`,
      detail: <>
        <dl>
          <Term label="Общий лимит">{byn(deferral?.total)}</Term>
          <Term label="Долг по отгрузкам">{byn(deferral?.debt)}</Term>
          <Term label="Доступно для отгрузки">{byn(deferral?.available)}</Term>
          <Term label="Срок с даты отгрузки">{deferralPeriod}</Term>
        </dl>
        <p>Предоплату вносят по условиям товара или заказа. С отсрочкой можно получить товар сейчас и оплатить оставшуюся сумму после отгрузки.</p>
        <p>Лимит общий для всех заказов партнёра. У каждой отгрузки свой срок оплаты. Когда 1С учитывает платёж, долг уменьшается и часть лимита освобождается.</p>
      </>,
    },
    {
      id: 'stock-limit', icon: Warehouse, title: 'Лимит брони со склада', ...balanceSummary(terms.stockLimit),
      detail: <>
        <dl><AvailableLimit limit={terms.stockLimit} /></dl>
        <p>Доступная сумма показывает, на сколько ещё можно забронировать складской товар без оплаты. {sharedLimit}</p>
      </>,
    },
    {
      id: 'factory-limit', icon: Factory, title: 'Заказ с завода', ...balanceSummary(terms.factoryLimit),
      detail: <>
        <dl><AvailableLimit limit={terms.factoryLimit} factory /></dl>
        <p>Доступная сумма показывает, на сколько ещё можно разместить заказ на заводе без предоплаты. {sharedLimit}</p>
        {terms.cancellation && <p>{terms.cancellation}</p>}
      </>,
    },
    {
      id: 'storage', icon: PackageCheck, title: 'Бесплатное хранение', value: days(terms.storageDays),
      detail: <>
        <dl><Term label="Срок хранения">{days(terms.storageDays)}</Term></dl>
        <p>Срок бесплатного хранения считается в календарных днях.</p>
        {terms.storageFrom && <p>{terms.storageFrom}</p>}
      </>,
    },
    {
      id: 'storage-rate', icon: ReceiptText, title: 'Тариф хранения', value: byn(terms.storageWeekRate),
      note: rateBasis ? `за ${rateBasis} в неделю` : terms.storageWeekRate != null ? 'в неделю' : null,
      detail: <>
        <dl><WeeklyRate terms={terms} /></dl>
        <p>Тариф применяется после окончания срока бесплатного хранения.</p>
        {terms.storageBilling && <p>{terms.storageBilling}</p>}
      </>,
    },
    {
      id: 'promotion', icon: Percent, title: 'Акционные товары',
      value: promoAdvance || (promoDays && `Оплата за ${promoDays}`) || (hasPromotion(promo) ? 'Особые условия' : null),
      note: promoAdvance && (promoDays ? `на оплату ${promoDays}` : 'предоплата'),
      detail: <PromotionTerms terms={promo} />,
    },
  ];
}

export default function PartnerConditions({ conditions, onOpenCondition }) {
  return <section className="card partner-summary" aria-labelledby="partner-summary-title">
    <header className="partner-summary-heading">
      <h2 id="partner-summary-title">Условия партнёра</h2>
      {conditions?.isDemo && <span>Пример условий</span>}
    </header>
    <table aria-labelledby="partner-summary-title"><tbody>
      {conditionRows(conditions).map(({ id, title, value, note, icon: Icon }) => <tr key={id}>
        <th scope="row"><button type="button" className="partner-term-button" aria-haspopup="dialog"
          aria-describedby={`value-${id}`} onClick={() => onOpenCondition({ id, title })}>
            <Icon size={15} aria-hidden="true" />{title}
          </button></th>
        <td id={`value-${id}`}>{value ?? unknown}{note && <small>{note}</small>}</td>
        <td className="partner-summary-info" aria-hidden="true"><Info size={16} /></td>
      </tr>)}
    </tbody></table>
  </section>;
}

export function PartnerConditionsDetails({ conditions, termId }) {
  const rows = conditionRows(conditions);
  if (termId) {
    const selected = rows.find(row => row.id === termId);
    return selected && <div className="partner-terms-document">{selected.detail}</div>;
  }
  return <article className="partner-terms-document">
    {conditions?.isDemo && <p className="partner-terms-meta">Пример условий</p>}
    {rows.map(row => <section key={row.id}><h2><row.icon size={16} aria-hidden="true" />{row.title}</h2>{row.detail}</section>)}
  </article>;
}
