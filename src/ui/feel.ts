import { systemReducedMotion } from '../core/format';
import { useEffect } from 'react';

/** The shared feel of every menu, installed once: buttons give under a press and spring back, a primary press leaves a ring, a replaced screen dissolves over the next one, and native tooltips become themed ones. Presentation only: no state, no layout, nothing a click has to wait for. */
const PRESSABLE = 'button, [role="button"], [role="tab"], a[href], summary',
  PRIMARY = '[class*="primary"], .rx-btn.gold, .b29-cta, .ev-cta, .cv-play, .cv-gold, .cm-door.play, .kq-play, .lg-dk-play, .ar-play';
const SPRING = 'cubic-bezier(.3, 1.7, .5, 1)',
  OUT = 'cubic-bezier(.2, .8, .2, 1)';
/** Calm mode: the shared setting (App puts data-calm on its root), the open game's own setting, or the system's. */
export const still = () => document.querySelector('.app[data-calm], body[data-calm]') !== null || systemReducedMotion();
/** A game's own reduced-motion setting also calms the shared feel while that game is open. */
export function useCalm(on: boolean) {
  useEffect(() => {
    document.body.toggleAttribute('data-calm', on);
    return () => document.body.removeAttribute('data-calm');
  }, [on]);
}
const usable = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLElement && !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true';

function press(): () => void {
  let held: { el: HTMLElement; a: Animation; deep: string } | null = null;
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const el = (e.target as Element | null)?.closest?.(PRESSABLE) ?? null;
    if (!usable(el) || still()) return;
    const deep = el.offsetWidth > 260 ? '.985' : '.955';
    held = { el, deep, a: el.animate({ scale: ['1', deep] }, { duration: 80, easing: OUT, fill: 'forwards' }) };
  };
  const up = () => {
    if (!held) return;
    const { el, a, deep } = held;
    held = null;
    a.cancel();
    if (el.isConnected) el.animate({ scale: [deep, '1'] }, { duration: 220, easing: SPRING });
  };
  const click = (e: MouseEvent) => {
    const el = (e.target as Element | null)?.closest?.(PRESSABLE) ?? null;
    if (!usable(el) || still()) return;
    if (e.detail === 0) el.animate({ scale: ['1', '.955', '1'] }, { duration: 220, easing: OUT }); // keyboard or pad
    if (!el.matches(PRIMARY)) return;
    const look = getComputedStyle(el);
    if (look.clipPath !== 'none') {
      // a rectangle around a cut shape reads as a stray focus frame: the shape itself lights up instead
      el.animate({ filter: ['brightness(1.55)', 'brightness(1)'] }, { duration: 320, easing: OUT });
      return;
    }
    const b = el.getBoundingClientRect(),
      r = document.createElement('i');
    r.className = 'kz-ring';
    r.setAttribute('aria-hidden', 'true');
    Object.assign(r.style, {
      left: `${b.left}px`,
      top: `${b.top}px`,
      width: `${b.width}px`,
      height: `${b.height}px`,
      borderRadius: look.borderRadius,
    });
    (el.closest('[data-game]') ?? document.body).append(r);
    r.animate(
      { opacity: [0.9, 0], scale: ['1', `${1 + 26 / Math.max(60, b.width)} ${1 + 26 / Math.max(30, b.height)}`] },
      { duration: 380, easing: OUT },
    )
      .finished.finally(() => r.remove())
      .catch(() => undefined);
  };
  const stop = new AbortController(),
    { signal } = stop;
  document.addEventListener('pointerdown', down, { capture: true, signal });
  window.addEventListener('pointerup', up, { capture: true, signal });
  window.addEventListener('pointercancel', up, { capture: true, signal });
  document.addEventListener('click', click, { capture: true, signal });
  return () => stop.abort();
}

function tips(): () => void {
  let on: { el: Element; text: string; named: boolean } | null = null,
    box: HTMLElement | null = null,
    timer = 0,
    lastShown = 0;
  const hide = () => {
    window.clearTimeout(timer);
    if (box) {
      box.remove();
      box = null;
      lastShown = performance.now();
    }
    if (on) {
      if (!on.el.hasAttribute('title')) on.el.setAttribute('title', on.text);
      if (on.named) on.el.removeAttribute('aria-label');
      on = null;
    }
  };
  const show = () => {
    if (!on?.el.isConnected) {
      hide();
      return;
    }
    box = document.createElement('div');
    box.className = 'kz-tip';
    box.setAttribute('aria-hidden', 'true');
    box.textContent = on.text;
    (on.el.closest('[data-game]') ?? document.body).append(box);
    const t = on.el.getBoundingClientRect(),
      b = box.getBoundingClientRect(),
      above = t.top - b.height - 10,
      x = Math.max(8, Math.min(t.left + t.width / 2 - b.width / 2, window.innerWidth - b.width - 8)),
      y = above >= 8 ? above : Math.min(t.bottom + 10, window.innerHeight - b.height - 8);
    box.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
    if (!still())
      box.animate({ opacity: [0, 1], transform: [`translateY(${above >= 8 ? 5 : -5}px)`, 'none'] }, { duration: 140, easing: OUT });
  };
  const arm = (el: Element, wait: number) => {
    const text = el.getAttribute('title')?.trim();
    if (!text) return;
    hide();
    const named = !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && !el.textContent?.trim();
    on = { el, text, named };
    if (named) el.setAttribute('aria-label', text);
    el.removeAttribute('title'); // the browser's own tooltip must not appear on top
    timer = window.setTimeout(show, performance.now() - lastShown < 400 ? 60 : wait);
  };
  const over = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const t = e.target as Element | null,
      el = t?.closest?.('[title]') ?? null;
    if (on?.el.contains(t) && !(el && on.el.contains(el))) return;
    if (el && el !== document.documentElement) arm(el, 320);
    else hide();
  };
  const focus = (e: FocusEvent) => {
    const el = e.target as Element | null;
    if (el?.matches?.(':focus-visible[title]')) arm(el, 420);
    else if (on && !on.el.contains(el)) hide();
  };
  const leave = () => hide();
  const stop = new AbortController(),
    { signal } = stop;
  document.addEventListener('pointerover', over, { capture: true, signal });
  document.addEventListener('focusin', focus, { capture: true, signal });
  document.addEventListener('pointerdown', leave, { capture: true, signal });
  document.addEventListener('keydown', leave, { capture: true, signal });
  document.addEventListener('scroll', leave, { capture: true, signal });
  window.addEventListener('blur', leave, { signal });
  document.documentElement.addEventListener('pointerleave', leave, { signal });
  return () => {
    hide();
    stop.abort();
  };
}

