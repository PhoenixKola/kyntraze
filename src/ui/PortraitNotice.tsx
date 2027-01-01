import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isTouch } from './touch';
import './portraitNotice.css';

const QUERY = '(orientation: portrait) and (max-width: 760px)';
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
const portrait = () => window.matchMedia(QUERY).matches;
const dismissed = new Set<string>();
/** Android can turn a full-screen page by itself, even with rotation locked; an iPhone cannot, so it is not offered there. */
type Turn = ScreenOrientation & { lock?: (to: 'landscape') => Promise<void> };
const canTurn = () => isTouch() && document.fullscreenEnabled && typeof (screen.orientation as Turn | undefined)?.lock === 'function';
const turn = async () => {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as Turn).lock!('landscape');
  } catch {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  }
};

/** Narrow portrait screens: the games are laid out for landscape, so say so plainly, but never lock the player out. One press of "Continue anyway" hands every menu and back control back; the choice holds for that game until the page reloads. */
export function PortraitNotice({ scope, title }: { scope: string; title: string }) {
  const on = useSyncExternalStore(subscribe, portrait, () => false),
    [, bump] = useState(0),
    btn = useRef<HTMLButtonElement>(null);
  const show = on && !dismissed.has(scope);
  useEffect(() => {
    if (!show) return;
    const hold = () => btn.current?.focus({ preventScroll: true }),
      back = (e: FocusEvent) => {
        if (!btn.current?.closest('.kz-portrait')?.contains(e.target as Node)) hold();
      };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      dismissed.add(scope);
      bump(n => n + 1);
    };
    hold();
    document.addEventListener('focusin', back);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('focusin', back);
      window.removeEventListener('keydown', esc, true);
    };
  }, [show, scope]);
  if (!show) return null;
  const close = () => {
    dismissed.add(scope);
    bump(n => n + 1);
  };
  return (
    <div className="kz-portrait" role="dialog" aria-modal="true" aria-labelledby="kz-portrait-h" data-testid="portrait-notice">
      <div className="kz-portrait-card">
        <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <rect x="15" y="6" width="18" height="30" rx="3" />
          <path d="M8 30a16 16 0 0 0 16 12M40 18A16 16 0 0 0 24 6" />
          <path d="M24 42l-3-3M24 42l-3 3" />
        </svg>
        <h2 id="kz-portrait-h">Turn your device sideways</h2>
        <p>{title} is laid out for a landscape screen. You can carry on in portrait; menus and the way back still work.</p>
        {canTurn() && (
          <button type="button" className="main" onClick={() => void turn()} data-testid="portrait-turn">
            Turn the screen for me
          </button>
        )}
        <button ref={btn} type="button" onClick={close} data-testid="portrait-continue">
          Continue anyway
        </button>
      </div>
    </div>
  );
}
