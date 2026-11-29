import snapshot from './catalogue-snapshot.json';
import { useEffect, useState } from 'react';

const url = 'https://docs.google.com/spreadsheets/d/1RKRkIsUV1lT_5bz9k1bSI-AMX3LeI7p-yKCNcIOn_ZE/gviz/tq?tqx=out:json&headers=1&gid=0&range=A:M';
function indexRows(rows) {
  const bySku = new Map();
  for (const row of rows) {
    const sku = String(row['Артикул'] ?? '').trim();
    if (!sku) continue;
    const split = row['Отгрузка'] === 'Уп. и шт.';
    const area = Number(row['Объём упаковки']);
    const boards = Number(row['Штук в упаковке']) || 1;
    if (!(area > 0) || !Number.isInteger(boards) || boards < 1 || bySku.has(sku)) throw Error('Проверьте фасовку и артикулы');
    bySku.set(sku, { name: row['Товар'], type: row['Категория'], supplyType: row['Тип товара'],
      prepayment: row['Предоплата, %'] == null || row['Предоплата, %'] === '' ? null : Number(row['Предоплата, %']),
      unit: row['Базовая ед.'], exampleTerms: row['Данные'] === 'Пример',
      pack: { area, boards, split, label: row['Ед. отгрузки'] || 'уп.', piece: row['Доп. ед.'] || 'шт.', demo: row['Данные'] === 'Пример' } });
  }
  return bySku;
}
export function useCatalogue() {
  const [rows, setRows] = useState(() => indexRows(snapshot));
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, {signal: controller.signal, credentials: 'omit', cache: 'no-store'})
      .then(async response => {
        if (!response.ok) throw Error();
        const body = await response.text();
        const data = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1));
        if (data.status !== 'ok') throw Error();
        const keys = data.table.cols.map(col => col.label);
        if (!keys.includes('Артикул') || !keys.includes('Отгрузка')) throw Error();
        const fresh = indexRows(data.table.rows.map(row => Object.fromEntries(keys.map((key,i) => [key,row.c[i]?.v]))));
        setRows(fresh);
      }).catch(() => { if (!controller.signal.aborted) setOffline(true); });
    return () => controller.abort();
  }, []);
  return { rows, offline };
}
