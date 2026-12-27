/** Perfection Phase 01: deterministic seed + scripted-action traces across all six engines, reduced to digests of the FULL authoritative state at fixed checkpoints. Captured on the pre-refactor build (see p01-baseline.json) and compared exactly, so any refactor that changes behaviour is caught, and any intended correction shows up as a named, documented diff. */
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG, type RunConfig } from '../../sim/RunConfig';
import { activateForm, formChoices } from '../../sim/FormSystem';
import type { GameState, InputState } from '../../sim/GameState';
import type { HeroId } from '../../content/heroes';
import { CLASSIC_PLAN, odysseyPlan, rivalHuntPlan, withBondArts, withLiving, withMastery, type RunPlan } from '../../b22/plan';
import { inSlot } from '../../sim/CoopSystem';
import { toSnapshot } from '../../net/snapshot';
import { damageEnemy } from '../../sim/CombatSystem';
import { createBattle } from '../../tactics/core/engine';
import { playOut, smart } from '../tactics/bots';
import { playDuel } from '../legends/bench';
import { newTournament, spectateToEnd, standings } from '../../convergence/core/tournament';
import { defaultRules, fighterFromCreature, newBattle, replaceFainted, resolveTurn, type Side } from '../../beasts/core/battle';
import { chooseCommand, chooseReplacement } from '../../beasts/core/ai';
import { learnset } from '../../beasts/content/species';
import type { Creature, SpeciesId } from '../../beasts/core/types';
import { Match } from '../../arena/core/sim';
import { HELD, NO_INPUT, PRESS, type Input, type MatchCfg } from '../../arena/core/types';

/** `toll` and `dealtBy` are left out: they only count damage for the results screen, and no rule reads them.
 *  canonical JSON: sorted keys, Sets/Maps as arrays, undefined dropped (so field order and absent-vs-undefined never matter) */
