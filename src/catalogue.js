import snapshot from './catalogue-snapshot.json';
import { useEffect, useState } from 'react';
import { parsePrepayment } from './prepayment.js';
import { productResources } from './product-resources.js';

const url = 'https://docs.google.com/spreadsheets/d/1RKRkIsUV1lT_5bz9k1bSI-AMX3LeI7p-yKCNcIOn_ZE/gviz/tq?tqx=out:json&headers=1&gid=0&range=A:Z';
function readPrice(value) {
  if (value == null || String(value).trim() === '') return null;
  const price = Number(String(value).replace(',', '.'));
  return Number.isFinite(price) && price > 0 ? price : null;
}
function indexRows(rows) {
  const bySku = new Map();
  for (const row of rows) {
    const sku = String(row['Артикул'] ?? '').trim();
    if (!sku) continue;
    const split = row['Отгрузка'] === 'Уп. и шт.';
    const area = Number(row['Объём упаковки']);
    const boards = Number(row['Штук в упаковке']) || 1;
    if (!(area > 0) || !Number.isInteger(boards) || boards < 1 || bySku.has(sku)) throw Error('Проверьте фасовку и артикулы');
    const shortName = String(row['Короткое название'] ?? '').trim();
    const workName = String(row['Рабочее название'] || row['Название для работы'] || row['Рабочее наименование'] || '').trim();
    const printName = String(row['Название для печати'] || row['Наименование для печати'] || '').trim();
    const dimensions = String(row['Размеры'] || row['Размеры, мм'] || '').trim();
    const size = dimensions && row['Размеры, мм'] && !/мм/i.test(dimensions) ? dimensions + ' мм' : dimensions;
    const retail = readPrice(row['РРЦ, BYN']);
    bySku.set(sku, { name: row['Товар'], ...(shortName && {shortName}), type: row['Категория'], supplyType: row['Тип товара'],
      ...(workName && {workName}), ...(printName && {printName}), ...(size && {dimensions: size}),
      ...productResources(row['Фото'], row['О коллекции']),
      prepayment: parsePrepayment(row['Предоплата, %']) ?? null,
      wholesale: readPrice(row['Опт, BYN']), promo: readPrice(row['Акция, BYN']), ...(retail != null && { retail }),
      unit: row['Базовая ед.'], exampleTerms: row['Данные'] === 'Пример',
      pack: { area, boards, split, ...(!Number(row['Штук в упаковке']) && {boardsKnown:false}), label: row['Ед. отгрузки'] || 'уп.', piece: row['Доп. ед.'] || 'шт.', demo: row['Данные'] === 'Пример' } });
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
        const fresh = indexRows(data.table.rows.map(row => Object.fromEntries(keys.map((key, i) => {
          const cell = row.c[i];
          return [key, key === 'Предоплата, %' ? cell?.v ?? cell?.f : cell?.v];
        }))));
        setRows(fresh);
      }).catch(() => { if (!controller.signal.aborted) setOffline(true); });
    return () => controller.abort();
  }, []);
  return { rows, offline };
}
