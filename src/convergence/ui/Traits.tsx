/** Trait sidebar: every trait you field, how close the next breakpoint is, and a portal popover with all tiers and the members that carry it. Counting rules are the core's (distinct fielded units, doctrines may add a virtual member). */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TraitState } from '../content/synergy';
import { TRAIT } from '../content/synergy';
import { defOf } from '../content/units';
import { Portrait } from './kit';
import { traitIcon } from './data';

export function TraitPanel({ states }: { states: TraitState[] }) {
  const [open, setOpen] = useState<null | { id: string; x: number; y: number }>(null), refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const show = (id: string) => { const r = refs.current[id]?.getBoundingClientRect(); if (r) setOpen({ id, x: r.right + 8, y: r.top }); };
  if (!states.length) return <section className="cv-card cv-traits empty"><h3>TRAITS</h3><p className="cv-sub">Field units to see their origins and roles awaken.</p></section>;
  return <section className="cv-card cv-traits" data-testid="cv-traits"><h3>TRAITS</h3>
    <ul>{states.map(st => { const t = TRAIT[st.id as keyof typeof TRAIT], top = t.tiers[t.tiers.length - 1].at;
      return <li key={st.id}><button type="button" ref={el => { refs.current[st.id] = el; }} className={`cv-trow ${st.tier >= 0 ? 'on' : ''} ${t.kind}`} data-trait={st.id} data-count={st.count} data-tier={st.tier} aria-expanded={open?.id === st.id}
        aria-label={`${st.id}, ${st.count} fielded. ${st.tier >= 0 ? `Tier ${st.tier + 1} active.` : 'Not yet active.'} ${st.next ? `${st.next - st.count} more for the next tier.` : 'Highest tier.'}`}
        onPointerEnter={() => show(st.id)} onPointerLeave={() => setOpen(null)} onFocus={() => show(st.id)} onBlur={() => setOpen(null)} onKeyDown={e => { if (e.key === 'Escape') setOpen(null); }}>
        <img src={traitIcon(st.id)} alt="" draggable={false}/><span className="nm">{st.id}</span>
        <span className="pips" aria-hidden="true">{t.tiers.map(x => <i key={x.at} className={st.count >= x.at ? 'on' : ''}>{x.at}</i>)}</span>
        <b>{st.count}<small>/{st.next ?? top}</small></b></button></li>; })}</ul>
    {open && createPortal(<TraitPopover id={open.id as keyof typeof TRAIT} x={open.x} y={open.y} st={states.find(x => x.id === open.id)!}/>, document.body)}
  </section>;
}
function TraitPopover({ id, x, y, st }: { id: keyof typeof TRAIT; x: number; y: number; st: TraitState }) {
  const t = TRAIT[id], left = Math.min(x, window.innerWidth - 340), top = Math.max(8, Math.min(y, window.innerHeight - 380));
  return <div className="cv-pop" role="tooltip" style={{ left, top }}><header><img src={traitIcon(id)} alt=""/><div><strong>{id}</strong><small>{t.kind === 'origin' ? 'Origin' : 'Role'} · {st.count} fielded</small></div></header><p className="cv-flavour">{t.blurb}</p>
    <ol className="cv-tiers">{t.tiers.map((x, i) => <li key={x.at} className={st.count >= x.at ? 'on' : ''}><b>{x.at}</b><span>{x.text}</span>{i === st.tier && <em>ACTIVE</em>}</li>)}</ol>
    <div className="cv-members" aria-label="Fielded members">{st.members.map(m => <span key={m}><Portrait def={m}/><i>{defOf(m).name}</i></span>)}</div></div>;
}
