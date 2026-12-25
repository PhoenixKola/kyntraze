/** Online Rush room rules, shared by the server, the lobby and the results screen: which modes a room may host, how each is named, which run rules it may carry, and the one plan the server builds from validated options. Every legality check goes through the run-plan predicates (canLive / canMastery / canBond), never a copy of them. */
import {
  CLASSIC_PLAN,
  bossRushPlan,
  expeditionPlan,
  odysseyPlan,
  rivalHuntPlan,
  canBond,
  canLive,
  canMastery,
  withBondArts,
  withLiving,
  withMastery,
  type RunPlan,
} from '../b22/plan';
import { CLASSIC_ARENAS, REALM_ARENAS, type ArenaId } from '../content/arenas';
import { RIVALS } from '../nemesis/rivals';
import { RIVAL_IDS, TIERS, type RivalId, type Tier } from '../nemesis/types';
import { artOf } from '../bonds/arts';
import { bondOfHero, type BondStage } from '../bonds/model';
import type { HeroId } from '../content/heroes';

export type RoomMode = 'classic' | 'fracture_expedition' | 'boss_rush' | 'odyssey' | 'rival_hunt';
export const ROOM_MODES: readonly RoomMode[] = ['classic', 'fracture_expedition', 'boss_rush', 'odyssey', 'rival_hunt'];
export const ROOM_MODE_INFO: Readonly<Record<RoomMode, { label: string; blurb: string }>> = {
  classic: { label: 'Classic', blurb: 'The 15-minute Warden and Seraph campaign. Ranked unless a rule is on.' },
  fracture_expedition: { label: 'Fracture Expedition', blurb: 'Three acts through Aetherfall. Ranked unless a rule is on.' },
  boss_rush: { label: 'Boss Rush', blurb: 'The Initiation Gauntlet: three bosses back to back. Ranked.' },
  odyssey: { label: 'Fracture Odyssey', blurb: 'One journey through three realms. Unranked.' },
  rival_hunt: { label: 'Rival Hunt', blurb: 'Duel a named rival together. Online exhibition: unranked, no unlocks or crests.' },
};
export interface RoomOpts {
  mode: RoomMode;
  arena: string;
  lf?: boolean;
  ma?: boolean;
  ba?: boolean;
  rival?: RivalId;
  tier?: Tier;
}
/** The run plan of a room, or null when the options are not a legal combination (unknown rival or tier, a rule the mode does not allow, an arena the mode never uses). */
export function roomPlan(o: RoomOpts): { plan: RunPlan; arena: ArenaId } | null {
  let base: RunPlan, arena: ArenaId;
  switch (o.mode) {
    case 'classic':
      if (!CLASSIC_ARENAS.includes(o.arena as ArenaId)) return null;
      base = CLASSIC_PLAN;
      arena = o.arena as ArenaId;
      break;
    case 'fracture_expedition':
      if (!REALM_ARENAS.includes(o.arena as ArenaId)) return null;
      arena = o.arena as ArenaId;
      base = expeditionPlan(arena as 'aetherfall' | 'paradox');
      break;
    case 'boss_rush':
      if (o.arena !== 'gloam') return null;
      base = bossRushPlan('initiation');
      arena = 'gloam';
      break;
    case 'odyssey':
      if (o.arena !== 'gloam' && o.arena !== 'ashen') return null;
      base = odysseyPlan();
      arena = o.arena;
      break;
    case 'rival_hunt': {
      if (!o.rival || !(RIVAL_IDS as readonly string[]).includes(o.rival) || !o.tier || !(TIERS as readonly string[]).includes(o.tier))
        return null;
      if (!RIVALS[o.rival].arenaHome.includes(o.arena)) return null;
      base = rivalHuntPlan(o.rival, o.tier);
      arena = o.arena as ArenaId;
      break;
    }
    default:
      return null;
  }
  if (o.mode !== 'rival_hunt' && (o.rival !== undefined || o.tier !== undefined)) return null;
  if (o.lf && !canLive(base)) return null;
  if (o.ba && !canBond(base)) return null;
  if (o.ma && !canMastery(base)) return null;
  let plan = o.mode === 'odyssey' ? odysseyPlan(!!o.lf) : o.lf ? withLiving(base) : base;
  if (o.ba) plan = withBondArts(plan);
  if (o.ma) plan = withMastery(plan);
  return { plan, arena };
}
/** The modes a lobby offers each rule on (derived from the same predicates, so the lobby never offers a combination the server refuses). */
const sample = (mode: RoomMode): RunPlan =>
  roomPlan({
    mode,
    arena: mode === 'fracture_expedition' ? 'aetherfall' : 'gloam',
    ...(mode === 'rival_hunt' ? { rival: 'vaelor', tier: 'standard' } : {}),
  })!.plan;
export const roomAllows = (mode: RoomMode, rule: 'lf' | 'ma' | 'ba') => {
  const p = sample(mode);
  return rule === 'lf' ? canLive(p) : rule === 'ma' ? canMastery(p) : canBond(p);
};
export const defaultArena = (mode: RoomMode, entry: 'gloam' | 'ashen' = 'gloam'): ArenaId =>
  mode === 'fracture_expedition' ? 'aetherfall' : mode === 'odyssey' ? entry : 'gloam';
/** One line naming the room's mode and rules, for the lobby and the results screen. */
export function roomLabel(r: { mode: RoomMode; lf?: boolean; ma?: boolean; ba?: boolean; rival?: RivalId; tier?: Tier }): string {
  const parts = [
    r.mode === 'rival_hunt' && r.rival
      ? `Rival Hunt: ${RIVALS[r.rival].name}${r.tier === 'veteran' ? ' (Veteran)' : ''}`
      : ROOM_MODE_INFO[r.mode].label,
  ];
  if (r.lf) parts.push('Living Fractures');
  if (r.ba) parts.push('Bond Arts');
  if (r.ma) parts.push('Mastery Rules');
  return parts.join(' + ');
}
/** A seat's companion choice for this room: a growth look (cosmetic) and, in a Bond Arts room only, one technique of that hero's own companion. */
export interface SeatBond {
  look: BondStage;
  art: string | null;
}
export const NO_BOND: SeatBond = { look: 1, art: null };
/** The server's view of a seat's choice: an out-of-range look falls back to Stage I, an art of another companion or outside a Bond Arts room is dropped. Online access to every stage and art is a temporary exhibition loan; it never grants anything. */
export function seatBond(hero: HeroId, b: { look?: unknown; art?: unknown } | undefined, ba: boolean): SeatBond {
  const def = bondOfHero(hero);
  if (!def || !b) return { ...NO_BOND };
  const look = (b.look === 2 || b.look === 3 ? b.look : 1) as BondStage,
    a = typeof b.art === 'string' ? artOf(b.art) : undefined;
  return { look, art: ba && a && a.companion === def.companion ? a.id : null };
}
