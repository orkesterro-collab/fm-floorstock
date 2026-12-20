import { useEffect, useEffectEvent, useState } from 'react';
import { ArrowUpRight, RefreshCw, PanelsTopLeft } from 'lucide-react';
import { applyReceipts, matchesReceipt, panelOrigin, pending, synchronize } from './panel-exchange.js';
import './panel-exchange.css';

const clock = new Intl.DateTimeFormat('ru-RU', {timeZone:'Europe/Minsk', hour:'2-digit', minute:'2-digit'});

export default function PanelExchange({orders, receive}) {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const linked = orders.filter(row => row.panel);
  const key = JSON.stringify(linked.map(o => [o.id,o.panel.createdAt,o.status === 'Отменён']));
  const active = linked.length !== 0;
  const refresh = useEffectEvent(async () => {
    const result = await synchronize(linked, receipts => {
      // Discard unrelated receipts and skip writes on unchanged refreshes.
      const mine = receipts.filter(r => linked.some(row => matchesReceipt(row, r)));
      if (applyReceipts(structuredClone(linked), mine)) return receive(mine);
    });
    const present = linked.filter(o => result.receipts.some(r => matchesReceipt(o, r)));
    return {
      count:present.length, failed:result.failed[0],
      time:clock.format(new Date()),
    };
  });

  useEffect(() => {
    if (!active) return;
    let stopped = false, running = false;
    async function update() {
      if (stopped || running) return;
      running = true;
      setBusy(true);
      try {
        const run = () => stopped ? null : refresh();
        const result = navigator.locks ? await navigator.locks.request('fm-panel-demo-v1', run) : await run();
        if (!stopped) setReport(result);
      } catch {
        if (!stopped) setReport({offline:true});
      } finally {
        running = false;
        if (!stopped) setBusy(false);
      }
    }
    const show = () => { if (!document.hidden) update(); };
    update();
    window.addEventListener('focus', show);
    document.addEventListener('visibilitychange', show);
    const timer = setInterval(show, 30000);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener('focus', show);
      document.removeEventListener('visibilitychange', show);
    };
  }, [key, active, retry]);

  const problem = report?.offline || report?.failed;
  let message = 'Новые заказы из корзины появятся в Panel в этом браузере';
  if (active) {
    if (busy || !report) message = 'Обновляем статусы…';
    else if (report.offline) message = linked.some(pending) ? 'Заказ в FM. Отправка в Panel не подтверждена' : 'Panel недоступна. Показаны сохранённые статусы';
    else if (report.failed) message = 'Не удалось обновить ' + report.failed + '. Повторите обмен';
    else if (!report.count) message = 'Сессия Panel завершена. История сохранена в FM';
    else message = "Заказов в Panel за сеанс · " + report.count + "  ·  " + report.time;
  }
  return <section className="fm-exchange" data-problem={problem ? 'yes' : undefined} aria-label="Тестовый обмен с Panel">
    <div><PanelsTopLeft size={17} aria-hidden="true"/><span role="status">{message}</span></div>
    <div>
      {active && <button type="button" disabled={busy} onClick={() => setRetry(n => n + 1)}>
        <RefreshCw size={14} aria-hidden="true"/>{problem ? 'Повторить' : 'Обновить'}
      </button>}
      <a href={panelOrigin + '/#sync'} target="_blank" rel="noopener noreferrer">Заказы FM <ArrowUpRight size={15} aria-hidden="true"/></a>
    </div>
  </section>;
}
