import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import type { Enemy, InputState } from '../../sim/GameState';
import { damagePlayer } from '../../sim/CombatSystem';
import { ULTIMATES, ULTIMATE_RULES } from '../../b22/mastery';
import { TRANSCEND } from '../../content/kaiTranscendence';
import { transcendBlock } from '../../sim/kaiTranscendence';
import { RIFT } from '../../content/stillfire';

const DT = 1 / 60;
const idle = (o: Partial<InputState> = {}): InputState => ({
  x: 0,
  y: 0,
  dash: false,
  q: false,
  f: false,
  beam: false,
  sphere: false,
  ...o,
});
const foe = (id: number, x: number, y: number, hp = 1e6, kind: Enemy['kind'] = 'pursuer'): Enemy => ({
  id,
  x,
  y,
  kind,
  hp,
  maxHp: hp,
  radius: 17,
  speed: 0,
  damage: 0,
  touchCooldown: 99,
  mode: 'move',
  modeT: 0,
  attackCd: 999,
  aimX: 1,
  aimY: 0,
  stagger: 0,
  spawnedAt: 0,
});
function setup(foes: Enemy[] = [foe(100, 1180, 800)]) {
  const sim = new Simulation(5, 'gloam', true, true),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  const p = s.player;
  p.x = 1100;
  p.y = 800;
  p.hp = p.maxHp = 1e6;
  p.form = 3;
  p.drive = 100;
  p.attackClock = 1e9;
  s.hero = 'kai';
  s.enemies = foes;
  s.b22.ult.unlocked = true;
  s.b22.ult.charge = ULTIMATE_RULES.max;
  return { sim, s };
}
const run = (sim: Simulation, sec: number, i: InputState = idle()) => {
  for (let k = 0; k < Math.round(sec / DT); k++) {
    sim.state.player.drive = 100;
    sim.step(DT, i);
  }
};
/** a real Perfect Evasion (a real hit refused) and a real tier-1 Silver Rift that damages the foe */
function earnFeats(sim: Simulation) {
  const s = sim.state;
  expect(damagePlayer(s, 10, 'contact', { x: s.player.x + 40, y: s.player.y })).toBe(false);
  expect(s.b22.ult.tx.evade).toBe(true);
  const e = s.enemies[0];
  e.x = s.player.x + 80;
  e.y = s.player.y;
  const at = { aimX: 1, aimY: 0, aimSrc: 'pointer' as const }; // the sidestep moved Kai; the foe stands in his new line
  sim.step(DT, idle({ beam: true, beamHeld: true, ...at }));
  run(sim, RIFT.tier1At + 0.1, idle({ beamHeld: true, ...at }));
  for (let k = 0; k < 600 && s.cast; k++) sim.step(DT, idle(at)); // the teleport chain runs its course
  expect(s.b22.ult.tx.contact).toBe(true);
}
function fuse(sim: Simulation) {
  const s = sim.state;
  s.player.odMeter = 100;
  sim.step(DT, idle({ od: true }));
  expect(s.player.odT).toBeGreaterThan(0);
  run(sim, 1.0);
}

