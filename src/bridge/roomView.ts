/** What the practice room shows: the running damage numbers, and while it is paused everything that can be set up. */
import { BRANCH_BY_ID, branchesFor, type BranchId, type Slot } from '../b22/branches';
import { legendariesFor, type LegendaryId } from '../b22/legendary';
import { HERO_BY_ID } from '../content/heroes';
import { UPGRADES, UPGRADE_BY_ID, type UpgradeId } from '../content/upgrades';
import type { GameState } from '../sim/GameState';
import { averageOf, nowOf, type Targets } from '../sim/practiceRoom';
import { type DealtRow, dealtView } from './dealtView';
import type { OfferCard } from './UiSnapshot';

export interface RoomSetupView {
  cards: OfferCard[];
  paths: { slot: Slot; picks: { id: BranchId; name: string; gain: string; cost: string; on: boolean }[] }[];
  legends: { id: LegendaryId; name: string; effect: string; needs: string[]; on: boolean }[];
}
export interface RoomView {
  form: number;
  forms: readonly string[];
  targets: Targets;
  free: boolean;
  now: number;
  average: number;
  best: number;
  total: number;
  seconds: number;
  /** the average of the build before the last change */ before: number | null;
  rows: DealtRow[];
  setup: RoomSetupView | null;
}
export function roomView(s: GameState, card: (s: GameState, id: UpgradeId) => OfferCard): RoomView | null {
  const r = s.room;
  if (!r) return null;
  const name = (id: UpgradeId) => card(s, id).name;
  return {
    form: s.player.form,
    forms: HERO_BY_ID[s.hero].forms,
    targets: r.targets,
    free: r.free,
    now: nowOf(r),
    average: averageOf(r),
    best: r.best,
    total: r.total,
    seconds: r.active,
    before: r.before,
    rows: dealtView(s, 6),
    setup:
      s.phase !== 'paused'
        ? null
        : {
            cards: UPGRADES.map(u => card(s, u.id)),
            paths: (['q', 'e', 'r'] as const).map(slot => ({
              slot,
              picks: branchesFor(s.hero, slot).map(b => ({
                id: b.id,
                name: BRANCH_BY_ID[b.id].name,
                gain: b.gain,
                cost: b.cost,
                on: s.b22.branches.includes(b.id),
              })),
            })),
            legends: legendariesFor(s.hero).map(l => ({
              id: l.id,
              name: l.name,
              effect: l.effect,
              needs: l.needs.map(n => (UPGRADE_BY_ID[n.id].maxStacks > 1 ? `${name(n.id)} ${n.stacks}` : name(n.id))),
              on: s.b22.legendary.includes(l.id),
            })),
          },
  };
}
