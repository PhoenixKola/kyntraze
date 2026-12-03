/** The shop gallery: five offers with tier materials, rank progress toward the next merge, trait badges, lock state and a rich hover/focus card. It owns no rules: it reads the seat and calls back. */
import { costOf, type SeatState } from '../core/match';
import { defOf } from '../content/units';
import { traitStates } from '../core/match';
import { activeTraits } from '../content/synergy';
import { Ico, Portrait, Tip } from './kit';
import { TierGem, TraitChip, UnitBrief } from './Brief';
import { TIER } from './data';

/** how many copies of a unit the seat holds at each rank, and what the next buy would do */
export function rankProgress(s: SeatState, def: string) {
  const by = [0, 0, 0, 0]; for (const p of Object.values(s.pieces)) if (p.def === def) by[p.rank]++;
  const r: 1 | 2 = by[1] > 0 || by[2] === 0 ? 1 : 2, have = by[r];
  return { by, rank: r, have, need: 3, combines: have === 2, owned: by[1] + by[2] + by[3] };
}

export function ShopGallery({ s, phase, pending, onBuy, refs, compact, afford }: { s: SeatState; phase: string; pending: boolean; onBuy: (slot: number) => void; refs: { current: (HTMLButtonElement | null)[] }; compact: boolean; afford: (def: string | null) => string | null }) {
  const states = traitStates(s);
  return <div className="cv-gallery" role="group" aria-label="Shop" data-locked={s.locked ? '1' : '0'}>
    {s.shop.map((def, i) => {
      const d = def ? defOf(def) : null, need = afford(def), prog = def ? rankProgress(s, def) : null, tier = d?.tier ?? 0;
      if (!d || !def || !prog) return <button key={`${i}-${s.shopSeq}`} ref={el => { refs.current[i] = el; }} type="button" className="cv-offer sold" data-testid={`cv-offer-${i}`} data-def="" aria-disabled="true" aria-label={`Offer ${i + 1}: sold`}><span className="empty">SOLD</span></button>;
      const adds = [d.origin, d.role].map(t => { const st = states.find(x => x.id === t), had = st?.members.includes(def) ?? false, next = activeTraits([...Object.values(s.board).map(u => s.pieces[u].def), def]).find(x => x.id === t); return { t, had, count: next?.count ?? 1, hit: next ? next.tier > (st?.tier ?? -1) : false }; });
      return <Tip key={`${i}-${s.shopSeq}`} text={<><UnitBrief def={def}/>{adds.some(a => a.hit) && <p className="cv-note good">Fielding this unit would activate {adds.filter(a => a.hit).map(a => `${a.t} (${a.count})`).join(' and ')}.</p>}{prog.combines && <p className="cv-note good">Buying it completes a set of three: they combine into Rank {prog.rank + 1}.</p>}</>}>
        <button ref={el => { refs.current[i] = el; }} type="button" className={`cv-offer tier-${tier} ${need ? 'poor' : ''} ${prog.combines ? 'merge' : ''}`} data-testid={`cv-offer-${i}`} data-def={def} aria-disabled={phase !== 'prep' || pending ? true : undefined} style={{ animationDelay: `${i * 70}ms`, ['--tier' as string]: TIER[tier].c }} onClick={() => onBuy(i)}
          aria-label={`Offer ${i + 1}: ${d.name}, ${d.origin} ${d.role}, ${TIER[tier].name} tier, ${costOf(def)} Aether. ${prog.owned ? `You own ${prog.owned}; ${prog.combines ? 'buying completes a combine' : `${3 - prog.have} more for Rank ${prog.rank + 1}`}.` : ''}${need ? ` ${need}.` : ''}`}>
          <span className="art"><Portrait def={def}/></span>
          <span className="top"><TierGem tier={d.tier}/><kbd>{i + 1}</kbd></span>
          <span className="nm">{d.name}</span>
          {!compact && <span className="tr">{adds.map(a => <TraitChip key={a.t} id={a.t} count={a.count}/>)}</span>}
          <span className="rk" aria-hidden="true">{prog.owned > 0 ? <>{[0, 1, 2].map(k => <i key={k} className={k < prog.have ? 'on' : ''}/>)}<em>{prog.combines ? 'COMBINES' : `${prog.have}/3 → ${'★'.repeat(prog.rank)}`}</em></> : <em className="new">NEW</em>}</span>
          {need && <span className="need">{need}</span>}
          {s.locked && <Ico n="lock" className="lk"/>}
        </button>
      </Tip>;
    })}
  </div>;
}
