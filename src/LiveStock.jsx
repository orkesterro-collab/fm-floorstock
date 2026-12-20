import {useEffect, useRef, useState} from 'react';
import {Search, Warehouse} from 'lucide-react';

const api = import.meta.env.VITE_PUBLIC_STOCK_API || '';
export const stockEnabled = /^https:\/\/(?:[a-z0-9-]+\.)?floorstock\.by\/api\/stock$/.test(api);
const qty = n => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:6}).format(n) + ' м²';
const when = t => new Date(t*1000).toLocaleString('ru-RU',{timeZone:'Europe/Minsk',dateStyle:'short',timeStyle:'short'});

export default function LiveStock(){
  const [text,setText]=useState('');
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  const current=useRef(null);
  useEffect(()=>()=>current.current?.abort(),[]);
  async function submit(event){
    event.preventDefault();
    if (!stockEnabled || busy || text.trim().length<2) return;
    const c=new AbortController();
    current.current=c;
    const timer=setTimeout(()=>c.abort(),12500);
    setBusy(true);setError('');setResult(null);
    try {
      const r=await fetch(api+'?q='+encodeURIComponent(text.trim()),{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:c.signal});
      if(!r.ok) throw Error();
      const data=await r.json();
      if(!Number.isFinite(data.checked)||!Array.isArray(data.items)||!data.items.every(i=>
        typeof i?.sku==='string' && typeof i.name==='string' && Array.isArray(i.warehouses)&&
        i.warehouses.every(w=>typeof w.name==='string' && Number.isFinite(w.qty) && Array.isArray(w.incoming)&&
        w.incoming.every(p=>Number.isFinite(p.qty)&&typeof p.date==='string')))) throw Error();
      if(current.current===c) setResult(data);
    } catch {
      if(current.current===c) setError('Не удалось получить ответ 1С. Остатки неизвестны. Повторите поиск позже.');
    } finally {
      clearTimeout(timer);
      if(current.current===c) setBusy(false);
    }
  }
  return <section className="inventory-screen" aria-label="Остатки 1С">
    <form className="inventory-search" onSubmit={submit}>
      <label className="search-field"><Search size={18}/><input aria-label="Поиск по 1С" value={text} minLength={2} maxLength={64} required
        onChange={e=>{current.current?.abort();current.current=null;setBusy(false);setText(e.target.value);setResult(null);setError('')}}
        placeholder="Артикул или название"/></label>
      <button type="submit" className="primary-button" style={{width:'auto'}} disabled={busy||text.trim().length<2}>{busy?'Ищем…':'Найти'}</button>
    </form>
    <p className="form-note" role="status">1С · Только просмотр{result?' · Проверено '+when(result.checked)+' по Минску':' · Введите хотя бы два символа'}</p>
    {error&&<p role="alert" className="inventory-error">{error}</p>}
    {result&&!result.items.length&&<p>По запросу ничего не найдено.</p>}
    {result?.items.map((item,index)=><article className="card" style={{marginBlock:10,padding:14}} key={index}>
      <strong>{item.name}</strong> · {item.sku}
      {item.warehouses.length===0?<p>Нет сведений по складам.</p>:<table className="warehouse-table" style={{width:'100%'}}>
        <thead><tr><th>Склад</th><th>В наличии</th><th>Поступления</th></tr></thead>
        <tbody>{item.warehouses.map((w,j)=><tr key={j}><td><Warehouse size={14}/> {w.name}</td>
          <td><strong>{qty(w.qty)}</strong></td><td>{w.incoming.length?w.incoming.map((p,k)=><div key={k}>{p.date} · {qty(p.qty)}</div>):'—'}</td></tr>)}</tbody>
      </table>}
    </article>)}
    {result?.more&&<p>Показаны первые 100 позиций. Уточните запрос.</p>}
  </section>;
}
