/** Single seam between the classic combat code and everything B22 layers on top. CombatSystem calls only these two functions per hit. Damage flagged `fx` (branch / legendary / relic / ultimate effects) never re-enters these hooks, so nothing can recurse or chain forever. */
import type { Enemy, GameState } from './GameState';
import type { Slot } from '../b22/branches';
import { RELIC_RULES } from '../b22/relics';
import { b22Emit, bump } from '../b22/state';
import { activeForm } from './B22Mastery';
import { onHitLogged, onNeedleHit, slotOfAct } from './BranchSystem';
import { chargeUltimate } from './UltimateSystem';
import { damageEnemy } from './damage';
import type { Means } from './dealt';
import { masteryOnHit, masteryPreDamage, masterySlot } from './mastery/hooks';

/** `slot` is the damage producer's own ability slot, set where the damage is emitted; 'none' marks a hit that belongs to no slot (auto strikes, clone strikes). It overrides every inference from the live cast. */
/** Pass D4: what dealt a hit, for boss-kill provenance (only Kai's paths set it; anything else counts as an ordinary hit) */
export type KillSrc = 'auto' | 'sig' | 'ult' | 'trans' | 'trans_final';
export interface HitOpts {
  /** B28: a spectral copy's hit never feeds the Overdrive meter */ noOd?: boolean;
  kill?: KillSrc;
  area?: boolean;
  proj?: boolean;
  fx?: boolean;
  slot?: Slot | 'none';
  /** what the results screen files this hit under, where slot and cast cannot tell */ src?: Means;
}
const hitSlot = (s: GameState, o?: HitOpts): Slot | null => (o?.slot === 'none' ? null : (o?.slot ?? s.b22.ctxSlot ?? slotOfAct(s)));
export function b22PreDamage(s: GameState, e: Enemy, dmg: number, o?: HitOpts): number {
  if (o?.fx) return dmg;
  const b = s.b22;
  let m = 1;
  if (s.mastery) m *= masteryPreDamage(s, e, dmg, o, masterySlot(s, o?.slot === 'none', hitSlot(s, o)));
  if (b.relics.length) {
    if (b.sigilCharge > 0 && dmg >= RELIC_RULES.sigil.minHit && !e.ai?.invuln) {
      m *= RELIC_RULES.sigil.mul;
      b.sigilCharge = 0;
      b22Emit(b, 'sigil_strike', e.x, e.y);
    }
    if (b.featherBoost > s.time && hitSlot(s, o) === 'e') m *= RELIC_RULES.feather.mul;
    if (b.bearings.length) m *= 1 + RELIC_RULES.compass.dmg * b.bearings.length;
  }
  if (b.momentumT > 0) m *= 1.15;
  if (b.party && b.party.resonanceT > 0) m *= 1.2; // team Resonance (both fighters transformed together)
  if (b.marks.length && b.marks.some(k => k.enemy === e.id && k.src === 'vuln')) m *= 1.3;
  return dmg * m;
}
export function b22PostDamage(s: GameState, e: Enemy, dmg: number, o?: HitOpts): void {
  if (o?.fx || dmg <= 0) return;
  const b = s.b22,
    slot = hitSlot(s, o),
    form = activeForm(s);
  if (b.hits.length < 64) b.hits.push({ id: e.id, dmg, slot, x: e.x, y: e.y });
  if (form) {
    bump(b, `hit.${form}`);
    if (e.hp <= 0 && !e.part && e.kind !== 'halo_sigil') bump(b, `kill.${form}`);
  }
  chargeUltimate(s, dmg);
  if (b.relics.includes('halo_prism') && dmg >= s.player.attackDamage * RELIC_RULES.prism.heavy) {
    b.prismCount++;
    if (b.prismCount % RELIC_RULES.prism.every === 0 && s.time - b.prismAt >= RELIC_RULES.prism.gap) {
      let t: Enemy | null = null,
        bd = RELIC_RULES.prism.range ** 2;
      for (const o2 of s.enemies) {
        if (o2 === e || o2.hp <= 0 || o2.ai?.invuln || o2.part?.role === 'decoy') continue;
        const d = (o2.x - e.x) ** 2 + (o2.y - e.y) ** 2;
        if (d < bd) {
          bd = d;
          t = o2;
        }
      }
      if (t) {
        b.prismAt = s.time;
        damageEnemy(s, t, dmg * RELIC_RULES.prism.share, { area: true, fx: true });
        b22Emit(b, 'prism', e.x, e.y, { x2: t.x, y2: t.y });
      }
    }
  }
  if (s.mastery) masteryOnHit(s, e, dmg, masterySlot(s, o?.slot === 'none', slot), o);
  onHitLogged(s, e, dmg, slot);
  if (o?.proj && s.hero === 'sora' && !slot) onNeedleHit(s, e, dmg);
}
