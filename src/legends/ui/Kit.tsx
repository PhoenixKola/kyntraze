/** The Legends interface kit: page shell, close affordance, segmented choice, switch, tabs and pager. Scoped to Fracture Legends; Rush and Tactics keep their own. */
import { useEffect, useRef, type ReactNode } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { artUrl } from './Card';

/** B53 production art: emblems, frames, backs, layers (public/art/legends/b53). */
export const lgArt = (name: string) => `${ASSET_BASE}art/legends/b53/${name}.webp`;
/** Overhaul icons (public/art/legends/ui). A missing file simply leaves the ring empty. */
export const uiArt = (name: string) => `${ASSET_BASE}art/legends/ui/${name}.webp`;
export const Medal = ({ n, className = '', size }: { n: string; className?: string; size?: 'sm' | 'lg' }) => <span className={`lgf-medal ${size ?? ''} ${className}`} aria-hidden="true"><img src={uiArt(n)} alt="" draggable={false} onError={e => { e.currentTarget.style.visibility = 'hidden'; }}/></span>;
export const Ic = ({ n, className = '' }: { n: string; className?: string }) => <img className={`lg-ic ${className}`} src={lgArt(n)} alt="" draggable={false}/>;

/** The one close button of every Legends dialog. */
export function LgClose({ onClose, label = 'Close', testId = 'lg-close' }: { onClose: () => void; label?: string; testId?: string }) {
  return <button type="button" className="lgx" onClick={e => { e.stopPropagation(); onClose(); }} aria-label={label} title={`${label} (Esc)`} data-testid={testId}><i aria-hidden="true"/></button>;
}

/** One choice out of a few, always visible, with an example under each. */
export function Seg<T extends string>({ label, value, options, onChange, testId, note }: { label: string; value: T; options: readonly { value: T; label: string; hint?: string; glyph?: string }[]; onChange: (v: T) => void; testId: string; note?: string }) {
  return <div className="lg-field"><span className="lg-fl" id={`${testId}-l`}>{label}</span>
    <div className="lg-seg" role="radiogroup" aria-labelledby={`${testId}-l`} data-testid={testId} data-value={value}>
      {options.map(o => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)} data-testid={`${testId}-${o.value}`}>{o.glyph && <i className="lgf-glyph" aria-hidden="true">{o.glyph}</i>}<b>{o.label}</b>{o.hint && <small>{o.hint}</small>}</button>)}
    </div>{note && <small className="lg-note-s">{note}</small>}</div>;
}

/** An on/off row with its one-line explanation. */
export function Switch({ label, note, checked, onChange, testId, icon }: { label: string; note?: string; checked: boolean; onChange: (v: boolean) => void; testId: string; icon?: string }) {
  return <label className={`lg-sw ${checked ? 'on' : ''}`}>{icon && <Medal n={icon}/>}<span><b>{label}</b>{note && <small>{note}</small>}</span>
    <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} data-testid={testId}/><i aria-hidden="true"/><em aria-hidden="true">{checked ? 'ON' : 'OFF'}</em></label>;
}

export function Tabs<T extends string>({ value, tabs, onChange, label, testPrefix }: { value: T; tabs: readonly { id: T; label: string; count?: number | string; icon?: string; medal?: string }[]; onChange: (v: T) => void; label: string; testPrefix: string }) {
  return (
    <div className="lg-tabs" role="tablist" aria-label={label}>
      {tabs.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          className={value === t.id ? 'on' : ''}
          onClick={() => onChange(t.id)}
          data-testid={`${testPrefix}-${t.id}`}
          {...(value === t.id ? { 'data-pad-default': true } : {})}
        >
          {t.medal && <Medal n={t.medal} size="sm" />}
          {t.icon && <Ic n={t.icon} />}
          <span>{t.label}</span>
          {t.count !== undefined && <em>{t.count}</em>}
        </button>
      ))}
    </div>
  );
}

