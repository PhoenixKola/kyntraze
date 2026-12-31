/** Which of the player's own means dealt the damage this run, for the results screen. Written by damageEnemy and never read by the rules. */
import type { HeroAct } from '../content/heroKits';
import type { HitOpts } from './B22Hooks';
import { slotOfAct } from './BranchSystem';
import type { GameState } from './GameState';
import { autoDepth } from './mastery/transient';

export type Means = 'auto' | 'q' | 'e' | 'r' | 'v' | 'ult' | 'fam' | 'tech' | 'extra';
export type DealtBy = Partial<Record<Means, number>>;
const BY_KILL = { auto: 'auto', sig: 'v', ult: 'ult', trans: 'ult', trans_final: 'ult' } as const;

/** the acts whose key the branch table does not name */
const ACT: Partial<Record<HeroAct, Means>> = {
  nova_fist: 'v',
  eclipse_fang: 'v',
  astral_devastation: 'v',
  astral_rebirth: 'v',
  abyssal_fang: 'v',
  event_horizon: 'v',
  eclipse_maul: 'q',
  ninefold_rupture: 'e',
  ashen_cataclysm: 'r',
  constellation_pierce: 'q',
  seraphs_descent: 'e',
  eventide_judgment: 'r',
};

export function meansOf(s: GameState, o?: HitOpts): Means {
  if (o?.src) return o.src;
  if (o?.kill) return BY_KILL[o.kill];
  if (autoDepth > 0) return 'auto';
  if (o?.slot && o.slot !== 'none') return o.slot;
  if (o?.fx) return 'extra';
  if (s.cast?.kind === 'signature') return 'v';
  const act = s.hx.act?.act;
  return s.b22.ctxSlot ?? slotOfAct(s) ?? (act && ACT[act]) ?? 'extra';
}
export function noteDealt(s: GameState, lost: number, o?: HitOpts) {
  if (lost <= 0) return;
  const m = meansOf(s, o);
  s.dealtBy ??= {};
  s.dealtBy[m] = (s.dealtBy[m] ?? 0) + lost;
}
