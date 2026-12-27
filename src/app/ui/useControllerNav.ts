import { useEffect, useState } from 'react';
import { padGone, padUsed } from '../../ui/padLost';
import { PadTracker, browserPads, type NavDir, type PadLike } from '../../game/input/gamepadMap';

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
/** Reachable by the pad: laid out, not hidden or inert, and on screen (or inside a scrolling region of the root, which scrolls it into view). */
export const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  if (el.closest('[inert], [aria-hidden="true"], [hidden]')) return false;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || (cs.pointerEvents === 'none' && el.tagName !== 'INPUT')) return false;
  const W = window.innerWidth,
    H = window.innerHeight;
  if (r.right > 0 && r.bottom > 0 && r.left < W && r.top < H) return true;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p);
    if (/(auto|scroll)/.test(o.overflowY + o.overflowX) && (p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth)) return true;
  }
  return false;
};
/** The screen the controller currently drives: the topmost visible overlay (settings > pause / upgrade / results), else the title / menu page. In-game (no overlay) the Phaser InputController owns the pad. Topmost = the one hit at its own centre, so a later but covered or hidden root never wins. */
function findPadRoot(doc: Document = document): HTMLElement | null {
  const roots = [...doc.querySelectorAll<HTMLElement>('.overlay, [data-pad-root]')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !el.closest('[inert], [hidden]') && getComputedStyle(el).visibility !== 'hidden';
  });
  for (let i = roots.length - 1; i >= 0; i--) {
    const el = roots[i],
      r = el.getBoundingClientRect(),
      hit = doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || el.contains(hit) || roots.slice(i + 1).every(o => !o.contains(hit))) return el;
  }
  if (roots.length) return roots[roots.length - 1];
  return doc.querySelector<HTMLElement>('main[data-testid]:not([data-pad-self])'); // a screen marked data-pad-self reads the controller itself; every menu screen is a <main data-testid>
}
const padFocusables = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
const focusPad = (el: HTMLElement) => {
  el.focus({ preventScroll: true });
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
};

/** Spatial focus move by real layout: the nearest control whose near edge lies beyond the current one's far edge in the pushed direction, preferring controls that line up with it (projection overlap). Nothing beyond = focus stays. Returns the element now focused. */
export function moveFocus(root: HTMLElement, dir: NavDir): HTMLElement | null {
  const cur = document.activeElement as HTMLElement | null;
  // focus never leaves an open drop-down list
  const els = padFocusables(cur?.closest<HTMLElement>('[data-select-pop]') ?? root);
  if (!els.length) return null;
  if (!cur || !els.includes(cur)) {
    const d = root.querySelector<HTMLElement>('[data-pad-default]');
    const t = d && els.includes(d) ? d : els[0];
    focusPad(t);
    return t;
  }
  const a = cur.getBoundingClientRect(),
    vert = dir === 'UP' || dir === 'DOWN',
    TOL = 2;
  let best: HTMLElement | null = null,
    bestScore = Infinity;
  for (const e of els) {
    if (e === cur || e.contains(cur) || cur.contains(e)) continue;
    const b = e.getBoundingClientRect();
    const gap = dir === 'DOWN' ? b.top - a.bottom : dir === 'UP' ? a.top - b.bottom : dir === 'RIGHT' ? b.left - a.right : a.left - b.right;
    if (gap < -TOL) continue;
    const lo = vert ? Math.max(a.left, b.left) : Math.max(a.top, b.top),
      hi = vert ? Math.min(a.right, b.right) : Math.min(a.bottom, b.bottom),
      side = Math.max(0, lo - hi);
    // a press only reaches controls inside a cone in its direction: one that shares no row / column and lies far to the side is not "left" or "down" of this control
    if (side > Math.max(0, gap) + 48) continue;
    // ties go to the control lined up with the current one's start edge: moving down from a wide button enters the row below at its first item (never at a wider destructive one)
    const align = vert ? Math.abs(a.left - b.left) : Math.abs(a.top - b.top);
    const score = Math.max(0, gap) + 3 * side + 0.05 * align;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  if (best) focusPad(best);
  return best ?? cur;
}
/** D-pad left/right on a focused slider or drop-down nudges it (and fires React's event) instead of moving focus; returns true when it handled the press. */
export function stepRange(el: Element | null, dir: NavDir): boolean {
  if (el instanceof HTMLElement && el.dataset.select !== undefined && (dir === 'LEFT' || dir === 'RIGHT')) {
    el.dispatchEvent(new CustomEvent('kt-step', { detail: dir === 'RIGHT' ? 1 : -1 }));
    return true;
  }
  if (!(el instanceof HTMLInputElement) || el.type !== 'range' || (dir !== 'LEFT' && dir !== 'RIGHT')) return false;
  const step = Number(el.step) || 1,
    next = Math.min(Number(el.max), Math.max(Number(el.min), Number(el.value) + (dir === 'RIGHT' ? step : -step)));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, String(next));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}
