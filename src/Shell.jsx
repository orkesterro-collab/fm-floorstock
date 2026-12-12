import { useState } from 'react';
import { CircleUserRound, Info, LayoutDashboard, Pin, Plus, Rows2, Rows4, Truck, Warehouse } from 'lucide-react';
import { orderItems, orderLineName } from './order-items';

const densityKey = 'floorstock-density-v1';
export function useDensity() {
  const [roomy, setRoomy] = useState(() => {
    try { return localStorage.getItem(densityKey) === 'roomy'; } catch { return false; }
  });
  function toggle() {
    try { localStorage.setItem(densityKey, roomy ? 'compact' : 'roomy'); } catch { /* Session only */ }
    setRoomy(!roomy);
  }
  return { roomy, toggle };
}

export default function Shell({ company, page, title, navigation, icons, go, user, roleName, profile, info, density, draftCount,
  onDraft, search, inquiryCount, orderCount, pins, openPin, warehouses, pickWarehouse }) {
  const home = onDraft ? 'Обзор' : navigation[0];
  const brand = <button className="fm-brand" onClick={() => go(home)} aria-label={company + ' — ' + home} title={company}>
    <img width="23" height="23" src="/favicon.svg" alt="" /><span>{company}</span>
  </button>;
  const DensityIcon = density.roomy ? Rows4 : Rows2;
  const label = density.roomy ? 'Компактный вид' : 'Увеличить строки';
  const partner = ['director', 'seller'].includes(user.role);
  return <>
    <aside className="fm-rail">
      {brand}
      {onDraft && <button className="fm-dark fm-create" onClick={() => go('Остатки')}><Plus size={15} />Новый заказ</button>}
      <nav className="fm-nav" aria-label="Основная навигация">
        {onDraft && <button className="fm-home" onClick={() => go(home)} aria-current={page === home ? 'page' : undefined}>
          <LayoutDashboard size={17} />Обзор</button>}
        {navigation.map(name => {
          const Icon = icons[name][1];
          const requests = name === 'Запросы';
          const active = page === name || (requests && page === 'Примеры запросов');
          const count = requests ? inquiryCount : name === 'Заказы' ? orderCount : 0;
          const countLabel = requests ? (partner ? 'непрочитанных ответов' : 'ждут ответа') : 'в работе';
          return <button key={name} onClick={() => go(name)} aria-current={active ? 'page' : undefined}
            aria-label={count ? [name, countLabel, count].join(' ') : undefined}>
            <span className="fm-glyph"><Icon size={17} strokeWidth={1.8} /></span>{name}
            {count > 0 && <b className={requests ? 'fm-unread' : 'fm-count'}>{count > 99 ? '99+' : count}</b>}
          </button>;
        })}
      </nav>
      <div className="fm-links">
        {pins.length > 0 && <section><h3>Закреплённые <b>{pins.length}</b></h3>
          {pins.map(order => <button key={order.id} onClick={() => openPin(order)}>
            <Pin size={13} /><span>{order.reference || orderLineName(orderItems(order)[0])}
            <small>{[order.id, order.warehouse].filter(Boolean).join(' · ')}</small></span>
          </button>)}
        </section>}
        {warehouses.length > 0 && <section><h3>Склады</h3>
          {warehouses.map(name => <button key={name} onClick={() => pickWarehouse(name)}><Warehouse size={16} /><span>{name}</span></button>)}
        </section>}
        <div className="fm-workers" aria-hidden="true" />
      </div>
      <button className="fm-person" onClick={profile} aria-haspopup="dialog" aria-label={'Профиль · ' + user.name}>
        <b>{user.name.split(' ').slice(0, 2).map(s => s[0]).join('')}</b>
        <span>{user.name}<small>{roleName === 'Директор магазина' ? 'Директор' : roleName}</small></span><CircleUserRound size={16} />
      </button>
    </aside>
    <header className="fm-bar">
      {brand}
      <div className="fm-title">{title}{page === 'Заказы' && title === page && <b>{orderCount}</b>}</div>
      {search}
      <button className="fm-tool" title={label} aria-label={label} onClick={density.toggle}><DensityIcon size={17} /></button>
      {info && <button className="fm-tool" title="Условные обозначения" aria-label="Условные обозначения" aria-haspopup="dialog" onClick={info}><Info size={17} /></button>}
      {onDraft ? <button className="fm-dark fm-truck" onClick={onDraft} aria-label={'Мой заказ, позиций: ' + draftCount}>
        <Truck size={17} /><span>Мой заказ</span>{draftCount}
      </button> : <button className="fm-dark fm-profile" onClick={profile}><CircleUserRound size={16} />Профиль</button>}
    </header>
  </>;
}