export function canon(v: unknown): string {
  if (v === null || typeof v !== 'object')
    return typeof v === 'number' ? (Number.isFinite(v) ? String(v) : `"${v}"`) : v === undefined ? 'null' : JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v instanceof Set) return canon([...v]);
  if (v instanceof Map) return canon([...v.entries()]);
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter(k => k !== 'toll' && k !== 'dealtBy' && o[k] !== undefined && typeof o[k] !== 'function')
    .sort()
    .map(k => `${JSON.stringify(k)}:${canon(o[k])}`)
    .join(',')}}`;
}
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
const digest = (v: unknown) => fnv(canon(v));

/* ---------------------------------------------------------------- Rush */
const HEROES: HeroId[] = ['kai', 'ren', 'sora', 'vex', 'astra'];
/** every fighter-visible field, read with that fighter active, so a fixed misclassification shows up per slot */
function fighterView(s: GameState): unknown {
  const o: Record<string, unknown> = {};
  for (const k of Object.keys(s) as (keyof GameState)[]) if (k !== 'party') o[k] = s[k];
  return o;
}
export function rushDigest(s: GameState): string {
  if (!s.party) return digest(s);
  const P = s.party,
    slots = P.slots.map((sl, i) => ({
      v: inSlot(s, i, () => fighterView(s)),
      down: sl.down,
      edge: sl.edge,
      input: sl.input,
      lastHits: sl.lastHits,
      formAt: sl.formAt,
      aimAtE: sl.aimAtE,
      prevForm: sl.prevForm,
      name: sl.name,
    }));
  return digest({ slots, queue: P.queue, chooser: P.chooser, mode: P.mode, shared: P.shared, names: P.names });
}
function script(i: number, k = 0): InputState {
  const a = i / 70 + k * 1.7;
  return {
    x: Math.round(Math.cos(a) * 100) / 100,
    y: Math.round(Math.sin(a * 0.8) * 100) / 100,
    dash: (i + k * 37) % 131 === 0,
    q: (i + k * 11) % 97 < 2,
    f: false,
    beam: (i + k * 23) % 157 < 2,
    sphere: (i + k * 5) % 311 < 2,
    beamHeld: (i + k * 23) % 157 < 20,
    sig: (i + k * 3) % 401 === 0,
    sigHeld: (i + k * 3) % 401 < 30,
    od: (i + k * 7) % 997 === 0,
    aimX: Math.cos(a * 1.3),
    aimY: Math.sin(a * 1.3),
    aimSrc: 'stick',
  };
}
function pick(sim: Simulation) {
  const s = sim.state;
  if (s.upgradeOffers.length) sim.chooseUpgrade(s.upgradeOffers[0]);
  else if (s.b22.relicOffer?.length) sim.chooseRelic(s.b22.relicOffer[0]);
  else if (s.b22.branchOffer) sim.chooseBranch(s.b22.branchOffer.a);
  else if (s.b22.legendOffer) sim.chooseLegendary(s.b22.legendOffer);
}
const cfg = (hero: HeroId, plan: RunPlan, extra: Partial<RunConfig> = {}): RunConfig => ({
  ...NO_CONFIG,
  hero,
  plan,
  heroForm: true,
  renF2: true,
  soraF2: true,
  vexForms: [true, true],
  heroStage: 2,
  ...extra,
});
export interface RushCase {
  name: string;
  seed: number;
  ticks: number;
  every: number;
  plan: RunPlan;
  heroes: [HeroId] | [HeroId, HeroId];
  extra?: Partial<RunConfig>;
  extra2?: Partial<RunConfig>;
  forms?: boolean;
  snapshots?: boolean;
  arena?: 'gloam' | 'ashen';
  transit?: number;
}
export function rushTrace(c: RushCase): string[] {
  const sim = new Simulation(c.seed, c.arena ?? 'gloam', true, true, cfg(c.heroes[0], c.plan, c.extra)),
    s = sim.state,
    out: string[] = [];
  if (c.heroes[1]) sim.joinPartner(cfg(c.heroes[1], c.plan, c.extra2 ?? c.extra), 'local');
  for (let t = 0; t < c.ticks; t++) {
    if (c.forms && t % 600 === 280)
      inEach(s, () => {
        s.player.drive = 100;
        s.player.formCooldown = 0;
        s.player.form = 0;
      });
    if (c.forms && t % 600 === 300)
      inEach(s, () => {
        const ch = formChoices(s);
        if (ch.length) activateForm(s, ch[Math.floor(t / 600) % ch.length]);
      });
    if (s.phase === 'upgrade') {
      for (let g = 0; g < 8 && s.phase === 'upgrade'; g++) pick(sim);
    }
    if (c.transit !== undefined && t >= c.transit) {
      odyTransit(sim, t);
    } else {
      if (s.phase === 'odyssey') {
        sim.odyDepart();
        sim.odyReady(0, s.odyssey?.ix ?? 0);
        if (s.party) sim.odyReady(1, s.odyssey?.ix ?? 0);
      }
      if (s.phase === 'running' || s.phase === 'odyssey') sim.step(1 / 60, script(t, 0), c.heroes[1] ? script(t, 1) : undefined);
    }
    if (t % c.every === c.every - 1) {
      out.push(`${t + 1}:${s.phase}:${rushDigest(s)}`);
      if (c.snapshots && s.party) out.push(`${t + 1}:snap:${digest(toSnapshot(s, t, 0))}:${digest(toSnapshot(s, t, 1))}`);
    }
  }
  return out;
}
/** Drives one Odyssey stage through its real lifecycle: guardian gate, guardian, clear, portal, the exit prompt (Stay once, the in-run retry, then Depart), sanctuary picks, route vote and ready-up into the next stage's combat.
 *  Labelled test shortcuts: the realm objective is marked complete (o.phase = 'gate'), and once the guardian stands it takes one lethal hit through damageEnemy (the real kill path). Movement to the gate and the portal is steered input. */
export function odyTransit(sim: Simulation, t: number) {
  const s = sim.state,
    od = s.odyssey;
  if (!od) return;
  const n = s.party ? s.party.slots.length : 1,
    ep = od.ix;
  if (s.phase === 'odyssey') {
    if (od.stage === 'exit_prompt') {
      if (!od.discoveries.includes('p01:stay')) {
        od.discoveries.push('p01:stay');
        sim.odyStay();
      } else sim.odyDepart();
    } else if (od.stage === 'sanctuary' && od.decision) for (let i = 0; i < n; i++) sim.odyPick(i, od.decision.offers[i][0], ep);
    else if (od.stage === 'route_select' && od.decision) for (let i = 0; i < n; i++) sim.odyVote(i, od.decision.offers[i][0], ep);
    else if (od.stage === 'transferring') for (let i = 0; i < n; i++) sim.odyReady(i, ep);
  }
  if (s.phase !== 'running' && s.phase !== 'odyssey') return;
  let target: { x: number; y: number } | null = null;
  if (od.stage === 'combat') {
    const o = od.obj;
    if (o.phase !== 'gate' && o.phase !== 'guardian' && o.phase !== 'done') o.phase = 'gate';
    const g = o.phase === 'guardian' ? s.enemies.find(e => e.id === o.guardianId && e.hp > 0) : undefined;
    if (g && s.time > od.stageStart + 1) damageEnemy(s, g, g.hp + 1);
    else if (o.phase === 'gate' && o.gate) target = o.gate;
  } else if ((od.stage === 'exit_open' || od.stage === 'clear_pending') && od.exit)
    target = od.stage === 'exit_open' && od.exit.inside ? { x: od.exit.x + (od.exit.x > 1100 ? -260 : 260), y: od.exit.y } : od.exit; // after Stay the portal re-arms only once everyone has stepped out
  const steer = (k: number): InputState => {
    const base = script(t, k);
    if (!target) return base;
    const pos = s.party ? inSlot(s, k, () => ({ x: s.player.x, y: s.player.y })) : { x: s.player.x, y: s.player.y };
    const dx = target.x - pos.x,
      dy = target.y - pos.y,
      d = Math.hypot(dx, dy) || 1;
    return {
      ...base,
      x: d > 8 ? dx / d : 0,
      y: d > 8 ? dy / d : 0,
      dash: false,
      q: false,
      beam: false,
      beamHeld: false,
      sphere: false,
      sig: false,
      sigHeld: false,
      od: false,
    };
  };
  sim.step(1 / 60, steer(0), n > 1 ? steer(1) : undefined);
}
function inEach(s: GameState, fn: () => void) {
  if (!s.party) {
    fn();
    return;
  }
  for (let i = 0; i < s.party.slots.length; i++) inSlot(s, i, fn);
}
export const RUSH_CASES: RushCase[] = [
  ...HEROES.map(
    (h, i): RushCase => ({
      name: `solo-standard-${h}`,
      seed: 101 + i,
      ticks: 3600,
      every: 300,
      plan: CLASSIC_PLAN,
      heroes: [h],
      forms: true,
    }),
  ),
  ...HEROES.map(
    (h, i): RushCase => ({
      name: `solo-mastery-${h}`,
      seed: 201 + i,
      ticks: 2400,
      every: 300,
      plan: withMastery(CLASSIC_PLAN),
      heroes: [h],
      forms: true,
    }),
  ),
  ...(['kai', 'astra', 'vex'] as HeroId[]).map(
    (h, i): RushCase => ({
      name: `solo-bond-living-${h}`,
      seed: 301 + i,
      ticks: 2400,
      every: 300,
      plan: withBondArts(withLiving(CLASSIC_PLAN)),
      heroes: [h],
      extra: { bondArt: undefined },
      forms: true,
    }),
  ),
  { name: 'solo-rival-vaelor-kai', seed: 401, ticks: 3600, every: 300, plan: rivalHuntPlan('vaelor', 'standard'), heroes: ['kai'] },
  {
    name: 'solo-rival-ilyra-mastery-sora',
    seed: 402,
    ticks: 3600,
    every: 300,
    plan: withMastery(rivalHuntPlan('ilyra', 'veteran')),
    heroes: ['sora'],
  },
  { name: 'solo-odyssey-ren', seed: 501, ticks: 3000, every: 300, plan: odysseyPlan(false), heroes: ['ren'] },
  { name: 'coop-kai-ren', seed: 601, ticks: 3000, every: 300, plan: CLASSIC_PLAN, heroes: ['kai', 'ren'], forms: true, snapshots: true },
  { name: 'coop-sora-vex', seed: 602, ticks: 3000, every: 300, plan: CLASSIC_PLAN, heroes: ['sora', 'vex'], forms: true, snapshots: true },
  {
    name: 'coop-astra-kai-mastery',
    seed: 603,
    ticks: 3000,
    every: 300,
    plan: withMastery(CLASSIC_PLAN),
    heroes: ['astra', 'kai'],
    forms: true,
    snapshots: true,
  },
  { name: 'coop-kai-kai', seed: 604, ticks: 3000, every: 300, plan: CLASSIC_PLAN, heroes: ['kai', 'kai'], forms: true, snapshots: true },
  { name: 'coop-vex-vex-bond', seed: 605, ticks: 2400, every: 300, plan: withBondArts(CLASSIC_PLAN), heroes: ['vex', 'vex'], forms: true },
  {
    name: 'coop-odyssey-sora-astra',
    seed: 606,
    ticks: 3000,
    every: 300,
    plan: odysseyPlan(true),
    heroes: ['sora', 'astra'],
    snapshots: true,
  },
  { name: 'coop-rival-ren-vex', seed: 607, ticks: 3000, every: 300, plan: rivalHuntPlan('draeven', 'standard'), heroes: ['ren', 'vex'] },
  {
    name: 'solo-odyssey-transit-kai',
    seed: 511,
    ticks: 6000,
    every: 300,
    plan: odysseyPlan(false),
    heroes: ['kai'],
    forms: true,
    transit: 900,
  },
  {
    name: 'coop-odyssey-transit-vex-astra',
    seed: 611,
    ticks: 6000,
    every: 300,
    plan: odysseyPlan(true),
    heroes: ['vex', 'astra'],
    forms: true,
    snapshots: true,
    transit: 900,
  },
];

/* ---------------------------------------------------------------- the five other engines */
export function tacticsTrace(): string[] {
  const out: string[] = [];
  for (const [enc, seed, party] of [
    ['patrol', 11, undefined],
    ['warden', 12, ['kai', 'ren', 'sora']],
    ['chronophage', 13, ['vex', 'astra', 'kai']],
  ] as [string, number, string[] | undefined][]) {
    let s: ReturnType<typeof createBattle>;
    try {
      s = createBattle(enc, seed, { party });
    } catch {
      out.push(`${enc}:unknown`);
      continue;
    }
    const end = playOut(s, smart('best', { ultimate: true, link: true, items: true }));
    out.push(`${enc}:${end.phase}:${digest({ ...end, events: [] })}`);
  }
  return out;
}
export function legendsTrace(): string[] {
  return [
    [3, 0, 1],
    [9, 2, 3],
    [27, 4, 7],
  ].map(([seed, a, b]) => {
    const t = playDuel(seed, a, b, ['adept', 'ascendant']);
    return `${seed}:${t.winner}:${t.rounds}:${t.steps}:${t.forms.join('/')}:${t.fused.join('/')}:${t.reason}:${t.illegal}`;
  });
}
export function convergenceTrace(): string[] {
  return [
    [7, 'adept'],
    [8, 'initiate'],
  ].map(([seed, d]) => {
    const t = newTournament(seed as number, d as never, 'aether');
    spectateToEnd(t);
    return `${seed}:${digest(standings(t))}:${digest(t.match.placements)}:${t.match.round}`;
  });
}
const mkBeast = (species: SpeciesId, level = 22): Creature => {
  const moves = learnset(species)
    .filter(l => l.level <= level)
    .slice(-4)
    .map(l => l.move);
  return {
    uid: species,
    species,
    nick: '',
    level,
    xp: 0,
    bond: 0,
    hp: 9999,
    moves,
    known: moves,
    fav: false,
    lock: false,
    caught: 'haven',
    evoReady: false,
    deferred: false,
  };
};
const beastSide = (name: string, team: Creature[]): Omit<Side, 'active' | 'itemsUsed' | 'fleeTries' | 'delayed' | 'switched'> => ({
  name,
  fighters: team.map(c => fighterFromCreature(c)),
  items: {},
  kind: 'trainer',
  skill: 1,
});
export function beastsTrace(): string[] {
  return (
    [
      [5, ['cinderling', 'dewfin'], ['stormsail', 'hearthmaw']],
      [6, ['hearthmaw', 'stormsail', 'dewfin'], ['cinderling', 'dewfin', 'stormsail']],
    ] as [number, SpeciesId[], SpeciesId[]][]
  ).map(([seed, a, b]) => {
    let s = newBattle(
      beastSide(
        'A',
        a.map(x => mkBeast(x)),
      ),
      beastSide(
        'B',
        b.map(x => mkBeast(x)),
      ),
      defaultRules(),
      seed,
    );
    for (let i = 0; i < 300 && s.phase !== 'over'; i++) {
      if (s.phase === 'replace') {
        for (const sd of [0, 1] as const) if (s.need[sd]) s = replaceFainted(s, sd, chooseReplacement(s, sd)).state;
        continue;
      }
      s = resolveTurn(s, [chooseCommand(s, 0, seed + i * 7), chooseCommand(s, 1, seed + i * 13 + 1)]).state;
    }
    return `${seed}:${s.turn}:${digest(s)}`;
  });
}
export function arenaTrace(): string[] {
  const out: string[] = [];
  for (const [n, seed] of [
    [3, 7],
    [1, 9],
  ] as [number, number][]) {
    const heroes = ['kai', 'ren', 'sora', 'vex', 'astra'];
    const c: MatchCfg = {
      mode: n === 1 ? '1v1' : '3v3',
      seats: [...Array(n)].flatMap((_, i) => [
        { team: 0 as const, hero: heroes[i] as never, name: `A${i}`, human: false },
        { team: 1 as const, hero: heroes[4 - i] as never, name: `B${i}`, human: false },
      ]),
      seed,
      duration: 300,
      overtime: 120,
      goalLimit: 0,
      cup: false,
      practice: false,
      arena: 'aetherfall',
    };
    const m = new Match(c);
    for (let t = 0; t < 2400; t++) {
      const ins: Input[] = m.players.map((_p, i) =>
        t < 180
          ? NO_INPUT
          : ({
              mx: Math.cos(t / 40 + i),
              my: Math.sin(t / 55 + i),
              ax: 1,
              ay: 0,
              held: HELD.BOOST | (t % 90 < 30 ? HELD.STRIKE : 0),
              press: t % 90 === 0 ? PRESS.STRIKE : 0,
            } as Input),
      );
      m.step(ins);
      if (t % 600 === 599) out.push(`${n}v${n}:${t + 1}:${m.phase}:${m.hash().toString(16)}`);
    }
  }
  return out;
}
export function allTraces(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const c of RUSH_CASES) out[`rush:${c.name}`] = rushTrace(c);
  out.tactics = tacticsTrace();
  out.legends = legendsTrace();
  out.convergence = convergenceTrace();
  out.beasts = beastsTrace();
  out.arena = arenaTrace();
  return out;
}
