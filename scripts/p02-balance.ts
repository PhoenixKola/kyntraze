// P02 F: reproducible paired-seed balance sweep for the five Rush heroes in the real simulation (no browser). Same arena, plan, seeds and bot policy for
// every hero; the policy is the same competent loop for all (face the nearest foe, kite at range, cast Q / E / R and the signature on cooldown, dash out of
// contact, transform at full Drive, Overdrive at a full meter) so each hero's own kit decides the outcome.
// Usage: npx vite-node scripts/p02-balance.ts <evidence-dir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Simulation } from '../src/sim/Simulation';
import { NO_CONFIG } from '../src/sim/RunConfig';
import { CLASSIC_PLAN, withMastery, withBondArts, type RunPlan } from '../src/b22/plan';
import { bondOfHero } from '../src/bonds/model';
import { startEncounter } from '../src/sim/BossAiSystem';
import type { InputState } from '../src/sim/GameState';
import type { HeroId } from '../src/content/heroes';

const out = process.argv[2] ?? 'test-results/p02/balance';
mkdirSync(out, { recursive: true });
const HEROES: HeroId[] = ['kai', 'ren', 'sora', 'vex', 'astra'],
  SEEDS = [11, 22, 33, 44, 55, 66],
  DT = 1 / 60;

function pick(sim: Simulation) {
  const s = sim.state;
  if (s.phase !== 'upgrade') return;
  if (s.b22.branchOffer) sim.chooseBranch(s.b22.branchOffer.a);
  else if (s.b22.relicOffer) sim.chooseRelic(s.b22.relicOffer[0]);
  else if (s.upgradeOffers[0]) sim.chooseUpgrade(s.upgradeOffers[0]);
}
function policy(sim: Simulation, i: number): InputState {
  const s = sim.state,
    p = s.player;
  let best: { x: number; y: number; d: number } | null = null;
  for (const e of s.enemies)
    if (e.hp > 0) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (!best || d < best.d) best = { x: e.x, y: e.y, d };
    }
  if (!best) return { x: Math.cos(i / 90), y: Math.sin(i / 90), dash: false, q: false, f: false };
  const ux = (best.x - p.x) / (best.d || 1),
    uy = (best.y - p.y) / (best.d || 1),
    close = best.d < 90,
    far = best.d > 260;
  const mx = close ? -ux : far ? ux : -uy * 0.8,
    my = close ? -uy : far ? uy : ux * 0.8; // kite: back off in contact, close in from afar, else strafe
  const near = best.d < 420,
    tick = i % 6 === 0;
  return {
    x: mx,
    y: my,
    aimX: ux,
    aimY: uy,
    dash: close && p.hp < p.maxHp * 0.6 && i % 30 === 0,
    q: near && tick,
    beam: near && i % 6 === 2,
    beamHeld: near && i % 40 < 18,
    sphere: near && i % 6 === 4,
    f: p.drive >= 100 && p.form === 0 && i % 30 === 0,
    sig: near && i % 60 === 1,
    od: p.odMeter >= 100 && p.form > 0 && i % 30 === 3,
  } as InputState;
}
type Row = {
  hero: HeroId;
  seed: number;
  scenario: string;
  kills: number;
  dmg: number;
  dps: number;
  taken: number;
  alive: boolean;
  time: number;
  bossTime: number | null;
  peakFoes: number;
  peakShots: number;
  casts: number;
  odUptime: number;
  odStarts: number;
  formUptime: number;
  level: number;
};
function sweep(hero: HeroId, seed: number, scenario: 'early' | 'boss' | 'epic', plan: RunPlan): Row {
  /* comparable earned stage: every hero's first transformation is open outside the early scenario (Vex's through his own unlock flags); a Bond Arts plan equips the hero's Stage II art */
  const sim = new Simulation(seed, 'gloam', false, false, {
    ...NO_CONFIG,
    hero,
    plan,
    heroForm: scenario !== 'early',
    ...(scenario !== 'early' && hero === 'vex' ? { vexForms: [true, false] as [boolean, boolean] } : {}),
    ...(plan.bondArts ? { bondArt: bondOfHero(hero)?.arts[0] } : {}),
  });
  const s = sim.state,
    p = s.player;
  if (scenario !== 'early') {
    p.drive = 100;
    if (hero === 'kai') {
      s.cometUnlocked = true;
    }
  }
  if (scenario === 'boss') startEncounter(s, 'warden');
  const seconds = scenario === 'early' ? 240 : scenario === 'boss' ? 150 : 180;
  const hp = new Map<number, number>();
  let dmg = 0,
    taken = 0,
    peakFoes = 0,
    peakShots = 0,
    casts = 0,
    od = 0,
    odStarts = 0,
    formT = 0,
    bossTime: number | null = null,
    prevHp = p.hp,
    wasOd = false,
    wasCast = false;
  for (let i = 0; i < seconds * 60; i++) {
    pick(sim);
    if (s.phase !== 'running') break;
    sim.step(DT, policy(sim, i));
    for (const e of s.enemies) {
      const h0 = hp.get(e.id) ?? e.maxHp;
      if (h0 > e.hp) dmg += h0 - Math.max(0, e.hp);
      hp.set(e.id, Math.max(0, e.hp));
    }
    if (p.hp < prevHp) taken += prevHp - p.hp;
    prevHp = p.hp;
    peakFoes = Math.max(peakFoes, s.enemies.length);
    peakShots = Math.max(peakShots, s.enemyShots.length);
    const casting = !!(s.cast || s.hx.act);
    if (casting && !wasCast) casts++;
    wasCast = casting;
    if (p.odT > 0) {
      od += DT;
      if (!wasOd) odStarts++;
    }
    wasOd = p.odT > 0;
    if (p.form > 0) formT += DT;
    if (scenario === 'boss' && bossTime === null && s.bossesDefeated > 0) {
      bossTime = s.time;
      break;
    }
  }
  const t = Math.max(1, s.time);
  return {
    hero,
    seed,
    scenario,
    kills: s.kills,
    dmg: Math.round(dmg),
    dps: Math.round(dmg / t),
    taken: Math.round(taken),
    alive: s.phase === 'running' || s.phase === 'upgrade' || bossTime !== null,
    time: Math.round(t),
    bossTime: bossTime === null ? null : Math.round(bossTime),
    peakFoes,
    peakShots,
    casts,
    odUptime: +(od / t).toFixed(3),
    odStarts,
    formUptime: +(formT / t).toFixed(3),
    level: p.level,
  };
}
const med = (a: number[]) => {
  const b = [...a].sort((x, y) => x - y),
    m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
};
const rows: Row[] = [],
  summary: Record<string, Record<string, unknown>> = {};
