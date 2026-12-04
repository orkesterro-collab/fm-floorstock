import { validDate } from './order-status.js';

const dayMillis = 86_400_000;

export function shiftDay(isoDay, offset) {
  return new Date(Date.parse(isoDay + 'T00:00:00Z') + offset * dayMillis).toISOString().slice(0, 10);
}

export function daysApart(first, last) {
  return (Date.parse(last + 'T00:00:00Z') - Date.parse(first + 'T00:00:00Z')) / dayMillis;
}

// Illustrative report totals before any requests created in this demo, by weekday.
// An integrated report supplies final totals and its own high-load flag.
const demoWeek = {
  'Матусевича': [[1, 19], [2, 55], [1, 24], [3, 32], [1, 18], [3, 45], [2, 27]],
  'СРП': [[0, 6], [2, 17], [4, 37], [2, 22], [1, 14], [2, 34], [0, 8]],
};

export function demoWarehouseReport(warehouse, today, requests = []) {
  const days = {};
  const schedule = Object.hasOwn(demoWeek, warehouse) ? demoWeek[warehouse] : null;
  if (schedule && validDate(today)) {
    const busyAt = warehouse === 'СРП' ? 32 : 45;
    const accepted = new Map();
    const seen = new Set();
    for (const request of requests) {
      if (request.status !== 'accepted' || request.warehouse !== warehouse) continue;
      const key = JSON.stringify([request.shop, request.id]);
      if (seen.has(key)) continue;
      seen.add(key);
      accepted.set(request.date, (accepted.get(request.date) ?? 0) + 1);
    }
    for (let i = 0; i < 14; i++) {
      const day = shiftDay(today, i);
      const [incoming, baseline] = schedule[new Date(day + 'T12:00:00Z').getUTCDay()];
      const outgoing = baseline + (accepted.get(day) ?? 0);
      days[day] = { incoming, outgoing, high: outgoing >= busyAt };
    }
  }
  return { isDemo: true, warehouse, days };
}
