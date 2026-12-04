/** Fracture Beasts UI primitives: parchment-and-ink field-atlas look. Each action looks like what it does; affinities are drawn emblems, never colour alone. */
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ASSET_BASE } from '../../app/assetBase';
import type { Affinity, Creature, StatusId } from '../core/types';
import { SPECIES_BY_ID } from '../content/species';
import { maxHp } from '../core/stats';

export const bArt = (p: string) => `${ASSET_BASE}art/beasts/${p}`;
export const AFF_COLOR: Record<Affinity, string> = { flame: '#e0602a', tide: '#2c9bb0', verdant: '#4f9a3c', stone: '#b0842f', storm: '#d9b92a', umbral: '#7a54b8' };
export const AFF_NAME: Record<Affinity, string> = { flame: 'Flame', tide: 'Tide', verdant: 'Verdant', stone: 'Stone', storm: 'Storm', umbral: 'Umbral' };
const GLYPH: Record<Affinity, string> = {
  flame: 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z',
  tide: 'M12 2s6 7 6 12a6 6 0 0 1-12 0c0-5 6-12 6-12z',
  verdant: 'M5 19C4 10 9 4 20 4c0 11-6 16-13 15M5 19l8-8',
  stone: 'M12 2l7 6-2 12H7L5 8z',
  storm: 'M13 2L5 13h6l-1 9 9-12h-6z',
  umbral: 'M16 3a9 9 0 1 0 5 15A8 8 0 0 1 16 3z',
};
export function AffIcon({ a, size = 18, title }: { a: Affinity | 'neutral'; size?: number; title?: string }) {
  if (a === 'neutral') return <svg className="bs-aff" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={title ?? 'Neutral'}><circle cx="12" cy="12" r="8" fill="none" stroke="#8b7b62" strokeWidth="2"/><circle cx="12" cy="12" r="3" fill="#8b7b62"/></svg>;
  return <svg className="bs-aff" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={title ?? AFF_NAME[a]}><path d={GLYPH[a]} fill={AFF_COLOR[a]} stroke="#2a1c10" strokeWidth="1.2" strokeLinejoin="round"/></svg>;
}
export const AffChip = ({ a }: { a: Affinity | 'neutral' }) => <span className="bs-chip" data-aff={a}><AffIcon a={a} size={14}/>{a === 'neutral' ? 'Neutral' : AFF_NAME[a]}</span>;
export const STATUS_LABEL: Record<StatusId, { name: string; glyph: string; text: string }> = {
  scorch: { name: 'Scorch', glyph: '🔥', text: 'Burns for 6% of max health each turn.' }, snare: { name: 'Snare', glyph: '🕸', text: 'Speed is cut by 30%.' },
  daze: { name: 'Daze', glyph: '💫', text: 'Acts last this turn.' }, ward: { name: 'Ward', glyph: '🛡', text: 'Absorbs damage.' },
  exposed: { name: 'Exposed', glyph: '🎯', text: 'Takes 25% more from the next hit.' }, mend: { name: 'Mend', glyph: '🌿', text: 'Heals 6% of max health each turn.' },
  silence: { name: 'Silence', glyph: '🔇', text: 'Signature techniques are blocked.' },
};

export function Btn({ v = 'secondary', children, className = '', why, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { v?: 'primary' | 'secondary' | 'quiet' | 'danger'; why?: string }) {
  return <button type="button" {...p} className={`bs-btn ${v} ${className}`} aria-disabled={why ? true : undefined} title={why ?? p.title} onClick={e => { if (why) { e.preventDefault(); return; } p.onClick?.(e); }}>{children}</button>;
}
export const Panel = ({ title, children, className = '', right }: { title?: string; children: ReactNode; className?: string; right?: ReactNode }) => <section className={`bs-panel ${className}`}>{(title || right) && <header><h3>{title}</h3>{right}</header>}{children}</section>;
export function Bar({ value, max, kind, label }: { value: number; max: number; kind: 'hp' | 'xp' | 'energy' | 'bond'; label?: string }) {
  const p = Math.max(0, Math.min(1, max ? value / max : 0)), tone = kind === 'hp' ? (p > 0.5 ? 'ok' : p > 0.2 ? 'mid' : 'low') : kind;
  return <div className={`bs-bar ${tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)} aria-label={label ?? kind}><i style={{ width: `${p * 100}%` }}/></div>;
}
const GD = new Set(['moss_golem', 'briar_sentinel', 'ember_warden', 'cinder_colossus', 'brine_leviathan', 'tide_oracle', 'nimbus_hawk', 'tempest_roc', 'obsidian_titan', 'gloom_weaver', 'aegis_hound', 'fracture_avatar', 'fold_seraph']);
export const creatureUrl = (id: string) => bArt(`${GD.has(id) ? 'gd' : 'sp'}/${id}.webp`);
/** The creature illustration. `facing` flips the right-facing art; scale keeps small species smaller than evolved ones. */
export function CreatureImg({ id, facing = 'right', className = '', scale, silhouette }: { id: string; facing?: 'left' | 'right'; className?: string; scale?: boolean; silhouette?: boolean }) {
  const sp = SPECIES_BY_ID[id]; return <img className={`bs-creature ${className} ${silhouette ? 'sil' : ''}`} src={creatureUrl(id)} alt={silhouette ? 'Unknown creature' : sp?.name ?? id} draggable={false} style={{ scale: facing === 'left' ? '-1 1' : undefined, ...(scale && sp ? { ['--sc' as string]: sp.scale } : {}) }}/>;
}
export const nameOf = (c: Pick<Creature, 'nick' | 'species'>) => c.nick || SPECIES_BY_ID[c.species]?.name || c.species;
export const hpPct = (c: Creature) => Math.round((c.hp / maxHp(c)) * 100);
export function Modal({ title, children, onClose, wide, actions }: { title: string; children: ReactNode; onClose?: () => void; wide?: boolean; actions?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const prev = document.activeElement as HTMLElement | null; ref.current?.querySelector<HTMLElement>('[data-pad-default],button')?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && onClose) { e.stopPropagation(); onClose(); } }; window.addEventListener('keydown', k, true); return () => { window.removeEventListener('keydown', k, true); prev?.focus?.(); }; }, [onClose]);
  return createPortal(<div className="bs-scrim" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose?.(); }}><div className={`bs-modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref} data-pad-root><h2>{title}</h2><div className="bs-modal-body">{children}</div>{actions && <footer>{actions}</footer>}</div></div>, document.body);
}
export const Coin = ({ n }: { n: number }) => <span className="bs-coin" title="Coins"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" fill="#c79a3b" stroke="#2a1c10" strokeWidth="1.5"/><path d="M8 12h8M12 8v8" stroke="#2a1c10" strokeWidth="1.5"/></svg>{n.toLocaleString()}</span>;