const plans: [string, RunPlan][] = [
  ['standard', CLASSIC_PLAN],
  ['mastery', withMastery(CLASSIC_PLAN)],
  ['bond', withBondArts(CLASSIC_PLAN)],
];
for (const [pname, plan] of plans)
  for (const scenario of ['early', 'boss', 'epic'] as const) {
    if (pname !== 'standard' && scenario === 'boss') continue;
    for (const hero of HEROES) {
      const r = SEEDS.map(seed => sweep(hero, seed, scenario, plan));
      rows.push(...r);
      const k = `${pname}/${scenario}/${hero}`,
        col = (f: (x: Row) => number) => {
          const v = r.map(f);
          return { median: med(v), min: Math.min(...v), max: Math.max(...v) };
        };
      summary[k] = {
        kills: col(x => x.kills),
        dps: col(x => x.dps),
        taken: col(x => x.taken),
        survived: r.filter(x => x.alive).length,
        bossTime: scenario === 'boss' ? col(x => x.bossTime ?? 999) : undefined,
        peakFoes: col(x => x.peakFoes),
        peakShots: col(x => x.peakShots),
        casts: col(x => x.casts),
        odUptime: col(x => x.odUptime),
        formUptime: col(x => x.formUptime),
      };
      console.log(k, JSON.stringify(summary[k]));
    }
  }
writeFileSync(join(out, 'balance-rows.json'), JSON.stringify(rows));
writeFileSync(join(out, 'balance-summary.json'), JSON.stringify(summary, null, 1));
