/** B55 Fracture Odyssey: the pure data of a journey. A curated acyclic route graph (three primary realms, one finale), the realm / objective / side-encounter / finale tables, risk assignment and the stage plans the director reads. No simulation state here: everything is a pure function of the root seed and the player's choices. */
import type { ArenaId } from '../content/arenas';
import type { BossKind } from '../content/enemies';
import { RIVAL_IDS, type RivalId } from '../nemesis/types';
import { RIVALS } from '../nemesis/rivals';
import { mk, streamSeed, ODYSSEY_RULES, odysseyPlan, type RunPlan } from '../b22/plan';
export { ODYSSEY_RULES, odysseyPlan };

export type Realm = 'gloam' | 'ashen' | 'aetherfall' | 'paradox';
export type OdyArena = Realm | 'seam' | 'archive';
export type ObjFamily = 'breach' | 'relay' | 'escort' | 'seal' | 'hunt';
export type Risk = 'steady' | 'perilous' | 'final' | 'secret';
export type FinaleMod = 'relay_pulses' | 'ash_eruptions' | 'celestial_pressure' | 'paradox_lanes';
export type SideId = 'cache' | 'bargain' | 'hunt';
export const REALMS: readonly Realm[] = ['gloam', 'ashen', 'aetherfall', 'paradox'];
export const PHASE_NAMES = ['I · The Threshold', 'II · Into the Rift', 'III · The Divergence', 'IV · The Convergence'] as const;
const POOLS: readonly (readonly Realm[])[] = [
  ['gloam', 'ashen'],
  ['aetherfall', 'paradox'],
];

/** The primary realms still on offer after `path` has been cleared (empty once the finale is next). */
export function optionsAfter(path: readonly Realm[]): Realm[] {
  if (path.length === 0) return [...POOLS[0]];
  if (path.length === 1) return [...POOLS[1]];
  if (path.length === 2) return REALMS.filter(r => !path.includes(r));
  return [];
}
/** Every legal standard journey: 2 x 2 x 2 = eight sequences. */
export function allRoutes(): Realm[][] {
  const out: Realm[][] = [],
    walk = (p: Realm[]) => {
      const o = optionsAfter(p);
      if (!o.length) {
        out.push(p);
        return;
      }
      for (const r of o) walk([...p, r]);
    };
  walk([]);
  return out;
}
/** Deterministic graph checks: every path reaches the finale, no repeated realm, no dead ends, every realm reachable, every guardian home valid. Returns the list of problems (empty = valid). */
export function validateGraph(): string[] {
  const bad: string[] = [],
    routes = allRoutes();
  if (routes.length < 8) bad.push(`only ${routes.length} routes`);
  if (new Set(routes.map(r => r.join('>'))).size !== routes.length) bad.push('duplicate route');
  for (const r of routes) {
    if (new Set(r).size !== r.length) bad.push(`repeat in ${r.join('>')}`);
    if (r.length !== 3) bad.push(`short route ${r.join('>')}`);
    for (const x of r) if (!REALM[x]) bad.push(`unknown realm ${x}`);
  }
  for (const id of REALMS) if (!routes.some(r => r.includes(id))) bad.push(`unreachable ${id}`);
  for (const id of REALMS) {
    const d = REALM[id];
    if (!d.guardian || !d.objectives.length) bad.push(`no guardian or objective in ${id}`);
  }
  for (let i = 0; i <= 2; i++)
    for (const p of routes.map(r => r.slice(0, i))) if (!optionsAfter(p).length) bad.push(`dead end after ${p.join('>')}`);
  return bad;
}