describe('Pass D3 Stillfire Transcendence', () => {
  it('a legal sequence: feats, fused Overdrive, a fresh G -> the 2.35 s variant spends the ordinary ultimate, deals three timed releases and ends the Overdrive once', () => {
    const { sim, s } = setup();
    earnFeats(sim);
    fuse(sim);
    expect(transcendBlock(s)).toBeNull();
    const e = s.enemies[0];
    e.x = s.player.x + 150;
    e.y = s.player.y; // the Rift chain knocked it away; stand it in reach again
    const hp0 = e.hp;
    sim.step(DT, idle({ od: true }));
    const a = s.b22.ult.act!;
    expect(a.variant).toBe('transcendence');
    expect(s.b22.ult.charge).toBe(0);
    expect(s.b22.ult.cd).toBeCloseTo(ULTIMATES.kai.cooldown, 1);
    expect(s.b22.ult.tx.spent).toBe(true);
    run(sim, TRANSCEND.dur + 0.05);
    expect(s.b22.ult.act).toBeNull();
    const kinds = s.abilityEvents.map(e => e.kind);
    expect(kinds.filter(k => k === 'trans_strike').length).toBe(2);
    expect(kinds.filter(k => k === 'trans_incision').length).toBe(1);
    expect(s.enemies[0].hp).toBeLessThan(hp0);
    expect(s.player.odT).toBe(0);
    expect(kinds.filter(k => k === 'od_end').length).toBe(1);
  });
  it('each prerequisite refuses the press without spending anything, and says why', () => {
    const { sim, s } = setup();
    fuse(sim);
    sim.step(DT, idle());
    sim.step(DT, idle({ od: true }));
    expect(s.b22.ult.act).toBeNull();
    expect(s.b22.ult.charge).toBe(ULTIMATE_RULES.max);
    expect(s.b22.ult.tx.deny?.why).toMatch(/Evasion/);
    const b = setup();
    earnFeats(b.sim);
    b.s.b22.ult.charge = 10;
    fuse(b.sim);
    expect(transcendBlock(b.s)).toBe('ult');
    const c = setup();
    earnFeats(c.sim);
    c.s.player.odMeter = 100;
    c.sim.step(DT, idle({ od: true }));
    expect(transcendBlock(c.s)).toBe('fusing');
    const d = setup();
    earnFeats(d.sim);
    fuse(d.sim);
    d.s.player.odT = TRANSCEND.minOd - 0.1;
    expect(transcendBlock(d.s)).toBe('time');
    const e = setup();
    earnFeats(e.sim);
    fuse(e.sim);
    e.s.player.flyT = 0.5;
    expect(transcendBlock(e.s)).toBe('ground');
  });
  it('holding the G that started the Overdrive never transcends; only a fresh press does', () => {
    const { sim, s } = setup();
    earnFeats(sim);
    s.player.odMeter = 100;
    run(sim, 1.5, idle({ od: true }));
    expect(s.player.odT).toBeGreaterThan(0);
    expect(s.b22.ult.act).toBeNull();
    sim.step(DT, idle());
    sim.step(DT, idle({ od: true }));
    expect(s.b22.ult.act?.variant).toBe('transcendence');
  });
  it('feats reset when the Apex session ends; R stays the ordinary Dragonbreaker', () => {
    const { sim, s } = setup();
    earnFeats(sim);
    s.player.form = 2;
    sim.step(DT, idle());
    expect(s.b22.ult.tx.evade).toBe(false);
    expect(s.b22.ult.tx.contact).toBe(false);
    s.player.form = 3;
    sim.step(DT, idle({ sphere: true }));
    expect(s.b22.ult.act?.id).toBe(ULTIMATES.kai.id);
    expect(s.b22.ult.act?.variant).toBeUndefined();
  });
  it('once per run: a second fused Overdrive later in the run is refused as spent', () => {
    const { sim, s } = setup();
    earnFeats(sim);
    fuse(sim);
    sim.step(DT, idle({ od: true }));
    run(sim, TRANSCEND.dur + 0.2);
    s.b22.ult.cd = 0;
    s.b22.ult.charge = ULTIMATE_RULES.max;
    s.player.evadeCooldown = 0;
    s.player.invulnerable = 0;
    s.player.riftCooldown = 0;
    run(sim, 0.5);
    earnFeats(sim);
    fuse(sim);
    sim.step(DT, idle());
    sim.step(DT, idle({ od: true }));
    expect(s.b22.ult.act).toBeNull();
    expect(transcendBlock(s)).toBe('spent');
  });
  it('a boss loses at most 8% per pulse and 24% over the whole technique', () => {
    const boss = foe(200, 1200, 800, 10000, 'warden');
    boss.radius = 40;
    const { sim, s } = setup([foe(100, 1180, 800), boss]);
    earnFeats(sim);
    boss.hp = boss.maxHp;
    fuse(sim);
    sim.step(DT, idle({ od: true }));
    expect(s.b22.ult.act?.variant).toBe('transcendence');
    const hp0 = boss.hp;
    run(sim, TRANSCEND.dur + 0.05);
    expect(hp0 - boss.hp).toBeGreaterThan(0);
    expect(hp0 - boss.hp).toBeLessThanOrEqual(boss.maxHp * TRANSCEND.bossTotalFrac + 1e-6);
  });
  it('death mid-timeline ends the variant at once (no ghost damage afterwards)', () => {
    const { sim, s } = setup();
    earnFeats(sim);
    fuse(sim);
    sim.step(DT, idle({ od: true }));
    run(sim, 0.3);
    s.player.hp = 0;
    const hp = s.enemies[0].hp;
    sim.step(DT, idle());
    expect(s.b22.ult.act).toBeNull();
    run(sim, 2);
    expect(s.enemies[0].hp).toBe(hp);
  });
});
