import { useEffect, useEffectEvent, useRef } from 'react';

const interactive = 'button, a, input, select, textarea, label, summary, [contenteditable="true"]';

export default function useOrderSheet(dialog, open, busy, onClose) {
  const dismiss = useRef(null);
  const isBusy = useEffectEvent(() => busy);
  const finish = useEffectEvent(onClose);

  useEffect(() => {
    if (!open) return;
    const sheet = dialog.current;
    const body = sheet.querySelector('.sheet-content');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const desktop = window.matchMedia('(min-width: 960px)');
    let animation, drag;
    let closing = false;

    function animate(from, to, duration, done) {
      animation?.cancel();
      sheet.style.transform = to;
      if (desktop.matches || reducedMotion.matches || !sheet.animate) {
        done?.();
        return;
      }
      animation = sheet.animate([{ transform: from }, { transform: to }], {
        duration, easing: 'cubic-bezier(.22,.72,.22,1)',
      });
      animation.onfinish = done || null;
    }

    function close() {
      if (closing || isBusy()) return;
      closing = true;
      drag = null;
      sheet.dataset.closing = '';
      animate(getComputedStyle(sheet).transform, 'translateY(100%)', 180, finish);
    }

    function cancelDrag() {
      if (drag?.moving) animate(getComputedStyle(sheet).transform, 'none', 160);
      drag = null;
    }

    function start(point, target) {
      if (desktop.matches || closing || isBusy() || target === sheet || target.closest(interactive)) return false;
      // A gesture which starts inside a scrolled order belongs to the scroll view until release.
      if (body.contains(target) && body.scrollTop > 1) return false;
      drag = { x: point.clientX, y: point.clientY, moving: false };
      return true;
    }

    function move(point, event) {
      if (!drag) return;
      const dx = Math.abs(point.clientX - drag.x);
      const dy = point.clientY - drag.y;
      if (!drag.moving) {
        if (Math.max(dx, Math.abs(dy)) < 6) return;
        if (dy <= dx || isBusy()) { drag = null; return; }
        drag.moving = true;
      }
      event.preventDefault();
      animation?.cancel();
      sheet.style.transform = 'translateY(' + Math.max(0, dy) + 'px)';
    }

    function release(point) {
      if (!drag) return;
      const dy = point.clientY - drag.y;
      if (drag.moving && dy >= 64 && dy > Math.abs(point.clientX - drag.x) && !isBusy()) close();
      else cancelDrag();
    }

    const listeners = new AbortController();
    const listen = (type, fn, passive = true) =>
      sheet.addEventListener(type, fn, { passive, signal: listeners.signal });
    listen('touchstart', event => {
      if (event.touches.length === 1) start(event.touches[0], event.target);
      else cancelDrag();
    });
    listen('touchmove', event => {
      if (event.touches.length === 1 && event.cancelable) move(event.touches[0], event);
      else cancelDrag();
    }, false);
    listen('touchend', event => {
      if (!event.touches.length && event.changedTouches.length === 1) release(event.changedTouches[0]);
      else cancelDrag();
    });
    listen('touchcancel', cancelDrag);

    // The handle also accepts a mouse or stylus. Keep mouse selection available in the table.
    listen('pointerdown', event => {
      if (event.pointerType === 'touch' || !event.isPrimary || event.button !== 0 || !event.target.closest('.sheet-heading')) return;
      if (start(event, event.target)) sheet.setPointerCapture(event.pointerId);
    });
    listen('pointermove', event => { if (event.pointerType !== 'touch' && sheet.hasPointerCapture(event.pointerId)) move(event, event); }, false);
    listen('pointerup', event => { if (event.pointerType !== 'touch' && sheet.hasPointerCapture(event.pointerId)) release(event); });
    listen('lostpointercapture', event => { if (event.pointerType !== 'touch') cancelDrag(); });

    dismiss.current = close;
    animate('translateY(100%)', 'none', 240);
    return () => {
      listeners.abort();
      if (animation) animation.onfinish = null;
      animation?.cancel();
      sheet.style.removeProperty('transform');
      delete sheet.dataset.closing;
      dismiss.current = null;
    };
  }, [dialog, open]);

  return () => dismiss.current?.();
}