export interface BreachGroup {
  kind: string;
  n: number;
}
export interface RealmDef {
  id: Realm;
  name: string;
  short: string;
  guardian: BossKind;
  guardianName: string;
  hpMul: number;
  objectives: [ObjFamily, ObjFamily];
  breach: BreachGroup[];
  terrain: string;
  foes: string;
  pool: 'classic' | 'realm';
  token: string;
  tokenName: string;
  finale: FinaleMod;
  vista: string;
  blurb: string;
}
export const REALM: Record<Realm, RealmDef> = {
  gloam: {
    id: 'gloam',
    name: 'The Gloam Circuit',
    short: 'Gloam',
    guardian: 'warden',
    guardianName: 'The Fracture Warden',
    hpMul: 1,
    objectives: ['relay', 'breach'],
    breach: [
      { kind: 'aegis', n: 1 },
      { kind: 'bruiser', n: 1 },
      { kind: 'cinder_mortar', n: 1 },
      { kind: 'pursuer', n: 3 },
    ],
    terrain: 'Machine floor, surge lanes',
    foes: 'Swarms, brutes, mortars',
    pool: 'classic',
    token: 'res_gloam',
    tokenName: 'Circuit Resonance',
    finale: 'relay_pulses',
    vista: 'b55_gloam',
    blurb: 'Kinetic circuitry still running its last duty cycle. Wake the relays, break the guard, face the Warden.',
  },
  ashen: {
    id: 'ashen',
    name: 'The Ashen Reliquary',
    short: 'Ashen',
    guardian: 'oathkeeper',
    guardianName: 'The Oathkeeper',
    hpMul: 0.8,
    objectives: ['breach', 'seal'],
    breach: [
      { kind: 'aegis', n: 1 },
      { kind: 'shard_brood', n: 1 },
      { kind: 'cantor', n: 1 },
      { kind: 'flanker', n: 3 },
    ],
    terrain: 'Ruined ritual ground, pylon pulses',
    foes: 'Cantors, flankers, broods',
    pool: 'classic',
    token: 'res_ashen',
    tokenName: 'Ember Resonance',
    finale: 'ash_eruptions',
    vista: 'b55_ashen',
    blurb: 'A burned sanctum under drifting ash. Cleanse the old seals and answer to the Oathkeeper.',
  },
  aetherfall: {
    id: 'aetherfall',
    name: 'Aetherfall Citadel',
    short: 'Aetherfall',
    guardian: 'castellan',
    guardianName: 'The Crownless Castellan',
    hpMul: 0.7,
    objectives: ['escort', 'breach'],
    breach: [
      { kind: 'citadel_bulwark', n: 1 },
      { kind: 'null_herald', n: 1 },
      { kind: 'pulse_mender', n: 1 },
      { kind: 'sky_lancer', n: 2 },
    ],
    terrain: 'Sky ruins, shatterfall floor',
    foes: 'Lancers, menders, heralds',
    pool: 'realm',
    token: 'res_aetherfall',
    tokenName: 'Celestial Resonance',
    finale: 'celestial_pressure',
    vista: 'b55_aether',
    blurb: 'A ruined fortress above an open abyss. Guide the beacon across the broken floor and topple the Castellan.',
  },
  paradox: {
    id: 'paradox',
    name: 'The Paradox Expanse',
    short: 'Paradox',
    guardian: 'regent',
    guardianName: 'The Paradox Regent',
    hpMul: 0.7,
    objectives: ['seal', 'relay'],
    breach: [
      { kind: 'rift_mimic', n: 2 },
      { kind: 'phase_harrier', n: 2 },
      { kind: 'chain_warden', n: 1 },
      { kind: 'rift_burrower', n: 1 },
    ],
    terrain: 'Folded glass, reality folds',
    foes: 'Mimics, wardens, burrowers',
    pool: 'realm',
    token: 'res_paradox',
    tokenName: 'Fold Resonance',
    finale: 'paradox_lanes',
    vista: 'b55_paradox',
    blurb: 'A folded dimension of mirrored relics. Read the symbols, then meet the Regent where space bends.',
  },
};
export const FINALE_MODS: Record<FinaleMod, { name: string; blurb: string; hazardFrom: Realm }> = {
  relay_pulses: {
    name: 'Relay Pulses',
    blurb: 'Telegraphed current lanes sweep the Seam. Step out of the striped floor.',
    hazardFrom: 'gloam',
  },
  ash_eruptions: { name: 'Ash Eruptions', blurb: 'The convergence pylons charge and erupt in rings. Read the glow.', hazardFrom: 'ashen' },
  celestial_pressure: {
    name: 'Celestial Pressure',
    blurb: 'Floor sections crack and discharge in order. A safe lane always remains.',
    hazardFrom: 'aetherfall',
  },
  paradox_lanes: { name: 'Paradox Lanes', blurb: 'Marked folds strike, then echo the same pattern once.', hazardFrom: 'paradox' },
};
export const OBJ_ICON: Record<ObjFamily, number> = { breach: 0, relay: 1, escort: 2, hunt: 3, seal: 4 };
export const SIDES: Record<SideId, { name: string; blurb: string; reward: string }> = {
  cache: {
    name: 'Dangerous Relic Cache',
    blurb: 'A sealed cache. Opening it calls an ambush; the survivors leave a rare pick.',
    reward: 'A guaranteed rare card pick',
  },
  bargain: {
    name: 'Corrupted Bargain',
    blurb: 'Accept the pact: foes here are tougher until the guardian falls. In return, a rare pick and a heal.',
    reward: 'A rare pick and a heal for taking the pact',
  },
  hunt: {
    name: 'Roaming Elite Hunt',
    blurb: 'A marked elite stalks the realm. Fell it for a burst of XP and a heal.',
    reward: 'An XP burst and a heal',
  },
};
const SIDE_IDS: readonly SideId[] = ['cache', 'bargain', 'hunt'];

