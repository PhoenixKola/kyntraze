import { describe, expect, it } from 'vitest';
import { quiet, run, idle, DT } from './b22util';
import { PDODGE, perfectDodge } from '../sim/perfectDodge';
import { RHYTHM, rhythmOn, rhythmPhase, rhythmBudget } from '../sim/runRhythm';
import { ENDLESS_PLAN } from '../b22/plan';
import { addEnemy } from '../sim/EntityRegistry';

const dashThroughShot = (heroOpts: Parameters<typeof quiet>[0] = {}) => {
  const q = quiet(heroOpts),
    p = q.s.player;
  q.sim.step(DT, { ...idle, x: 1, dash: true });
  expect(p.dashRemaining).toBeGreaterThan(0);
  q.s.enemyShots.push({ id: 9001, x: p.x, y: p.y, vx: 0, vy: 0, ttl: 1, damage: 9, radius: 10 });
  run(q.sim, 0.05);
  return q;
};

describe('feel pass: Kai perfect dodge and counter', () => {
  it('a dash through a shot is a perfect dodge: event, the counter fires at once into the foe in reach, nearby foes staggered and shoved, no damage', () => {
    const { sim, s } = quiet(),
      p = s.player;
    const hp = p.hp;
    const foe = addEnemy(s, { kind: 'pursuer', x: p.x + 60, y: p.y, hp: 1e6, maxHp: 1e6, radius: 14, speed: 0, damage: 0 } as never),
      fx = foe.x;
    sim.step(DT, { ...idle, x: 1, dash: true });
    s.enemyShots.push({ id: 9001, x: p.x, y: p.y, vx: 0, vy: 0, ttl: 1, damage: 9, radius: 10 });
    run(sim, 0.05);
    expect(s.abilityEvents.some(e => e.kind === 'kai_dodge')).toBe(true);
    expect(s.hx.pd!.n).toBe(1);
    expect(s.abilityEvents.some(e => e.kind === 'kai_counter')).toBe(true);
    expect(foe.hp).toBeLessThan(1e6);
    expect(p.hp).toBe(hp);
    expect(foe.stagger).toBeGreaterThan(0);
    expect(Math.abs(foe.x - fx)).toBeGreaterThan(0);
  });
  it('the next auto beat lands as a counter at triple damage and spends the window', () => {
    const { sim, s } = dashThroughShot(),
      p = s.player;
    expect(s.hx.pd!.counter).toBeGreaterThan(0);
    s.enemies.length = 0;
    s.enemyShots.length = 0;
    run(sim, 0.3);
    const e = addEnemy(s, { kind: 'pursuer', x: p.x + 40, y: p.y, hp: 1e6, maxHp: 1e6, radius: 14, speed: 0, damage: 0 } as never);
    p.attackClock = 0;
    run(sim, 0.5);
    expect(e.hp).toBeLessThan(1e6);
    const c = s.abilityEvents.filter(x => x.kind === 'kai_counter');
    expect(c.length).toBe(1);
    expect(s.hx.pd!.counter).toBe(0);
  });
  it('not in Mastery (its own evade) and never twice inside the cooldown', () => {
    const m = quiet();
    m.s.mastery = {} as never;
    m.s.player.dashRemaining = 0.2;
    expect(perfectDodge(m.s, 'shot')).toBe(false);
    m.s.mastery = undefined;
    expect(perfectDodge(m.s, 'contact')).toBe(false);
    const k = dashThroughShot();
    expect(k.s.hx.pd!.n).toBe(1);
    run(k.sim, PDODGE.cd * 0.5);
    k.sim.step(DT, { ...idle, x: -1, dash: true });
    const p = k.s.player;
    k.s.enemyShots.push({ id: 9002, x: p.x, y: p.y, vx: 0, vy: 0, ttl: 1, damage: 9, radius: 10 });
    run(k.sim, 0.05);
    expect(k.s.hx.pd!.n).toBe(1);
  });
});

