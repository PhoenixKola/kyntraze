/** Classic Rush run rhythm: instead of one steady stream, every cycle breathes (calm), builds, peaks in a SWARM surge and ends with an ELITE PACK arriving from one side. Two CHAMPIONS (oversized elites with a reward) and two RIFT STORMS (the arena's own hazard on a fast cadence) mark the long middle of the run. Deterministic: sim clock + the run's seeded rng only. */
import type { Enemy, GameState } from './GameState';
import type { SeededRng } from '../core/SeededRng';
import { ENEMIES, isBoss, type MobKind } from '../content/enemies';
import { FINALE_WARN } from '../b22/plan';
import { pressureTime } from './stageClock';
import { addPickup } from './EntityRegistry';

export const RHYTHM = {
  start: 45,
  period: 75,
  calm: { to: 12, budget: 0.5 },
  swarm: { from: 50, to: 62, budget: 1.7, rate: 0.45 },
  after: { budget: 1.1 },
  pack: { escorts: 3, spread: 0.5 },
  champions: [
    { at: 240, kind: 'bruiser' as MobKind },
    { at: 690, kind: 'aegis' as MobKind },
  ],
  champ: { hp: 7, radius: 1.25, damage: 1.4, speed: 0.9, heal: 0.2, xp: 4 },
  storms: [360, 750],
  storm: { len: 22, hazard: 0.35 },
  bossGap: 30,
  stale: 20,
  quietBeforeFinale: 10,
} as const;
export type RhythmPhase = 'calm' | 'build' | 'swarm' | 'after' | 'off';
export interface RhythmState {
  cycle: number;
  packs: number;
  champ: number;
  champIds: number[];
  storm: number;
  stormUntil: number;
  announced: Record<string, boolean>;
}

const bossLive = (s: GameState) => s.enemies.some(e => e.hp > 0 && isBoss(e.kind) && !e.part);
/** Only the Classic Rush campaign (with or without its +modifiers) has the rhythm (endless, expeditions, challenges, practice and odyssey keep their own pacing). */
export const rhythmOn = (s: GameState) =>
  s.plan.id.split('+')[0] === 'classic' &&
  s.plan.mode === 'classic' &&
  s.plan.mobs === 'full' &&
  s.plan.pool === 'classic' &&
  !s.b22.endless &&
  !s.odyssey &&
  !s.plan.practice;
export function rhythmPhase(s: GameState): RhythmPhase {
  if (!rhythmOn(s)) return 'off';
  const t = pressureTime(s);
  if (t < RHYTHM.start || t >= FINALE_WARN || bossLive(s) || (s.lastBossDefeatAt >= 0 && s.time - s.lastBossDefeatAt < RHYTHM.bossGap))
    return 'off';
  const u = (t - RHYTHM.start) % RHYTHM.period;
  return u < RHYTHM.calm.to ? 'calm' : u < RHYTHM.swarm.from ? 'build' : u < RHYTHM.swarm.to ? 'swarm' : 'after';
}
/** The director's threat-budget multiplier and spawn-interval multiplier for the current beat. */
export function rhythmBudget(s: GameState): { budget: number; rate: number } {
  const ph = rhythmPhase(s);
  return ph === 'calm'
    ? { budget: RHYTHM.calm.budget, rate: 1.3 }
    : ph === 'swarm'
      ? { budget: RHYTHM.swarm.budget, rate: RHYTHM.swarm.rate }
      : ph === 'after'
        ? { budget: RHYTHM.after.budget, rate: 1 }
        : { budget: 1, rate: 1 };
}
/** Rift Storm: the arena hazard's interval multiplier (1 outside a storm). */
export const rhythmHazardMul = (s: GameState) => (s.rhythm && s.time < s.rhythm.stormUntil ? RHYTHM.storm.hazard : 1);

function say(s: GameState, id: string, text: string, sub: string) {
  const r = s.rhythm!;
  if (r.announced[id]) return;
  r.announced[id] = true;
  if (pressureTime(s) >= FINALE_WARN - RHYTHM.quietBeforeFinale) return; // the finale warning owns the banner
  if (s.announce && s.time - s.announce.at < 4 && !s.announce.id.startsWith('rhythm')) return; // never talk over a boss warning or an unlock
  s.announce = { id: `rhythm_${id}`, text, sub, at: s.time };
}
const packKind = (t: number): MobKind =>
  t < ENEMIES.bruiser.intro
    ? 'flanker'
    : t < ENEMIES.cantor.intro
      ? 'bruiser'
      : t < ENEMIES.aegis.intro
        ? 'cantor'
        : Math.floor(t / RHYTHM.period) % 2
          ? 'aegis'
          : 'cantor';