/** The parts of an arriving game screen slide in one after the other: from the right going in, from the left coming back. */
function arrive(screen: HTMLElement, back: boolean) {
  let box = screen;
  const parts = () =>
    ([...box.children] as HTMLElement[]).filter(
      e =>
        e instanceof HTMLElement &&
        e.getAttribute('aria-hidden') !== 'true' &&
        e.tagName !== 'IMG' &&
        e.offsetHeight > 0 &&
        !/shade|motes|kz-/.test(e.className),
    );
  for (let deep = 0; deep < 2 && parts().length === 1; deep++) box = parts()[0];
  parts()
    .slice(0, 9)
    .forEach((el, i) => {
      const t = { duration: 320, delay: i * 38, easing: OUT, fill: 'backwards' } as const;
      el.animate({ opacity: [0, 1] }, t);
      el.animate({ translate: [`${back ? -28 : 28}px 0`, '0 0'] }, { ...t, composite: 'add' });
    });
}
/** React has already let go of a removed screen when the observer hears of it, and nothing has been painted since: put the old node back on top for a moment and let it dissolve. Screens with a canvas are skipped (their game is already destroyed). */
function dissolve(app: HTMLElement): () => void {
  const scrolled = new WeakMap<Element, number>(),
    onScroll = (e: Event) => {
      if (e.target instanceof Element) scrolled.set(e.target, e.target.scrollTop);
    };
  const covers = (el: Element) => {
    const b = el.getBoundingClientRect();
    return b.width >= window.innerWidth * 0.7 && b.height >= window.innerHeight * 0.7;
  };
  let backAt = -1e4;
  const goBack = (e: Event) => {
    if (
      e instanceof KeyboardEvent ? e.key === 'Escape' : (e.target as Element | null)?.closest?.('[data-pad-cancel], [data-testid$="back"]')
    )
      backAt = performance.now();
  };
  const seen = new MutationObserver(list => {
    if (still()) return;
    const back = performance.now() - backAt < 500;
    for (const host of new Set(list.map(m => m.target as HTMLElement))) {
      const here = list.filter(m => m.target === host),
        gone = here
          .flatMap(m => [...m.removedNodes])
          .filter((n): n is HTMLElement => n instanceof HTMLElement && !n.isConnected && !/kz-|mode-boot|leaving/.test(n.className)),
        come = here
          .flatMap(m => [...m.addedNodes])
          .filter((n): n is HTMLElement => n instanceof HTMLElement && n.isConnected && !/kz-/.test(n.className));
      if (gone.length !== 1 || !come.some(covers) || gone[0].querySelector('canvas, video')) continue;
      const next = come.find(covers)!;
      if (/^(tactics|legends|convergence|beasts|arena)$/.test(app.dataset.game ?? '') && !next.querySelector('canvas, video'))
        arrive(next, back);
      const old = gone[0];
      old.classList.add('kz-ghost');
      old.inert = true;
      old.setAttribute('aria-hidden', 'true');
      for (const n of [old, ...old.querySelectorAll('[id], [data-testid], [data-pad-root], [data-pad-default], [data-pad-cancel]')])
        for (const a of ['id', 'data-testid', 'data-pad-root', 'data-pad-default', 'data-pad-cancel']) n.removeAttribute(a);
      host.append(old);
      if (!covers(old)) {
        old.remove();
        continue;
      }
      for (const n of old.querySelectorAll('*')) {
        const y = scrolled.get(n);
        if (y) n.scrollTop = y;
      }
      old
        .animate(
          { opacity: [1, 0], scale: ['1', back ? '.985' : '1.018'] },
          { duration: 240, easing: 'cubic-bezier(.3, 0, .4, 1)', fill: 'forwards' },
        )
        .finished.finally(() => old.remove())
        .catch(() => undefined);
    }
  });
  const watch = () => {
    seen.observe(app, { childList: true });
    for (const h of app.querySelectorAll('[data-flow]')) seen.observe(h, { childList: true });
  };
  const nested = new MutationObserver(watch);
  nested.observe(app, { childList: true });
  watch();
  app.addEventListener('scroll', onScroll, true);
  document.addEventListener('click', goBack, true);
  document.addEventListener('keydown', goBack, true);
  return () => {
    seen.disconnect();
    nested.disconnect();
    app.removeEventListener('scroll', onScroll, true);
    document.removeEventListener('click', goBack, true);
    document.removeEventListener('keydown', goBack, true);
  };
}

export function installFeel(app: HTMLElement): () => void {
  const off = [press(), tips(), dissolve(app)];
  return () => {
    for (const f of off) f();
  };
}
