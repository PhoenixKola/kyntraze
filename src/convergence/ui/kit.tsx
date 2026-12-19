/** Scoped Convergence primitives. Each kind of action looks like what it does: primary (the next step), secondary, quiet, danger, a segmented choice, tabs, a stat strip, a unit portrait and a portal tooltip. */
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { portraitUrl, foeUrl, FAM_ART } from '../presentation/art';
import { FOE_ART } from '../../tactics/presentation/foeArt';
import { defOf } from '../content/units';
import { ASSET_BASE } from '../../app/assetBase';

export const cvArt = (p: string) => `${ASSET_BASE}art/convergence/${p}`;
export const Ico = ({ n, className = '', title }: { n: string; className?: string; title?: string }) => <img className={`cv-ico ${className}`} src={cvArt(`ico/${n}.webp`)} alt="" draggable={false} title={title}/>;
type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';
export function Btn({ v = 'secondary', icon, children, className = '', why, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { v?: Variant; icon?: ReactNode; /** shown (and announced) instead of acting while the button is unavailable */ why?: string }) {
  return <button type="button" {...p} className={`cv-btn ${v} ${className}`} aria-disabled={why ? true : undefined} data-why={why || undefined} onClick={e => { if (why) { e.preventDefault(); return; } p.onClick?.(e); }}>{icon}{children && <span>{children}</span>}</button>;
}
export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return <div className="cv-seg" role="radiogroup" aria-label={label}>{options.map(o => <button key={String(o.v)} type="button" role="radio" aria-checked={o.v === value} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>)}</div>;
}
export function Tabs<T extends string>({ value, tabs, onChange, label }: { value: T; tabs: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return <div className="cv-tabs" role="tablist" aria-label={label} ref={ref} onKeyDown={e => { const i = tabs.findIndex(t => t.v === value), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) {
    e.preventDefault();
    const n = tabs[(i + d + tabs.length) % tabs.length].v;
    onChange(n);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  } }}>
    {tabs.map(t => <button key={t.v} type="button" role="tab" id={`cv-tab-${t.v}`} aria-selected={t.v === value} tabIndex={t.v === value ? 0 : -1} className={t.v === value ? 'on' : ''} onClick={() => onChange(t.v)}>{t.label}</button>)}
  </div>;
}
export const Stat = ({ k, v, icon }: { k: string; v: ReactNode; icon?: string }) => <div className="cv-stat">{icon && <Ico n={icon}/>}<small>{k}</small><b>{v}</b></div>;
/** a unit's face: a hero portrait, a celestial familiar (first cell of its grid) or the first frame of the foe's strip */
export function Portrait({ def, className = '' }: { def: string; className?: string }) {
  const d = defOf(def);
  if (d.hero) return <span className={`cv-face hero ${className}`} style={{ backgroundImage: `url(${portraitUrl(d)})` }} role="img" aria-label={d.name}/>;
  const fam = FAM_ART[d.foe!];
  if (fam) return <span className={`cv-face foe fam ${className}`} style={{ backgroundImage: `url(${foeUrl(d.foe!)})`, aspectRatio: `${fam.fw} / ${fam.fh}` }} role="img" aria-label={d.name}/>;
  const f = FOE_ART[d.foe!];
  return <span className={`cv-face foe ${className}`} style={{ backgroundImage: `url(${foeUrl(d.foe!)})`, aspectRatio: `${f.fw} / ${f.fh}` }} role="img" aria-label={d.name}/>;
}
/** portal tooltip: opens on hover/focus of its trigger, dismisses on Escape or leaving, never changes layout */
export function Tip({ text, children }: { text: ReactNode; children: ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null), ref = useRef<HTMLSpanElement>(null);
  const show = () => { const r = ref.current?.getBoundingClientRect(); if (r) setAt({ x: r.left + r.width / 2, y: r.top }); };
  useEffect(() => { if (!at) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setAt(null); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [at]);
  return <span className="cv-tipwrap" ref={ref} onPointerEnter={show} onPointerLeave={() => setAt(null)} onFocus={show} onBlur={() => setAt(null)}>{children}{at && <TipBox at={at}>{text}</TipBox>}</span>;
}
function TipBox({ at, children }: { at: { x: number; y: number }; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), [pos, setPos] = useState({ left: at.x, top: at.y, flip: false });
  useLayoutEffect(() => { const r = ref.current!.getBoundingClientRect(), W = window.innerWidth; let left = at.x - r.width / 2; left = Math.max(8, Math.min(W - r.width - 8, left)); const flip = at.y - r.height - 10 < 8; setPos({ left, top: flip ? at.y + 36 : at.y - r.height - 10, flip }); }, [at]);
  return createPortal(<div ref={ref} className="cv-tip" role="tooltip" style={{ left: pos.left, top: pos.top }}>{children}</div>, document.body);
}
