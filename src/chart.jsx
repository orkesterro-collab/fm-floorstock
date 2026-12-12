import { useId, useLayoutEffect, useRef, useState } from 'react';
import { money } from './model';
export function Chart({ month, sold, target }) {
  const gradientId = useId().replace(/:/g, '');
  const chart = useRef(null);
  // Fit the plot to its panel while keeping labels at the same readable size.
  const [{ width, height }, setSize] = useState({ width: 344, height: 160 });
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width && height) setSize({ width, height });
    });
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, []);
  const [year, monthNumber] = month.split('-').map(Number);
  const days = new Date(year, monthNumber, 0).getDate();
  const now = new Date();
  const currentMonth = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' }).format(now).slice(0, 7);
  const currentDay = +new Intl.DateTimeFormat('ru', { day: 'numeric', timeZone: 'Europe/Minsk' }).format(now);
  const lastSale = sold.reduce((last, order) => Math.max(last, +order.saleDate.slice(-2)), 0);
  const end = Math.min(days, Math.max(lastSale, month === currentMonth ? currentDay : days, 1));
  const values = Array(days).fill(0);
  for (const order of sold) values[Number(order.saleDate.slice(-2)) - 1] += order.amount;
  let total = 0;
  const cumulative = values.slice(0, end).map(value => total += value);
  const max = Math.max(1000, Math.ceil(Math.max(total, target) / 3000) * 3000);
  const left = max >= 1_000_000 ? 58 : 45;
  const right = width - 12;
  const bottom = height - 24;
  const x = day => left + (day - 1) * (right - left) / (days - 1);
  const y = value => bottom - value * (bottom - 13) / max;
  const axisLabel = value => value >= 1_000_000 ? `${Number((value / 1_000_000).toFixed(1))} м` : value >= 1000 ? `${Number((value / 1000).toFixed(1))} к` : String(Math.round(value));
  const path = cumulative.map((value, index) => `${index ? 'L' : 'M'}${x(index + 1)} ${y(value)}`).join(' ');
  return <svg ref={chart} className="sales-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Продажи нарастающим итогом: ${money(total)} BYN${target ? `, план: ${money(target)} BYN` : ''}`}>
    <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--blue)" stopOpacity=".8" /><stop offset="1" stopColor="var(--blue)" stopOpacity=".05" /></linearGradient></defs>
    {[0, 1, 2, 3].map(step => <g key={step}><line x1={left} x2={right} y1={y(step * max / 3)} y2={y(step * max / 3)} stroke="var(--line)" strokeDasharray="3 5" /><text x="2" y={y(step * max / 3) + 4}>{axisLabel(step * max / 3)}</text></g>)}
    {target > 0 && <path d={`M${left} ${bottom}L${right} ${y(target)}`} fill="none" stroke="var(--plan-line)" strokeDasharray="5 5" strokeWidth="1.5" />}
    <path d={`${path} L${x(end)} ${bottom} L${left} ${bottom}Z`} fill={`url(#${gradientId})`} /><path d={path} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" /><circle cx={x(end)} cy={y(total)} r="4.5" fill="var(--yellow)" stroke="var(--ink)" strokeWidth="2" />
    {(width > 480 ? [1, 5, 10, 15, 20, 25, days] : [1, 10, 20, days]).map(day => <text key={day} x={x(day)} y={height - 5} textAnchor="middle">{String(day).padStart(2, '0')}</text>)}
  </svg>;
}