/** Called by the director every tick. `spawn` places one foe of a forced kind from a given bearing (or returns null when no safe spot exists). */
export function updateRhythm(s: GameState, rng: SeededRng, spawn: (kind: MobKind, theta: number) => Enemy | null) {
  if (!rhythmOn(s)) return;
  const r = (s.rhythm ??= { cycle: -1, packs: 0, champ: 0, champIds: [], storm: 0, stormUntil: 0, announced: {} }),
    t = pressureTime(s);
  for (const id of r.champIds) {
    // a champion falls: a heal and a shower of experience where it died
    const e = s.enemies.find(x => x.id === id);
    if (e && e.hp > 0) continue;
    r.champIds = r.champIds.filter(x => x !== id);
    const p = s.player;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * RHYTHM.champ.heal);
    const at = e ?? p;
    for (let i = 0; i < RHYTHM.champ.xp; i++)
      addPickup(s, { x: at.x + Math.cos(i * 1.57) * 22, y: at.y + Math.sin(i * 1.57) * 22, xp: 6, age: 0, tier: 2 });
    say(s, `champ_down_${id}`, 'CHAMPION FELLED', 'Strength returns');
  }
  if (t >= FINALE_WARN || bossLive(s)) return;
  const ph = rhythmPhase(s),
    cyc = Math.floor((t - RHYTHM.start) / RHYTHM.period);
  if (ph === 'swarm' && r.cycle < cyc) {
    r.cycle = cyc;
    say(s, `swarm_${cyc}`, 'THE RIFT SURGES', 'A swarm is coming. Hold the line.');
  }
  if (ph === 'after' && r.packs <= cyc) {
    r.packs = cyc + 1;
    const want = packKind(t),
      live = s.enemies.filter(x => x.hp > 0 && x.kind === want).length;
    const kind: MobKind = live < ENEMIES[want].cap(t) ? want : want === 'flanker' ? 'flanker' : 'pursuer',
      theta = rng.between(0, Math.PI * 2),
      lead = spawn(kind, theta);
    if (lead) {
      const esc: MobKind = kind === 'flanker' ? 'flanker' : 'pursuer';
      for (let i = 0; i < RHYTHM.pack.escorts; i++) spawn(esc, theta + (i - 1) * RHYTHM.pack.spread * 0.5);
      say(s, `pack_${cyc}`, kind === 'flanker' ? 'STALKER PACK' : 'ELITE PACK INBOUND', `${ENEMIES[kind].name} and its escort`);
    }
  }
  const c = RHYTHM.champions[r.champ];
  if (c && t >= c.at + RHYTHM.stale)
    r.champ++; // a clock jump (debug, tests) skips a beat instead of firing it late
  else if (c && t >= c.at) {
    const e = spawn(c.kind, rng.between(0, Math.PI * 2));
    if (e) {
      r.champ++;
      const k = RHYTHM.champ;
      e.hp *= k.hp;
      e.maxHp *= k.hp;
      e.radius *= k.radius;
      e.damage *= k.damage;
      e.speed *= k.speed;
      (e.ex ??= {}).champ = 1;
      r.champIds.push(e.id);
      say(s, `champ_${r.champ}`, `CHAMPION: ${ENEMIES[c.kind].name.toUpperCase()}`, 'Fell it for a heal and a rich reward');
    }
  }
  const st = RHYTHM.storms[r.storm];
  if (st !== undefined && t >= st + RHYTHM.stale) r.storm++;
  else if (st !== undefined && t >= st) {
    r.storm++;
    r.stormUntil = s.time + RHYTHM.storm.len;
    s.arenaHazard.nextAt = Math.min(s.arenaHazard.nextAt, s.time + 1.2);
    say(s, `storm_${r.storm}`, 'RIFT STORM', 'The arena turns on everyone. Watch the floor.');
  }
}
