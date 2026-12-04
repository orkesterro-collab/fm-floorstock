// The account feed uses BYN, calendar days, square metres and percentages.
// Balances belong to the whole partner account, including all its salespeople.
const demoRecords = [
  {
    shopId: 'p-101',
    reserveDays: 3,
    prepaymentMode: 'product',
    paymentDeferral: { total: 7000, debt: 1000, days: 7 },
    stockLimit: { total: 15000, used: 5000 },
    factoryLimit: { total: 5000, used: 2000 },
    storageDays: 7,
    storageWeekRate: 14,
    storageArea: 50,
    storageFrom: 'Срок начинается с более поздней даты — согласованного получения или уведомления о готовности.',
    storageBilling: 'Плата рассчитывается по оставшемуся метражу и фактическим дням хранения сверх срока.',
    finalPayment: 'Остаток суммы оплачивается до отгрузки, кроме суммы, согласованной к оплате с отсрочкой.',
    cancellation: 'Заводской заказ можно отменить до передачи производителю.',
    extension: 'Резерв действует с подтверждения в 1С. По истечении срока полностью неоплаченный складской товар возвращается в свободный остаток. Продление подтверждает Флорсток.',
    promotion: {
      prepaymentPercent: 100,
      paymentDays: 2,
      scope: 'Акция действует на указанные позиции до своей даты окончания или до исчерпания выделенного метража.',
    },
  },
  {
    shopId: 'p-102',
    reserveDays: 2,
    prepaymentMode: 'fixed',
    prepaymentPercent: 50,
    stockLimit: { total: 8000, available: 8000 },
    factoryLimit: { total: 0, available: 0 },
    storageDays: 5,
    storageWeekRate: 14,
    storageArea: 50,
    storageFrom: 'Срок начинается с более поздней даты — согласованного получения или уведомления о готовности.',
    finalPayment: 'Остаток суммы вносится до отгрузки.',
    promotion: {
      prepaymentPercent: 100,
      paymentDays: 1,
      scope: 'Действует в пределах объёма и срока, указанных для акционной позиции.',
    },
  },
];

const amount = value => Number.isFinite(value) && value >= 0 ? value : null;
const days = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const percent = value => amount(value) !== null && value <= 100 ? value : null;
const description = value => typeof value === 'string' && value.trim() ? value.trim() : null;

function remaining(total, used) {
  return total === null || used === null ? null : Math.max(0, Math.round((total - used) * 100) / 100);
}

function limit(balance) {
  const total = amount(balance?.total);
  const used = amount(balance?.used);
  let available = amount(balance?.available);
  if (available === null) available = remaining(total, used);
  if (total !== null && available > total) available = null;
  return { total, available };
}

function paymentDeferral(record) {
  const total = amount(record?.total);
  const debt = amount(record?.debt);
  const termDays = days(record?.days);
  if (total === null && debt === null && termDays === null) return null;
  return { total, debt, available: remaining(total, debt), days: termDays };
}

function standardTerms(record) {
  const percentage = percent(record.prepaymentPercent);
  const mode = record.prepaymentMode ?? (percentage === null ? null : 'fixed');
  const prepaymentMode = ['product', 'fixed'].includes(mode) ? mode : null;
  return {
    reserveDays: days(record.reserveDays),
    prepaymentMode,
    prepaymentPercent: prepaymentMode === 'fixed' ? percentage : null,
    stockLimit: limit(record.stockLimit),
    factoryLimit: limit(record.factoryLimit),
    storageDays: days(record.storageDays),
    storageWeekRate: amount(record.storageWeekRate),
    storageArea: amount(record.storageArea) > 0 ? record.storageArea : null,
    storageFrom: description(record.storageFrom),
    storageBilling: description(record.storageBilling),
    finalPayment: description(record.finalPayment),
    cancellation: description(record.cancellation),
    extension: description(record.extension),
  };
}

function promotionTerms(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  // A promotion overrides only the supplied terms; other terms still apply.
  const standard = standardTerms(record);
  const overrides = Object.fromEntries(Object.entries(standard).filter(([, value]) =>
    value !== null && (typeof value !== 'object' || value.total !== null || value.available !== null)));
  return {
    ...overrides,
    prepaymentPercent: standard.prepaymentPercent,
    paymentDays: days(record.paymentDays),
    scope: description(record.scope),
  };
}

// The server supplies a single authorized account record. Never replace missing
// terms with sample terms or infer credit from the visible orders in the browser.
export function getPartnerConditions(shopId, record) {
  if (typeof shopId !== 'string' || !shopId || record?.shopId !== shopId) return null;
  return {
    shopId,
    isDemo: false,
    ...standardTerms(record),
    paymentDeferral: paymentDeferral(record.paymentDeferral),
    promotion: promotionTerms(record.promotion),
  };
}

export function getDemoPartnerConditions(shopId) {
  const example = demoRecords.find(row => row.shopId === shopId);
  const conditions = getPartnerConditions(shopId, example);
  return conditions ? { ...conditions, isDemo: true } : null;
}
