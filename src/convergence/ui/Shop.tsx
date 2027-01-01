/** The shop: five painted cards in the metal of their tier, with copy pips toward the next star and a rich hover/focus card. It owns no rules: it reads the seat and calls back. */
import { byTouch, isTouch } from '../../ui/touch';
import { softName } from './softName';
import { costOf, type SeatState, traitStates } from '../core/match';
import { defOf } from '../content/units';
import { activeTraits } from '../content/synergy';
import { Ico, PlanMark, Portrait, Stars, Tip } from './kit';
import { UnitBrief } from './Brief';
import { SupplyLine } from './SupplyLine';
import type { Supply } from '../core/supply';
import { TIER, traitIcon } from './data';

/** how many copies of a unit the seat holds at each rank, and what the next buy would do */
function rankProgress(s: SeatState, def: string) {
  const by = [0, 0, 0, 0];
  for (const p of Object.values(s.pieces)) if (p.def === def) by[p.rank]++;
  const have = by[1],
    combines = have === 2,
    up = (combines ? (by[2] === 2 ? 3 : 2) : 0) as 0 | 2 | 3;
  return { have, combines, up, owned: by[1] + by[2] + by[3] };
}

export function ShopGallery({
  s,
  phase,
  pending,
  onBuy,
  refs,
  compact,
  afford,
  plan,
  onPlan,
  onLook,
  supply,
}: {
  s: SeatState;
  phase: string;
  pending: boolean;
  onBuy: (slot: number) => void;
  refs: { current: (HTMLButtonElement | null)[] };
  compact: boolean;
  afford: (def: string | null) => string | null;
  plan: string[];
  onPlan: (def: string) => void;
  /** the offer under the pointer or the focus, so that the trait list can show what it adds */ onLook: (def: string | null) => void;
  supply: (def: string) => Supply;
}) {
  const states = traitStates(s),
    field = Object.values(s.board).map(u => s.pieces[u].def);
  return (
    <div className="cv-gallery" role="group" aria-label="Shop" data-locked={s.locked ? '1' : '0'}>
      {s.shop.map((def, i) => {
        const d = def ? defOf(def) : null,
          need = afford(def),
          prog = def ? rankProgress(s, def) : null;
        if (!d || !def || !prog)
          return (
            <button
              key={`${i}-${s.shopSeq}`}
              ref={el => {
                refs.current[i] = el;
              }}
              type="button"
              className="cv-offer sold"
              data-testid={`cv-offer-${i}`}
              data-def=""
              aria-disabled="true"
              aria-label={`Offer ${i + 1}: sold`}
            />
          );
        const next = activeTraits([...field, def]),
          hits = [d.origin, d.role].filter(t => {
            const n = next.find(x => x.id === t);
            return !!n && n.tier > (states.find(x => x.id === t)?.tier ?? -1);
          });
        const progress = !prog.owned
          ? ''
          : prog.combines
            ? `You own ${prog.owned}; buying completes a combine.`
            : `You own ${prog.owned}; ${3 - prog.have} more for Rank 2.`;
        return (
          <Tip
            key={`${i}-${s.shopSeq}`}
            text={
              <>
                <UnitBrief def={def} />
                <SupplyLine s={supply(def)} />
                <p className={`cv-note ${plan.includes(def) ? 'good' : ''}`}>
                  {plan.includes(def)
                    ? byTouch('In your plan.', 'In your plan. Right-click takes it out.')
                    : byTouch('Tap to buy. Hold to read without buying.', 'Right-click adds it to your plan, and the shop will mark it.')}
                </p>
                {hits.length > 0 && (
                  <p className="cv-note good">
                    Fielding this unit would activate {hits.map(t => `${t} (${next.find(x => x.id === t)!.count})`).join(' and ')}.
                  </p>
                )}
                {prog.combines && (
                  <p className="cv-note good">Buying it completes a set of three: they combine into {'★'.repeat(prog.up)}.</p>
                )}
              </>
            }
          >
            <button
              ref={el => {
                refs.current[i] = el;
              }}
              type="button"
              className={`cv-offer tier-${d.tier} ${prog.owned ? 'own' : ''} ${need ? 'poor' : ''} ${prog.combines ? `merge up${prog.up}` : ''} ${plan.includes(def) ? 'wanted' : ''}`}
              data-testid={`cv-offer-${i}`}
              data-def={def}
              data-hold
              aria-disabled={phase !== 'prep' || pending ? true : undefined}
              style={{ animationDelay: `${i * 55}ms`, ['--tier' as string]: TIER[d.tier].c }}
              onPointerEnter={() => onLook(def)}
              onPointerLeave={() => onLook(null)}
              onFocus={() => onLook(def)}
              onBlur={() => onLook(null)}
              onClick={() => {
                onLook(null);
                onBuy(i);
              }}
              onContextMenu={e => {
                e.preventDefault();
                if (!isTouch()) onPlan(def);
              }}
              aria-label={`Offer ${i + 1}: ${d.name}, ${d.origin} ${d.role}, ${TIER[d.tier].name} tier, ${costOf(def)} Aether. ${progress}${plan.includes(def) ? ' In your plan.' : ''}${need ? ` ${need}.` : ''}`}
            >
              <Portrait def={def} wide />
              <span className="tr">
                {[d.origin, d.role].map(t => (
                  <span key={t} className={hits.includes(t) ? 'hit' : ''}>
                    <img src={traitIcon(t)} alt="" draggable={false} />
                    {!compact && t}
                  </span>
                ))}
              </span>
              {plan.includes(def) && <PlanMark />}
              <kbd>{i + 1}</kbd>
              {prog.combines ? (
                <span className="up">
                  <Stars rank={prog.up} />
                </span>
              ) : (
                prog.have > 0 && (
                  <span className="copies" aria-hidden="true">
                    {[0, 1, 2].map(k => (
                      <i key={k} className={k < prog.have ? 'on' : ''} />
                    ))}
                  </span>
                )
              )}
              <span className="base">
                <span className="nm">{softName(d.name)}</span>
                <span className="cost" data-poor={need ? '1' : '0'}>
                  <Ico n="aether" />
                  <b>{costOf(def)}</b>
                </span>
              </span>
              <span className="rim" aria-hidden="true" />
              {s.locked && <Ico n="lock" className="lk" />}
            </button>
          </Tip>
        );
      })}
    </div>
  );
}
