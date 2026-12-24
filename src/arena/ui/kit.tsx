/** Fracture Arena UI primitives: crisp esports-broadcast look (indigo glass, gold rails, team colour accents). Each action looks like what it does: primary / secondary / quiet / destructive. */
import { activeRegistry, portraitPath } from '../../characters/resolve';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ASSET_BASE } from '../../app/assetBase';
import { FORMS, formArtUrl, formIdOf } from '../../presentation/forms/forms';
import { type HeroId } from '../core/types';
import { characters } from '../../characters/catalog';
export type { Settings } from '../save/save';

export const arArt = (p: string) => `${ASSET_BASE}art/arena/${p}`;
export const portrait = (h: HeroId, form = 0) => `${ASSET_BASE}${portraitPath(h, Math.min(form, activeRegistry().forms(h).length - 1), 'arena')}`;
/** the shipped athletes, in the order their painted ability icons are numbered */
const SHIPPED = characters.forMode('arena').map(c => c.id);
export const abilityIcon = (h: HeroId, i: number, a?: { art?: string }) => { const n = SHIPPED.indexOf(h); return arArt(`icons/${a?.art ?? (n >= 0 ? `ab${n * 3 + i}` : `base${i}`)}.webp`); };
/** the big painting of a hero, or the portrait for one nobody has painted yet */
export const starArt = (h: HeroId) => (h in STARS ? arArt(`star/${h}.webp`) : portrait(h));
const STARS = { kai: 1, ren: 1, sora: 1, vex: 1, astra: 1 };
/** the painting of a transformed hero, or none for a form nobody painted */
export const formArt = (h: HeroId, form: number, part: 'hero' | 'back') => { const id = formIdOf(h, form); return id && { src: `${ASSET_BASE}${formArtUrl(id, part).slice(1)}`, eyes: FORMS[id].eyes }; };
export const crestArt = (i: number) => arArt(`crest/c${((i % 8) + 8) % 8}.webp`);
export const fmtClock = (s: number) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

type Kind = 'primary' | 'secondary' | 'quiet' | 'danger';
export function Btn({ kind = 'secondary', className = '', children, icon, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind; icon?: ReactNode }) {
  return <button type="button" {...p} className={`ar-btn ${kind} ${className}`}>{icon && <span className="ar-ico" aria-hidden>{icon}</span>}<span>{children}</span></button>;
}
export function Back({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return <button type="button" className="ar-back" onClick={onClick} data-testid="ar-back" aria-label={label}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg><span>{label}</span></button>;
}
export function Segmented<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; label: ReactNode; hint?: string; disabled?: boolean }[]; label: string }) {
  return <div className="ar-seg" role="radiogroup" aria-label={label}>{options.map(o => <button key={String(o.v)} type="button" role="radio" aria-checked={o.v === value} disabled={o.disabled} title={o.hint} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>)}</div>;
}
export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  const id = useId(); return <div className="ar-toggle"><button id={id} type="button" role="switch" aria-checked={on} className={on ? 'on' : ''} onClick={() => onChange(!on)}><i/></button><label htmlFor={id}><b>{label}</b>{hint && <small>{hint}</small>}</label></div>;
}
export function Slider({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const id = useId(); return <div className="ar-slider"><label htmlFor={id}>{label}</label><input id={id} type="range" min={0} max={100} value={Math.round(value * 100)} style={{ '--v': `${Math.round(value * 100)}%` } as React.CSSProperties} onChange={e => onChange(Number(e.target.value) / 100)}/><output>{Math.round(value * 100)}</output></div>;
}
export function Tabs<T extends string>({ value, onChange, tabs, label }: { value: T; onChange: (v: T) => void; tabs: { v: T; label: string; badge?: string | number }[]; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div
      className="ar-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={e => {
        const i = tabs.findIndex(t => t.v === value);
        const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
        if (n >= 0 && n < tabs.length) {
          e.preventDefault();
          onChange(tabs[n].v);
          refs.current[n]?.focus();
        }
      }}
    >
      {tabs.map((t, i) => (
        <button
          key={t.v}
          ref={el => {
            refs.current[i] = el;
          }}
          role="tab"
          aria-selected={t.v === value}
          tabIndex={t.v === value ? 0 : -1}
          className={t.v === value ? 'on' : ''}
          onClick={() => onChange(t.v)}
        >
          {t.label}
          {t.badge !== undefined && <em>{t.badge}</em>}
        </button>
      ))}
    </div>
  );
}
/** Modal in a portal with focus trap, Escape and focus return; never auto-scrolls the page. */
export function Modal({ title, kicker, children, onClose, wide = false, critical = false, testId, bare = false }: { title: string; kicker?: string; children: ReactNode; onClose: () => void; wide?: boolean; critical?: boolean; testId?: string; bare?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), prev = useRef<Element | null>(null);
  useEffect(() => {
    prev.current = document.activeElement; const el = ref.current!; const f = () => [...el.querySelectorAll<HTMLElement>('button,[href],input,select,[tabindex]:not([tabindex="-1"])')].filter(x => !x.hasAttribute('disabled'));
    (f()[0] ?? el).focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !critical) { e.stopPropagation(); onClose(); } if (e.key === 'Tab') { const l = f(); if (!l.length) return; const a = l[0], b = l[l.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } } };
    el.addEventListener('keydown', key); return () => { el.removeEventListener('keydown', key); (prev.current as HTMLElement | null)?.focus?.({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div
      className="ar-scrim"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !critical) onClose();
      }}
    >
      <div
        ref={ref}
        className={`ar-modal ${wide ? 'wide' : ''} ${bare ? 'bare' : ''}`}
        role={critical ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-testid={testId}
      >
        {!bare && kicker && <small className="ar-kicker">{kicker}</small>}
        {!bare && <h2>{title}</h2>}
        {children}
      </div>
    </div>,
    document.body,
  );
}
export function Chip({ children, tone = '' }: { children: ReactNode; tone?: string }) { return <span className={`ar-chip ${tone}`}>{children}</span>; }
export function Bars({ stats }: { stats: { power: number; speed: number; control: number; defense: number } }) {
  return <div className="ar-bars">{(Object.keys(stats) as (keyof typeof stats)[]).map(k => <div key={k}><small>{k}</small><span>{[1, 2, 3, 4, 5].map(i => <i key={i} data-on={i <= stats[k] ? 1 : 0}/>)}</span></div>)}</div>;
}
export function useToasts() {
  const [list, setList] = useState<{ id: number; text: string; kind?: string }[]>([]); const n = useRef(0);
  const push = (text: string, kind?: string) => { const id = ++n.current; setList(l => [...l, { id, text, kind }]); setTimeout(() => setList(l => l.filter(x => x.id !== id)), 4200); };
  return { push, node: <div className="ar-toasts" aria-live="polite">{list.map(t => <div key={t.id} className="ar-toast" data-kind={t.kind}>{t.text}</div>)}</div> };
}
