import { useEffect, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { ProjectProtectionWarning } from './project-protections';
import { area } from './stock-view';
import './protection-warning.css';

function ProtectionWarning({ matches, onDecision }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="protection-warning" ref={ref} role="alertdialog" aria-labelledby="protection-warning-title"
    aria-describedby="protection-warning-range" onCancel={event => { event.preventDefault(); onDecision(false); }}>
    <header><ShieldAlert size={23} aria-hidden="true" /><h2 id="protection-warning-title">Совпадение с защитой проекта</h2></header>
    <p id="protection-warning-range">Объём под защитой отличается от указанного вами не более чем на 8%.</p>
    <ul>{matches.map(match => <li key={match.key}>
      <strong>{match.sku} {match.name}</strong>
      <dl><div><dt>Вы указали</dt><dd>{area(match.qty, match.unit)}</dd></div>
        <div><dt>Под защитой</dt><dd>{match.protectedQuantities.map(qty => area(qty, match.unit)).join(' · ')}</dd></div></dl>
    </li>)}</ul>
    <footer><button type="button" className="secondary-button" autoFocus onClick={() => onDecision(false)}>Вернуться</button>
      <button type="button" className="primary-button" onClick={() => onDecision(true)}>Продолжить</button></footer>
  </dialog>;
}

// A retry reacquires storage locks and checks the latest register after the user decides.
export function useProtectionReview(scope) {
  const [matches, setMatches] = useState(null);
  const waiting = useRef(null), activeScope = useRef(scope);
  function decide(continueSaving) {
    const resolve = waiting.current;
    if (!resolve) return;
    waiting.current = null;
    setMatches(null);
    resolve(continueSaving);
  }
  useEffect(() => {
    activeScope.current = scope;
    return () => { activeScope.current = null; decide(false); };
  }, [scope]);
  async function review(save) {
    const trigger = document.activeElement;
    const accepted = [];
    for (;;) {
      try { return await save(accepted); }
      catch (error) {
        if (!(error instanceof ProjectProtectionWarning)) throw error;
        if (scope !== activeScope.current || waiting.current) return null;
        const proceed = await new Promise(resolve => { waiting.current = resolve; setMatches(error.matches); });
        if (!proceed || scope !== activeScope.current) {
          if (scope === activeScope.current) requestAnimationFrame(() => trigger?.focus({ preventScroll: true }));
          return null;
        }
        accepted.push(...error.matches.map(match => match.key));
      }
    }
  }
  return { review, warning: matches && <ProtectionWarning matches={matches} onDecision={decide} /> };
}
