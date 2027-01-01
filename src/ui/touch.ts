import { useSyncExternalStore } from 'react';

/** Whether the player is using a finger right now. It starts from what the device is, and follows the last thing used: a touch turns it on, a real mouse or key turns it off. */
const has = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
let on = has && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const subs = new Set<() => void>();
const mark = () => {
  document.documentElement.dataset.touch = on ? '1' : '0';
};
const set = (v: boolean) => {
  if (v === on) return;
  on = v;
  mark();
  for (const f of subs) f();
};
if (has) {
  mark();
  window.addEventListener('pointerdown', e => set(e.pointerType === 'touch'), true);
  window.addEventListener(
    'keydown',
    e => {
      if (e.isTrusted && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) set(false);
    },
    true,
  );
}
/** Holding a finger on something marked data-hold reads it: it gets the contextmenu event of a right click, and letting go does not press it.
 *  Android sends that event by itself after about half a second; an iPhone never does. */
const HOLD = 600,
  SLIP = 12;
if (has) {
  let held: { target: Element; x: number; y: number; timer: number; read: boolean } | null = null;
  const drop = () => {
    if (held) clearTimeout(held.timer);
    held = null;
  };
  window.addEventListener(
    'pointerdown',
    e => {
      drop();
      const target = e.pointerType === 'touch' && e.isPrimary && e.target instanceof Element ? e.target.closest('[data-hold]') : null;
      if (!target) return;
      const { clientX: x, clientY: y } = e;
      held = {
        target,
        x,
        y,
        read: false,
        timer: window.setTimeout(
          () => target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y })),
          HOLD,
        ),
      };
    },
    true,
  );
  window.addEventListener(
    'pointermove',
    e => {
      if (held && !held.read && Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLIP) drop();
    },
    true,
  );
  window.addEventListener('pointercancel', drop, true);
  window.addEventListener(
    'contextmenu',
    () => {
      if (!held) return;
      clearTimeout(held.timer);
      held.read = true;
    },
    true,
  );
  window.addEventListener(
    'click',
    e => {
      const read = held?.read && e.isTrusted;
      drop();
      if (!read) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
}
export const isTouch = () => on;
/** A hint for whoever is playing: the words for thumbs, or the words for keys. */
export const byTouch = (thumbs: string, keys: string) => (on ? thumbs : keys);
export const useTouch = () =>
  useSyncExternalStore(
    f => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    isTouch,
    () => false,
  );