export function Pager({ page, pages, onPage, testId = 'lg-pager' }: { page: number; pages: number; onPage: (p: number) => void; testId?: string }) {
  if (pages <= 1) return null;
  return <nav className="lg-pager" aria-label="Pages" data-testid={testId}>
    <button type="button" className="lg-btn icon" disabled={page <= 0} onClick={() => onPage(page - 1)} aria-label="Previous page" data-testid={`${testId}-prev`}>‹</button>
    <span aria-live="polite">Page <b>{page + 1}</b> of {pages}</span>
    <button type="button" className="lg-btn icon" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Next page" data-testid={`${testId}-next`}>›</button></nav>;
}

/** A full Legends screen: back button and title always visible, a body that fits the window, an optional footer. */
export function Page({
  testId,
  kicker,
  title,
  sub,
  onBack,
  backTestId = 'lg-page-back',
  backLabel = 'Back',
  right,
  foot,
  art,
  className = '',
  children,
  escape = true,
}: {
  testId: string;
  kicker?: string;
  title: string;
  sub?: string;
  onBack: () => void;
  backTestId?: string;
  backLabel?: string;
  right?: ReactNode;
  foot?: ReactNode;
  art?: string;
  className?: string;
  children: ReactNode;
  escape?: boolean;
}) {
  useEffect(() => {
    if (!escape) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[data-lg-layer]')) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [escape, onBack]);
  return (
    <main className={`lgp ${className}`} data-testid={testId}>
      <div className="lgp-bg" aria-hidden="true" style={art ? { backgroundImage: `url(${art.includes('/') ? art : artUrl(art)})` } : undefined} />
      <header className="lgp-head">
        <button type="button" className="lg-btn quiet lgp-back" onClick={onBack} data-testid={backTestId} data-pad-cancel>
          <span aria-hidden="true">←</span> {backLabel}
        </button>
        <div className="lgp-titles">
          {kicker && <p>{kicker}</p>}
          <h1>{title}</h1>
          {sub && <small>{sub}</small>}
        </div>
        {right && <div className="lgp-right">{right}</div>}
      </header>
      <div className="lgp-body">{children}</div>
      {foot && <footer className="lgp-foot">{foot}</footer>}
    </main>
  );
}

/** A modal layer: Escape and an outside press close only this layer, focus returns to what opened it, the page behind is untouched. */
export function Dialog({ title, onClose, children, className = '', testId, closeTestId = 'lg-dialog-x', sub }: { title: string; onClose: () => void; children: ReactNode; className?: string; testId?: string; closeTestId?: string; sub?: string }) {
  const ref = useRef<HTMLElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-pad-default]')?.focus({ preventScroll: true });
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close.current(); } };
    window.addEventListener('keydown', h, true);
    return () => { window.removeEventListener('keydown', h, true); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return <div className="lg-overlay" data-pad-root="" data-lg-layer="" onPointerDown={e => { if (e.target === e.currentTarget) close.current(); }}>
    <section ref={ref} className={`lg-modal ${className}`} role="dialog" aria-modal="true" aria-label={title} data-testid={testId}><LgClose onClose={onClose} testId={closeTestId}/><h2>{title}</h2>{sub && <p className="small">{sub}</p>}{children}</section></div>;
}

/** A group of always-visible chips (never a drop-down, never a scrollbar): one value out of a few. */
export function Chips<T extends string>({ label, value, options, onChange, testId, className = '' }: { label: string; value: T; options: readonly { value: T; label: string; icon?: ReactNode; count?: number }[]; onChange: (v: T) => void; testId: string; className?: string }) {
  return (
    <div className={`lgf-chipgroup ${className}`}>
      <span className="lgf-cl" id={`${testId}-l`}>
        {label}
      </span>
      <div className="lgf-chips" role="radiogroup" aria-labelledby={`${testId}-l`} data-testid={testId} data-value={value}>
        {options.map(o => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={value === o.value ? 'on' : ''}
            onClick={() => onChange(o.value)}
            data-testid={`${testId}-${o.value}`}
          >
            {o.icon}
            <span>{o.label}</span>
            {o.count !== undefined && <em>{o.count}</em>}
          </button>
        ))}
      </div>
    </div>
  );
}