/** Risk contracts: bounded, never multiplied together. */
export const RISK = {
  steady: {
    threat: 0.9,
    foeHp: 1,
    label: 'STEADY',
    reward: 'recovery',
    blurb: 'Gentler pressure. Clearing it restores extra health.',
    clearHeal: 0.12,
    bonusPicks: 0,
  },
  perilous: {
    threat: 1.18,
    foeHp: 1.08,
    label: 'PERILOUS',
    reward: 'rare',
    blurb: 'Heavier pressure. Clearing it pays an extra guaranteed rare pick.',
    clearHeal: 0,
    bonusPicks: 1,
  },
  final: { threat: 1.05, foeHp: 1, label: 'FINAL', reward: 'finale', blurb: 'The route converges.', clearHeal: 0, bonusPicks: 0 },
  secret: {
    threat: 1,
    foeHp: 1,
    label: 'SECRET',
    reward: 'relic',
    blurb: 'A hidden pocket with its own guardian.',
    clearHeal: 0,
    bonusPicks: 0,
  },
} as const;
/** The stage-relative pressure offset added per chapter, so later realms start where the earlier ones ended (one bounded escalation, applied once). */
const CHAPTER_BIAS = [0, 80, 170, 270] as const;
export const SANCTUARY = { heal: 0.25, healSteady: 0.35, drive: 40, timeoutOnline: 40, voteSeconds: 25, readyTimeout: 30 } as const;

