/** A solo Rush run left half way: the whole simulation as plain data beside the save, put back exactly as it stood. A run made by a build whose state has another shape is not continued. */
import { STORES, browserKV, profileKey } from '../core/profileStore';
import { fnv1a } from '../core/random';
import { saveSlot } from '../core/saveSlot';
import { PLAN_VERSION } from '../b22/plan';
import { UPGRADES } from '../content/upgrades';
import { isHeroId, type HeroId } from '../content/heroes';
import { isArenaId, type ArenaId } from '../content/arenas';
import { makeState, type GameState } from './GameState';
import type { RunConfig } from './RunConfig';
import type { Frozen, Simulation } from './Simulation';

export interface KeptRun {
  shape: string;
  runId: string;
  seed: number;
  arena: ArenaId;
  config: RunConfig;
  challengeId?: string;
  /** the Classic result is already recorded and paid: only the Endless leg goes on */ endlessLeg: boolean;
  /** what the menus chose, given back to them untouched */ menu: unknown;
  sim: Frozen;
  show: { hero: HeroId; time: number; level: number; form: number };
}

const keysOf = (x: unknown): unknown =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? Object.entries(x)
        .map(([k, v]) => [k, keysOf(v)])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    : typeof x;
let shape = '';
export const stateShape = () => {
  shape ||= `1.${PLAN_VERSION}.${fnv1a(JSON.stringify([keysOf(makeState(1)), UPGRADES.map(u => u.id)])).toString(36)}`;
  return shape;
};
/** The run is over, or was never one to come back to (co-op, online, the dojo, the practice room). */
export const canKeep = (s: GameState) =>
  !s.party && !s.plan.dojo && !s.plan.room && s.phase !== 'dead' && s.phase !== 'victory' && s.time > 3;

const key = () => profileKey(STORES.rushRun);
const slot = saveSlot<KeptRun>({
  limit: 3_000_000,
  aside: null,
  parse: text => {
    const k = JSON.parse(text) as KeptRun,
      s = k?.sim?.state;
    return k?.shape === stateShape() && s?.player && Array.isArray(s.enemies) && isArenaId(k.arena) && isHeroId(k.show?.hero) && canKeep(s)
      ? k
      : null;
  },
});
export const loadKeptRun = (): KeptRun | null => slot.load(browserKV(), key()).value;
export const dropKeptRun = () => slot.clear(browserKV(), key());
export const storeKeptRun = (k: Omit<KeptRun, 'shape' | 'sim' | 'show'>, sim: Simulation): boolean => {
  const s = sim.state;
  return slot.write(
    browserKV(),
    { ...k, shape: stateShape(), sim: sim.freeze(), show: { hero: s.hero, time: s.time, level: s.player.level, form: s.player.form } },
    key(),
  );
};