/** For screens that read the controller themselves: B closes an open drop-down before anything behind it. */
export function closeOpenSelect(): boolean {
  const x = document.querySelector<HTMLElement>('[data-select-pop] [data-pad-cancel]');
  x?.click();
  return !!x;
}
export function activate(el: HTMLElement | null) {
  if (!el) return;
  if (el instanceof HTMLInputElement && el.type === 'text') {
    el.focus();
    return;
  }
  el.click();
}

/** Controller-only menu navigation for every React screen. Returns whether a controller is connected (for the badge / hints). `getPads` is injectable for tests. */
export function useControllerNav(getPads: () => ArrayLike<PadLike | null> = browserPads): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const tracker = new PadTracker(getPads);
    const html = document.documentElement;
    let raf = 0,
      armed = false,
      lastRoot: HTMLElement | null = null,
      was = false;
    const clearUsing = () => html.classList.remove('using-pad');
    const loop = (ms: number) => {
      const s = tracker.sample(ms / 1000);
      if (s.connected !== was) {
        was = s.connected;
        setConnected(s.connected);
        html.classList.toggle('pad-connected', s.connected);
        if (!s.connected) {
          clearUsing();
          padGone();
        }
      }
      const root = s.connected ? findPadRoot() : null;
      if (s.held.size || s.move.x || s.move.y || s.aim.x || s.aim.y) padUsed();
      if (s.pressed.size || s.navPressed.size) html.classList.add('using-pad');
      if (!root) {
        lastRoot = null;
        armed = false;
      } else {
        if (root !== lastRoot) {
          lastRoot = root;
          armed = false;
        }
        // a screen only accepts input after every button was released once: the press that opened it can never also select something on it
        if (!armed) {
          if (s.held.size === 0) {
            armed = true;
            const cur = document.activeElement;
            if (!cur || !root.contains(cur)) (root.querySelector<HTMLElement>('[data-pad-default]') ?? padFocusables(root)[0])?.focus();
          }
        } else {
          for (const d of s.navPressed) {
            if (!stepRange(document.activeElement, d)) moveFocus(root, d);
          }
          if (s.pressed.has('A')) {
            const cur = document.activeElement as HTMLElement | null;
            activate(
              cur && root.contains(cur) && cur !== root
                ? cur
                : (root.querySelector<HTMLElement>('[data-pad-default]') ?? padFocusables(root)[0] ?? null),
            );
          } else if (s.pressed.has('B')) activate(root.querySelector<HTMLElement>('[data-pad-cancel]'));
          else if (s.pressed.has('START')) activate(root.querySelector<HTMLElement>('[data-pad-start]'));
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    window.addEventListener('keydown', clearUsing);
    window.addEventListener('pointerdown', clearUsing);
    window.addEventListener('mousemove', clearUsing);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', clearUsing);
      window.removeEventListener('pointerdown', clearUsing);
      window.removeEventListener('mousemove', clearUsing);
      html.classList.remove('using-pad', 'pad-connected');
    };
  }, [getPads]);
  return { connected };
}