/** One concrete stage of a journey. */
export interface StageNode {
  ix: number /** 0..3: the chapter whose escalation applies */;
  chapter: number;
  kind: 'primary' | 'finale' | 'secret';
  arena: OdyArena;
  realm: Realm | null;
  objective: ObjFamily;
  risk: Risk;
  guardian: BossKind;
  guardianName: string;
  hpMul: number;
  threatMul: number;
  foeHpMul: number;
  bias: number;
  side: SideId | null;
  mod: FinaleMod | null;
  seed: number;
  name: string;
}
export const hash32 = (seed: number, tag: string) => streamSeed(seed, tag);
/** B67: the rival a journey may offer (a pure function of the run seed) and whether this journey offers one at all (two journeys in three) */
export const rivalOfRun = (root: number): RivalId => RIVAL_IDS[hash32(root, 'rival') % RIVAL_IDS.length];
export const journeyOffersRival = (root: number): boolean => hash32(root, 'rivaloffer') % 3 !== 0;
export function makeRivalNode(root: number, ix: number, id: RivalId): StageNode {
  const r = RIVALS[id],
    seed = hash32(root, `rival${ix}:${id}`),
    arena = r.arenaHome[hash32(seed, 'arena') % r.arenaHome.length] as Realm,
    ch = Math.min(2, Math.max(0, ix - 1));
  return {
    ix,
    chapter: ch,
    kind: 'secret',
    arena,
    realm: null,
    objective: 'hunt',
    risk: 'secret',
    guardian: id,
    guardianName: `${r.name}, ${r.title}`,
    hpMul: 0.55,
    threatMul: 0.8,
    foeHpMul: 1,
    bias: CHAPTER_BIAS[ch],
    side: null,
    mod: null,
    seed,
    name: `The Rival Duel: ${r.name}`,
  };
}
/** Which of the phase's two options is the steady one is a seeded coin: neither is universally superior. */
function riskOf(root: number, phase: number, realm: Realm, options: readonly Realm[]): Risk {
  const first = [...options].sort()[0],
    flip = hash32(root, `risk${phase}`) & 1,
    steadyIsFirst = flip === 1;
  return (realm === first) === steadyIsFirst ? 'steady' : 'perilous';
}
export function makeNode(
  root: number,
  ix: number,
  arena: OdyArena,
  opts: { options?: readonly Realm[]; mod?: FinaleMod | null } = {},
): StageNode {
  const seed = hash32(root, `stage${ix}:${arena}`);
  if (arena === 'seam') {
    const m = opts.mod ?? 'celestial_pressure';
    return {
      ix,
      chapter: 3,
      kind: 'finale',
      arena,
      realm: null,
      objective: 'hunt',
      risk: 'final',
      guardian: 'sovereign',
      guardianName: 'The Sovereign of the Void',
      hpMul: 0.85,
      threatMul: RISK.final.threat,
      foeHpMul: 1,
      bias: CHAPTER_BIAS[3],
      side: null,
      mod: m,
      seed,
      name: "The Seam's Heart",
    };
  }
  if (arena === 'archive')
    return {
      ix,
      chapter: Math.min(2, Math.max(0, ix - 1)),
      kind: 'secret',
      arena,
      realm: null,
      objective: 'seal',
      risk: 'secret',
      guardian: 'mirror_tyrant',
      guardianName: "The Archivist's Echo",
      hpMul: 0.5,
      threatMul: 0.8,
      foeHpMul: 1,
      bias: CHAPTER_BIAS[Math.min(2, Math.max(0, ix - 1))],
      side: null,
      mod: null,
      seed,
      name: 'The Silent Archive',
    };
  const d = REALM[arena],
    phase = Math.min(2, ix),
    opt = opts.options ?? POOLS[0],
    risk = riskOf(root, phase, arena, opt),
    r = RISK[risk];
  const objective = d.objectives[hash32(seed, 'obj') % d.objectives.length],
    side = hash32(seed, 'side') % 5 === 4 ? null : SIDE_IDS[hash32(seed, 'sidekind') % SIDE_IDS.length];
  return {
    ix,
    chapter: phase,
    kind: 'primary',
    arena,
    realm: arena,
    objective,
    risk,
    guardian: d.guardian,
    guardianName: d.guardianName,
    hpMul: d.hpMul,
    threatMul: r.threat,
    foeHpMul: r.foeHp,
    bias: CHAPTER_BIAS[phase],
    side,
    mod: null,
    seed,
    name: d.name,
  };
}
const STAGE_THREAT: readonly (readonly [number, number])[] = [
  [0, 3],
  [40, 8],
  [120, 16],
  [240, 24],
  [420, 30],
];
/** The director's plan for one stage. The guardian step is never "due" by time: the objective system wakes it when the gate is touched. */
export function stagePlan(n: StageNode, living = false): RunPlan {
  const finale = n.kind === 'finale',
    pool = n.arena === 'gloam' || n.arena === 'ashen' ? ('classic' as const) : ('realm' as const);
  return mk({
    mode: 'odyssey',
    id: `odyssey_${n.ix}_${n.arena}`,
    name: n.name,
    arena: n.arena as ArenaId,
    pool,
    mobs: 'full',
    breathers: true,
    ranked: false,
    unlocks: false,
    rules: ODYSSEY_RULES,
    living,
    threat: STAGE_THREAT.map(([t, v]) => [t, v * n.threatMul] as const),
    duration: 0,
    steps: [
      {
        id: 'guardian',
        kind: 'boss',
        boss: n.guardian,
        trigger: 'time',
        at: 1e9,
        reward: finale ? 'victory' : 'heal_pick',
        ends: finale,
        hpMul: n.hpMul,
        warnText: n.guardianName.toUpperCase(),
        warnSub: finale ? 'End the journey.' : 'Fell the guardian',
      },
    ],
  });
}