describe.each(['ren', 'sora', 'vex', 'astra'] as const)('perfect dodge: %s', hero => {
  const foeAt = (s: ReturnType<typeof quiet>['s'], dx: number, dy = 0) =>
    addEnemy(s, { kind: 'pursuer', x: s.player.x + dx, y: s.player.y + dy, hp: 1e6, maxHp: 1e6, radius: 14, speed: 0, damage: 0 } as never);
  const dodge = (form = 0) => {
    const q = quiet({ hero }),
      { sim, s } = q;
    s.player.form = form as never;
    sim.step(DT, { ...idle, x: 1, dash: true });
    const foes = [foeAt(s, 70), foeAt(s, 95, 12), foeAt(s, 60, -20)];
    s.enemyShots.push({ id: 9001, x: s.player.x, y: s.player.y, vx: 0, vy: 0, ttl: 1, damage: 9, radius: 10 });
    return { ...q, foes };
  };
  const lost = (foes: { hp: number }[]) => foes.reduce((n, e) => n + 1e6 - e.hp, 0);
  it.each([0, 1, 2])('form %i: no damage taken, foes staggered, one counter that hits every foe harder than the autos alone', form => {
    const { sim, s, foes } = dodge(form),
      hp = s.player.hp,
      seen = new Set<string>();
    let n = 0;
    for (let i = 0; i < 48; i++) {
      const last = s.abilityEvents.at(-1)?.id ?? 0;
      sim.step(DT, idle);
      for (const e of s.abilityEvents)
        if (e.id > last) {
          seen.add(e.kind);
          if (e.kind === 'hero_counter') n++;
        }
    }
    expect(seen.has('hero_dodge')).toBe(true);
    expect(seen.has('kai_dodge')).toBe(false);
    expect(n).toBe(1);
    expect(s.player.hp).toBeGreaterThanOrEqual(hp);
    expect(s.hx.pd!.counter).toBe(0);
    expect(s.hx.pd!.after).toBeUndefined();
    expect(seen.has('hero_counter_after')).toBe(hero === 'vex' || hero === 'astra');
    const plain = quiet({ hero });
    plain.s.player.form = form as never;
    const pf = [foeAt(plain.s, 130), foeAt(plain.s, 155, 12), foeAt(plain.s, 120, -20)];
    run(plain.sim, 0.8);
    expect(lost(foes)).toBeGreaterThan(lost(pf) + plain.s.player.attackDamage * 2);
    for (const e of foes) expect(e.hp).toBeLessThan(1e6);
  });
  it('the counter waits for a foe, then lapses', () => {
    const { sim, s } = dodge();
    s.enemies.length = 0;
    run(sim, 0.3);
    if (s.hx.pd!.counter > 0) {
      run(sim, PDODGE.counter);
      expect(s.hx.pd!.counter).toBe(0);
    }
    foeAt(s, 60);
    run(sim, 0.4);
    expect(s.abilityEvents.some(e => e.kind === 'hero_counter')).toBe(false);
  });
});

describe('feel pass: Classic Rush run rhythm', () => {
  const live = () => {
    const q = quiet({ hp: 1e9 });
    q.s.encounter.forced = false;
    q.s.spawnTimer = 0;
    q.s.nextFlanker = 0;
    return q;
  };
  it('only the Classic campaign breathes; endless keeps its own pacing', () => {
    expect(rhythmOn(live().s)).toBe(true);
    expect(rhythmOn(quiet({ plan: ENDLESS_PLAN }).s)).toBe(false);
  });
  it('each cycle goes calm -> build -> swarm -> after, with the matching budget', () => {
    const { s } = live();
    const at = (u: number) => {
      s.time = RHYTHM.start + RHYTHM.period + u;
      return rhythmPhase(s);
    };
    expect(at(2)).toBe('calm');
    expect(at(30)).toBe('build');
    expect(at(55)).toBe('swarm');
    expect(rhythmBudget(s).budget).toBe(RHYTHM.swarm.budget);
    expect(at(70)).toBe('after');
    s.time = 10;
    expect(rhythmPhase(s)).toBe('off');
  });
  it('a swarm is announced, an elite pack arrives together from one bearing, then a champion with a reward', () => {
    const { sim, s } = live();
    s.time = RHYTHM.start + RHYTHM.swarm.from + 0.5;
    run(sim, 0.1);
    expect(s.announce?.id).toBe('rhythm_swarm_0');
    s.enemies.length = 0;
    s.time = RHYTHM.start + RHYTHM.swarm.to + 0.2;
    const before = s.enemies.length;
    run(sim, 0.05);
    expect(s.enemies.length - before).toBeGreaterThanOrEqual(1 + RHYTHM.pack.escorts);
    expect(s.announce?.id).toMatch(/^rhythm_pack_/);
    s.enemies.length = 0;
    s.time = RHYTHM.champions[0].at + 0.1;
    run(sim, 0.05);
    const ch = s.enemies.find(e => e.ex?.champ);
    expect(ch?.kind).toBe(RHYTHM.champions[0].kind);
    expect(s.announce?.id).toBe('rhythm_champ_1');
    const p = s.player;
    p.maxHp = 1000;
    p.hp = 100;
    const pick = s.pickups.length;
    ch!.hp = 0;
    run(sim, 0.05);
    expect(p.hp).toBeGreaterThan(100);
    expect(s.pickups.length - pick).toBeGreaterThanOrEqual(RHYTHM.champ.xp);
    expect(s.announce?.id).toMatch(/^rhythm_champ_down_/);
  });
  it('a rift storm speeds up the arena hazard for its duration, and a clock jump skips stale beats silently', () => {
    const { sim, s } = live();
    s.time = RHYTHM.storms[0] + 0.1;
    s.rhythm = { cycle: 99, packs: 99, champ: 1, champIds: [], storm: 0, stormUntil: 0, announced: {} };
    run(sim, 0.05);
    expect(s.rhythm.stormUntil).toBeGreaterThan(s.time);
    expect(s.announce?.id).toBe('rhythm_storm_1');
    const j = live();
    for (const st of j.s.plan.steps) j.s.encounter.spawned[st.id] = true;
    j.s.time = 500;
    j.s.rhythm = { cycle: 99, packs: 99, champ: 0, champIds: [], storm: 0, stormUntil: 0, announced: {} };
    run(j.sim, 0.05);
    expect(j.s.rhythm.champ).toBe(1);
    expect(j.s.enemies.some(e => e.ex?.champ)).toBe(false);
  });
});
